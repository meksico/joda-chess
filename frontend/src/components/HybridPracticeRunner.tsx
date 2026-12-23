import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import { FILES, RANKS } from '../domain/boardGeometry';
import {
  BOT_LEVEL_ELO_LABELS,
  selectCalibratedEngineMove,
} from '../domain/calibrator';
import type { ArrowHint, SquareCoord } from '../domain/chessTypes';
import {
  applyEndgameRandomizationToExercise,
  DEFAULT_DRAW_EVAL_BAND_CP,
  DEFAULT_DRAW_SURVIVE_MOVES,
  estimateEndgameMaterialEvalCp,
  extractPlayerEvalCp,
  formatEvalPawns,
  isBossMixedModule,
  isStrictStreakTrialModule,
  summarizeHybridSession,
  type RandomizedEndgameSetup,
} from '../domain/endgameJudge';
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
  formatThemeTag,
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
import type { LearnTab, PhaseId, WoodpeckerCycleNumber } from '../shared/routes';
import {
  WOODPECKER_CLOCK_ECONOMY_MODULE_ID,
  WOODPECKER_CONVERSION_SPARRING_MODULE_ID,
} from '../domain/woodpeckerRunner';
import {
  isPuzzleExercise,
  isSandboxExercise,
  type CurriculumExerciseAttempt,
  type CurriculumExerciseItem,
  type CurriculumPhaseSpec,
  type CurriculumSessionCreateRequest,
  type CurriculumSessionResponse,
  type Lang,
  type ModuleSpec,
  type NewlyUnlockedBadge,
  type SandboxExerciseSpec,
  type ToastTone,
  type UserModuleProgress,
  type VisualAidsState,
} from '../shared/types';
import { ChessBoard } from './ChessBoard';

export interface HybridPracticeRunnerProps {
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
  randomizationSeed?: string | number;
  onChangeTab: (tab: LearnTab) => void;
  onToggleLang: () => void;
  onBackToRoadmap: (phase?: PhaseId) => void;
  onBackToBoard: () => void;
  onOpenModule?: (moduleId: string, tab?: LearnTab) => void;
  onOpenMistakeVault?: (moduleId?: string) => void;
  onOpenWoodpeckerDashboard?: (cycle?: WoodpeckerCycleNumber) => void;
  onOpenSettings?: () => void;
  onProgressUpdated: (nextProgress: UserModuleProgress) => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

type HybridItemStatus = 'pending' | 'active' | 'solved' | 'failed' | 'timed_out';

interface HybridItemRecord {
  exerciseId: string;
  kind: 'puzzle' | 'sparring';
  isHoldDraw: boolean;
  status: HybridItemStatus;
  attempt: CurriculumExerciseAttempt | null;
}

interface ActiveSlotState {
  puzzleSession: PuzzleSessionState | null;
  sandboxState: MiniGameState | null;
  sandboxExercise: SandboxExerciseSpec | null;
  sandboxSetup: RandomizedEndgameSetup | null;
}

const FALLBACK_FEN = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildHybridSessionId(moduleId: string, runNumber: number): string {
  const nonce = Math.random().toString(36).slice(2, 8);
  return `hsess-${moduleId.replace(/[^a-zA-Z0-9_-]/g, '')}-${runNumber}-${nonce}`;
}

function buildInitialRecords(exercises: readonly CurriculumExerciseItem[]): HybridItemRecord[] {
  return exercises.map((ex, idx) => ({
    exerciseId: ex.exerciseId,
    kind: isSandboxExercise(ex) ? 'sparring' : 'puzzle',
    isHoldDraw: isSandboxExercise(ex) && ex.sandboxConfig.winCondition === 'hold_draw',
    status: idx === 0 ? 'active' : 'pending',
    attempt: null,
  }));
}

function buildSlotState(
  mod: ModuleSpec,
  exercise: CurriculumExerciseItem | undefined,
  runNumber: number,
  index: number,
  seedPrefix?: string | number,
): ActiveSlotState {
  if (!exercise) {
    return {
      puzzleSession: null,
      sandboxState: null,
      sandboxExercise: null,
      sandboxSetup: null,
    };
  }
  if (isSandboxExercise(exercise)) {
    const seed =
      seedPrefix !== undefined
        ? `${String(seedPrefix)}:run-${runNumber}:idx-${index}`
        : `${exercise.exerciseId}:run-${runNumber}:idx-${index}`;
    const prepared = applyEndgameRandomizationToExercise(exercise, seed);
    return {
      puzzleSession: null,
      sandboxState: createMiniGameState(prepared.exercise),
      sandboxExercise: prepared.exercise,
      sandboxSetup: prepared.setup,
    };
  }
  if (isPuzzleExercise(exercise)) {
    return {
      puzzleSession: createPuzzleSession(mod, [exercise]),
      sandboxState: null,
      sandboxExercise: null,
      sandboxSetup: null,
    };
  }
  return {
    puzzleSession: null,
    sandboxState: null,
    sandboxExercise: null,
    sandboxSetup: null,
  };
}

export function HybridPracticeRunner({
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
  randomizationSeed,
  onChangeTab,
  onToggleLang,
  onBackToRoadmap,
  onBackToBoard,
  onOpenModule,
  onOpenMistakeVault,
  onOpenWoodpeckerDashboard,
  onOpenSettings,
  onProgressUpdated,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: HybridPracticeRunnerProps) {
  const [runCounter, setRunCounter] = useState<number>(1);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [records, setRecords] = useState<HybridItemRecord[]>(() => buildInitialRecords(exercises));
  const [slot, setSlot] = useState<ActiveSlotState>(() =>
    buildSlotState(mod, exercises[0], 1, 0, randomizationSeed),
  );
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
  const [streakBrokenAt, setStreakBrokenAt] = useState<number | null>(null);

  const isStrictStreakTrial = useMemo(() => isStrictStreakTrialModule(mod), [mod]);
  const requiredStreak =
    mod.exitGate.ruleType === 'consecutive_clears'
      ? (mod.exitGate.consecutiveClears ?? null)
      : null;
  const isBossMixed = useMemo(() => isBossMixedModule(mod, exercises), [mod, exercises]);
  const isZeroHintGate =
    !mod.hintsEnabled ||
    mod.exitGate.maxHintsAllowed === 0 ||
    isStrictStreakTrial ||
    mod.isDiagnosticMix;
  const allowSandboxRewind = !isStrictStreakTrial && !mod.isDiagnosticMix;

  const sessionStartedAtRef = useRef<number>(Date.now());
  const itemStartedAtRef = useRef<number>(Date.now());
  const activeSessionIdRef = useRef<string>(buildHybridSessionId(mod.moduleId, 1));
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
  const recordsRef = useRef(records);
  recordsRef.current = records;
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

  // Re-initialize only when moduleId or exercise list actually changes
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
    activeSessionIdRef.current = buildHybridSessionId(mod.moduleId, 1);
    submittedSessionIdRef.current = null;
    recordedSandboxIdxRef.current = null;
    setRunCounter(1);
    setCurrentIndex(0);
    setRecords(buildInitialRecords(exercisesRef.current));
    setSlot(buildSlotState(modRef.current, exercisesRef.current[0], 1, 0, randomizationSeed));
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
    setStreakBrokenAt(null);
  }, [mod.moduleId, exerciseSignature, randomizationSeed]);

