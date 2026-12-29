import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import {
  prependFeedEvent,
  upsertFeedEventInPlace,
  type ArenaFeedEvent,
} from '../domain/arenaMessageFeed';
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
  type GamificationSummaryResponse,
  type ImbalanceExerciseSpec,
  type Lang,
  type ModuleSpec,
  type NewlyUnlockedBadge,
  type SandboxExerciseSpec,
  type ToastTone,
  type UserModuleProgress,
  type VisualAidsState,
} from '../shared/types';
import { usePortraitLayout } from '../hooks/usePortraitLayout';
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
import { EditorialArenaActionBar, EditorialArenaShell } from './EditorialArenaShell';
import { EditorialMessageDeck, type ArenaDeckCard } from './EditorialMessageDeck';
import { EditorialSegmentedToggle, EditorialTag } from './EditorialPrimitives';
import { FatigueBanner } from './FatigueBanner';
import type { SettingsTab } from './SettingsModal';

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
  gamificationSummary?: GamificationSummaryResponse | null;
  onChangeTab: (tab: LearnTab) => void;
  onToggleLang: () => void;
  onBackToRoadmap: (phase?: PhaseId) => void;
  onBackToBoard: () => void;
  onOpenModule?: (moduleId: string, tab?: LearnTab) => void;
  onOpenMistakeVault?: (moduleId?: string) => void;
  onOpenSettings?: (tab?: SettingsTab) => void;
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

type ImbalanceFeedPayload =
  | { kind: 'prompt' }
  | { kind: 'hint'; text: string; keySquares: readonly string[] }
  | { kind: 'step'; playerSan: string; replySan: string }
  | { kind: 'tagger_eval' }
  | { kind: 'item_outcome'; status: 'solved' | 'failed'; text: string }
  | { kind: 'result' };

