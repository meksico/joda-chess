import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import { FILES, RANKS } from '../domain/boardGeometry';
import { BOT_LEVEL_ELO_LABELS, selectCalibratedEngineMove } from '../domain/calibrator';
import type { ArrowHint, SquareCoord } from '../domain/chessTypes';
import { estimateEndgameMaterialEvalCp, extractPlayerEvalCp } from '../domain/endgameJudge';
import {
  applyImbalancePreviewMove,
  buildImbalanceAttemptPayload,
  buildImbalanceFeedbackArrows,
  CANONICAL_SEVEN_IMBALANCES,
  DEFAULT_IMBALANCE_TIME_LIMIT_SEC,
  formatUciMoveSan,
  getImbalanceLegalTargets,
  IMBALANCE_MAX_POINTS,
  isPhase4BossModule,
  isZeroHintImbalanceModule,
  matchPlanOptionByMove,
  MAX_SELECTED_IMBALANCES,
  scoreImbalanceSubmission,
  scoreNonTaggerAttemptPoints,
  summarizeImbalanceSession,
  toggleImbalanceSelection,
  type ImbalanceEvaluationResult,
} from '../domain/imbalanceTagger';
import {
  applyMiniGameMove,
  applyTimeoutLoss,
  buildMiniGameTacticalSummary,
  computeMiniGameHint,
  createMiniGameState,
  getMiniGameLegalTargets,
  isStandardFideVariant,
  pickVariantBotMove,
  type MiniGameState,
} from '../domain/miniGameEngine';
import {
  applyPuzzleItemTimeout,
  buildPuzzleAttemptPayload,
  buildPuzzleHintArrow,
  createPuzzleSession,
  getActivePuzzleItem,
  getPuzzleLegalTargets,
  isPuzzleHintAvailable,
  requestPuzzleHint,
  revealSolutionAndSkipPuzzle,
  submitPuzzleMove,
  toggleVaultFlag,
  type PuzzleSessionState,
} from '../domain/puzzleRunner';
import { analyzePosition } from '../domain/tacticalFacts';
import { createStockfishEngine } from '../engine/stockfishWorker';
import { CurriculumGateLockedError, type ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { LearnTab, PhaseId } from '../shared/routes';
import {
  isImbalanceExercise,
  isPuzzleExercise,
  isSandboxExercise,
  type CanonicalImbalanceCategory,
  type CurriculumExerciseAttempt,
  type CurriculumExerciseItem,
  type CurriculumPhaseSpec,
  type CurriculumSessionCreateRequest,
  type CurriculumSessionResponse,
  type FavoredSide,
  type ImbalanceCategory,
  type ImbalanceExerciseSpec,
  type Lang,
  type ModuleSpec,
  type NewlyUnlockedBadge,
  type SandboxExerciseSpec,
  type ToastTone,
  type UserModuleProgress,
  type VisualAidsState,
} from '../shared/types';
import { ChessBoard } from './ChessBoard';

export interface ImbalanceTaggerArenaProps {
  t: CopyDictionary;
  lang: Lang;
  phase: CurriculumPhaseSpec;
  module: ModuleSpec;
  progress: UserModuleProgress;
  exercises: readonly CurriculumExerciseItem[];
  mistakeVaultExerciseIds: readonly string[];
  visualAids: VisualAidsState;
  api: ApiPort;
  engine?: ChessEnginePort;
  onChangeTab: (tab: LearnTab) => void;
  onToggleLang: () => void;
  onBackToRoadmap: (phase?: PhaseId) => void;
  onBackToBoard: () => void;
  onOpenModule?: (moduleId: string, tab?: LearnTab) => void;
  onOpenMistakeVault?: (moduleId?: string) => void;
  onOpenSettings?: () => void;
  onProgressUpdated: (nextProgress: UserModuleProgress) => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

type ItemKind = 'tagger' | 'sparring' | 'puzzle';
type ItemStatus = 'pending' | 'active' | 'solved' | 'failed' | 'timed_out';

interface ImbalanceItemRecord {
  exerciseId: string;
  kind: ItemKind;
  status: ItemStatus;
  attempt: CurriculumExerciseAttempt | null;
}

interface TaggerSlotState {
  exercise: ImbalanceExerciseSpec;
  selectedImbalances: ImbalanceCategory[];
  selectedFavoredSide: FavoredSide | null;
  selectedOptionId: string | null;
  committedMove: { from: SquareCoord; to: SquareCoord; uci: string; san: string } | null;
  hintRevealed: boolean;
  flaggedForVault: boolean;
  evaluation: ImbalanceEvaluationResult | null;
}

interface ActiveSlotState {
  tagger: TaggerSlotState | null;
  puzzleSession: PuzzleSessionState | null;
  sandboxState: MiniGameState | null;
  sandboxExercise: SandboxExerciseSpec | null;
}

const FALLBACK_FEN = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
const FAVORED_SIDES: readonly FavoredSide[] = ['w', 'equal', 'b'] as const;

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildImbalanceSessionId(moduleId: string, runNumber: number): string {
  const nonce = Math.random().toString(36).slice(2, 8);
  return `imsess-${moduleId.replace(/[^a-zA-Z0-9_-]/g, '')}-${runNumber}-${nonce}`;
}

function resolveItemKind(ex: CurriculumExerciseItem): ItemKind {
  if (isImbalanceExercise(ex)) {
    return 'tagger';
  }
  if (isSandboxExercise(ex)) {
    return 'sparring';
  }
  return 'puzzle';
}

function buildInitialRecords(exercises: readonly CurriculumExerciseItem[]): ImbalanceItemRecord[] {
  return exercises.map((ex, idx) => ({
    exerciseId: ex.exerciseId,
    kind: resolveItemKind(ex),
    status: idx === 0 ? 'active' : 'pending',
    attempt: null,
  }));
}

function buildSlotState(
  mod: ModuleSpec,
  exercise: CurriculumExerciseItem | undefined,
): ActiveSlotState {
  if (!exercise) {
    return {
      tagger: null,
      puzzleSession: null,
      sandboxState: null,
      sandboxExercise: null,
    };
  }
  if (isImbalanceExercise(exercise)) {
    return {
      tagger: {
        exercise,
        selectedImbalances: [],
        selectedFavoredSide: null,
        selectedOptionId: null,
        committedMove: null,
        hintRevealed: false,
        flaggedForVault: false,
        evaluation: null,
      },
      puzzleSession: null,
      sandboxState: null,
      sandboxExercise: null,
    };
  }
  if (isSandboxExercise(exercise)) {
    return {
      tagger: null,
      puzzleSession: null,
      sandboxState: createMiniGameState(exercise),
      sandboxExercise: exercise,
    };
  }
  if (isPuzzleExercise(exercise)) {
    return {
      tagger: null,
      puzzleSession: createPuzzleSession(mod, [exercise]),
      sandboxState: null,
      sandboxExercise: null,
    };
  }
  return {
    tagger: null,
    puzzleSession: null,
    sandboxState: null,
    sandboxExercise: null,
  };
}

function enrichNonTaggerAttempt(attempt: CurriculumExerciseAttempt): CurriculumExerciseAttempt {
  return {
    ...attempt,
    pointsEarned: scoreNonTaggerAttemptPoints(attempt),
    maxPoints: IMBALANCE_MAX_POINTS,
  };
}

export function ImbalanceTaggerArena({
  t,
  lang,
  phase,
  module: mod,
  progress,
  exercises,
  mistakeVaultExerciseIds,
  visualAids,
  api,
  engine: injectedEngine,
  onChangeTab,
  onToggleLang,
  onBackToRoadmap,
  onBackToBoard,
  onOpenModule,
  onOpenMistakeVault,
  onOpenSettings,
  onProgressUpdated,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: ImbalanceTaggerArenaProps) {
  const [runCounter, setRunCounter] = useState<number>(1);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [records, setRecords] = useState<ImbalanceItemRecord[]>(() =>
    buildInitialRecords(exercises),
  );
  const [slot, setSlot] = useState<ActiveSlotState>(() => buildSlotState(mod, exercises[0]));
  const [undoStack, setUndoStack] = useState<MiniGameState[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<SquareCoord | null>(null);
  const [sandboxHintArrows, setSandboxHintArrows] = useState<ArrowHint[]>([]);
  const [stepBanner, setStepBanner] = useState<{ playerSan: string; replySan: string } | null>(
    null,
  );
  const [botThinking, setBotThinking] = useState<boolean>(false);
  const [moduleElapsedSec, setModuleElapsedSec] = useState<number>(0);
  const [itemElapsedSec, setItemElapsedSec] = useState<number>(0);
  const [completed, setCompleted] = useState<boolean>(exercises.length === 0);
  const [moduleTimedOut, setModuleTimedOut] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sessionResult, setSessionResult] = useState<CurriculumSessionResponse | null>(null);
  const [lockedPreview, setLockedPreview] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<boolean>(false);

  const sessionStartedAtRef = useRef<number>(Date.now());
  const itemStartedAtRef = useRef<number>(Date.now());
  const activeSessionIdRef = useRef<string>(buildImbalanceSessionId(mod.moduleId, 1));
  const submittedSessionIdRef = useRef<string | null>(null);
  const recordedSandboxIdxRef = useRef<number | null>(null);
  const botTurnSeqRef = useRef<number>(0);
  const ownedEngineRef = useRef<ChessEnginePort | null>(null);
  const soundFxRef = useRef<SoundFxPort | null>(null);

  const visualAidsRef = useRef(visualAids);
  visualAidsRef.current = visualAids;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const onProgressUpdatedRef = useRef(onProgressUpdated);
  onProgressUpdatedRef.current = onProgressUpdated;
  const onBadgesUnlockedRef = useRef(onBadgesUnlocked);
  onBadgesUnlockedRef.current = onBadgesUnlocked;
  const onRefreshGamificationRef = useRef(onRefreshGamification);
  onRefreshGamificationRef.current = onRefreshGamification;
  const tRef = useRef(t);
  tRef.current = t;

  const exerciseSignature = useMemo(
    () => exercises.map((ex) => ex.exerciseId).join('|'),
    [exercises],
  );
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;
  const modRef = useRef(mod);
  modRef.current = mod;
  const lastInitKeyRef = useRef<string>(`${mod.moduleId}::${exerciseSignature}`);

  const playSound = useCallback((effect: 'move' | 'capture' | 'blunder' | 'win') => {
    if (!visualAidsRef.current.sound) {
      return;
    }
    if (!soundFxRef.current) {
      soundFxRef.current = createWebAudioSoundFx({ enabled: true });
    }
    soundFxRef.current.setEnabled(true);
    soundFxRef.current.play(effect);
  }, []);

  const getOrCreateEngine = useCallback((): ChessEnginePort | null => {
    if (injectedEngine) {
      return injectedEngine;
    }
    if (typeof Worker === 'undefined') {
      return null;
    }
    if (!ownedEngineRef.current) {
      ownedEngineRef.current = createStockfishEngine({ defaultTimeoutMs: 6000 });
    }
    return ownedEngineRef.current;
  }, [injectedEngine]);

  useEffect(() => {
    return () => {
      if (ownedEngineRef.current) {
        ownedEngineRef.current.terminate();
        ownedEngineRef.current = null;
      }
      if (soundFxRef.current) {
        soundFxRef.current.dispose();
        soundFxRef.current = null;
      }
    };
  }, []);

  // Re-initialize only when moduleId or exercise list changes
  useEffect(() => {
    const nextKey = `${mod.moduleId}::${exerciseSignature}`;
    if (lastInitKeyRef.current === nextKey) {
      return;
    }
    lastInitKeyRef.current = nextKey;
    const now = Date.now();
    botTurnSeqRef.current += 1;
    sessionStartedAtRef.current = now;
    itemStartedAtRef.current = now;
    activeSessionIdRef.current = buildImbalanceSessionId(mod.moduleId, 1);
    submittedSessionIdRef.current = null;
    recordedSandboxIdxRef.current = null;
    setRunCounter(1);
    setCurrentIndex(0);
    setRecords(buildInitialRecords(exercisesRef.current));
    setSlot(buildSlotState(modRef.current, exercisesRef.current[0]));
    setUndoStack([]);
    setSelectedSquare(null);
    setSandboxHintArrows([]);
    setStepBanner(null);
    setBotThinking(false);
    setModuleElapsedSec(0);
    setItemElapsedSec(0);
    setCompleted(exercisesRef.current.length === 0);
    setModuleTimedOut(false);
    setSubmitting(false);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
  }, [mod.moduleId, exerciseSignature]);

  const activeExercise = exercises[currentIndex] ?? null;
  const activeTagger = slot.tagger;
  const activePuzzleItem = slot.puzzleSession ? getActivePuzzleItem(slot.puzzleSession) : null;
  const activeSandbox = slot.sandboxState;

  const isTaggerStep = activeTagger !== null;
  const isPuzzleStep = activePuzzleItem !== null;
  const isSandboxStep = activeSandbox !== null && slot.sandboxExercise !== null;

  const isBossModule = useMemo(() => isPhase4BossModule(mod), [mod]);
  const isZeroHintGate = useMemo(
    () => isZeroHintImbalanceModule(mod, activeExercise),
    [mod, activeExercise],
  );
  const allowSandboxRewind = !isZeroHintGate && !mod.isDiagnosticMix;

  const isCurrentResolved = completed
    ? true
    : isTaggerStep
      ? activeTagger.evaluation !== null
      : isPuzzleStep
        ? activePuzzleItem.status !== 'active'
        : isSandboxStep
          ? activeSandbox.outcome.status !== 'playing'
          : false;

  const moduleTimeLimitSec = mod.exitGate.timeLimitSec ?? null;
  const itemTimeLimitSec = isTaggerStep
    ? (activeTagger.exercise.timeLimitSec ?? DEFAULT_IMBALANCE_TIME_LIMIT_SEC)
    : isPuzzleStep && activePuzzleItem.exercise.timeLimitSec
      ? activePuzzleItem.exercise.timeLimitSec
      : null;

  const vaultPrioritySet = useMemo(
    () => new Set(mistakeVaultExerciseIds),
    [mistakeVaultExerciseIds],
  );

  const submitFinishedSession = useCallback(
    async (attemptsToSend: readonly CurriculumExerciseAttempt[]) => {
      const sessionId = activeSessionIdRef.current;
      const durationSec = Math.max(
        1,
        Math.round((Date.now() - sessionStartedAtRef.current) / 1000),
      );
      const totalHints = attemptsToSend.reduce((sum, item) => sum + item.hintsUsed, 0);
      const payload: CurriculumSessionCreateRequest = {
        sessionId,
        moduleId: mod.moduleId,
        durationSec,
        hintsUsed: totalHints,
        completedLesson: true,
        attempts: [...attemptsToSend],
      };

      setSubmitting(true);
      setSubmitError(false);
      setLockedPreview(false);

      try {
        const res = await api.submitCurriculumSession(payload);
        setSessionResult(res);
        onProgressUpdatedRef.current(res.progress);
        if (
          res.newlyUnlockedBadges &&
          res.newlyUnlockedBadges.length > 0 &&
          onBadgesUnlockedRef.current
        ) {
          onBadgesUnlockedRef.current(res.newlyUnlockedBadges);
        } else {
          onRefreshGamificationRef.current?.();
          if (mod.moduleId === 'im_4_4_6' && res.passedGate) {
            onNotifyRef.current(
              tRef.current.toasts.imbalanceBossCleared(res.score100, res.stars),
              'success',
            );
          } else {
            onNotifyRef.current(
              tRef.current.curriculum.imbalanceSessionSavedToast(
                res.score100,
                res.stars,
                res.passedGate,
              ),
              res.passedGate ? 'success' : 'warning',
            );
          }
        }
      } catch (err: unknown) {
        if (err instanceof CurriculumGateLockedError) {
          setLockedPreview(true);
          onNotifyRef.current(tRef.current.toasts.puzzleSessionLockedPreview, 'warning');
        } else {
          setSubmitError(true);
          onNotifyRef.current(tRef.current.toasts.puzzleSessionError, 'error');
        }
      } finally {
        setSubmitting(false);
      }
    },
    [api, mod.moduleId],
  );

  // Record finished inline sparring drill attempt once per index
  useEffect(() => {
    if (!isSandboxStep || !activeSandbox || activeSandbox.outcome.status === 'playing') {
      return;
    }
    if (recordedSandboxIdxRef.current === currentIndex) {
      return;
    }
    recordedSandboxIdxRef.current = currentIndex;
    const won = activeSandbox.outcome.status === 'won';
    const timedOut = activeSandbox.outcome.reason === 'time_expired';
    const solveTimeMs = Math.max(250, Date.now() - itemStartedAtRef.current);
    const attempt = enrichNonTaggerAttempt({
      exerciseId: activeSandbox.exerciseId,
      solved: won,
      mistakesCount: activeSandbox.mistakesCount,
      hintsUsed: activeSandbox.hintsUsed,
      solveTimeMs,
      timedOut,
      blundered: activeSandbox.blundered,
      movesPlayed: activeSandbox.playerMoves,
      parMoves: activeSandbox.config.parMoves ?? null,
    });

    playSound(won ? 'win' : 'blunder');
    setRecords((prev) =>
      prev.map((rec, idx) =>
        idx === currentIndex
          ? {
              ...rec,
              status: (timedOut ? 'timed_out' : won ? 'solved' : 'failed') as ItemStatus,
              attempt,
            }
          : rec,
      ),
    );
  }, [activeSandbox, currentIndex, isSandboxStep, playSound]);

  // Shared module countdown + per-item 60s diagnostic timer
  useEffect(() => {
    if (completed) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      const now = Date.now();
      const nextModSec = Math.floor((now - sessionStartedAtRef.current) / 1000);
      const nextItemMs = now - itemStartedAtRef.current;
      const nextItemSec = Math.floor(nextItemMs / 1000);
      setModuleElapsedSec(nextModSec);
      if (!isCurrentResolved) {
        setItemElapsedSec(nextItemSec);
      }

      if (moduleTimeLimitSec !== null && nextModSec >= moduleTimeLimitSec) {
        botTurnSeqRef.current += 1;
        setBotThinking(false);
        setSelectedSquare(null);
        setStepBanner(null);
        setModuleTimedOut(true);

        setSlot((prev) => {
          if (prev.tagger && prev.tagger.evaluation === null) {
            const evalRes = scoreImbalanceSubmission(prev.tagger.exercise, {
              selectedImbalances: prev.tagger.selectedImbalances,
              selectedFavoredSide: prev.tagger.selectedFavoredSide,
              selectedOptionId: prev.tagger.selectedOptionId,
              committedMoveUci: prev.tagger.committedMove?.uci ?? null,
              hintsUsed: prev.tagger.hintRevealed ? 1 : 0,
              timedOut: true,
            });
            return {
              ...prev,
              tagger: { ...prev.tagger, evaluation: evalRes },
            };
          }
          if (prev.sandboxState && prev.sandboxState.outcome.status === 'playing') {
            return { ...prev, sandboxState: applyTimeoutLoss(prev.sandboxState) };
          }
          if (prev.puzzleSession) {
            return {
              ...prev,
              puzzleSession: applyPuzzleItemTimeout(prev.puzzleSession, nextItemMs),
            };
          }
          return prev;
        });

        setRecords((prev) =>
          prev.map((rec, idx) => {
            if (rec.attempt !== null) {
              return rec;
            }
            const ex = exercisesRef.current[idx];
            return {
              ...rec,
              status: 'timed_out',
              attempt: {
                exerciseId: rec.exerciseId,
                solved: false,
                mistakesCount: 1,
                hintsUsed: 0,
                solveTimeMs: idx === currentIndex ? Math.max(250, nextItemMs) : 100,
                timedOut: true,
                blundered: false,
                pointsEarned: 0,
                maxPoints: IMBALANCE_MAX_POINTS,
                parMoves: ex && isSandboxExercise(ex) ? (ex.sandboxConfig.parMoves ?? null) : null,
              },
            };
          }),
        );
        setCompleted(true);
        onNotifyRef.current(tRef.current.toasts.puzzleModuleTimedOut, 'warning');
        return;
      }

      if (!isCurrentResolved && itemTimeLimitSec !== null && nextItemSec >= itemTimeLimitSec) {
        setSelectedSquare(null);
        setStepBanner(null);
        if (isTaggerStep) {
          setSlot((prev) => {
            if (!prev.tagger || prev.tagger.evaluation !== null) {
              return prev;
            }
            const evalRes = scoreImbalanceSubmission(prev.tagger.exercise, {
              selectedImbalances: prev.tagger.selectedImbalances,
              selectedFavoredSide: prev.tagger.selectedFavoredSide,
              selectedOptionId: prev.tagger.selectedOptionId,
              committedMoveUci: prev.tagger.committedMove?.uci ?? null,
              hintsUsed: prev.tagger.hintRevealed ? 1 : 0,
              timedOut: true,
            });
            const attempt = buildImbalanceAttemptPayload(prev.tagger.exercise, evalRes, {
              solveTimeMs: nextItemMs,
              flaggedForVault: prev.tagger.flaggedForVault,
            });
            setRecords((recs) =>
              recs.map((rec, idx) =>
                idx === currentIndex ? { ...rec, status: 'timed_out', attempt } : rec,
              ),
            );
            return {
              ...prev,
              tagger: { ...prev.tagger, evaluation: evalRes },
            };
          });
          playSound('blunder');
          onNotifyRef.current(tRef.current.toasts.imbalanceItemTimedOut, 'warning');
        } else if (isPuzzleStep) {
          setSlot((prev) => {
            if (!prev.puzzleSession) {
              return prev;
            }
            const updatedSession = applyPuzzleItemTimeout(prev.puzzleSession, nextItemMs);
            const timedItem = getActivePuzzleItem(updatedSession);
            if (timedItem) {
              const attempt = enrichNonTaggerAttempt(buildPuzzleAttemptPayload(timedItem));
              setRecords((recs) =>
                recs.map((rec, idx) =>
                  idx === currentIndex ? { ...rec, status: 'timed_out', attempt } : rec,
                ),
              );
            }
            return { ...prev, puzzleSession: updatedSession };
          });
          playSound('blunder');
          onNotifyRef.current(tRef.current.toasts.puzzleItemTimedOut, 'warning');
        }
      }
    }, 500);

    return () => {
      window.clearInterval(timer);
    };
  }, [
    completed,
    currentIndex,
    isCurrentResolved,
    isPuzzleStep,
    isTaggerStep,
    itemTimeLimitSec,
    moduleTimeLimitSec,
    playSound,
  ]);

  // Execute opponent reply during inline sparring steps
  useEffect(() => {
    if (
      completed ||
      !activeSandbox ||
      activeSandbox.outcome.status !== 'playing' ||
      activeSandbox.turn === activeSandbox.playerColor
    ) {
      return undefined;
    }

    const seq = botTurnSeqRef.current + 1;
    botTurnSeqRef.current = seq;
    setBotThinking(true);

    const runOpponentTurn = async () => {
      try {
        if (isStandardFideVariant(activeSandbox.config.engineType)) {
          const sfEngine = getOrCreateEngine();
          if (sfEngine) {
            try {
              const selection = await selectCalibratedEngineMove(
                sfEngine,
                activeSandbox.fen,
                activeSandbox.config.botLevel,
              );
              if (botTurnSeqRef.current !== seq) {
                return;
              }
              if (selection && selection.moveUci.length >= 4) {
                const fromSq = selection.moveUci.slice(0, 2);
                const toSq = selection.moveUci.slice(2, 4);
                const promo = selection.moveUci[4] as 'q' | 'r' | 'b' | 'n' | undefined;
                const playerEvalCp = extractPlayerEvalCp(
                  selection.selectedLine,
                  activeSandbox.playerColor,
                );
                const afterBot = applyMiniGameMove(activeSandbox, fromSq, toSq, promo, {
                  playerEvalCp,
                });
                if (afterBot) {
                  playSound(afterBot.lastMove?.san.includes('x') ? 'capture' : 'move');
                  setSlot((prev) => ({ ...prev, sandboxState: afterBot }));
                  return;
                }
              }
            } catch {
              // Fall back to deterministic variant bot below
            }
          }
        }

        if (botTurnSeqRef.current !== seq) {
          return;
        }

        const decision = pickVariantBotMove(activeSandbox);
        if (!decision) {
          return;
        }
        const fallbackEvalCp =
          activeSandbox.config.winCondition === 'hold_draw'
            ? estimateEndgameMaterialEvalCp(activeSandbox.fen, activeSandbox.playerColor)
            : undefined;
        const afterBot = applyMiniGameMove(
          activeSandbox,
          decision.move.from,
          decision.move.to,
          decision.move.promotion,
          fallbackEvalCp !== undefined ? { playerEvalCp: fallbackEvalCp } : undefined,
        );
        if (afterBot && botTurnSeqRef.current === seq) {
          playSound(decision.move.captured ? 'capture' : 'move');
          setSlot((prev) => ({
            ...prev,
            sandboxState: {
              ...afterBot,
              scriptIndex: decision.nextScriptIndex,
            },
          }));
        }
      } finally {
        if (botTurnSeqRef.current === seq) {
          setBotThinking(false);
        }
      }
    };

    const delayMs = isStandardFideVariant(activeSandbox.config.engineType) ? 40 : 120;
    const timer = window.setTimeout(() => {
      void runOpponentTurn();
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activeSandbox, completed, getOrCreateEngine, playSound]);

  const finalizedAttempts: CurriculumExerciseAttempt[] = useMemo(
    () =>
      records.map((rec) => {
        if (rec.attempt) {
          return rec.attempt;
        }
        return {
          exerciseId: rec.exerciseId,
          solved: false,
          mistakesCount: 1,
          hintsUsed: 0,
          solveTimeMs: 100,
          timedOut: moduleTimedOut,
          blundered: false,
          pointsEarned: 0,
          maxPoints: IMBALANCE_MAX_POINTS,
        };
      }),
    [moduleTimedOut, records],
  );

  const localSummary = useMemo(
    () =>
      summarizeImbalanceSession(
        finalizedAttempts,
        mod,
        Math.max(1, moduleElapsedSec),
        moduleTimedOut,
      ),
    [finalizedAttempts, mod, moduleElapsedSec, moduleTimedOut],
  );

  // Auto-submit once per completed run (idempotent via sessionId)
  useEffect(() => {
    if (!completed || records.length === 0) {
      return;
    }
    const sessionId = activeSessionIdRef.current;
    if (submittedSessionIdRef.current === sessionId) {
      return;
    }
    submittedSessionIdRef.current = sessionId;
    void submitFinishedSession(finalizedAttempts);
  }, [completed, finalizedAttempts, records.length, submitFinishedSession]);

  const activePlayerColor = isTaggerStep
    ? activeTagger.exercise.playerColor
    : isSandboxStep
      ? activeSandbox.playerColor
      : (activePuzzleItem?.exercise.playerColor ?? 'w');

  const boardVisibleFiles = useMemo(() => {
    if (isSandboxStep && !isStandardFideVariant(activeSandbox.config.engineType)) {
      return activeSandbox.bounds.activeFiles;
    }
    return activePlayerColor === 'b' ? [...FILES].reverse() : FILES;
  }, [activePlayerColor, activeSandbox, isSandboxStep]);

  const boardVisibleRanks = useMemo(() => {
    if (isSandboxStep && !isStandardFideVariant(activeSandbox.config.engineType)) {
      return activeSandbox.bounds.activeRanks;
    }
    return activePlayerColor === 'b' ? [...RANKS].reverse() : RANKS;
  }, [activePlayerColor, activeSandbox, isSandboxStep]);

  const tacticalSummary = useMemo(() => {
    if (isSandboxStep && activeSandbox) {
      return buildMiniGameTacticalSummary(activeSandbox, sandboxHintArrows);
    }
    const fen = isTaggerStep
      ? activeTagger.exercise.fen
      : (activePuzzleItem?.currentFen ?? FALLBACK_FEN);
    try {
      return analyzePosition(fen);
    } catch {
      return analyzePosition(FALLBACK_FEN);
    }
  }, [
    activePuzzleItem?.currentFen,
    activeSandbox,
    activeTagger?.exercise.fen,
    isSandboxStep,
    isTaggerStep,
    sandboxHintArrows,
  ]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || completed || isCurrentResolved) {
      return [];
    }
    if (isTaggerStep && activeTagger) {
      return getImbalanceLegalTargets(activeTagger.exercise.fen, selectedSquare);
    }
    if (isSandboxStep && activeSandbox) {
      if (botThinking || activeSandbox.turn !== activeSandbox.playerColor) {
        return [];
      }
      return getMiniGameLegalTargets(activeSandbox, selectedSquare);
    }
    if (isPuzzleStep && activePuzzleItem) {
      return getPuzzleLegalTargets(activePuzzleItem.currentFen, selectedSquare);
    }
    return [];
  }, [
    activePuzzleItem,
    activeSandbox,
    activeTagger,
    botThinking,
    completed,
    isCurrentResolved,
    isPuzzleStep,
    isSandboxStep,
    isTaggerStep,
    selectedSquare,
  ]);

  const legalTargetSet = useMemo(() => new Set(legalTargets), [legalTargets]);

  const activeArrows: ArrowHint[] = useMemo(() => {
    if (isTaggerStep && activeTagger) {
      if (activeTagger.evaluation) {
        return buildImbalanceFeedbackArrows(activeTagger.exercise, activeTagger.evaluation);
      }
      if (activeTagger.committedMove) {
        return [
          {
            from: activeTagger.committedMove.from,
            to: activeTagger.committedMove.to,
            color: 'blue',
          },
        ];
      }
      return [];
    }
    if (isSandboxStep) {
      return sandboxHintArrows;
    }
    if (isPuzzleStep && activePuzzleItem) {
      if (!activePuzzleItem.hintRevealed && activePuzzleItem.status === 'active') {
        return [];
      }
      const arrow = buildPuzzleHintArrow(activePuzzleItem);
      return arrow ? [arrow] : [];
    }
    return [];
  }, [
    activePuzzleItem,
    activeTagger,
    isPuzzleStep,
    isSandboxStep,
    isTaggerStep,
    sandboxHintArrows,
  ]);

  const highlightedKeySquares = useMemo(() => {
    if (!isTaggerStep || !activeTagger) {
      return [];
    }
    if (activeTagger.evaluation !== null || activeTagger.hintRevealed) {
      return activeTagger.exercise.imbalanceConfig.keySquares;
    }
    return [];
  }, [activeTagger, isTaggerStep]);

  const effectiveVisualAids: VisualAidsState = useMemo(
    () =>
      isZeroHintGate || isTaggerStep
        ? {
            ...visualAids,
            halos: false,
            ad: false,
            arrows: true,
          }
        : visualAids,
    [isTaggerStep, isZeroHintGate, visualAids],
  );

  // Handlers for IMBALANCE_TAGGER step
  const handleToggleImbalanceChip = (category: CanonicalImbalanceCategory) => {
    if (!activeTagger || activeTagger.evaluation !== null || completed) {
      return;
    }
    setSlot((prev) =>
      prev.tagger
        ? {
            ...prev,
            tagger: {
              ...prev.tagger,
              selectedImbalances: toggleImbalanceSelection(
                prev.tagger.selectedImbalances,
                category,
                MAX_SELECTED_IMBALANCES,
              ),
            },
          }
        : prev,
    );
  };

  const handleSelectFavoredSide = (side: FavoredSide) => {
    if (!activeTagger || activeTagger.evaluation !== null || completed) {
      return;
    }
    setSlot((prev) =>
      prev.tagger
        ? { ...prev, tagger: { ...prev.tagger, selectedFavoredSide: side } }
        : prev,
    );
  };

  const handleSelectPlanOption = (optionId: string) => {
    if (!activeTagger || activeTagger.evaluation !== null || completed) {
      return;
    }
    setSlot((prev) =>
      prev.tagger
        ? { ...prev, tagger: { ...prev.tagger, selectedOptionId: optionId } }
        : prev,
    );
  };

  const handleClearBoardMove = () => {
    if (!activeTagger || activeTagger.evaluation !== null || completed) {
      return;
    }
    setSlot((prev) =>
      prev.tagger ? { ...prev, tagger: { ...prev.tagger, committedMove: null } } : prev,
    );
  };

  const handleRevealTaggerHint = () => {
    if (!activeTagger || activeTagger.evaluation !== null || isZeroHintGate || completed) {
      return;
    }
    if (activeTagger.hintRevealed || !activeTagger.exercise.hintText) {
      return;
    }
    setSlot((prev) =>
      prev.tagger ? { ...prev, tagger: { ...prev.tagger, hintRevealed: true } } : prev,
    );
    onNotify(t.toasts.imbalanceHintRevealed, 'info');
  };

  const handleToggleTaggerVault = () => {
    if (!activeTagger || completed) {
      return;
    }
    const nextFlagged = !activeTagger.flaggedForVault;
    setSlot((prev) =>
      prev.tagger ? { ...prev, tagger: { ...prev.tagger, flaggedForVault: nextFlagged } } : prev,
    );
    setRecords((prev) =>
      prev.map((rec, idx) =>
        idx === currentIndex && rec.attempt
          ? { ...rec, attempt: { ...rec.attempt, flaggedForVault: nextFlagged } }
          : rec,
      ),
    );
    onNotify(t.toasts.puzzleVaultFlagged(nextFlagged), 'info');
  };

  const handleCommitTaggerPlan = () => {
    if (!activeTagger || activeTagger.evaluation !== null || completed) {
      return;
    }
    const canSubmit =
      activeTagger.selectedImbalances.length > 0 &&
      activeTagger.selectedFavoredSide !== null &&
      (activeTagger.selectedOptionId !== null || activeTagger.committedMove !== null);
    if (!canSubmit) {
      return;
    }

    const solveTimeMs = Math.max(250, Date.now() - itemStartedAtRef.current);
    const evalRes = scoreImbalanceSubmission(activeTagger.exercise, {
      selectedImbalances: activeTagger.selectedImbalances,
      selectedFavoredSide: activeTagger.selectedFavoredSide,
      selectedOptionId: activeTagger.selectedOptionId,
      committedMoveUci: activeTagger.committedMove?.uci ?? null,
      hintsUsed: activeTagger.hintRevealed ? 1 : 0,
      timedOut: false,
    });
    const attempt = buildImbalanceAttemptPayload(activeTagger.exercise, evalRes, {
      solveTimeMs,
      flaggedForVault: activeTagger.flaggedForVault,
    });

    setSelectedSquare(null);
    setSlot((prev) =>
      prev.tagger ? { ...prev, tagger: { ...prev.tagger, evaluation: evalRes } } : prev,
    );
    setRecords((prev) =>
      prev.map((rec, idx) =>
        idx === currentIndex
          ? {
              ...rec,
              status: (evalRes.solved ? 'solved' : 'failed') as ItemStatus,
              attempt,
            }
          : rec,
      ),
    );

    if (evalRes.solved) {
      playSound('win');
      onNotify(t.toasts.imbalanceCommittedSolved(evalRes.pointsEarned), 'success');
    } else {
      playSound('blunder');
      onNotify(
        t.toasts.imbalanceCommittedMissed(evalRes.pointsEarned, evalRes.tacticalBlunder),
        'warning',
      );
    }
  };

  // Board tap handler covering tagger board move commitment + inline sparring + inline puzzle
  const handleTapSquare = (square: SquareCoord) => {
    if (completed || isCurrentResolved) {
      return;
    }

    if (isTaggerStep && activeTagger) {
      const occupant = tacticalSummary.attackerDefenderMap[square]?.occupant ?? null;
      if (selectedSquare && legalTargetSet.has(square)) {
        const preview = applyImbalancePreviewMove(
          activeTagger.exercise.fen,
          selectedSquare,
          square,
        );
        setSelectedSquare(null);
        if (!preview) {
          return;
        }
        const matchedOpt = matchPlanOptionByMove(activeTagger.exercise, preview.uci);
        setSlot((prev) =>
          prev.tagger
            ? {
                ...prev,
                tagger: {
                  ...prev.tagger,
                  committedMove: preview,
                  selectedOptionId: matchedOpt ? matchedOpt.optionId : prev.tagger.selectedOptionId,
                },
              }
            : prev,
        );
        playSound('move');
        if (matchedOpt) {
          onNotify(
            t.toasts.imbalanceBoardMoveMatched(preview.san, matchedOpt.optionId.toUpperCase()),
            'info',
          );
        } else {
          onNotify(t.toasts.imbalanceBoardMoveSelected(preview.san), 'info');
        }
        return;
      }

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      if (occupant && occupant.color === activeTagger.exercise.playerColor) {
        setSelectedSquare(square);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (isSandboxStep && activeSandbox) {
      if (botThinking || activeSandbox.turn !== activeSandbox.playerColor) {
        return;
      }
      const occupant = activeSandbox.pieces[square] ?? null;

      if (selectedSquare && legalTargetSet.has(square)) {
        const targetHadEnemy =
          activeSandbox.pieces[square] !== null &&
          activeSandbox.pieces[square]?.color !== activeSandbox.playerColor;
        const nextState = applyMiniGameMove(activeSandbox, selectedSquare, square, 'q');
        setSelectedSquare(null);
        setSandboxHintArrows([]);
        if (!nextState) {
          return;
        }
        setUndoStack((prev) => [...prev.slice(-19), activeSandbox]);
        setSlot((prev) => ({ ...prev, sandboxState: nextState }));
        if (nextState.lastMoveBlunder) {
          playSound('blunder');
          if (nextState.lastMove) {
            onNotify(t.toasts.sandboxHangDetected(nextState.lastMove.san), 'warning');
          }
        } else if (targetHadEnemy) {
          playSound('capture');
        } else {
          playSound('move');
        }
        return;
      }

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      if (occupant && occupant.color === activeSandbox.playerColor) {
        setSelectedSquare(square);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (isPuzzleStep && activePuzzleItem && slot.puzzleSession) {
      const occupant = tacticalSummary.attackerDefenderMap[square]?.occupant ?? null;
      if (selectedSquare && legalTargetSet.has(square)) {
        const elapsedMs = Date.now() - itemStartedAtRef.current;
        const outcome = submitPuzzleMove(
          slot.puzzleSession,
          selectedSquare,
          square,
          elapsedMs,
        );
        setSelectedSquare(null);
        setSlot((prev) => ({ ...prev, puzzleSession: outcome.state }));

        const updatedItem = getActivePuzzleItem(outcome.state);
        if (outcome.kind === 'solved') {
          setStepBanner(null);
          playSound('win');
          onNotify(t.toasts.puzzleSolved(outcome.playerMoveSan ?? ''), 'success');
          if (updatedItem) {
            const attempt = enrichNonTaggerAttempt(buildPuzzleAttemptPayload(updatedItem));
            setRecords((prev) =>
              prev.map((rec, idx) =>
                idx === currentIndex ? { ...rec, status: 'solved', attempt } : rec,
              ),
            );
          }
        } else if (outcome.kind === 'correct_step') {
          setStepBanner({
            playerSan: outcome.playerMoveSan ?? '',
            replySan: outcome.opponentReplySan ?? '',
          });
          playSound(outcome.isCapture ? 'capture' : 'move');
          onNotify(
            t.toasts.puzzleCorrectStep(
              outcome.playerMoveSan ?? '',
              outcome.opponentReplySan ?? '',
            ),
            'info',
          );
        } else if (outcome.kind === 'wrong_retry') {
          setStepBanner(null);
          playSound('blunder');
          onNotify(t.toasts.puzzleWrongRetry(outcome.playerMoveSan ?? ''), 'warning');
        } else if (outcome.kind === 'wrong_failed') {
          setStepBanner(null);
          playSound('blunder');
          onNotify(t.toasts.puzzleDiagnosticMissed(outcome.playerMoveSan ?? ''), 'warning');
          if (updatedItem) {
            const attempt = enrichNonTaggerAttempt(buildPuzzleAttemptPayload(updatedItem));
            setRecords((prev) =>
              prev.map((rec, idx) =>
                idx === currentIndex ? { ...rec, status: 'failed', attempt } : rec,
              ),
            );
          }
        }
        return;
      }

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      if (occupant && occupant.color === activePuzzleItem.exercise.playerColor) {
        setSelectedSquare(square);
        return;
      }
      setSelectedSquare(null);
    }
  };

  // Inline puzzle / sparring helper actions
  const handlePuzzleHint = () => {
    if (!slot.puzzleSession || !activePuzzleItem || isZeroHintGate) {
      return;
    }
    if (!isPuzzleHintAvailable(slot.puzzleSession)) {
      return;
    }
    const res = requestPuzzleHint(slot.puzzleSession);
    if (!res.applied) {
      return;
    }
    setSlot((prev) => ({ ...prev, puzzleSession: res.state }));
    onNotify(t.toasts.puzzleHintRevealed, 'info');
  };

  const handlePuzzleSkip = () => {
    if (!slot.puzzleSession || !activePuzzleItem || activePuzzleItem.status !== 'active') {
      return;
    }
    const elapsedMs = Date.now() - itemStartedAtRef.current;
    const nextSession = revealSolutionAndSkipPuzzle(slot.puzzleSession, elapsedMs);
    const updatedItem = getActivePuzzleItem(nextSession);
    setSelectedSquare(null);
    setStepBanner(null);
    setSlot((prev) => ({ ...prev, puzzleSession: nextSession }));
    if (updatedItem) {
      const attempt = enrichNonTaggerAttempt(buildPuzzleAttemptPayload(updatedItem));
      setRecords((prev) =>
        prev.map((rec, idx) =>
          idx === currentIndex ? { ...rec, status: 'failed', attempt } : rec,
        ),
      );
    }
    playSound('blunder');
  };

  const handlePuzzleVaultToggle = () => {
    if (!slot.puzzleSession || !activePuzzleItem) {
      return;
    }
    const nextFlagged = !activePuzzleItem.flaggedForVault;
    setSlot((prev) =>
      prev.puzzleSession ? { ...prev, puzzleSession: toggleVaultFlag(prev.puzzleSession) } : prev,
    );
    setRecords((prev) =>
      prev.map((rec, idx) =>
        idx === currentIndex && rec.attempt
          ? { ...rec, attempt: { ...rec.attempt, flaggedForVault: nextFlagged } }
          : rec,
      ),
    );
    onNotify(t.toasts.puzzleVaultFlagged(nextFlagged), 'info');
  };

  const handleSandboxRewind = () => {
    if (!allowSandboxRewind || !isSandboxStep || undoStack.length === 0 || botThinking) {
      onNotify(t.toasts.rewindUnavailable, 'info');
      return;
    }
    const previous = undoStack[undoStack.length - 1];
    botTurnSeqRef.current += 1;
    setUndoStack((prev) => prev.slice(0, -1));
    setSlot((prev) => ({ ...prev, sandboxState: previous }));
    setSelectedSquare(null);
    setSandboxHintArrows([]);
    onNotify(t.toasts.rewindSuccess(previous.lastMove?.san ?? null), 'info');
  };

  const handleSandboxHint = async () => {
    if (
      isZeroHintGate ||
      !isSandboxStep ||
      !activeSandbox ||
      activeSandbox.outcome.status !== 'playing' ||
      botThinking
    ) {
      return;
    }
    let hintMove: { from: SquareCoord; to: SquareCoord; san: string; uci: string } | null = null;
    if (isStandardFideVariant(activeSandbox.config.engineType)) {
      const sfEngine = getOrCreateEngine();
      if (sfEngine) {
        try {
          const selection = await selectCalibratedEngineMove(
            sfEngine,
            activeSandbox.fen,
            6,
            () => 0,
          );
          if (selection && selection.moveUci.length >= 4) {
            hintMove = {
              from: selection.moveUci.slice(0, 2),
              to: selection.moveUci.slice(2, 4),
              san: selection.moveSan,
              uci: selection.moveUci,
            };
          }
        } catch {
          // Fall back to deterministic local hint
        }
      }
    }
    if (!hintMove) {
      const computed = computeMiniGameHint(activeSandbox);
      if (computed) {
        hintMove = {
          from: computed.from,
          to: computed.to,
          san: computed.san,
          uci: computed.uci,
        };
      }
    }
    if (!hintMove) {
      onNotify(t.toasts.engineNoMoves, 'info');
      return;
    }
    setSandboxHintArrows([{ from: hintMove.from, to: hintMove.to, color: 'green' }]);
    setSlot((prev) =>
      prev.sandboxState
        ? {
            ...prev,
            sandboxState: {
              ...prev.sandboxState,
              hintsUsed: prev.sandboxState.hintsUsed + 1,
            },
          }
        : prev,
    );
    onNotify(t.toasts.engineHint(hintMove.san, hintMove.uci), 'info');
  };

  const handleNextOrFinish = () => {
    const nextIndex = currentIndex + 1;
    botTurnSeqRef.current += 1;
    setBotThinking(false);
    setSelectedSquare(null);
    setStepBanner(null);
    setSandboxHintArrows([]);
    setUndoStack([]);

    if (nextIndex >= exercises.length) {
      setCompleted(true);
      return;
    }

    itemStartedAtRef.current = Date.now();
    recordedSandboxIdxRef.current = null;
    setItemElapsedSec(0);
    setCurrentIndex(nextIndex);
    setRecords((prev) =>
      prev.map((rec, idx) =>
        idx === nextIndex && rec.status === 'pending' ? { ...rec, status: 'active' } : rec,
      ),
    );
    setSlot(buildSlotState(mod, exercises[nextIndex]));
  };

  const handleRestartSet = () => {
    const nextRun = runCounter + 1;
    const now = Date.now();
    botTurnSeqRef.current += 1;
    sessionStartedAtRef.current = now;
    itemStartedAtRef.current = now;
    activeSessionIdRef.current = buildImbalanceSessionId(mod.moduleId, nextRun);
    submittedSessionIdRef.current = null;
    recordedSandboxIdxRef.current = null;
    setRunCounter(nextRun);
    setCurrentIndex(0);
    setRecords(buildInitialRecords(exercises));
    setSlot(buildSlotState(mod, exercises[0]));
    setUndoStack([]);
    setSelectedSquare(null);
    setSandboxHintArrows([]);
    setStepBanner(null);
    setBotThinking(false);
    setModuleElapsedSec(0);
    setItemElapsedSec(0);
    setCompleted(exercises.length === 0);
    setModuleTimedOut(false);
    setSubmitting(false);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
    onNotify(t.toasts.puzzleRestarted, 'info');
  };

  const c = t.curriculum;
  const totalItems = exercises.length;
  const isLastItem = currentIndex >= totalItems - 1;

  const moduleClockText =
    moduleTimeLimitSec !== null
      ? formatClock(Math.max(0, moduleTimeLimitSec - moduleElapsedSec))
      : formatClock(moduleElapsedSec);

  const itemClockText =
    itemTimeLimitSec !== null
      ? formatClock(Math.max(0, itemTimeLimitSec - itemElapsedSec))
      : formatClock(itemElapsedSec);

  const displayedScore = sessionResult ? sessionResult.score100 : localSummary.score100;
  const displayedStars = sessionResult ? sessionResult.stars : localSummary.stars;
  const displayedAccuracy = sessionResult
    ? sessionResult.accuracyPct
    : localSummary.accuracyPct;
  const displayedPassedGate = sessionResult
    ? sessionResult.passedGate
    : localSummary.passedGate;
  const nextUnlockedModuleId = sessionResult?.unlockedModuleIds[0] ?? null;

  const lastBoardMove = isTaggerStep
    ? activeTagger.committedMove
      ? { from: activeTagger.committedMove.from, to: activeTagger.committedMove.to }
      : null
    : isSandboxStep
      ? activeSandbox.lastMove
        ? { from: activeSandbox.lastMove.from, to: activeSandbox.lastMove.to }
        : null
      : activePuzzleItem?.lastMove
        ? { from: activePuzzleItem.lastMove.from, to: activePuzzleItem.lastMove.to }
        : null;

  const activeKindLabel = isTaggerStep
    ? c.imbalanceItemKindTagger
    : isSandboxStep
      ? c.endgameItemKindSparring
      : c.endgameItemKindPuzzle;

  const canCommitTagger =
    isTaggerStep &&
    activeTagger.evaluation === null &&
    activeTagger.selectedImbalances.length > 0 &&
    activeTagger.selectedFavoredSide !== null &&
    (activeTagger.selectedOptionId !== null || activeTagger.committedMove !== null);

  const puzzleHintAvailable =
    isPuzzleStep && slot.puzzleSession && !isZeroHintGate
      ? isPuzzleHintAvailable(slot.puzzleSession)
      : false;

  const expectedPuzzleUci =
    activePuzzleItem?.exercise.solutionTree.uciMoves[activePuzzleItem.plyIndex] ??
    activePuzzleItem?.exercise.solutionTree.uciMoves[0] ??
    '';

  const formatCategoryName = (cat: ImbalanceCategory): string =>
    cat in c.imbalanceCategories
      ? c.imbalanceCategories[cat as CanonicalImbalanceCategory]
      : cat;

  const refutationSan = useMemo(() => {
    if (!activeTagger?.evaluation?.refutationUci.length) {
      return null;
    }
    const candidateUci = activeTagger.evaluation.selectedOption?.candidateUci;
    const refUci = activeTagger.evaluation.refutationUci[0];
    if (!candidateUci) {
      return refUci;
    }
    try {
      const moved = applyImbalancePreviewMove(
        activeTagger.exercise.fen,
        candidateUci.slice(0, 2),
        candidateUci.slice(2, 4),
      );
      if (!moved) {
        return refUci;
      }
      // Compute refutation SAN on the position after candidateUci
      const afterCandidate = formatUciMoveSan(activeTagger.exercise.fen, candidateUci);
      return afterCandidate ? `${afterCandidate} → ${refUci}` : refUci;
    } catch {
      return refUci;
    }
  }, [activeTagger]);

  return (
    <main
      id={ANCHORS.learnArena}
      aria-label={c.imbalanceArenaAria}
      className="flex h-[100dvh] w-full flex-row overflow-hidden bg-slate-950 text-slate-100"
    >
      <section className="flex h-full w-[min(50%,100dvh)] min-w-0 shrink-0 flex-col gap-1 border-r border-slate-800 p-1.5">
        <header className="compact-arena-hud flex h-[34px] shrink-0 min-w-0 items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => onBackToRoadmap(phase.phaseId)}
            className="min-h-[28px] shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-700"
          >
            {c.learnBackRoadmap}
          </button>

          <div className="flex min-w-0 items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-indigo-200">
            <span className="truncate">{mod.code}</span>
            <span className="text-slate-400">·</span>
            <span className="shrink-0 text-slate-100">
              {isBossModule
                ? c.imbalanceBossBadge(Math.min(currentIndex + 1, totalItems), totalItems)
                : c.imbalanceProgressBadge(Math.min(currentIndex + 1, totalItems), totalItems)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleRestartSet}
            className="min-h-[28px] shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-700"
          >
            {c.puzzleRestartBtn}
          </button>
        </header>

        <ChessBoard
          t={t}
          tacticalSummary={tacticalSummary}
          selectedSquare={selectedSquare}
          legalTargets={legalTargets}
          lastMove={lastBoardMove}
          pendingBlunder={null}
          arrows={activeArrows}
          visualAids={effectiveVisualAids}
          onTapSquare={handleTapSquare}
          onClearSelection={() => setSelectedSquare(null)}
          boardId={ANCHORS.learnArenaBoard}
          arrowsId={ANCHORS.learnArenaArrows}
          ariaLabel={c.imbalanceBoardAria}
          visibleFiles={boardVisibleFiles}
          visibleRanks={boardVisibleRanks}
          gemSquares={isSandboxStep ? activeSandbox.remainingGems : []}
          mineSquares={isSandboxStep ? activeSandbox.config.mineSquares : []}
          highlightSquares={highlightedKeySquares}
        />
      </section>

      <aside className="flex h-full min-w-0 flex-1 flex-col bg-slate-900">
        <header className="compact-coach-header flex h-[36px] shrink-0 items-center justify-between gap-1 border-b border-slate-700/60 bg-slate-800 px-2">
          <div
            role="tablist"
            aria-label={c.learnTabsAria}
            className="flex min-w-0 items-center gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={false}
              aria-controls={ANCHORS.learnArenaLesson}
              onClick={() => onChangeTab('lesson')}
              className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-300 hover:bg-slate-600"
            >
              {c.learnTabLesson}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={true}
              aria-controls={ANCHORS.learnArenaPractice}
              onClick={() => onChangeTab('practice')}
              className="min-h-[26px] rounded-md border border-indigo-400 bg-indigo-500/20 px-2 text-[10px] font-bold text-indigo-100"
            >
              {c.learnTabPractice}
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {onOpenMistakeVault && (
              <button
                type="button"
                aria-label={c.mistakeVaultBtn}
                onClick={() => onOpenMistakeVault(mod.moduleId)}
                className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-1.5 text-[10px] font-bold text-amber-100 hover:bg-amber-500/25"
              >
                <span aria-hidden="true">🗂</span>
                <span className="hidden md:inline">{c.mistakeVaultBtn}</span>
              </button>
            )}
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label={t.gamification.openSettingsBtn}
                title={t.gamification.openSettingsBtn}
                className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-1.5 text-[10px] font-bold text-slate-100 hover:bg-slate-600"
              >
                <span aria-hidden="true">⚙️</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleLang}
              aria-label={t.switchLangAria}
              className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-1.5 text-[10px] font-bold text-slate-100 hover:bg-slate-600"
            >
              {lang.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={onBackToBoard}
              className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-1.5 text-[10px] font-bold text-slate-100 hover:bg-slate-600 sm:px-2"
            >
              {t.backBoard}
            </button>
          </div>
        </header>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-indigo-500/25 bg-indigo-500/10 px-2 py-1 text-[10px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-extrabold text-slate-100">{mod.title[lang]}</span>
            {!completed && (
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-extrabold ${
                  isTaggerStep
                    ? 'bg-indigo-500/30 text-indigo-100'
                    : isSandboxStep
                      ? 'bg-emerald-500/25 text-emerald-100'
                      : 'bg-sky-500/25 text-sky-100'
                }`}
              >
                {activeKindLabel}
              </span>
            )}
          </div>

          <div
            id={ANCHORS.learnArenaTimer}
            className="flex shrink-0 items-center gap-1 font-mono text-[10px] font-bold"
          >
            {moduleTimeLimitSec !== null && (
              <span
                className={`rounded border px-1.5 py-0.5 ${
                  moduleTimeLimitSec - moduleElapsedSec <= 60
                    ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                    : 'border-sky-500/60 bg-slate-900 text-sky-200'
                }`}
              >
                {c.puzzleModuleTimerLabel(moduleClockText)}
              </span>
            )}
            {!completed && itemTimeLimitSec !== null && (
              <span
                data-item-clock-remaining={Math.max(0, itemTimeLimitSec - itemElapsedSec)}
                className={`rounded border px-1.5 py-0.5 ${
                  itemTimeLimitSec - itemElapsedSec <= 10
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-indigo-400/60 bg-slate-900 text-indigo-100'
                }`}
              >
                {c.puzzleItemTimerLabel(itemClockText)}
              </span>
            )}
            <span
              aria-label={c.starsAria(progress.stars)}
              className="hidden font-sans font-bold text-amber-400 sm:inline"
            >
              {'★'.repeat(progress.stars)}
              {'☆'.repeat(Math.max(0, 3 - progress.stars))}
            </span>
          </div>
        </div>

        <div
          id={ANCHORS.learnArenaPractice}
          role="tabpanel"
          aria-label={c.learnTabPractice}
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2"
        >
          <section
            id={ANCHORS.learnArenaImbalance}
            aria-label={c.imbalanceArenaAria}
            className="flex min-w-0 flex-col gap-2"
          >
            {/* Compact progress dots across all positions in this module */}
            {totalItems > 1 && (
              <div
                aria-label={c.imbalanceProgressBadge(
                  Math.min(currentIndex + 1, totalItems),
                  totalItems,
                )}
                className="flex flex-wrap items-center gap-1"
              >
                {records.map((rec, idx) => (
                  <span
                    key={rec.exerciseId}
                    data-item-status={rec.status}
                    className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded px-1 text-[9px] font-extrabold ${
                      rec.status === 'solved'
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : rec.status === 'failed' || rec.status === 'timed_out'
                          ? 'bg-rose-500/25 text-rose-200'
                          : idx === currentIndex
                            ? 'bg-indigo-500/35 text-indigo-100 ring-1 ring-indigo-400'
                            : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </span>
                ))}
              </div>
            )}

            {/* Zero-Hint Diagnostic / Boss Banner */}
            {!completed && isZeroHintGate && (
              <div
                role="status"
                data-zero-hint-gate="true"
                className="rounded-lg border border-amber-400/50 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-100"
              >
                {isBossModule ? c.imbalanceBossBanner : c.imbalanceZeroHintBanner}
              </div>
            )}

            {completed ? (
              <section
                id={ANCHORS.learnArenaResult}
                role="status"
                aria-label={
                  displayedPassedGate
                    ? c.imbalanceResultTitlePassed
                    : c.imbalanceResultTitleRetry
                }
                className={`flex flex-col gap-2 rounded-xl border p-2.5 ${
                  displayedPassedGate
                    ? 'border-emerald-400/60 bg-emerald-500/15'
                    : 'border-amber-400/60 bg-amber-500/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <h2 className="text-xs font-extrabold text-slate-50">
                    {displayedPassedGate
                      ? c.imbalanceResultTitlePassed
                      : c.imbalanceResultTitleRetry}
                  </h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      displayedPassedGate
                        ? 'bg-emerald-500 text-emerald-950'
                        : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {displayedPassedGate ? c.puzzleGatePassedBadge : c.puzzleGateResetBadge}
                  </span>
                </div>

                {isBossModule && displayedPassedGate && (
                  <p className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2 py-1 text-[11px] font-extrabold text-emerald-100">
                    {c.imbalanceBossMasteredBanner}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="rounded-md bg-slate-900/90 px-2 py-1 text-sky-200">
                    {c.sandboxScoreSummary(displayedScore, displayedStars)}
                  </span>
                  <span
                    aria-label={c.starsAria(displayedStars)}
                    className="rounded-md bg-slate-900/90 px-2 py-1 text-amber-400"
                  >
                    {'★'.repeat(displayedStars)}
                    {'☆'.repeat(Math.max(0, 3 - displayedStars))}
                  </span>
                  <span className="rounded-md bg-slate-900/90 px-2 py-1 text-slate-200">
                    {c.imbalanceSummaryLine(
                      localSummary.solvedCount,
                      localSummary.totalCount,
                      displayedAccuracy,
                      localSummary.blunderCount,
                    )}
                  </span>
                </div>

                {submitting && (
                  <p className="text-[10px] font-semibold text-sky-200">
                    {c.sandboxSavingResult}
                  </p>
                )}

                {lockedPreview && (
                  <p className="text-[10px] font-semibold text-amber-200">
                    {t.toasts.puzzleSessionLockedPreview}
                  </p>
                )}

                {submitError && (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[10px] font-semibold text-rose-200">
                      {t.toasts.puzzleSessionError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void submitFinishedSession(finalizedAttempts)}
                      className="min-h-[26px] rounded-lg border border-rose-400 bg-rose-500/20 px-2 text-[10px] font-bold text-rose-100 hover:bg-rose-500/30"
                    >
                      {c.roadmapRetryBtn}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {nextUnlockedModuleId && onOpenModule && (
                    <button
                      type="button"
                      onClick={() => onOpenModule(nextUnlockedModuleId, 'lesson')}
                      className="min-h-[28px] rounded-lg border border-emerald-400 bg-emerald-500/25 px-2.5 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/35"
                    >
                      {c.sandboxNextModuleBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRestartSet}
                    className="min-h-[28px] rounded-lg border border-sky-400/60 bg-sky-500/20 px-2.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30"
                  >
                    {c.puzzleRestartBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => onBackToRoadmap(phase.phaseId)}
                    className="min-h-[28px] rounded-lg border border-slate-600 bg-slate-800 px-2.5 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                  >
                    {c.learnBackRoadmap}
                  </button>
                </div>
              </section>
            ) : isTaggerStep && activeTagger ? (
              <div className="flex min-w-0 flex-col gap-2">
                {/* Position Prompt & Playing Side */}
                <div className="rounded-xl border border-slate-700/80 bg-slate-800/85 p-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-bold text-sky-200">
                      {c.endgamePlayingSideBadge(activeTagger.exercise.playerColor)}
                    </span>
                    {vaultPrioritySet.has(activeTagger.exercise.exerciseId) && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-bold text-amber-200">
                        {c.puzzleVaultPriorityBadge}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-pressed={activeTagger.flaggedForVault}
                      onClick={handleToggleTaggerVault}
                      className={`min-h-[24px] rounded border px-1.5 text-[10px] font-bold ${
                        activeTagger.flaggedForVault
                          ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                          : 'border-slate-600 bg-slate-700 text-slate-200 hover:bg-slate-600'
                      }`}
                    >
                      {activeTagger.flaggedForVault
                        ? c.puzzleFlaggedVaultBtn
                        : c.puzzleFlagVaultBtn}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] font-semibold leading-snug text-slate-100">
                    {activeTagger.exercise.prompt[lang]}
                  </p>
                </div>

                {/* Step 1: 7 Canonical Imbalance Chips */}
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="text-[10px] font-extrabold text-indigo-200">
                    {c.imbalanceStep1Label(
                      activeTagger.selectedImbalances.length,
                      MAX_SELECTED_IMBALANCES,
                    )}
                  </p>
                  <div
                    role="group"
                    aria-label={c.imbalanceStep1Aria}
                    className="flex flex-wrap gap-1"
                  >
                    {CANONICAL_SEVEN_IMBALANCES.map((category) => {
                      const isSelected = activeTagger.selectedImbalances.includes(category);
                      const evalRes = activeTagger.evaluation;
                      const isMatched = evalRes?.matchedImbalances.includes(category) ?? false;
                      const isWrong = evalRes?.wrongImbalances.includes(category) ?? false;
                      const isMissed = evalRes?.missedImbalances.includes(category) ?? false;

                      let chipClass =
                        'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700';
                      if (evalRes) {
                        if (isMatched) {
                          chipClass =
                            'border-emerald-400 bg-emerald-500/25 text-emerald-100';
                        } else if (isWrong) {
                          chipClass = 'border-rose-400 bg-rose-500/25 text-rose-100';
                        } else if (isMissed) {
                          chipClass =
                            'border-amber-400 border-dashed bg-amber-500/15 text-amber-100';
                        } else {
                          chipClass = 'border-slate-700 bg-slate-800/60 text-slate-400';
                        }
                      } else if (isSelected) {
                        chipClass = 'border-indigo-400 bg-indigo-500/30 text-indigo-50';
                      }

                      return (
                        <button
                          key={category}
                          type="button"
                          aria-pressed={isSelected}
                          data-imbalance={category}
                          disabled={evalRes !== null}
                          onClick={() => handleToggleImbalanceChip(category)}
                          className={`min-h-[28px] rounded-lg border px-2 py-0.5 text-[10px] font-bold transition-colors ${chipClass}`}
                        >
                          {c.imbalanceCategories[category]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Favored Side Selector */}
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="text-[10px] font-extrabold text-indigo-200">
                    {c.imbalanceStep2Label}
                  </p>
                  <div
                    role="group"
                    aria-label={c.imbalanceStep2Aria}
                    className="grid grid-cols-3 gap-1"
                  >
                    {FAVORED_SIDES.map((side) => {
                      const isSelected = activeTagger.selectedFavoredSide === side;
                      const evalRes = activeTagger.evaluation;
                      const isTruth =
                        evalRes !== null &&
                        activeTagger.exercise.imbalanceConfig.favoredSide === side;
                      const isWrongChoice = evalRes !== null && isSelected && !isTruth;

                      let sideClass =
                        'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700';
                      if (evalRes) {
                        if (isTruth) {
                          sideClass = 'border-emerald-400 bg-emerald-500/25 text-emerald-100';
                        } else if (isWrongChoice) {
                          sideClass = 'border-rose-400 bg-rose-500/25 text-rose-100';
                        } else {
                          sideClass = 'border-slate-700 bg-slate-800/60 text-slate-400';
                        }
                      } else if (isSelected) {
                        sideClass = 'border-sky-400 bg-sky-500/25 text-sky-50';
                      }

                      return (
                        <button
                          key={side}
                          type="button"
                          aria-pressed={isSelected}
                          data-favored-side={side}
                          disabled={evalRes !== null}
                          onClick={() => handleSelectFavoredSide(side)}
                          className={`min-h-[28px] rounded-lg border px-2 py-0.5 text-[10px] font-bold transition-colors ${sideClass}`}
                        >
                          {c.imbalanceFavoredSides[side]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 3: Plan Commitment Options */}
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-[10px] font-extrabold text-indigo-200">
                      {c.imbalanceStep3Label}
                    </p>
                    {activeTagger.committedMove && (
                      <div className="flex items-center gap-1">
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-100">
                          {c.imbalanceBoardMoveChip(activeTagger.committedMove.san)}
                        </span>
                        {activeTagger.evaluation === null && (
                          <button
                            type="button"
                            onClick={handleClearBoardMove}
                            className="min-h-[22px] rounded border border-slate-600 bg-slate-800 px-1.5 text-[9px] font-bold text-slate-200 hover:bg-slate-700"
                          >
                            {c.imbalanceClearBoardMoveBtn}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div
                    role="group"
                    aria-label={c.imbalanceStep3Aria}
                    className="flex min-w-0 flex-col gap-1"
                  >
                    {activeTagger.exercise.imbalanceConfig.planOptions.map((opt) => {
                      const isSelected = activeTagger.selectedOptionId === opt.optionId;
                      const evalRes = activeTagger.evaluation;
                      const moveSan = formatUciMoveSan(
                        activeTagger.exercise.fen,
                        opt.candidateUci,
                      );

                      let optClass =
                        'border-slate-700 bg-slate-800/80 text-slate-100 hover:bg-slate-800';
                      if (evalRes) {
                        if (opt.isCorrect) {
                          optClass = 'border-emerald-400 bg-emerald-500/20 text-emerald-50';
                        } else if (isSelected) {
                          optClass = 'border-rose-400 bg-rose-500/20 text-rose-100';
                        } else {
                          optClass = 'border-slate-700/70 bg-slate-800/40 text-slate-400';
                        }
                      } else if (isSelected) {
                        optClass = 'border-indigo-400 bg-indigo-500/25 text-indigo-50';
                      }

                      return (
                        <button
                          key={opt.optionId}
                          type="button"
                          aria-pressed={isSelected}
                          data-plan-option={opt.optionId}
                          disabled={evalRes !== null}
                          onClick={() => handleSelectPlanOption(opt.optionId)}
                          className={`flex min-w-0 flex-col gap-0.5 rounded-lg border px-2 py-1.5 text-left text-[10px] leading-snug transition-colors ${optClass}`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-slate-900 font-extrabold uppercase text-indigo-200">
                              {opt.optionId}
                            </span>
                            {moveSan && (
                              <span className="shrink-0 rounded bg-slate-900/90 px-1 py-0.5 font-mono text-[9px] font-bold text-sky-200">
                                {moveSan}
                              </span>
                            )}
                            <span className="min-w-0 flex-1 font-semibold">
                              {opt.label[lang]}
                            </span>
                          </div>
                          {evalRes !== null && (opt.isCorrect || isSelected) && (
                            <span className="pl-5 text-[10px] text-slate-200/90">
                              {opt.explanation[lang]}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Guided Hint Box (ONLY when non-diagnostic and hint revealed) */}
                {!isZeroHintGate && activeTagger.hintRevealed && activeTagger.exercise.hintText && (
                  <div
                    role="status"
                    className="rounded-lg border border-sky-400/50 bg-sky-500/15 px-2 py-1.5 text-[10px] text-sky-100"
                  >
                    <p className="font-semibold">{activeTagger.exercise.hintText[lang]}</p>
                    {activeTagger.exercise.imbalanceConfig.keySquares.length > 0 && (
                      <p className="mt-0.5 font-mono text-[9px] text-amber-200">
                        {c.imbalanceKeySquaresLabel(
                          activeTagger.exercise.imbalanceConfig.keySquares.join(', '),
                        )}
                      </p>
                    )}
                  </div>
                )}

                {/* Commit / Hint Action Bar (before resolution) */}
                {activeTagger.evaluation === null ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      disabled={!canCommitTagger}
                      onClick={handleCommitTaggerPlan}
                      className="min-h-[30px] rounded-lg border border-emerald-400 bg-emerald-500/25 px-3 text-[11px] font-extrabold text-emerald-50 hover:bg-emerald-500/35 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {c.imbalanceCommitBtn}
                    </button>

                    {!isZeroHintGate && activeTagger.exercise.hintText && (
                      <button
                        type="button"
                        disabled={activeTagger.hintRevealed}
                        onClick={handleRevealTaggerHint}
                        className="min-h-[30px] rounded-lg border border-sky-400/60 bg-sky-500/15 px-2.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25 disabled:opacity-50"
                      >
                        {activeTagger.hintRevealed ? c.imbalanceHintUsedBadge : c.imbalanceHintBtn}
                      </button>
                    )}
                  </div>
                ) : (
                  /* Post-Commit Diagnostic Breakdown & Next Action */
                  <div
                    role="status"
                    data-imbalance-score={activeTagger.evaluation.pointsEarned}
                    data-tactical-blunder={
                      activeTagger.evaluation.tacticalBlunder ? 'true' : 'false'
                    }
                    className={`flex flex-col gap-1.5 rounded-xl border p-2 text-[10px] ${
                      activeTagger.evaluation.solved
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100'
                        : 'border-rose-400/60 bg-rose-500/15 text-rose-100'
                    }`}
                  >
                    {activeTagger.evaluation.timedOut ? (
                      <p className="font-bold text-amber-100">{c.imbalanceTimedOutBanner}</p>
                    ) : (
                      <p className="font-extrabold">
                        {c.imbalanceScoreSummaryBanner(
                          activeTagger.evaluation.pointsEarned,
                          activeTagger.evaluation.imbalancePoints,
                          activeTagger.evaluation.favoredSidePoints,
                          activeTagger.evaluation.planPoints,
                        )}
                      </p>
                    )}

                    {activeTagger.evaluation.tacticalBlunder && (
                      <p className="rounded bg-rose-950/70 px-1.5 py-1 font-bold text-rose-200">
                        {c.imbalanceTacticalBlunderBanner(
                          activeTagger.evaluation.tacticalPenalty,
                          refutationSan,
                        )}
                      </p>
                    )}

                    <p className="text-slate-200">
                      {c.imbalanceGroundTruthLine(
                        activeTagger.exercise.imbalanceConfig.primaryImbalances
                          .map(formatCategoryName)
                          .join(' + '),
                        c.imbalanceFavoredSides[
                          activeTagger.exercise.imbalanceConfig.favoredSide
                        ],
                      )}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={handleNextOrFinish}
                        className="min-h-[28px] rounded-lg border border-emerald-400 bg-emerald-500/25 px-3 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/35"
                      >
                        {isLastItem ? c.imbalanceFinishSetBtn : c.imbalanceNextItemBtn}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : isSandboxStep && activeSandbox && slot.sandboxExercise ? (
              /* Inline Hybrid SANDBOX_DRILL step inside Phase 4 hybrid modules */
              <div
                id={ANCHORS.learnArenaSandboxStatus}
                className="flex min-w-0 flex-col gap-2 rounded-xl border border-slate-700/80 bg-slate-800/80 p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-100">
                    {c.endgamePlayingSideBadge(activeSandbox.playerColor)}
                  </span>
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-slate-200">
                    Lv{activeSandbox.config.botLevel} ·{' '}
                    {BOT_LEVEL_ELO_LABELS[activeSandbox.config.botLevel]}
                  </span>
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-sky-200">
                    {c.sandboxMovesBadge(
                      activeSandbox.playerMoves,
                      activeSandbox.config.parMoves ?? null,
                      activeSandbox.config.maxMovesLimit ?? null,
                    )}
                  </span>
                </div>

                <p className="text-[11px] font-semibold text-slate-100">
                  {slot.sandboxExercise.prompt[lang]}
                </p>

                {activeSandbox.outcome.status === 'playing' ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isZeroHintGate && (
                      <button
                        type="button"
                        disabled={botThinking}
                        onClick={() => void handleSandboxHint()}
                        className="min-h-[28px] rounded-lg border border-sky-400/60 bg-sky-500/20 px-2.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30 disabled:opacity-50"
                      >
                        {t.hintBtn}
                      </button>
                    )}
                    {allowSandboxRewind && (
                      <button
                        type="button"
                        disabled={undoStack.length === 0 || botThinking}
                        onClick={handleSandboxRewind}
                        className="min-h-[28px] rounded-lg border border-slate-600 bg-slate-700 px-2.5 text-[10px] font-bold text-slate-100 hover:bg-slate-600 disabled:opacity-45"
                      >
                        {t.rewindBtn}
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    role="status"
                    className={`flex flex-col gap-1.5 rounded-lg border p-2 text-[10px] font-bold ${
                      activeSandbox.outcome.status === 'won'
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                        : 'border-rose-400/60 bg-rose-500/20 text-rose-100'
                    }`}
                  >
                    <p>
                      {activeSandbox.outcome.status === 'won'
                        ? c.endgameItemClearedBanner
                        : c.endgameItemMissedBanner}
                    </p>
                    <button
                      type="button"
                      onClick={handleNextOrFinish}
                      className="min-h-[28px] self-start rounded-lg border border-emerald-400 bg-emerald-500/25 px-3 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/35"
                    >
                      {isLastItem ? c.imbalanceFinishSetBtn : c.imbalanceNextItemBtn}
                    </button>
                  </div>
                )}
              </div>
            ) : isPuzzleStep && activePuzzleItem ? (
              /* Inline Hybrid PUZZLE_GUIDED step inside Phase 4 hybrid modules */
              <div
                id={ANCHORS.learnArenaPuzzleStatus}
                className="flex min-w-0 flex-col gap-2 rounded-xl border border-slate-700/80 bg-slate-800/80 p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-100">
                    {c.endgamePlayingSideBadge(activePuzzleItem.exercise.playerColor)}
                  </span>
                  <button
                    type="button"
                    aria-pressed={activePuzzleItem.flaggedForVault}
                    onClick={handlePuzzleVaultToggle}
                    className={`min-h-[24px] rounded border px-1.5 text-[10px] font-bold ${
                      activePuzzleItem.flaggedForVault
                        ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                        : 'border-slate-600 bg-slate-700 text-slate-200 hover:bg-slate-600'
                    }`}
                  >
                    {activePuzzleItem.flaggedForVault
                      ? c.puzzleFlaggedVaultBtn
                      : c.puzzleFlagVaultBtn}
                  </button>
                </div>

                <p className="text-[11px] font-semibold text-slate-100">
                  {activePuzzleItem.exercise.prompt[lang]}
                </p>

                {stepBanner && (
                  <p
                    role="status"
                    className="rounded-lg border border-sky-400/50 bg-sky-500/15 px-2 py-1 text-[10px] font-bold text-sky-100"
                  >
                    {c.puzzleStepBanner(stepBanner.playerSan, stepBanner.replySan)}
                  </p>
                )}

                {activePuzzleItem.hintRevealed && activePuzzleItem.exercise.hintText && (
                  <p
                    role="status"
                    className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-100"
                  >
                    {activePuzzleItem.exercise.hintText[lang]}
                  </p>
                )}

                {activePuzzleItem.status === 'active' ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isZeroHintGate && puzzleHintAvailable && (
                      <button
                        type="button"
                        onClick={handlePuzzleHint}
                        className="min-h-[28px] rounded-lg border border-sky-400/60 bg-sky-500/20 px-2.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30"
                      >
                        {c.puzzleHintRemainingBtn(1, 1)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handlePuzzleSkip}
                      className="min-h-[28px] rounded-lg border border-slate-600 bg-slate-700 px-2.5 text-[10px] font-bold text-slate-200 hover:bg-slate-600"
                    >
                      {c.puzzleSkipBtn}
                    </button>
                  </div>
                ) : (
                  <div
                    role="status"
                    className={`flex flex-col gap-1.5 rounded-lg border p-2 text-[10px] font-bold ${
                      activePuzzleItem.status === 'solved'
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                        : 'border-rose-400/60 bg-rose-500/20 text-rose-100'
                    }`}
                  >
                    <p>
                      {activePuzzleItem.status === 'solved'
                        ? c.endgameItemClearedBanner
                        : c.puzzleTimedOutBanner(expectedPuzzleUci)}
                    </p>
                    <button
                      type="button"
                      onClick={handleNextOrFinish}
                      className="min-h-[28px] self-start rounded-lg border border-emerald-400 bg-emerald-500/25 px-3 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/35"
                    >
                      {isLastItem ? c.imbalanceFinishSetBtn : c.imbalanceNextItemBtn}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </section>
        </div>
      </aside>
    </main>
  );
}