  const activeExercise = exercises[currentIndex] ?? null;
  const activePuzzleItem = slot.puzzleSession ? getActivePuzzleItem(slot.puzzleSession) : null;
  const activeSandbox = slot.sandboxState;
  const isPuzzleStep = activePuzzleItem !== null;
  const isSandboxStep = activeSandbox !== null && slot.sandboxExercise !== null;

  const isCurrentResolved = completed
    ? true
    : isPuzzleStep
      ? activePuzzleItem.status !== 'active'
      : isSandboxStep
        ? activeSandbox.outcome.status !== 'playing'
        : false;

  const moduleTimeLimitSec = mod.exitGate.timeLimitSec ?? null;
  const sandboxItemLimitSec =
    isSandboxStep &&
    slot.sandboxExercise &&
    'timeLimitSec' in slot.sandboxExercise &&
    slot.sandboxExercise.timeLimitSec
      ? slot.sandboxExercise.timeLimitSec
      : null;
  const itemTimeLimitSec =
    isPuzzleStep && activePuzzleItem.exercise.timeLimitSec
      ? activePuzzleItem.exercise.timeLimitSec
      : sandboxItemLimitSec;

  const isClockEconomyModule = mod.moduleId === WOODPECKER_CLOCK_ECONOMY_MODULE_ID;
  const isConversionSparringModule = mod.moduleId === WOODPECKER_CONVERSION_SPARRING_MODULE_ID;
  const bankedClockSec = useMemo(() => {
    if (!isClockEconomyModule) {
      return 0;
    }
    return records.reduce((acc, rec, idx) => {
      if (rec.status !== 'solved' || !rec.attempt) {
        return acc;
      }
      const ex = exercises[idx];
      const segLimit =
        ex && 'timeLimitSec' in ex && ex.timeLimitSec ? ex.timeLimitSec : 180;
      const usedSec = Math.round(rec.attempt.solveTimeMs / 1000);
      return acc + Math.max(0, segLimit - usedSec);
    }, 0);
  }, [exercises, isClockEconomyModule, records]);

  const vaultPrioritySet = useMemo(
    () => new Set(mistakeVaultExerciseIds),
    [mistakeVaultExerciseIds],
  );

  const submitFinishedSession = useCallback(
    async (
      attemptsToSend: readonly CurriculumExerciseAttempt[],
      options?: { silentNonBadgeToast?: boolean },
    ) => {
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
          if (!options?.silentNonBadgeToast) {
            if (res.unlockedPhaseIds.includes('phase_4')) {
              onNotifyRef.current(
                tRef.current.toasts.endgamePhase4Unlocked(res.score100, res.stars),
                'success',
              );
            } else {
              onNotifyRef.current(
                tRef.current.curriculum.endgameHybridSessionSavedToast(
                  res.score100,
                  res.stars,
                  res.passedGate,
                ),
                res.passedGate ? 'success' : 'warning',
              );
            }
          }
        }
      } catch (err: unknown) {
        if (err instanceof CurriculumGateLockedError) {
          setLockedPreview(true);
          if (!options?.silentNonBadgeToast) {
            onNotifyRef.current(tRef.current.toasts.puzzleSessionLockedPreview, 'warning');
          }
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

  // Record finished sandbox drill attempt once per index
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
    const attempt: CurriculumExerciseAttempt = {
      exerciseId: activeSandbox.exerciseId,
      solved: won,
      mistakesCount: activeSandbox.mistakesCount,
      hintsUsed: activeSandbox.hintsUsed,
      solveTimeMs,
      timedOut,
      blundered: activeSandbox.blundered,
      movesPlayed: activeSandbox.playerMoves,
      parMoves: activeSandbox.config.parMoves ?? null,
    };

    playSound(won ? 'win' : 'blunder');
    const priorRecords = recordsRef.current;
    const nextRecords = priorRecords.map((rec, idx) =>
      idx === currentIndex
        ? {
            ...rec,
            status: (timedOut ? 'timed_out' : won ? 'solved' : 'failed') as HybridItemStatus,
            attempt,
          }
        : rec,
    );
    setRecords(nextRecords);

    // Strict zero-hint streak trial (e.g., EG-3.3.6): immediately reset streak to 0 on any failed round
    // and submit the partial run so backend resets currentStreak=0 and records the miss in Mistake Vault.
    if (isStrictStreakTrial && !won) {
      const brokenAt = priorRecords
        .slice(0, currentIndex)
        .filter((rec) => rec.status === 'solved').length;
      setStreakBrokenAt(brokenAt);
      const target = requiredStreak ?? exercisesRef.current.length;
      onNotifyRef.current(tRef.current.toasts.endgameStreakReset(brokenAt, target), 'warning');
      const sessionId = activeSessionIdRef.current;
      if (submittedSessionIdRef.current !== sessionId) {
        submittedSessionIdRef.current = sessionId;
        const partialAttempts = nextRecords
          .slice(0, currentIndex + 1)
          .map((rec) => rec.attempt)
          .filter((item): item is CurriculumExerciseAttempt => item !== null);
        if (partialAttempts.length > 0) {
          void submitFinishedSession(partialAttempts, { silentNonBadgeToast: true });
        }
      }
    }
  }, [
    activeSandbox,
    currentIndex,
    isSandboxStep,
    isStrictStreakTrial,
    playSound,
    requiredStreak,
    submitFinishedSession,
  ]);