function createInitialImbalancePromptEvent(): ArenaFeedEvent<ImbalanceFeedPayload> {
  return {
    id: 'prompt',
    kind: 'prompt',
    tone: 'default',
    seq: 1,
    payload: { kind: 'prompt' },
  };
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
  progress: _progress,
  exercises,
  mistakeVaultExerciseIds,
  visualAids,
  api,
  engine: injectedEngine,
  gamificationSummary = null,
  onChangeTab,
  onToggleLang,
  onBackToRoadmap,
  onBackToBoard: _onBackToBoard,
  onOpenModule,
  onOpenMistakeVault: _onOpenMistakeVault,
  onOpenSettings,
  onProgressUpdated,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: ImbalanceTaggerArenaProps) {
  void _progress;
  void _onBackToBoard;
  void _onOpenMistakeVault;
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
  const [feedEvents, setFeedEvents] = useState<ArenaFeedEvent<ImbalanceFeedPayload>[]>(() => [
    createInitialImbalancePromptEvent(),
  ]);

  const sessionStartedAtRef = useRef<number>(Date.now());
  const itemStartedAtRef = useRef<number>(Date.now());
  const activeSessionIdRef = useRef<string>(buildImbalanceSessionId(mod.moduleId, 1));
  const submittedSessionIdRef = useRef<string | null>(null);
  const recordedSandboxIdxRef = useRef<number | null>(null);
  const outcomeAddedIdxRef = useRef<number | null>(null);
  const feedSeqRef = useRef<number>(1);
  const resultAddedForRunRef = useRef<boolean>(false);
  const botTurnSeqRef = useRef<number>(0);

  const pushFeedEvent = useCallback((event: Omit<ArenaFeedEvent<ImbalanceFeedPayload>, 'seq'>) => {
    const nextSeq = feedSeqRef.current + 1;
    feedSeqRef.current = nextSeq;
    setFeedEvents((prev) => prependFeedEvent(prev, { ...event, seq: nextSeq }));
  }, []);

  const resetItemFeed = useCallback(() => {
    feedSeqRef.current = 1;
    outcomeAddedIdxRef.current = null;
    setFeedEvents([createInitialImbalancePromptEvent()]);
  }, []);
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
    outcomeAddedIdxRef.current = null;
    feedSeqRef.current = 1;
    resultAddedForRunRef.current = false;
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
    setFeedEvents([createInitialImbalancePromptEvent()]);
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
        }
      } catch (err: unknown) {
        if (err instanceof CurriculumGateLockedError) {
          setLockedPreview(true);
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
    if (outcomeAddedIdxRef.current !== currentIndex) {
      outcomeAddedIdxRef.current = currentIndex;
      pushFeedEvent({
        id: `sandbox-outcome-${currentIndex}-${feedSeqRef.current + 1}`,
        kind: 'item_outcome',
        tone: won ? 'success' : 'danger',
        payload: {
          kind: 'item_outcome',
          status: won ? 'solved' : 'failed',
          text: won
            ? tRef.current.curriculum.endgameItemClearedBanner
            : tRef.current.curriculum.endgameItemMissedBanner,
        },
      });
    }
  }, [activeSandbox, currentIndex, isSandboxStep, playSound, pushFeedEvent]);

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
          if (outcomeAddedIdxRef.current !== currentIndex) {
            outcomeAddedIdxRef.current = currentIndex;
            pushFeedEvent({
              id: `tagger-eval-${currentIndex}`,
              kind: 'tagger_eval',
              tone: 'warning',
              payload: { kind: 'tagger_eval' },
            });
          }
          playSound('blunder');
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
              if (outcomeAddedIdxRef.current !== currentIndex) {
                outcomeAddedIdxRef.current = currentIndex;
                const expectedUci =
                  timedItem.exercise.solutionTree.uciMoves[timedItem.plyIndex] ??
                  timedItem.exercise.solutionTree.uciMoves[0] ??
                  '';
                pushFeedEvent({
                  id: `puzzle-timeout-${currentIndex}`,
                  kind: 'item_outcome',
                  tone: 'danger',
                  payload: {
                    kind: 'item_outcome',
                    status: 'failed',
                    text: tRef.current.curriculum.puzzleTimedOutBanner(expectedUci),
                  },
                });
              }
            }
            return { ...prev, puzzleSession: updatedSession };
          });
          playSound('blunder');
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
    pushFeedEvent,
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

  // Auto-submit once per completed run (idempotent via sessionId) and prepend Result at 1/N
  useEffect(() => {
    if (!completed || records.length === 0) {
      return;
    }
    if (!resultAddedForRunRef.current) {
      resultAddedForRunRef.current = true;
      const nextSeq = feedSeqRef.current + 1;
      feedSeqRef.current = nextSeq;
      const passed = sessionResult ? sessionResult.passedGate : localSummary.passedGate;
      setFeedEvents((prev) =>
        upsertFeedEventInPlace(prev, {
          id: 'result',
          kind: 'result',
          tone: passed ? 'success' : 'warning',
          seq: nextSeq,
          payload: { kind: 'result' },
        }),
      );
    }
    const sessionId = activeSessionIdRef.current;
    if (submittedSessionIdRef.current === sessionId) {
      return;
    }
    submittedSessionIdRef.current = sessionId;
    void submitFinishedSession(finalizedAttempts);
  }, [
    completed,
    finalizedAttempts,
    localSummary.passedGate,
    records.length,
    sessionResult,
    submitFinishedSession,
  ]);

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
    pushFeedEvent({
      id: `hint-${feedSeqRef.current + 1}`,
      kind: 'hint',
      tone: 'info',
      payload: {
        kind: 'hint',
        text: activeTagger.exercise.hintText[lang],
        keySquares: activeTagger.exercise.imbalanceConfig.keySquares,
      },
    });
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

    outcomeAddedIdxRef.current = currentIndex;
    pushFeedEvent({
      id: `tagger-eval-${currentIndex}`,
      kind: 'tagger_eval',
      tone: evalRes.solved ? 'success' : 'danger',
      payload: { kind: 'tagger_eval' },
    });

    if (evalRes.solved) {
      playSound('win');
    } else {
      playSound('blunder');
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
          if (updatedItem) {
            const attempt = enrichNonTaggerAttempt(buildPuzzleAttemptPayload(updatedItem));
            setRecords((prev) =>
              prev.map((rec, idx) =>
                idx === currentIndex ? { ...rec, status: 'solved', attempt } : rec,
              ),
            );
          }
          outcomeAddedIdxRef.current = currentIndex;
          pushFeedEvent({
            id: `puzzle-solved-${currentIndex}-${feedSeqRef.current + 1}`,
            kind: 'item_outcome',
            tone: 'success',
            payload: {
              kind: 'item_outcome',
              status: 'solved',
              text: t.curriculum.endgameItemClearedBanner,
            },
          });
        } else if (outcome.kind === 'correct_step') {
          const pSan = outcome.playerMoveSan ?? '';
          const rSan = outcome.opponentReplySan ?? '';
          setStepBanner({
            playerSan: pSan,
            replySan: rSan,
          });
          playSound(outcome.isCapture ? 'capture' : 'move');
          pushFeedEvent({
            id: `step-${feedSeqRef.current + 1}`,
            kind: 'step',
            tone: 'info',
            payload: { kind: 'step', playerSan: pSan, replySan: rSan },
          });
        } else if (outcome.kind === 'wrong_retry') {
          setStepBanner(null);
          playSound('blunder');
        } else if (outcome.kind === 'wrong_failed') {
          setStepBanner(null);
          playSound('blunder');
          if (updatedItem) {
            const attempt = enrichNonTaggerAttempt(buildPuzzleAttemptPayload(updatedItem));
            setRecords((prev) =>
              prev.map((rec, idx) =>
                idx === currentIndex ? { ...rec, status: 'failed', attempt } : rec,
              ),
            );
          }
          const nextExpected =
            updatedItem?.exercise.solutionTree.uciMoves[updatedItem.plyIndex] ??
            updatedItem?.exercise.solutionTree.uciMoves[0] ??
            '';
          outcomeAddedIdxRef.current = currentIndex;
          pushFeedEvent({
            id: `puzzle-failed-${currentIndex}-${feedSeqRef.current + 1}`,
            kind: 'item_outcome',
            tone: 'danger',
            payload: {
              kind: 'item_outcome',
              status: 'failed',
              text: t.curriculum.puzzleTimedOutBanner(nextExpected),
            },
          });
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
    const updated = getActivePuzzleItem(res.state);
    const fallbackUci =
      updated?.exercise.solutionTree.uciMoves[updated.plyIndex] ??
      updated?.exercise.solutionTree.uciMoves[0] ??
      '';
    pushFeedEvent({
      id: `hint-${feedSeqRef.current + 1}`,
      kind: 'hint',
      tone: 'warning',
      payload: {
        kind: 'hint',
        text: updated?.exercise.hintText?.[lang] ?? t.editorial.msgDeckHintMove(fallbackUci),
        keySquares: [],
      },
    });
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
      const nextExpected =
        updatedItem.exercise.solutionTree.uciMoves[updatedItem.plyIndex] ??
        updatedItem.exercise.solutionTree.uciMoves[0] ??
        '';
      outcomeAddedIdxRef.current = currentIndex;
      pushFeedEvent({
        id: `puzzle-skip-${currentIndex}-${feedSeqRef.current + 1}`,
        kind: 'item_outcome',
        tone: 'danger',
        payload: {
          kind: 'item_outcome',
          status: 'failed',
          text: t.curriculum.puzzleTimedOutBanner(nextExpected),
        },
      });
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
  };

  const handleSandboxRewind = () => {
    if (!allowSandboxRewind || !isSandboxStep || undoStack.length === 0 || botThinking) {
      return;
    }
    const previous = undoStack[undoStack.length - 1];
    botTurnSeqRef.current += 1;
    setUndoStack((prev) => prev.slice(0, -1));
    setSlot((prev) => ({ ...prev, sandboxState: previous }));
    setSelectedSquare(null);
    setSandboxHintArrows([]);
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
    pushFeedEvent({
      id: `hint-${feedSeqRef.current + 1}`,
      kind: 'hint',
      tone: 'info',
      payload: {
        kind: 'hint',
        text: t.editorial.msgDeckHintMove(hintMove.san),
        keySquares: [],
      },
    });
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
    resetItemFeed();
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
    resultAddedForRunRef.current = false;
    resetItemFeed();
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

  const isPortrait = usePortraitLayout();
  const resolvedCount = records.filter((rec) => rec.status !== 'pending' && rec.status !== 'active').length;
  const progressPct =
    totalItems > 0
      ? Math.min(100, Math.round(((completed ? totalItems : resolvedCount) / totalItems) * 100))
      : 0;

  const progressBarNode = (
    <div
      className="editorial-drill-progress-track"
      role="progressbar"
      aria-label={c.imbalanceArenaAria}
      aria-valuemin={0}
      aria-valuemax={Math.max(1, totalItems)}
      aria-valuenow={completed ? totalItems : Math.min(currentIndex + 1, totalItems)}
    >
      <div className="editorial-drill-progress-fill" style={{ width: `${progressPct}%` }} />
    </div>
  );

  const boardNode = (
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
  );

  const statusBarNode = (
    <div className="editorial-play-status-bar">
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate font-bold text-[var(--ink)]">{activeKindLabel}</span>
        {isTaggerStep && activeTagger && (
          <span className="editorial-tabular truncate text-[var(--muted)]">
            {activeTagger.committedMove
              ? activeTagger.committedMove.san
              : `${Math.min(currentIndex + 1, totalItems)} / ${totalItems}`}
          </span>
        )}
        {isSandboxStep && activeSandbox && (
          <span className="editorial-tabular truncate text-[var(--muted)]">
            {c.sandboxMovesBadge(
              activeSandbox.playerMoves,
              activeSandbox.config.parMoves ?? null,
              activeSandbox.config.maxMovesLimit ?? null,
            )}
          </span>
        )}
        {isPuzzleStep && activePuzzleItem && (
          <span className="editorial-tabular truncate text-[var(--muted)]">
            {t.editorial.drillMovesCompact(activePuzzleItem.moveHistory.length)}
          </span>
        )}
      </div>
      <span className="editorial-tabular shrink-0 text-[var(--muted)]">
        {isTaggerStep && activeTagger
          ? c.turnToMoveLabel(activeTagger.exercise.playerColor)
          : isSandboxStep && activeSandbox
            ? c.endgamePlayingSideBadge(activeSandbox.playerColor)
            : activePuzzleItem
              ? c.turnToMoveLabel(activePuzzleItem.exercise.playerColor)
              : ''}
      </span>
    </div>
  );

  const actionBarNode = (() => {
    if (completed) {
      return (
        <EditorialArenaActionBar columns={3}>
          <button
            type="button"
            onClick={() => onChangeTab('lesson')}
            className="editorial-play-action-btn"
          >
            {t.editorial.lessonBackToLessonCta}
          </button>
          <button
            type="button"
            onClick={handleRestartSet}
            className="editorial-play-action-btn"
          >
            {c.puzzleRestartBtn}
          </button>
          {nextUnlockedModuleId && onOpenModule ? (
            <button
              type="button"
              onClick={() => onOpenModule(nextUnlockedModuleId, 'lesson')}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {c.sandboxNextModuleBtn}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onBackToRoadmap(phase.phaseId)}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {c.learnBackRoadmap}
            </button>
          )}
        </EditorialArenaActionBar>
      );
    }

    if (isTaggerStep && activeTagger) {
      if (activeTagger.evaluation === null) {
        const showHintBtn = !isZeroHintGate && Boolean(activeTagger.exercise.hintText);
        return (
          <EditorialArenaActionBar columns={3}>
            {showHintBtn ? (
              <button
                type="button"
                disabled={activeTagger.hintRevealed}
                onClick={handleRevealTaggerHint}
                className="editorial-play-action-btn"
              >
                {activeTagger.hintRevealed ? c.imbalanceHintUsedBadge : c.imbalanceHintBtn}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onChangeTab('lesson')}
                className="editorial-play-action-btn"
              >
                {t.editorial.lessonBackToLessonCta}
              </button>
            )}
            <button
              type="button"
              onClick={handleRestartSet}
              className="editorial-play-action-btn"
            >
              {c.puzzleRestartBtn}
            </button>
            <button
              type="button"
              disabled={!canCommitTagger}
              onClick={handleCommitTaggerPlan}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {c.imbalanceCommitBtn}
            </button>
          </EditorialArenaActionBar>
        );
      }

      return (
        <EditorialArenaActionBar columns={3}>
          <button
            type="button"
            onClick={() => onChangeTab('lesson')}
            className="editorial-play-action-btn"
          >
            {t.editorial.lessonBackToLessonCta}
          </button>
          <button
            type="button"
            onClick={handleRestartSet}
            className="editorial-play-action-btn"
          >
            {c.puzzleRestartBtn}
          </button>
          <button
            type="button"
            onClick={handleNextOrFinish}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {isLastItem ? c.imbalanceFinishSetBtn : c.imbalanceNextItemBtn}
          </button>
        </EditorialArenaActionBar>
      );
    }

    if (isSandboxStep && activeSandbox) {
      if (activeSandbox.outcome.status !== 'playing') {
        return (
          <EditorialArenaActionBar columns={2}>
            <button
              type="button"
              onClick={() => onChangeTab('lesson')}
              className="editorial-play-action-btn"
            >
              {t.editorial.lessonBackToLessonCta}
            </button>
            <button
              type="button"
              onClick={handleNextOrFinish}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {isLastItem ? c.imbalanceFinishSetBtn : c.imbalanceNextItemBtn}
            </button>
          </EditorialArenaActionBar>
        );
      }

      const sandboxBtnCount =
        1 + (!isZeroHintGate ? 1 : 0) + (allowSandboxRewind ? 1 : 0) + (isZeroHintGate && !allowSandboxRewind ? 1 : 0);
      return (
        <EditorialArenaActionBar columns={Math.max(2, sandboxBtnCount)}>
          {!isZeroHintGate && (
            <button
              type="button"
              disabled={botThinking}
              onClick={() => void handleSandboxHint()}
              className="editorial-play-action-btn"
            >
              {t.hintBtn}
            </button>
          )}
          {allowSandboxRewind && (
            <button
              type="button"
              disabled={undoStack.length === 0 || botThinking}
              onClick={handleSandboxRewind}
              className="editorial-play-action-btn"
            >
              {t.rewindBtn}
            </button>
          )}
          {isZeroHintGate && !allowSandboxRewind && (
            <button
              type="button"
              onClick={() => onChangeTab('lesson')}
              className="editorial-play-action-btn"
            >
              {t.editorial.lessonBackToLessonCta}
            </button>
          )}
          <button
            type="button"
            onClick={handleRestartSet}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {c.puzzleRestartBtn}
          </button>
        </EditorialArenaActionBar>
      );
    }

    if (isPuzzleStep && activePuzzleItem) {
      if (activePuzzleItem.status !== 'active') {
        return (
          <EditorialArenaActionBar columns={2}>
            <button
              type="button"
              onClick={() => onChangeTab('lesson')}
              className="editorial-play-action-btn"
            >
              {t.editorial.lessonBackToLessonCta}
            </button>
            <button
              type="button"
              onClick={handleNextOrFinish}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {isLastItem ? c.imbalanceFinishSetBtn : c.imbalanceNextItemBtn}
            </button>
          </EditorialArenaActionBar>
        );
      }

      return (
        <EditorialArenaActionBar columns={3}>
          {!isZeroHintGate && puzzleHintAvailable ? (
            <button
              type="button"
              onClick={handlePuzzleHint}
              className="editorial-play-action-btn"
            >
              {c.puzzleHintRemainingBtn(1, 1)}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onChangeTab('lesson')}
              className="editorial-play-action-btn"
            >
              {t.editorial.lessonBackToLessonCta}
            </button>
          )}
          <button
            type="button"
            onClick={handlePuzzleSkip}
            className="editorial-play-action-btn"
          >
            {c.puzzleSkipBtn}
          </button>
          <button
            type="button"
            onClick={handleRestartSet}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {c.puzzleRestartBtn}
          </button>
        </EditorialArenaActionBar>
      );
    }

    return (
      <EditorialArenaActionBar columns={2}>
        <button
          type="button"
          onClick={() => onChangeTab('lesson')}
          className="editorial-play-action-btn"
        >
          {t.editorial.lessonBackToLessonCta}
        </button>
        <button
          type="button"
          onClick={handleRestartSet}
          className="editorial-play-action-btn arena-btn--primary"
        >
          {c.puzzleRestartBtn}
        </button>
      </EditorialArenaActionBar>
    );
  })();

  void stepBanner;
  void expectedPuzzleUci;

  const deckCards: ArenaDeckCard[] = feedEvents.map((event) => {
    const payload = event.payload;
    if (payload.kind === 'result') {
      return {
        id: event.id,
        tone: displayedPassedGate ? 'success' : 'warning',
        content: (
          <section
            id={ANCHORS.learnArenaResult}
            role="status"
            aria-label={
              displayedPassedGate ? c.imbalanceResultTitlePassed : c.imbalanceResultTitleRetry
            }
            className={`editorial-drill-result${
              displayedPassedGate
                ? ' editorial-drill-result--success'
                : ' editorial-drill-result--warning'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h2 className="editorial-display m-0 text-[18px]">
                {displayedPassedGate
                  ? c.imbalanceResultTitlePassed
                  : c.imbalanceResultTitleRetry}
              </h2>
              <EditorialTag tone={displayedPassedGate ? 'success' : 'warning'}>
                {displayedPassedGate ? c.puzzleGatePassedBadge : c.puzzleGateResetBadge}
              </EditorialTag>
            </div>

            {isBossModule && displayedPassedGate && (
              <p className="editorial-drill-banner editorial-drill-banner--success m-0 font-bold">
                {c.imbalanceBossMasteredBanner}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <EditorialTag tone="accent" className="editorial-tabular">
                {c.sandboxScoreSummary(displayedScore, displayedStars)}
              </EditorialTag>
              <EditorialTag tone="muted" ariaLabel={c.starsAria(displayedStars)}>
                {'★'.repeat(displayedStars)}
                {'☆'.repeat(Math.max(0, 3 - displayedStars))}
              </EditorialTag>
              <EditorialTag tone="default" className="editorial-tabular">
                {c.imbalanceSummaryLine(
                  localSummary.solvedCount,
                  localSummary.totalCount,
                  displayedAccuracy,
                  localSummary.blunderCount,
                )}
              </EditorialTag>
            </div>

            {submitting && (
              <p className="m-0 text-[10px] font-semibold text-[var(--muted)]">
                {c.sandboxSavingResult}
              </p>
            )}

            {lockedPreview && (
              <p className="m-0 text-[10px] font-semibold text-[var(--panel-warning-text)]">
                {t.toasts.puzzleSessionLockedPreview}
              </p>
            )}

            {submitError && (
              <div className="flex flex-wrap items-center gap-2">
                <p className="m-0 text-[10px] font-semibold text-[var(--panel-danger-text)]">
                  {t.toasts.puzzleSessionError}
                </p>
                <button
                  type="button"
                  onClick={() => void submitFinishedSession(finalizedAttempts)}
                  className="arena-btn--danger px-2 py-0.5 text-[10px] font-bold uppercase"
                >
                  {c.roadmapRetryBtn}
                </button>
              </div>
            )}
          </section>
        ),
      };
    }

    if (payload.kind === 'hint') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <div
            role="status"
            className="editorial-drill-banner editorial-drill-banner--info"
          >
            <p className="m-0 font-semibold">{payload.text}</p>
            {payload.keySquares.length > 0 && (
              <p className="m-0 font-mono text-[9.5px]">
                {c.imbalanceKeySquaresLabel(payload.keySquares.join(', '))}
              </p>
            )}
          </div>
        ),
      };
    }

    if (payload.kind === 'step') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <p
            role="status"
            className="editorial-drill-banner editorial-drill-banner--info m-0 font-bold"
          >
            {c.puzzleStepBanner(payload.playerSan, payload.replySan)}
          </p>
        ),
      };
    }

    if (payload.kind === 'tagger_eval' && activeTagger && activeTagger.evaluation !== null) {
      return {
        id: event.id,
        tone: activeTagger.evaluation.solved ? 'success' : 'danger',
        content: (
          <div
            role="status"
            data-imbalance-score={activeTagger.evaluation.pointsEarned}
            data-tactical-blunder={
              activeTagger.evaluation.tacticalBlunder ? 'true' : 'false'
            }
            className={`editorial-drill-result${
              activeTagger.evaluation.solved
                ? ' editorial-drill-result--success'
                : ' editorial-drill-result--danger'
            }`}
          >
            {activeTagger.evaluation.timedOut ? (
              <p className="m-0 text-[10.5px] font-bold text-[var(--panel-warning-text)]">
                {c.imbalanceTimedOutBanner}
              </p>
            ) : (
              <p className="editorial-tabular m-0 text-[10.5px] font-extrabold">
                {c.imbalanceScoreSummaryBanner(
                  activeTagger.evaluation.pointsEarned,
                  activeTagger.evaluation.imbalancePoints,
                  activeTagger.evaluation.favoredSidePoints,
                  activeTagger.evaluation.planPoints,
                )}
              </p>
            )}

            {activeTagger.evaluation.tacticalBlunder && (
              <p className="editorial-drill-banner editorial-drill-banner--danger m-0 font-bold">
                {c.imbalanceTacticalBlunderBanner(
                  activeTagger.evaluation.tacticalPenalty,
                  refutationSan,
                )}
              </p>
            )}

            <p className="m-0 text-[10px] text-[var(--muted)]">
              {c.imbalanceGroundTruthLine(
                activeTagger.exercise.imbalanceConfig.primaryImbalances
                  .map(formatCategoryName)
                  .join(' + '),
                c.imbalanceFavoredSides[activeTagger.exercise.imbalanceConfig.favoredSide],
              )}
            </p>
          </div>
        ),
      };
    }

    if (payload.kind === 'item_outcome') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <div
            role="status"
            className={`editorial-drill-banner font-bold ${
              payload.status === 'solved'
                ? 'editorial-drill-banner--success'
                : 'editorial-drill-banner--danger'
            }`}
          >
            <p className="m-0">{payload.text}</p>
          </div>
        ),
      };
    }

    return {
      id: event.id,
      tone: event.tone,
      content: (
        <div className="flex min-w-0 flex-col gap-2">
          {totalItems > 1 && (
            <div
              aria-label={c.imbalanceProgressBadge(
                Math.min(currentIndex + 1, totalItems),
                totalItems,
              )}
              className="editorial-drill-pills"
            >
              {records.map((rec, idx) => {
                let pillClass = 'editorial-drill-pill';
                if (rec.status === 'solved') {
                  pillClass += ' editorial-drill-pill--solved';
                } else if (rec.status === 'failed' || rec.status === 'timed_out') {
                  pillClass += ' editorial-drill-pill--failed';
                } else if (idx === currentIndex) {
                  pillClass += ' editorial-drill-pill--active';
                }
                return (
                  <span
                    key={rec.exerciseId}
                    data-item-status={rec.status}
                    className={pillClass}
                  >
                    {idx + 1}
                  </span>
                );
              })}
            </div>
          )}

          {!completed && isZeroHintGate && (
            <div
              role="status"
              data-zero-hint-gate="true"
              className="editorial-drill-banner editorial-drill-banner--warning font-semibold"
            >
              {isBossModule ? c.imbalanceBossBanner : c.imbalanceZeroHintBanner}
            </div>
          )}

          {isTaggerStep && activeTagger ? (
            <div className="flex min-w-0 flex-col gap-2">
              <div className="editorial-drill-card">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <EditorialTag tone="info">
                    {c.endgamePlayingSideBadge(activeTagger.exercise.playerColor)}
                  </EditorialTag>
                  <div className="flex flex-wrap items-center gap-1">
                    {vaultPrioritySet.has(activeTagger.exercise.exerciseId) && (
                      <EditorialTag tone="warning">{c.puzzleVaultPriorityBadge}</EditorialTag>
                    )}
                    <button
                      type="button"
                      aria-pressed={activeTagger.flaggedForVault}
                      onClick={handleToggleTaggerVault}
                      className={`editorial-inline-btn${
                        activeTagger.flaggedForVault ? ' editorial-inline-btn--active' : ''
                      }`}
                    >
                      {activeTagger.flaggedForVault
                        ? c.puzzleFlaggedVaultBtn
                        : c.puzzleFlagVaultBtn}
                    </button>
                  </div>
                </div>
                <p className="m-0 text-[11px] font-semibold leading-snug text-[var(--ink)]">
                  {activeTagger.exercise.prompt[lang]}
                </p>
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <p className="m-0 text-[10px] font-bold uppercase tracking-[0.05em] text-[var(--muted)]">
                  {c.imbalanceStep1Label(
                    activeTagger.selectedImbalances.length,
                    MAX_SELECTED_IMBALANCES,
                  )}
                </p>
                <div
                  role="group"
                  aria-label={c.imbalanceStep1Aria}
                  className="editorial-imbalance-chips"
                >
                  {CANONICAL_SEVEN_IMBALANCES.map((category) => {
                    const isSelected = activeTagger.selectedImbalances.includes(category);
                    const evalRes = activeTagger.evaluation;
                    const isMatched = evalRes?.matchedImbalances.includes(category) ?? false;
                    const isWrong = evalRes?.wrongImbalances.includes(category) ?? false;
                    const isMissed = evalRes?.missedImbalances.includes(category) ?? false;

                    let chipClass = 'editorial-imbalance-chip';
                    if (evalRes) {
                      if (isMatched) {
                        chipClass += ' editorial-imbalance-chip--success';
                      } else if (isWrong) {
                        chipClass += ' editorial-imbalance-chip--danger';
                      } else if (isMissed) {
                        chipClass += ' editorial-imbalance-chip--warning';
                      } else {
                        chipClass += ' editorial-imbalance-chip--dim';
                      }
                    } else if (isSelected) {
                      chipClass += ' editorial-imbalance-chip--active';
                    }

                    return (
                      <button
                        key={category}
                        type="button"
                        aria-pressed={isSelected}
                        data-imbalance={category}
                        disabled={evalRes !== null}
                        onClick={() => handleToggleImbalanceChip(category)}
                        className={chipClass}
                      >
                        {c.imbalanceCategories[category]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <p className="m-0 text-[10px] font-bold uppercase tracking-[0.05em] text-[var(--muted)]">
                  {c.imbalanceStep2Label}
                </p>
                <div
                  role="group"
                  aria-label={c.imbalanceStep2Aria}
                  className="editorial-imbalance-side-grid"
                >
                  {FAVORED_SIDES.map((side) => {
                    const isSelected = activeTagger.selectedFavoredSide === side;
                    const evalRes = activeTagger.evaluation;
                    const isTruth =
                      evalRes !== null &&
                      activeTagger.exercise.imbalanceConfig.favoredSide === side;
                    const isWrongChoice = evalRes !== null && isSelected && !isTruth;

                    let sideClass = 'editorial-imbalance-side-btn';
                    if (evalRes) {
                      if (isTruth) {
                        sideClass += ' editorial-imbalance-side-btn--success';
                      } else if (isWrongChoice) {
                        sideClass += ' editorial-imbalance-side-btn--danger';
                      } else {
                        sideClass += ' editorial-imbalance-side-btn--dim';
                      }
                    } else if (isSelected) {
                      sideClass += ' editorial-imbalance-side-btn--active';
                    }

                    return (
                      <button
                        key={side}
                        type="button"
                        aria-pressed={isSelected}
                        data-favored-side={side}
                        disabled={evalRes !== null}
                        onClick={() => handleSelectFavoredSide(side)}
                        className={sideClass}
                      >
                        {c.imbalanceFavoredSides[side]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="m-0 text-[10px] font-bold uppercase tracking-[0.05em] text-[var(--muted)]">
                    {c.imbalanceStep3Label}
                  </p>
                  {activeTagger.committedMove && (
                    <div className="flex items-center gap-1">
                      <EditorialTag tone="accent" className="editorial-tabular">
                        {c.imbalanceBoardMoveChip(activeTagger.committedMove.san)}
                      </EditorialTag>
                      {activeTagger.evaluation === null && (
                        <button
                          type="button"
                          onClick={handleClearBoardMove}
                          className="editorial-inline-btn"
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

                    let optClass = 'editorial-imbalance-plan-btn';
                    if (evalRes) {
                      if (opt.isCorrect) {
                        optClass += ' editorial-imbalance-plan-btn--success';
                      } else if (isSelected) {
                        optClass += ' editorial-imbalance-plan-btn--danger';
                      } else {
                        optClass += ' editorial-imbalance-plan-btn--dim';
                      }
                    } else if (isSelected) {
                      optClass += ' editorial-imbalance-plan-btn--active';
                    }

                    return (
                      <button
                        key={opt.optionId}
                        type="button"
                        aria-pressed={isSelected}
                        data-plan-option={opt.optionId}
                        disabled={evalRes !== null}
                        onClick={() => handleSelectPlanOption(opt.optionId)}
                        className={optClass}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="editorial-imbalance-plan-key">{opt.optionId}</span>
                          {moveSan && (
                            <span className="border border-current/40 px-1 py-0 font-mono text-[9px] font-bold">
                              {moveSan}
                            </span>
                          )}
                          <span className="min-w-0 flex-1 font-semibold">{opt.label[lang]}</span>
                        </div>
                        {evalRes !== null && (opt.isCorrect || isSelected) && (
                          <span className="pl-5 text-[10px] opacity-90">
                            {opt.explanation[lang]}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : isSandboxStep && activeSandbox && slot.sandboxExercise ? (
            <div id={ANCHORS.learnArenaSandboxStatus} className="editorial-drill-card">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <EditorialTag tone="success">
                  {c.endgamePlayingSideBadge(activeSandbox.playerColor)}
                </EditorialTag>
                <EditorialTag tone="muted" className="editorial-tabular">
                  Lv{activeSandbox.config.botLevel} ·{' '}
                  {BOT_LEVEL_ELO_LABELS[activeSandbox.config.botLevel]}
                </EditorialTag>
              </div>

              <p className="m-0 text-[11px] font-semibold text-[var(--ink)]">
                {slot.sandboxExercise.prompt[lang]}
              </p>
            </div>
          ) : isPuzzleStep && activePuzzleItem ? (
            <div id={ANCHORS.learnArenaPuzzleStatus} className="editorial-drill-card">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <EditorialTag tone="info">
                  {c.endgamePlayingSideBadge(activePuzzleItem.exercise.playerColor)}
                </EditorialTag>
                <button
                  type="button"
                  aria-pressed={activePuzzleItem.flaggedForVault}
                  onClick={handlePuzzleVaultToggle}
                  className={`editorial-inline-btn${
                    activePuzzleItem.flaggedForVault ? ' editorial-inline-btn--active' : ''
                  }`}
                >
                  {activePuzzleItem.flaggedForVault
                    ? c.puzzleFlaggedVaultBtn
                    : c.puzzleFlagVaultBtn}
                </button>
              </div>

              <p className="m-0 text-[11px] font-semibold text-[var(--ink)]">
                {activePuzzleItem.exercise.prompt[lang]}
              </p>
            </div>
          ) : null}
        </div>
      ),
    };
  });

  const deckNode = (
    <div
      id={ANCHORS.learnArenaPractice}
      role="tabpanel"
      aria-label={c.learnTabPractice}
      data-module-id={mod.moduleId}
      data-module-code={mod.code}
      className={`editorial-msg-deck-host${isPortrait ? '' : ' editorial-msg-deck-host--desktop'}`}
    >
      <section
        id={ANCHORS.learnArenaImbalance}
        aria-label={c.imbalanceArenaAria}
        className={`editorial-msg-deck-host${isPortrait ? '' : ' editorial-msg-deck-host--desktop'}`}
      >
        <EditorialMessageDeck
          items={deckCards}
          mode={isPortrait ? 'portrait-deck' : 'desktop-feed'}
          ariaLabel={t.editorial.msgDeckAria}
          prevAriaLabel={t.editorial.msgDeckPrevAria}
          nextAriaLabel={t.editorial.msgDeckNextAria}
          scrubberAriaLabel={t.editorial.msgDeckScrubberAria}
          counterAriaLabel={t.editorial.msgDeckCounterAria}
          topSlot={
            <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
          }
        />
      </section>
    </div>
  );

  return (
    <EditorialArenaShell
      id={ANCHORS.learnArena}
      ariaLabel={c.imbalanceArenaAria}
      isPortrait={isPortrait}
      topBar={
        <AppTopBar
          variant="editorial-game"
          t={t}
          lang={lang}
          gamificationSummary={gamificationSummary}
          onToggleLang={onToggleLang}
          onOpenSettings={onOpenSettings}
          onBack={() => onBackToRoadmap(phase.phaseId)}
          backAriaLabel={c.learnBackRoadmap}
          showMenuButton={true}
          leftSlot={
            <div className="flex min-w-0 flex-col justify-center">
              <h1 className="editorial-header-title m-0">{mod.title[lang]}</h1>
              <span className="editorial-header-subtitle">
                {isBossModule
                  ? c.imbalanceBossBadge(Math.min(currentIndex + 1, totalItems), totalItems)
                  : t.editorial.imbalanceHeaderSubtitle(
                      phase.order,
                      c.imbalanceProgressBadge(Math.min(currentIndex + 1, totalItems), totalItems),
                    )}
              </span>
            </div>
          }
          rightSlot={
            <div id={ANCHORS.learnArenaTimer} className="editorial-topbar-badge-group">
              {moduleTimeLimitSec !== null && (
                <span
                  className={`editorial-topbar-badge editorial-tabular${
                    moduleTimeLimitSec - moduleElapsedSec <= 60
                      ? ' editorial-topbar-badge--danger'
                      : ''
                  }`}
                >
                  {c.puzzleModuleTimerLabel(moduleClockText)}
                </span>
              )}
              {!completed && itemTimeLimitSec !== null && (
                <span
                  data-item-clock-remaining={Math.max(0, itemTimeLimitSec - itemElapsedSec)}
                  className={`editorial-topbar-badge editorial-tabular${
                    itemTimeLimitSec - itemElapsedSec <= 10
                      ? ' editorial-topbar-badge--danger'
                      : ''
                  }`}
                >
                  {c.puzzleItemTimerLabel(itemClockText)}
                </span>
              )}
            </div>
          }
        />
      }
      portraitTopSlot={
        <>
          {progressBarNode}
          {deckNode}
        </>
      }
      board={boardNode}
      statusBar={statusBarNode}
      portraitActionBar={actionBarNode}
      desktopSidePanel={
        <aside className="editorial-arena-side-panel">
          <EditorialSegmentedToggle
            fullWidth={true}
            roleMode="tablist"
            ariaLabel={c.learnTabsAria}
            value="practice"
            onChange={(nextTab) => onChangeTab(nextTab)}
            options={[
              {
                value: 'lesson',
                label: c.learnTabLesson,
                controlsId: ANCHORS.learnArenaLesson,
              },
              {
                value: 'practice',
                label: c.learnTabPractice,
                controlsId: ANCHORS.learnArenaPractice,
              },
            ]}
          />
          {progressBarNode}
          <div className="editorial-drill-side-body">{deckNode}</div>
          {actionBarNode}
        </aside>
      }
    />
  );
}