  // Shared module countdown + per-item puzzle timer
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
                mistakesCount: 0,
                hintsUsed: 0,
                solveTimeMs: idx === currentIndex ? Math.max(250, nextItemMs) : 100,
                timedOut: true,
                blundered: false,
                parMoves: ex && isSandboxExercise(ex) ? (ex.sandboxConfig.parMoves ?? null) : null,
              },
            };
          }),
        );
        setCompleted(true);
        if (isStrictStreakTrial) {
          const solvedBefore = recordsRef.current.filter((rec) => rec.status === 'solved').length;
          setStreakBrokenAt(solvedBefore);
        }
        onNotifyRef.current(tRef.current.toasts.puzzleModuleTimedOut, 'warning');
        return;
      }

      if (
        !isCurrentResolved &&
        isPuzzleStep &&
        itemTimeLimitSec !== null &&
        nextItemSec >= itemTimeLimitSec
      ) {
        setSelectedSquare(null);
        setStepBanner(null);
        setSlot((prev) => {
          if (!prev.puzzleSession) {
            return prev;
          }
          const updatedSession = applyPuzzleItemTimeout(prev.puzzleSession, nextItemMs);
          const timedItem = getActivePuzzleItem(updatedSession);
          if (timedItem) {
            const attempt = buildPuzzleAttemptPayload(timedItem);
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
      } else if (
        !isCurrentResolved &&
        isSandboxStep &&
        itemTimeLimitSec !== null &&
        nextItemSec >= itemTimeLimitSec
      ) {
        botTurnSeqRef.current += 1;
        setBotThinking(false);
        setSelectedSquare(null);
        setSandboxHintArrows([]);
        setSlot((prev) => {
          if (!prev.sandboxState || prev.sandboxState.outcome.status !== 'playing') {
            return prev;
          }
          return { ...prev, sandboxState: applyTimeoutLoss(prev.sandboxState) };
        });
        onNotifyRef.current(tRef.current.toasts.woodpeckerSegmentTimedOut, 'warning');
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
    isSandboxStep,
    isStrictStreakTrial,
    itemTimeLimitSec,
    moduleTimeLimitSec,
    playSound,
  ]);

  // Execute opponent reply during live sparring steps (Stockfish Lv 6-8 + hold_draw eval)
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
          mistakesCount: 0,
          hintsUsed: 0,
          solveTimeMs: 100,
          timedOut: moduleTimedOut,
          blundered: false,
        };
      }),
    [moduleTimedOut, records],
  );

  const localSummary = useMemo(
    () =>
      summarizeHybridSession(
        finalizedAttempts,
        mod,
        Math.max(1, moduleElapsedSec),
        moduleTimedOut,
      ),
    [finalizedAttempts, mod, moduleElapsedSec, moduleTimedOut],
  );

  // Auto-submit once per completed hybrid run (idempotent via sessionId)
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

  const activePlayerColor = isSandboxStep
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
    const fen = activePuzzleItem?.currentFen ?? FALLBACK_FEN;
    try {
      return analyzePosition(fen);
    } catch {
      return analyzePosition(FALLBACK_FEN);
    }
  }, [activePuzzleItem?.currentFen, activeSandbox, isSandboxStep, sandboxHintArrows]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || completed || isCurrentResolved) {
      return [];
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
    botThinking,
    completed,
    isCurrentResolved,
    isPuzzleStep,
    isSandboxStep,
    selectedSquare,
  ]);

  const legalTargetSet = useMemo(() => new Set(legalTargets), [legalTargets]);

  const boardArrows: ArrowHint[] = useMemo(() => {
    if (isPuzzleStep && activePuzzleItem) {
      const arrow = buildPuzzleHintArrow(activePuzzleItem);
      return arrow ? [arrow] : [];
    }
    if (isSandboxStep && activeSandbox) {
      const combined: ArrowHint[] = [...sandboxHintArrows];
      if (
        activeSandbox.lastMove &&
        sandboxHintArrows.length === 0 &&
        activeSandbox.turn === activeSandbox.playerColor
      ) {
        combined.push({
          from: activeSandbox.lastMove.from,
          to: activeSandbox.lastMove.to,
          color: 'amber',
        });
      }
      return combined;
    }
    return [];
  }, [activePuzzleItem, activeSandbox, isPuzzleStep, isSandboxStep, sandboxHintArrows]);

  const boardVisualAids: VisualAidsState = useMemo(() => {
    if (mod.isDiagnosticMix || isStrictStreakTrial || (isPuzzleStep && slot.puzzleSession?.isDiagnosticMix)) {
      return {
        ...visualAids,
        halos: false,
        ad: false,
        arrows: true,
      };
    }
    return {
      ...visualAids,
      arrows: true,
    };
  }, [isPuzzleStep, isStrictStreakTrial, mod.isDiagnosticMix, slot.puzzleSession?.isDiagnosticMix, visualAids]);

  const handleTapSquare = (square: SquareCoord) => {
    if (completed || isCurrentResolved) {
      return;
    }

    if (isPuzzleStep && slot.puzzleSession && activePuzzleItem) {
      if (selectedSquare && legalTargetSet.has(square)) {
        const solveTimeMs = Date.now() - itemStartedAtRef.current;
        const outcome = submitPuzzleMove(slot.puzzleSession, selectedSquare, square, solveTimeMs);
        setSelectedSquare(null);
        if (outcome.kind === 'illegal') {
          return;
        }
        setSlot((prev) => ({ ...prev, puzzleSession: outcome.state }));
        const nextItem = getActivePuzzleItem(outcome.state);
        if (nextItem && (outcome.kind === 'solved' || outcome.kind === 'wrong_failed')) {
          const attempt = buildPuzzleAttemptPayload(nextItem);
          setRecords((prev) =>
            prev.map((rec, idx) =>
              idx === currentIndex
                ? {
                    ...rec,
                    status: outcome.kind === 'solved' ? 'solved' : 'failed',
                    attempt,
                  }
                : rec,
            ),
          );
        }

        if (outcome.kind === 'solved') {
          setStepBanner(null);
          playSound('win');
          onNotify(t.toasts.puzzleSolved(outcome.playerMoveSan ?? ''), 'success');
        } else if (outcome.kind === 'correct_step') {
          playSound(outcome.isCapture ? 'capture' : 'move');
          const pSan = outcome.playerMoveSan ?? '';
          const rSan = outcome.opponentReplySan ?? '';
          setStepBanner({ playerSan: pSan, replySan: rSan });
          onNotify(t.toasts.puzzleCorrectStep(pSan, rSan), 'info');
        } else if (outcome.kind === 'wrong_failed') {
          setStepBanner(null);
          playSound('blunder');
          onNotify(t.toasts.puzzleDiagnosticMissed(outcome.playerMoveSan ?? ''), 'warning');
        } else if (outcome.kind === 'wrong_retry') {
          setStepBanner(null);
          playSound('blunder');
          onNotify(t.toasts.puzzleWrongRetry(outcome.playerMoveSan ?? ''), 'warning');
        }
        return;
      }

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      const occupant = tacticalSummary.attackerDefenderMap[square]?.occupant ?? null;
      if (
        occupant &&
        occupant.color === activePuzzleItem.exercise.playerColor &&
        occupant.color === tacticalSummary.turn
      ) {
        setSelectedSquare(square);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (isSandboxStep && activeSandbox) {
      if (botThinking || activeSandbox.turn !== activeSandbox.playerColor) {
        setSelectedSquare((prev) => (prev === square ? null : square));
        return;
      }
      if (selectedSquare && legalTargetSet.has(square)) {
        const targetHadEnemy =
          activeSandbox.pieces[square] !== null &&
          activeSandbox.pieces[square]?.color !== activeSandbox.playerColor;
        const nextState = applyMiniGameMove(activeSandbox, selectedSquare, square);
        if (nextState) {
          setUndoStack((prev) => [...prev, activeSandbox]);
          setSlot((prev) => ({ ...prev, sandboxState: nextState }));
          setSelectedSquare(null);
          setSandboxHintArrows([]);
          if (nextState.lastMoveBlunder) {
            playSound('blunder');
          } else if (targetHadEnemy) {
            playSound('capture');
          } else {
            playSound('move');
          }
          if (nextState.lastMoveBlunder && nextState.lastMove) {
            onNotify(t.toasts.sandboxHangDetected(nextState.lastMove.san), 'warning');
          }
          return;
        }
      }

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }
      setSelectedSquare(square);
    }
  };

  const handlePuzzleHint = () => {
    if (!slot.puzzleSession) {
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
    if (!slot.puzzleSession) {
      return;
    }
    const solveTimeMs = Date.now() - itemStartedAtRef.current;
    setSelectedSquare(null);
    setStepBanner(null);
    const updatedSession = revealSolutionAndSkipPuzzle(slot.puzzleSession, solveTimeMs);
    const skippedItem = getActivePuzzleItem(updatedSession);
    setSlot((prev) => ({ ...prev, puzzleSession: updatedSession }));
    if (skippedItem) {
      const attempt = buildPuzzleAttemptPayload(skippedItem);
      setRecords((prev) =>
        prev.map((rec, idx) =>
          idx === currentIndex ? { ...rec, status: 'failed', attempt } : rec,
        ),
      );
    }
    playSound('blunder');
  };

  const handleToggleVaultFlag = () => {
    if (!slot.puzzleSession || !activePuzzleItem) {
      return;
    }
    const nextFlagged = !activePuzzleItem.flaggedForVault;
    const updatedSession = toggleVaultFlag(slot.puzzleSession);
    const updatedItem = getActivePuzzleItem(updatedSession);
    setSlot((prev) => ({ ...prev, puzzleSession: updatedSession }));
    if (updatedItem && updatedItem.status !== 'active') {
      const attempt = buildPuzzleAttemptPayload(updatedItem);
      setRecords((prev) =>
        prev.map((rec, idx) => (idx === currentIndex ? { ...rec, attempt } : rec)),
      );
    }
    onNotify(t.toasts.puzzleVaultFlagged(nextFlagged), 'info');
  };

  const handleSandboxRewind = () => {
    if (undoStack.length === 0 || !activeSandbox || activeSandbox.outcome.status !== 'playing') {
      onNotify(t.toasts.rewindUnavailable, 'info');
      return;
    }
    botTurnSeqRef.current += 1;
    setBotThinking(false);
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setSlot((prev) => ({ ...prev, sandboxState: previous }));
    setSelectedSquare(null);
    setSandboxHintArrows([]);
    onNotify(t.toasts.rewindSuccess(activeSandbox.lastMove?.san ?? null), 'info');
  };

  const handleSandboxHint = async () => {
    if (
      !mod.hintsEnabled ||
      !activeSandbox ||
      activeSandbox.outcome.status !== 'playing' ||
      botThinking ||
      activeSandbox.turn !== activeSandbox.playerColor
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
          // Fall back to local hint search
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
    setSlot(buildSlotState(mod, exercises[nextIndex], runCounter, nextIndex, randomizationSeed));
  };

  const handleRestartSet = () => {
    const nextRun = runCounter + 1;
    const now = Date.now();
    botTurnSeqRef.current += 1;
    sessionStartedAtRef.current = now;
    itemStartedAtRef.current = now;
    activeSessionIdRef.current = buildHybridSessionId(mod.moduleId, nextRun);
    submittedSessionIdRef.current = null;
    recordedSandboxIdxRef.current = null;
    setRunCounter(nextRun);
    setCurrentIndex(0);
    setRecords(buildInitialRecords(exercises));
    setSlot(buildSlotState(mod, exercises[0], nextRun, 0, randomizationSeed));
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
    setStreakBrokenAt(null);
    onNotify(t.toasts.puzzleRestarted, 'info');
  };

  const c = t.curriculum;
  const totalItems = exercises.length;
  const isLastItem = currentIndex >= totalItems - 1;
  const puzzleHintAvailable =
    isPuzzleStep && slot.puzzleSession ? isPuzzleHintAvailable(slot.puzzleSession) : false;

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

  const isHoldDrawStep =
    isSandboxStep && activeSandbox.config.winCondition === 'hold_draw';
  const drawBandCp = activeSandbox?.config.drawEvalBandCp ?? DEFAULT_DRAW_EVAL_BAND_CP;
  const drawSurviveTarget =
    activeSandbox?.config.drawSurviveMoves ?? DEFAULT_DRAW_SURVIVE_MOVES;
  const drawBandPawns = (drawBandCp / 100).toFixed(2);
  const setupWasRandomized =
    slot.sandboxSetup !== null &&
    (slot.sandboxSetup.mirrored ||
      slot.sandboxSetup.fileShift !== 0 ||
      slot.sandboxSetup.colorInverted);

  const expectedFirstUci =
    activePuzzleItem?.exercise.solutionTree.uciMoves[activePuzzleItem.plyIndex] ??
    activePuzzleItem?.exercise.solutionTree.uciMoves[0] ??
    '';

  const lastBoardMove = isSandboxStep
    ? activeSandbox.lastMove
      ? { from: activeSandbox.lastMove.from, to: activeSandbox.lastMove.to }
      : null
    : activePuzzleItem?.lastMove
      ? { from: activePuzzleItem.lastMove.from, to: activePuzzleItem.lastMove.to }
      : null;

  const activeKindLabel = isHoldDrawStep
    ? c.endgameItemKindDrawHold
    : isSandboxStep
      ? c.endgameItemKindSparring
      : c.endgameItemKindPuzzle;

  const {
    liveStreakCount,
    lucenaTotal,
    lucenaCleared,
    philidorTotal,
    philidorCleared,
    puzzleTotal,
    puzzleDone,
    sparringTotal,
    sparringDone,
  } = useMemo(() => {
    let trailingStreak = 0;
    let lTotal = 0;
    let lCleared = 0;
    let pTotal = 0;
    let pCleared = 0;
    let pzTotal = 0;
    let pzDone = 0;
    let spTotal = 0;
    let spDone = 0;

    for (const rec of records) {
      if (rec.kind === 'puzzle') {
        pzTotal += 1;
        if (rec.status === 'solved' || rec.status === 'failed' || rec.status === 'timed_out') {
          pzDone += 1;
        }
      } else {
        spTotal += 1;
        if (rec.status === 'solved' || rec.status === 'failed' || rec.status === 'timed_out') {
          spDone += 1;
        }
        if (rec.isHoldDraw) {
          pTotal += 1;
          if (rec.status === 'solved') {
            pCleared += 1;
          }
        } else {
          lTotal += 1;
          if (rec.status === 'solved') {
            lCleared += 1;
          }
        }
      }

      if (rec.status === 'solved') {
        trailingStreak += 1;
      } else if (rec.status === 'failed' || rec.status === 'timed_out') {
        trailingStreak = 0;
      }
    }

    return {
      liveStreakCount: streakBrokenAt !== null ? 0 : trailingStreak,
      lucenaTotal: lTotal,
      lucenaCleared: streakBrokenAt !== null ? 0 : lCleared,
      philidorTotal: pTotal,
      philidorCleared: streakBrokenAt !== null ? 0 : pCleared,
      puzzleTotal: pzTotal,
      puzzleDone: pzDone,
      sparringTotal: spTotal,
      sparringDone: spDone,
    };
  }, [records, streakBrokenAt]);

  const phase4Unlocked = sessionResult?.unlockedPhaseIds.includes('phase_4') ?? false;

  return (
    <main
      id={ANCHORS.learnArena}
      aria-label={c.endgameArenaAria}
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

          <div className="flex min-w-0 items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
            <span className="truncate">{mod.code}</span>
            <span className="text-slate-400">·</span>
            <span className="shrink-0 text-slate-200">
              {c.endgameHybridProgressBadge(
                Math.min(currentIndex + 1, Math.max(1, totalItems)),
                totalItems,
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={handleRestartSet}
            className="min-h-[28px] shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-700"
          >
            {c.sandboxRestartBtn}
          </button>
        </header>

        <div className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center">
          <ChessBoard
            t={t}
            tacticalSummary={tacticalSummary}
            selectedSquare={selectedSquare}
            legalTargets={legalTargets}
            lastMove={lastBoardMove}
            pendingBlunder={null}
            arrows={boardArrows}
            visualAids={boardVisualAids}
            onTapSquare={handleTapSquare}
            onClearSelection={() => setSelectedSquare(null)}
            boardId={ANCHORS.learnArenaBoard}
            arrowsId={ANCHORS.learnArenaArrows}
            ariaLabel={c.endgameBoardAria}
            visibleFiles={boardVisibleFiles}
            visibleRanks={boardVisibleRanks}
          />
        </div>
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
              className="min-h-[26px] rounded-md border border-emerald-400 bg-emerald-500/20 px-2 text-[10px] font-bold text-emerald-100"
            >
              {c.learnTabPractice}
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {mod.phaseId === 'phase_5' && onOpenWoodpeckerDashboard && (
              <button
                type="button"
                aria-label={t.woodpecker.openDashboardBtn}
                onClick={() => onOpenWoodpeckerDashboard()}
                className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-1.5 text-[10px] font-bold text-amber-100 hover:bg-amber-500/25"
              >
                <span aria-hidden="true">🪶</span>
                <span className="hidden md:inline">{t.woodpecker.openDashboardBtn}</span>
              </button>
            )}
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

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[10px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-extrabold text-slate-100">{mod.title[lang]}</span>
            {!completed && (
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-extrabold ${
                  isHoldDrawStep
                    ? 'bg-amber-500/25 text-amber-100'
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
            <span
              className={`rounded border px-1.5 py-0.5 ${
                moduleTimeLimitSec !== null && moduleTimeLimitSec - moduleElapsedSec <= 60
                  ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                  : 'border-sky-500/60 bg-slate-900 text-sky-200'
              }`}
            >
              {c.puzzleModuleTimerLabel(moduleClockText)}
            </span>
            {!completed && itemTimeLimitSec !== null && (
              <span
                className={`rounded border px-1.5 py-0.5 ${
                  itemTimeLimitSec - itemElapsedSec <= 10
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-slate-600 bg-slate-900 text-slate-200'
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
            id={ANCHORS.learnArenaEndgame}
            aria-label={c.endgameArenaAria}
            className="flex flex-col gap-2"
          >
            {/* EG-3.3.6 Multi-round Streak HUD & EG-3.4.6 Boss Mix HUD (#59) */}
            {(requiredStreak !== null || isBossMixed) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                {requiredStreak !== null && (
                  <span
                    data-streak-current={liveStreakCount}
                    data-streak-target={requiredStreak}
                    data-streak-broken={streakBrokenAt !== null ? 'true' : 'false'}
                    className={`rounded border px-1.5 py-0.5 ${
                      streakBrokenAt !== null
                        ? 'border-rose-400/70 bg-rose-500/20 text-rose-100'
                        : liveStreakCount >= requiredStreak
                          ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                          : 'border-indigo-400/60 bg-indigo-500/20 text-indigo-100'
                    }`}
                  >
                    {isStrictStreakTrial
                      ? c.endgameStreakHudBadge(liveStreakCount, requiredStreak)
                      : c.sandboxStreakBadge(liveStreakCount, requiredStreak)}
                  </span>
                )}
                {isStrictStreakTrial && lucenaTotal > 0 && philidorTotal > 0 && (
                  <span className="rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5 text-slate-200">
                    {c.endgameStreakBreakdown(
                      lucenaCleared,
                      lucenaTotal,
                      philidorCleared,
                      philidorTotal,
                    )}
                  </span>
                )}
                {isBossMixed && (
                  <span
                    data-boss-mix="true"
                    className="rounded border border-amber-400/60 bg-amber-500/15 px-1.5 py-0.5 text-amber-100"
                  >
                    {c.endgameBossMixBadge(puzzleDone, puzzleTotal, sparringDone, sparringTotal)}
                  </span>
                )}
              </div>
            )}

            {isStrictStreakTrial && streakBrokenAt === null && !completed && (
              <p className="rounded-md border border-indigo-400/40 bg-indigo-500/10 px-2 py-1 text-[10px] font-semibold text-indigo-100">
                {c.endgameStreakZeroHintBanner}
              </p>
            )}

            {isClockEconomyModule && (
              <p
                data-testid="wp542-clock-economy-banner"
                className="rounded-md border border-sky-400/45 bg-sky-500/10 px-2 py-1 text-[10px] font-semibold text-sky-100 tabular-nums"
              >
                {t.woodpecker.transfer542Banner(`+${formatClock(bankedClockSec)}`)}
              </p>
            )}

            {isConversionSparringModule && (
              <p
                data-testid="wp544-conversion-sprint-banner"
                className="rounded-md border border-emerald-400/45 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-100"
              >
                {t.woodpecker.transfer544Banner}
              </p>
            )}

            {/* Unified hybrid sequence pill strip */}
            <div className="flex flex-wrap items-center gap-1">
              {records.map((rec, idx) => {
                const isCurrent = !completed && idx === currentIndex;
                let pillClass = 'border-slate-700 bg-slate-800 text-slate-400';
                if (rec.status === 'solved') {
                  pillClass = 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100';
                } else if (rec.status === 'failed' || rec.status === 'timed_out') {
                  pillClass = 'border-rose-400/70 bg-rose-500/20 text-rose-100';
                } else if (isCurrent) {
                  pillClass = 'border-sky-400 bg-sky-500/25 text-sky-50';
                }
                const kindGlyph = rec.isHoldDraw ? '🛡' : rec.kind === 'sparring' ? '⚔' : '🧩';
                return (
                  <span
                    key={rec.exerciseId}
                    data-hybrid-pill={rec.status}
                    data-hybrid-kind={rec.kind}
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold ${pillClass}`}
                  >
                    <span aria-hidden="true">{kindGlyph}</span> #{idx + 1}
                    {rec.status === 'solved'
                      ? ' ✓'
                      : rec.status === 'failed' || rec.status === 'timed_out'
                        ? ' ✕'
                        : ''}
                  </span>
                );
              })}
            </div>

            {!completed && activeExercise && isPuzzleStep && activePuzzleItem && (
              <div
                id={ANCHORS.learnArenaPuzzleStatus}
                className="rounded-xl border border-slate-700/80 bg-slate-800/85 p-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="min-w-0 flex-1 text-[11px] font-semibold text-slate-100">
                    {activePuzzleItem.exercise.prompt[lang]}
                  </p>
                  <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                    {c.endgamePlayingSideBadge(activePuzzleItem.exercise.playerColor)}
                  </span>
                </div>

                {!slot.puzzleSession?.isDiagnosticMix &&
                  activePuzzleItem.exercise.themeTags.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {activePuzzleItem.exercise.themeTags.map((tag) => (
                        <span
                          key={tag}
                          data-theme-tag={tag}
                          className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold text-indigo-200"
                        >
                          {formatThemeTag(tag, lang)}
                        </span>
                      ))}
                      {vaultPrioritySet.has(activePuzzleItem.exercise.exerciseId) && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-200">
                          {c.puzzleVaultPriorityBadge}
                        </span>
                      )}
                    </div>
                  )}

                {slot.puzzleSession?.isDiagnosticMix && (
                  <p className="mt-1.5 rounded-md border border-rose-400/40 bg-rose-500/10 px-2 py-1 text-[10px] font-semibold text-rose-100">
                    {c.puzzleDiagnosticBlindBanner}
                  </p>
                )}

                {!slot.puzzleSession?.isDiagnosticMix &&
                  activePuzzleItem.hintRevealed &&
                  activePuzzleItem.exercise.hintText && (
                    <p
                      role="status"
                      className="mt-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-2 py-1 text-[10px] font-semibold text-sky-100"
                    >
                      {activePuzzleItem.exercise.hintText[lang]}
                    </p>
                  )}

                {stepBanner && activePuzzleItem.status === 'active' && (
                  <p
                    role="status"
                    className="mt-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-100"
                  >
                    {c.puzzleStepBanner(stepBanner.playerSan, stepBanner.replySan)}
                  </p>
                )}

                {activePuzzleItem.status === 'active' && activePuzzleItem.lastWrongMoveSan && (
                  <p
                    role="status"
                    className="mt-1.5 rounded-lg border border-amber-400/60 bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-100"
                  >
                    {c.puzzleWrongRetryBanner(activePuzzleItem.lastWrongMoveSan)}
                  </p>
                )}

                {activePuzzleItem.status === 'solved' && (
                  <div
                    role="status"
                    className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/70 bg-emerald-500/15 px-2 py-1.5 text-[10px] font-bold text-emerald-100"
                  >
                    <span>
                      {c.puzzleSolvedBanner(
                        activePuzzleItem.lastMove?.san ?? '',
                        activePuzzleItem.matchedAltMove,
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={handleNextOrFinish}
                      className="min-h-[26px] shrink-0 rounded-md border border-emerald-400 bg-emerald-500/25 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/40"
                    >
                      {isLastItem ? c.endgameFinishSetBtn : c.endgameNextItemBtn}
                    </button>
                  </div>
                )}

                {(activePuzzleItem.status === 'failed' ||
                  activePuzzleItem.status === 'timed_out') && (
                  <div
                    role="status"
                    className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-400/70 bg-rose-500/15 px-2 py-1.5 text-[10px] font-bold text-rose-100"
                  >
                    <span>
                      {activePuzzleItem.status === 'timed_out'
                        ? c.puzzleTimedOutBanner(expectedFirstUci)
                        : c.puzzleDiagnosticMissedBanner(
                            activePuzzleItem.lastWrongMoveSan ?? '—',
                            expectedFirstUci,
                          )}
                    </span>
                    <button
                      type="button"
                      onClick={handleNextOrFinish}
                      className="min-h-[26px] shrink-0 rounded-md border border-rose-300 bg-rose-500/25 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-50 hover:bg-rose-500/40"
                    >
                      {isLastItem ? c.endgameFinishSetBtn : c.endgameNextItemBtn}
                    </button>
                  </div>
                )}
              </div>
            )}

            {!completed && activeExercise && isSandboxStep && activeSandbox && slot.sandboxExercise && (
              <div
                id={ANCHORS.learnArenaSandboxStatus}
                className="rounded-xl border border-slate-700/80 bg-slate-800/85 p-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="min-w-0 flex-1 text-[11px] font-semibold text-slate-100">
                    {slot.sandboxExercise.prompt[lang]}
                  </p>
                  <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-slate-200">
                    {c.endgamePlayingSideBadge(activeSandbox.playerColor)}
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                  <span className="rounded bg-slate-900/90 px-1.5 py-0.5 text-slate-200">
                    {c.sandboxMovesBadge(
                      activeSandbox.playerMoves,
                      activeSandbox.config.parMoves,
                      activeSandbox.config.maxMovesLimit,
                    )}
                  </span>

                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-200">
                    {c.sandboxBotBadge(
                      activeSandbox.config.botLevel,
                      BOT_LEVEL_ELO_LABELS[activeSandbox.config.botLevel],
                    )}
                  </span>

                  {setupWasRandomized && (
                    <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                      {c.endgameRandomizedChip}
                    </span>
                  )}

                  {isHoldDrawStep ? (
                    <span
                      data-hold-draw-band={activeSandbox.withinDrawBand ? 'in' : 'out'}
                      className={`rounded px-1.5 py-0.5 font-mono ${
                        activeSandbox.latestPlayerEvalCp === null
                          ? 'bg-amber-500/20 text-amber-100'
                          : activeSandbox.latestPlayerEvalCp >= -drawBandCp
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-rose-500/25 text-rose-200'
                      }`}
                    >
                      {c.endgameDrawHoldBadge(
                        activeSandbox.playerMoves,
                        drawSurviveTarget,
                        formatEvalPawns(activeSandbox.latestPlayerEvalCp),
                        drawBandPawns,
                      )}
                    </span>
                  ) : (
                    (activeSandbox.config.winCondition === 'promotion' ||
                      activeSandbox.config.winCondition === 'checkmate') && (
                      <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-indigo-200">
                        {c.endgameWinConvertBadge(activeSandbox.config.winCondition)}
                      </span>
                    )
                  )}

                  {activeSandbox.outcome.status === 'playing' && (
                    <span className="rounded bg-slate-700 px-1.5 py-0.5 text-slate-200">
                      {botThinking ? c.sandboxBotThinking : c.sandboxYourTurn}
                    </span>
                  )}
                </div>

                {activeSandbox.lastMoveBlunder &&
                  activeSandbox.lastMove &&
                  activeSandbox.outcome.status === 'playing' && (
                    <div
                      role="status"
                      className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-rose-400/70 bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-100"
                    >
                      <span>{c.sandboxBlunderWarning(activeSandbox.lastMove.san)}</span>
                      {allowSandboxRewind && (
                        <button
                          type="button"
                          onClick={handleSandboxRewind}
                          className="shrink-0 rounded border border-rose-300 bg-rose-500/30 px-2 py-0.5 text-[10px] font-extrabold text-rose-50 hover:bg-rose-500/45"
                        >
                          {c.sandboxRewindBtn}
                        </button>
                      )}
                    </div>
                  )}

                {activeSandbox.outcome.status !== 'playing' && (
                  <div
                    role="status"
                    className={`mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[10px] font-bold ${
                      activeSandbox.outcome.status === 'won'
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100'
                        : 'border-rose-400/70 bg-rose-500/15 text-rose-100'
                    }`}
                  >
                    <span>
                      {isStrictStreakTrial &&
                      activeSandbox.outcome.status !== 'won' &&
                      streakBrokenAt !== null
                        ? `${c.sandboxOutcomeReasons[activeSandbox.outcome.reason]} ${c.endgameStreakBrokenBanner(streakBrokenAt, requiredStreak ?? totalItems)}`
                        : `${c.sandboxOutcomeReasons[activeSandbox.outcome.reason]} ${
                            activeSandbox.outcome.status === 'won'
                              ? c.endgameItemClearedBanner
                              : c.endgameItemMissedBanner
                          }`}
                    </span>
                    {isStrictStreakTrial && activeSandbox.outcome.status !== 'won' ? (
                      <button
                        type="button"
                        onClick={handleRestartSet}
                        className="min-h-[26px] shrink-0 rounded-md border border-rose-300 bg-rose-500/25 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-50 hover:bg-rose-500/40"
                      >
                        {c.endgameStreakRestartBtn(requiredStreak ?? totalItems)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleNextOrFinish}
                        className={`min-h-[26px] shrink-0 rounded-md border px-2.5 py-0.5 text-[10px] font-extrabold ${
                          activeSandbox.outcome.status === 'won'
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-50 hover:bg-emerald-500/40'
                            : 'border-rose-300 bg-rose-500/25 text-rose-50 hover:bg-rose-500/40'
                        }`}
                      >
                        {isLastItem ? c.endgameFinishSetBtn : c.endgameNextItemBtn}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {completed && (
              <section
                id={ANCHORS.learnArenaResult}
                aria-label={
                  displayedPassedGate
                    ? c.endgameHybridResultTitlePassed
                    : c.endgameHybridResultTitleRetry
                }
                className={`rounded-xl border p-2.5 ${
                  displayedPassedGate
                    ? 'border-emerald-400/70 bg-emerald-500/15'
                    : 'border-amber-400/70 bg-amber-500/15'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <h2 className="text-xs font-extrabold text-slate-50">
                    {displayedPassedGate
                      ? c.endgameHybridResultTitlePassed
                      : c.endgameHybridResultTitleRetry}
                  </h2>
                  <span className="rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                    {c.sandboxScoreSummary(displayedScore, displayedStars)}
                  </span>
                </div>

                <p className="mt-1 text-[11px] font-semibold text-slate-100">
                  {c.endgameHybridSummaryLine(
                    localSummary.solvedCount,
                    localSummary.totalCount,
                    displayedAccuracy,
                  )}
                </p>

                {submitting && (
                  <p className="mt-1 text-[10px] font-semibold text-sky-200">
                    {c.sandboxSavingResult}
                  </p>
                )}

                {sessionResult && (
                  <p className="mt-1 text-[10px] font-semibold text-emerald-200">
                    {sessionResult.gateReason}
                  </p>
                )}

                {phase4Unlocked && (
                  <p
                    role="status"
                    data-phase-unlocked="phase_4"
                    className="mt-1 inline-block rounded-md border border-emerald-400/70 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-100"
                  >
                    {c.endgamePhase4UnlockedBanner}
                  </p>
                )}

                {lockedPreview && (
                  <p className="mt-1 text-[10px] font-semibold text-amber-200">
                    {c.sandboxLockedPreviewNote}
                  </p>
                )}

                {submitError && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void submitFinishedSession(finalizedAttempts)}
                      className="rounded-md border border-rose-400 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-100 hover:bg-rose-500/35"
                    >
                      {c.roadmapRetryBtn}
                    </button>
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRestartSet}
                    className="min-h-[26px] rounded-lg border border-sky-400 bg-sky-500/20 px-2.5 py-1 text-[10px] font-extrabold text-sky-50 hover:bg-sky-500/35"
                  >
                    {c.puzzleRestartBtn}
                  </button>
                  {onOpenMistakeVault && (
                    <button
                      type="button"
                      onClick={() => onOpenMistakeVault(mod.moduleId)}
                      className="min-h-[26px] rounded-lg border border-amber-400/70 bg-amber-500/20 px-2.5 py-1 text-[10px] font-extrabold text-amber-50 hover:bg-amber-500/35"
                    >
                      {c.puzzleOpenVaultBtn}
                    </button>
                  )}
                  {nextUnlockedModuleId && onOpenModule && (
                    <button
                      type="button"
                      onClick={() => onOpenModule(nextUnlockedModuleId, 'lesson')}
                      className="min-h-[26px] rounded-lg border border-emerald-400 bg-emerald-500/25 px-2.5 py-1 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/35"
                    >
                      {c.sandboxNextModuleBtn}
                    </button>
                  )}
                </div>
              </section>
            )}

            <div className="rounded-xl border border-slate-700/70 bg-slate-800/60 p-2 text-[10px] text-slate-300">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span>{c.formatGateRule(mod.exitGate)}</span>
                <span>
                  {c.rubricSummary(
                    mod.exitGate.starRubric.oneStarMin,
                    mod.exitGate.starRubric.twoStarMin,
                    mod.exitGate.starRubric.threeStarMin,
                  )}
                </span>
              </div>
            </div>
          </section>
        </div>

        <footer className="compact-coach-footer flex shrink-0 items-center justify-between gap-1.5 border-t border-slate-700/60 bg-slate-800 px-2 py-1">
          <button
            type="button"
            onClick={() => onChangeTab('lesson')}
            className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-600"
          >
            {`← ${c.learnTabLesson}`}
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {!completed && isPuzzleStep && activePuzzleItem && (
              <>
                <button
                  type="button"
                  onClick={handleToggleVaultFlag}
                  className="min-h-[26px] rounded-md border border-amber-400/60 bg-amber-500/15 px-2 text-[10px] font-bold text-amber-100 hover:bg-amber-500/25"
                >
                  {activePuzzleItem.flaggedForVault
                    ? c.puzzleFlaggedVaultBtn
                    : c.puzzleFlagVaultBtn}
                </button>
                {activePuzzleItem.status === 'active' && puzzleHintAvailable && (
                  <button
                    type="button"
                    onClick={handlePuzzleHint}
                    className="min-h-[26px] rounded-md border border-sky-400/60 bg-sky-500/15 px-2 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25"
                  >
                    {t.hintBtn}
                  </button>
                )}
                {activePuzzleItem.status === 'active' && (
                  <button
                    type="button"
                    onClick={handlePuzzleSkip}
                    className="min-h-[26px] rounded-md border border-rose-400/60 bg-rose-500/15 px-2 text-[10px] font-bold text-rose-100 hover:bg-rose-500/25"
                  >
                    {c.puzzleSkipBtn}
                  </button>
                )}
              </>
            )}

            {!completed && isSandboxStep && activeSandbox && activeSandbox.outcome.status === 'playing' && (
              <>
                {allowSandboxRewind && undoStack.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSandboxRewind}
                    className="min-h-[26px] rounded-md border border-amber-400/60 bg-amber-500/15 px-2 text-[10px] font-bold text-amber-100 hover:bg-amber-500/25"
                  >
                    {c.sandboxRewindBtn}
                  </button>
                )}
                {!isZeroHintGate && (
                  <button
                    type="button"
                    disabled={botThinking}
                    onClick={() => void handleSandboxHint()}
                    className="min-h-[26px] rounded-md border border-sky-400/60 bg-sky-500/15 px-2 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25 disabled:opacity-40"
                  >
                    {t.hintBtn}
                  </button>
                )}
              </>
            )}
          </div>
        </footer>
      </aside>
    </main>
  );
}
