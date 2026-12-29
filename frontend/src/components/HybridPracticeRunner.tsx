import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import {
  prependFeedEvent,
  upsertFeedEventInPlace,
  type ArenaFeedEvent,
} from '../domain/arenaMessageFeed';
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
import type { LearnTab, PhaseId } from '../shared/routes';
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
  type GamificationSummaryResponse,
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
import { UiIcon, type UIconName } from './UiIcon';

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
  gamificationSummary?: GamificationSummaryResponse | null;
  randomizationSeed?: string | number;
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

type HybridFeedPayload =
  | { kind: 'prompt' }
  | { kind: 'blunder'; san: string }
  | { kind: 'hint'; text: string }
  | { kind: 'step'; playerSan: string; replySan: string }
  | { kind: 'wrong_retry'; wrongSan: string }
  | {
      kind: 'step_outcome';
      source: 'puzzle' | 'sandbox';
      status: 'solved' | 'failed' | 'timed_out';
      text: string;
    }
  | { kind: 'result' };

function createInitialHybridPromptEvent(): ArenaFeedEvent<HybridFeedPayload> {
  return {
    id: 'prompt',
    kind: 'prompt',
    tone: 'default',
    seq: 1,
    payload: { kind: 'prompt' },
  };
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
  gamificationSummary = null,
  randomizationSeed,
  onChangeTab,
  onToggleLang,
  onBackToRoadmap,
  onBackToBoard: _onBackToBoard,
  onOpenModule,
  onOpenMistakeVault,
  onOpenSettings,
  onProgressUpdated,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: HybridPracticeRunnerProps) {
  void _onBackToBoard;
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
  const [feedEvents, setFeedEvents] = useState<ArenaFeedEvent<HybridFeedPayload>[]>(() => [
    createInitialHybridPromptEvent(),
  ]);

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
  const sandboxOutcomeCardIdxRef = useRef<number | null>(null);
  const puzzleTimeoutCardIdxRef = useRef<number | null>(null);
  const feedSeqRef = useRef<number>(1);
  const resultAddedForRunRef = useRef<boolean>(false);
  const botTurnSeqRef = useRef<number>(0);

  const pushFeedEvent = useCallback((event: Omit<ArenaFeedEvent<HybridFeedPayload>, 'seq'>) => {
    const nextSeq = feedSeqRef.current + 1;
    feedSeqRef.current = nextSeq;
    setFeedEvents((prev) => prependFeedEvent(prev, { ...event, seq: nextSeq }));
  }, []);

  const resetItemFeed = useCallback(() => {
    feedSeqRef.current = 1;
    sandboxOutcomeCardIdxRef.current = null;
    puzzleTimeoutCardIdxRef.current = null;
    setFeedEvents([createInitialHybridPromptEvent()]);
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
    sandboxOutcomeCardIdxRef.current = null;
    puzzleTimeoutCardIdxRef.current = null;
    feedSeqRef.current = 1;
    resultAddedForRunRef.current = false;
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
    setFeedEvents([createInitialHybridPromptEvent()]);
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
    let computedBrokenAt: number | null = null;
    if (isStrictStreakTrial && !won) {
      const brokenAt = priorRecords
        .slice(0, currentIndex)
        .filter((rec) => rec.status === 'solved').length;
      computedBrokenAt = brokenAt;
      setStreakBrokenAt(brokenAt);
      const sessionId = activeSessionIdRef.current;
      if (submittedSessionIdRef.current !== sessionId) {
        submittedSessionIdRef.current = sessionId;
        const partialAttempts = nextRecords
          .slice(0, currentIndex + 1)
          .map((rec) => rec.attempt)
          .filter((item): item is CurriculumExerciseAttempt => item !== null);
        if (partialAttempts.length > 0) {
          void submitFinishedSession(partialAttempts);
        }
      }
    }

    if (sandboxOutcomeCardIdxRef.current !== currentIndex) {
      sandboxOutcomeCardIdxRef.current = currentIndex;
      const reasonText = tRef.current.curriculum.sandboxOutcomeReasons[activeSandbox.outcome.reason];
      const suffix =
        isStrictStreakTrial && !won && computedBrokenAt !== null
          ? tRef.current.curriculum.endgameStreakBrokenBanner(
              computedBrokenAt,
              requiredStreak ?? exercisesRef.current.length,
            )
          : won
            ? tRef.current.curriculum.endgameItemClearedBanner
            : tRef.current.curriculum.endgameItemMissedBanner;
      pushFeedEvent({
        id: `sandbox-outcome-${currentIndex}-${feedSeqRef.current + 1}`,
        kind: 'step_outcome',
        tone: won ? 'success' : 'danger',
        payload: {
          kind: 'step_outcome',
          source: 'sandbox',
          status: timedOut ? 'timed_out' : won ? 'solved' : 'failed',
          text: `${reasonText} ${suffix}`,
        },
      });
    }
  }, [
    activeSandbox,
    currentIndex,
    isSandboxStep,
    isStrictStreakTrial,
    playSound,
    pushFeedEvent,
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
            if (puzzleTimeoutCardIdxRef.current !== currentIndex) {
              puzzleTimeoutCardIdxRef.current = currentIndex;
              const expectedUci =
                timedItem.exercise.solutionTree.uciMoves[timedItem.plyIndex] ??
                timedItem.exercise.solutionTree.uciMoves[0] ??
                '';
              pushFeedEvent({
                id: `puzzle-timeout-${currentIndex}`,
                kind: 'step_outcome',
                tone: 'danger',
                payload: {
                  kind: 'step_outcome',
                  source: 'puzzle',
                  status: 'timed_out',
                  text: tRef.current.curriculum.puzzleTimedOutBanner(expectedUci),
                },
              });
            }
          }
          return { ...prev, puzzleSession: updatedSession };
        });
        playSound('blunder');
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
    pushFeedEvent,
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

  // Auto-submit once per completed hybrid run (idempotent via sessionId) and prepend Result at 1/N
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

        const nextExpectedUci =
          nextItem?.exercise.solutionTree.uciMoves[nextItem.plyIndex] ??
          nextItem?.exercise.solutionTree.uciMoves[0] ??
          '';
        if (outcome.kind === 'solved') {
          setStepBanner(null);
          playSound('win');
          pushFeedEvent({
            id: `puzzle-solved-${currentIndex}-${feedSeqRef.current + 1}`,
            kind: 'step_outcome',
            tone: 'success',
            payload: {
              kind: 'step_outcome',
              source: 'puzzle',
              status: 'solved',
              text: t.curriculum.puzzleSolvedBanner(
                nextItem?.lastMove?.san ?? '',
                Boolean(nextItem?.matchedAltMove),
              ),
            },
          });
        } else if (outcome.kind === 'correct_step') {
          playSound(outcome.isCapture ? 'capture' : 'move');
          const pSan = outcome.playerMoveSan ?? '';
          const rSan = outcome.opponentReplySan ?? '';
          setStepBanner({ playerSan: pSan, replySan: rSan });
          pushFeedEvent({
            id: `step-${feedSeqRef.current + 1}`,
            kind: 'step',
            tone: 'success',
            payload: { kind: 'step', playerSan: pSan, replySan: rSan },
          });
        } else if (outcome.kind === 'wrong_failed') {
          setStepBanner(null);
          playSound('blunder');
          pushFeedEvent({
            id: `puzzle-failed-${currentIndex}-${feedSeqRef.current + 1}`,
            kind: 'step_outcome',
            tone: 'danger',
            payload: {
              kind: 'step_outcome',
              source: 'puzzle',
              status: 'failed',
              text: t.curriculum.puzzleDiagnosticMissedBanner(
                nextItem?.lastWrongMoveSan ?? '—',
                nextExpectedUci,
              ),
            },
          });
        } else if (outcome.kind === 'wrong_retry') {
          setStepBanner(null);
          playSound('blunder');
          pushFeedEvent({
            id: `retry-${feedSeqRef.current + 1}`,
            kind: 'wrong_retry',
            tone: 'warning',
            payload: {
              kind: 'wrong_retry',
              wrongSan: nextItem?.lastWrongMoveSan ?? '—',
            },
          });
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
            if (nextState.lastMove) {
              pushFeedEvent({
                id: `blunder-${feedSeqRef.current + 1}`,
                kind: 'blunder',
                tone: 'danger',
                payload: { kind: 'blunder', san: nextState.lastMove.san },
              });
            }
          } else if (targetHadEnemy) {
            playSound('capture');
          } else {
            playSound('move');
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
    const updated = getActivePuzzleItem(res.state);
    const fallbackUci =
      updated?.exercise.solutionTree.uciMoves[updated.plyIndex] ??
      updated?.exercise.solutionTree.uciMoves[0] ??
      '';
    pushFeedEvent({
      id: `hint-${feedSeqRef.current + 1}`,
      kind: 'hint',
      tone: 'info',
      payload: {
        kind: 'hint',
        text: updated?.exercise.hintText?.[lang] ?? t.editorial.msgDeckHintMove(fallbackUci),
      },
    });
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
      const nextExpectedUci =
        skippedItem.exercise.solutionTree.uciMoves[skippedItem.plyIndex] ??
        skippedItem.exercise.solutionTree.uciMoves[0] ??
        '';
      pushFeedEvent({
        id: `puzzle-skip-${currentIndex}-${feedSeqRef.current + 1}`,
        kind: 'step_outcome',
        tone: 'danger',
        payload: {
          kind: 'step_outcome',
          source: 'puzzle',
          status: 'failed',
          text: t.curriculum.puzzleDiagnosticMissedBanner(
            skippedItem.lastWrongMoveSan ?? '—',
            nextExpectedUci,
          ),
        },
      });
    }
    playSound('blunder');
  };

  const handleToggleVaultFlag = () => {
    if (!slot.puzzleSession || !activePuzzleItem) {
      return;
    }
    const updatedSession = toggleVaultFlag(slot.puzzleSession);
    const updatedItem = getActivePuzzleItem(updatedSession);
    setSlot((prev) => ({ ...prev, puzzleSession: updatedSession }));
    if (updatedItem && updatedItem.status !== 'active') {
      const attempt = buildPuzzleAttemptPayload(updatedItem);
      setRecords((prev) =>
        prev.map((rec, idx) => (idx === currentIndex ? { ...rec, attempt } : rec)),
      );
    }
  };

  const handleSandboxRewind = () => {
    if (undoStack.length === 0 || !activeSandbox || activeSandbox.outcome.status !== 'playing') {
      return;
    }
    botTurnSeqRef.current += 1;
    setBotThinking(false);
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setSlot((prev) => ({ ...prev, sandboxState: previous }));
    setSelectedSquare(null);
    setSandboxHintArrows([]);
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
    resultAddedForRunRef.current = false;
    resetItemFeed();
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

  const isPortrait = usePortraitLayout();
  const phase4Unlocked = sessionResult?.unlockedPhaseIds.includes('phase_4') ?? false;
  const hasNextModule = Boolean(nextUnlockedModuleId && onOpenModule);
  const starText = `${'★'.repeat(progress.stars)}${'☆'.repeat(Math.max(0, 3 - progress.stars))}`;

  const showStrictRestartInActionBar =
    !completed &&
    isCurrentResolved &&
    isStrictStreakTrial &&
    isSandboxStep &&
    activeSandbox.outcome.status !== 'won';
  const showPuzzleHint =
    !completed &&
    !isCurrentResolved &&
    isPuzzleStep &&
    activePuzzleItem !== null &&
    activePuzzleItem.status === 'active' &&
    puzzleHintAvailable;
  const showSandboxRewind =
    !completed &&
    !isCurrentResolved &&
    isSandboxStep &&
    activeSandbox !== null &&
    activeSandbox.outcome.status === 'playing' &&
    allowSandboxRewind &&
    undoStack.length > 0;
  const showSandboxHint =
    !completed &&
    !isCurrentResolved &&
    isSandboxStep &&
    activeSandbox !== null &&
    activeSandbox.outcome.status === 'playing' &&
    !isZeroHintGate;

  const actionColumns = completed
    ? hasNextModule
      ? 3
      : 2
    : isCurrentResolved
      ? showStrictRestartInActionBar
        ? 2
        : 3
      : isPuzzleStep && activePuzzleItem
        ? 4 + (showPuzzleHint ? 1 : 0)
        : isSandboxStep && activeSandbox
          ? 2 + (showSandboxRewind ? 1 : 0) + (showSandboxHint ? 1 : 0)
          : 2;

  const boardNode = (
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
  );

  const statusBarNode = (
    <div className="editorial-play-status-bar">
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          aria-hidden="true"
          className={`editorial-turn-swatch${
            activePlayerColor === 'b' ? ' editorial-turn-swatch--black' : ''
          }`}
        />
        <span className="truncate font-semibold">
          {isSandboxStep && activeSandbox && activeSandbox.outcome.status === 'playing'
            ? botThinking
              ? c.sandboxBotThinking
              : c.turnToMoveLabel(activePlayerColor)
            : c.turnToMoveLabel(activePlayerColor)}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {isSandboxStep && activeSandbox && (
          <span className="editorial-play-stat editorial-tabular">
            {t.editorial.drillMovesCompact(activeSandbox.playerMoves)}
          </span>
        )}
        <span className="editorial-play-stat editorial-tabular">{displayedAccuracy}%</span>
        <span
          aria-label={c.starsAria(progress.stars)}
          className="editorial-tabular text-[11px] font-bold text-[var(--ink)]"
        >
          {starText}
        </span>
      </div>
    </div>
  );

  const actionBarNode = (
    <EditorialArenaActionBar columns={actionColumns}>
      {completed ? (
        <>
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
            className={`editorial-play-action-btn${hasNextModule ? '' : ' arena-btn--primary'}`}
          >
            {c.puzzleRestartBtn}
          </button>
          {hasNextModule && nextUnlockedModuleId && onOpenModule && (
            <button
              type="button"
              onClick={() => onOpenModule(nextUnlockedModuleId, 'lesson')}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {c.sandboxNextModuleBtn}
            </button>
          )}
        </>
      ) : isCurrentResolved ? (
        showStrictRestartInActionBar ? (
          <>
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
              {c.endgameStreakRestartBtn(requiredStreak ?? totalItems)}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onChangeTab('lesson')}
              className="editorial-play-action-btn"
            >
              {t.editorial.lessonBackToLessonCta}
            </button>
            <button
              type="button"
              aria-label={c.sandboxRestartBtn}
              onClick={handleRestartSet}
              className="editorial-play-action-btn"
            >
              {t.editorial.playResetBtn}
            </button>
            <button
              type="button"
              onClick={handleNextOrFinish}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {isLastItem ? c.endgameFinishSetBtn : c.endgameNextItemBtn}
            </button>
          </>
        )
      ) : isPuzzleStep && activePuzzleItem ? (
        <>
          <button
            type="button"
            onClick={() => onChangeTab('lesson')}
            className="editorial-play-action-btn"
          >
            {t.editorial.lessonBackToLessonCta}
          </button>
          <button
            type="button"
            aria-pressed={activePuzzleItem.flaggedForVault}
            onClick={handleToggleVaultFlag}
            className={`editorial-play-action-btn${
              activePuzzleItem.flaggedForVault ? ' arena-btn--active-warning' : ''
            }`}
          >
            {activePuzzleItem.flaggedForVault ? c.puzzleFlaggedVaultBtn : c.puzzleFlagVaultBtn}
          </button>
          {showPuzzleHint && (
            <button
              type="button"
              onClick={handlePuzzleHint}
              className="editorial-play-action-btn"
            >
              {t.hintBtn}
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
            aria-label={c.sandboxRestartBtn}
            onClick={handleRestartSet}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {t.editorial.playResetBtn}
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => onChangeTab('lesson')}
            className="editorial-play-action-btn"
          >
            {t.editorial.lessonBackToLessonCta}
          </button>
          {showSandboxRewind && (
            <button
              type="button"
              onClick={handleSandboxRewind}
              className="editorial-play-action-btn"
            >
              {c.sandboxRewindBtn}
            </button>
          )}
          {showSandboxHint && (
            <button
              type="button"
              disabled={botThinking}
              onClick={() => void handleSandboxHint()}
              className="editorial-play-action-btn"
            >
              {t.hintBtn}
            </button>
          )}
          <button
            type="button"
            aria-label={c.sandboxRestartBtn}
            onClick={handleRestartSet}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {t.editorial.playResetBtn}
          </button>
        </>
      )}
    </EditorialArenaActionBar>
  );

  void stepBanner;
  void expectedFirstUci;

  const latestBlunderId =
    feedEvents.find((event) => event.kind === 'blunder')?.id ?? null;

  const deckCards: ArenaDeckCard[] = feedEvents.map((event) => {
    const payload = event.payload;
    if (payload.kind === 'result') {
      return {
        id: event.id,
        tone: displayedPassedGate ? 'success' : 'warning',
        content: (
          <section
            id={ANCHORS.learnArenaResult}
            aria-label={
              displayedPassedGate
                ? c.endgameHybridResultTitlePassed
                : c.endgameHybridResultTitleRetry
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
                  ? c.endgameHybridResultTitlePassed
                  : c.endgameHybridResultTitleRetry}
              </h2>
              <EditorialTag tone="accent" className="editorial-tabular">
                {c.sandboxScoreSummary(displayedScore, displayedStars)}
              </EditorialTag>
            </div>

            <p className="m-0 text-[11px] font-semibold text-[var(--ink)]">
              {c.endgameHybridSummaryLine(
                localSummary.solvedCount,
                localSummary.totalCount,
                displayedAccuracy,
              )}
            </p>

            {submitting && (
              <p className="m-0 text-[10px] font-semibold text-[var(--muted)]">
                {c.sandboxSavingResult}
              </p>
            )}

            {sessionResult && (
              <p className="m-0 text-[10px] font-semibold text-[var(--ink)]">
                {sessionResult.gateReason}
              </p>
            )}

            {phase4Unlocked && (
              <p
                role="status"
                data-phase-unlocked="phase_4"
                className="editorial-tag editorial-tag--success m-0 self-start"
              >
                {c.endgamePhase4UnlockedBanner}
              </p>
            )}

            {lockedPreview && (
              <p className="m-0 text-[10px] font-semibold text-[var(--panel-warning-text)]">
                {c.sandboxLockedPreviewNote}
              </p>
            )}

            {submitError && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void submitFinishedSession(finalizedAttempts)}
                  className="arena-btn--danger px-2 py-0.5 text-[10px] font-bold uppercase"
                >
                  {c.roadmapRetryBtn}
                </button>
              </div>
            )}

            {onOpenMistakeVault && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenMistakeVault(mod.moduleId)}
                  className="arena-btn--active-warning min-h-[26px] px-2.5 py-1 text-[10px] font-extrabold uppercase"
                >
                  {c.puzzleOpenVaultBtn}
                </button>
              </div>
            )}
          </section>
        ),
      };
    }

    if (payload.kind === 'blunder') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <div
            role="status"
            className="editorial-drill-banner editorial-drill-banner--danger flex-row flex-wrap items-center justify-between gap-2 font-bold"
          >
            <span>{c.sandboxBlunderWarning(payload.san)}</span>
            {allowSandboxRewind &&
              !isCurrentResolved &&
              undoStack.length > 0 &&
              event.id === latestBlunderId && (
                <button
                  type="button"
                  onClick={handleSandboxRewind}
                  className="arena-btn--danger shrink-0 px-2 py-0.5 text-[10px] font-extrabold uppercase"
                >
                  {c.sandboxRewindBtn}
                </button>
              )}
          </div>
        ),
      };
    }

    if (payload.kind === 'hint') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <p
            role="status"
            className="editorial-drill-banner editorial-drill-banner--info m-0 font-semibold"
          >
            {payload.text}
          </p>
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
            className="editorial-drill-banner editorial-drill-banner--success m-0 font-bold"
          >
            {c.puzzleStepBanner(payload.playerSan, payload.replySan)}
          </p>
        ),
      };
    }

    if (payload.kind === 'wrong_retry') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <p
            role="status"
            className="editorial-drill-banner editorial-drill-banner--warning m-0 font-bold"
          >
            {c.puzzleWrongRetryBanner(payload.wrongSan)}
          </p>
        ),
      };
    }

    if (payload.kind === 'step_outcome') {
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
            <span>{payload.text}</span>
          </div>
        ),
      };
    }

    return {
      id: event.id,
      tone: event.tone,
      content: (
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            {!completed ? (
              <EditorialTag
                tone={isHoldDrawStep ? 'warning' : isSandboxStep ? 'success' : 'accent'}
              >
                {activeKindLabel}
              </EditorialTag>
            ) : (
              <span />
            )}

            <div
              id={ANCHORS.learnArenaTimer}
              className="editorial-tabular flex flex-wrap items-center gap-1"
            >
              <EditorialTag
                tone={
                  moduleTimeLimitSec !== null && moduleTimeLimitSec - moduleElapsedSec <= 60
                    ? 'danger'
                    : 'info'
                }
              >
                {c.puzzleModuleTimerLabel(moduleClockText)}
              </EditorialTag>
              {!completed && itemTimeLimitSec !== null && (
                <EditorialTag
                  tone={itemTimeLimitSec - itemElapsedSec <= 10 ? 'warning' : 'muted'}
                >
                  {c.puzzleItemTimerLabel(itemClockText)}
                </EditorialTag>
              )}
            </div>
          </div>

          {(requiredStreak !== null || isBossMixed) && (
            <div className="flex flex-wrap items-center gap-1">
              {requiredStreak !== null && (
                <span
                  data-streak-current={liveStreakCount}
                  data-streak-target={requiredStreak}
                  data-streak-broken={streakBrokenAt !== null ? 'true' : 'false'}
                  className={`editorial-tag editorial-tabular ${
                    streakBrokenAt !== null
                      ? 'editorial-tag--danger'
                      : liveStreakCount >= requiredStreak
                        ? 'editorial-tag--success'
                        : 'editorial-tag--accent'
                  }`}
                >
                  {isStrictStreakTrial
                    ? c.endgameStreakHudBadge(liveStreakCount, requiredStreak)
                    : c.sandboxStreakBadge(liveStreakCount, requiredStreak)}
                </span>
              )}
              {isStrictStreakTrial && lucenaTotal > 0 && philidorTotal > 0 && (
                <EditorialTag tone="muted" className="editorial-tabular">
                  {c.endgameStreakBreakdown(
                    lucenaCleared,
                    lucenaTotal,
                    philidorCleared,
                    philidorTotal,
                  )}
                </EditorialTag>
              )}
              {isBossMixed && (
                <span
                  data-boss-mix="true"
                  className="editorial-tag editorial-tag--warning editorial-tabular"
                >
                  {c.endgameBossMixBadge(puzzleDone, puzzleTotal, sparringDone, sparringTotal)}
                </span>
              )}
            </div>
          )}

          {isStrictStreakTrial && streakBrokenAt === null && !completed && (
            <p className="editorial-drill-banner m-0 font-semibold">
              {c.endgameStreakZeroHintBanner}
            </p>
          )}

          {isClockEconomyModule && (
            <p
              data-testid="wp542-clock-economy-banner"
              className="editorial-drill-banner editorial-drill-banner--info editorial-tabular m-0 font-semibold"
            >
              <span className="editorial-drill-banner__row">
                <UiIcon name="stopwatch" size="xs" />
                <span>{t.woodpecker.transfer542Banner(`+${formatClock(bankedClockSec)}`)}</span>
              </span>
            </p>
          )}

          {isConversionSparringModule && (
            <p
              data-testid="wp544-conversion-sprint-banner"
              className="editorial-drill-banner editorial-drill-banner--success m-0 font-semibold"
            >
              <span className="editorial-drill-banner__row">
                <UiIcon name="two-swords" size="xs" />
                <span>{t.woodpecker.transfer544Banner}</span>
              </span>
            </p>
          )}

          <div className="editorial-drill-pills">
            {records.map((rec, idx) => {
              const isCurrent = !completed && idx === currentIndex;
              let pillClass = 'editorial-drill-pill';
              if (rec.status === 'solved') {
                pillClass += ' editorial-drill-pill--solved';
              } else if (rec.status === 'failed' || rec.status === 'timed_out') {
                pillClass += ' editorial-drill-pill--failed';
              } else if (isCurrent) {
                pillClass += ' editorial-drill-pill--active';
              }
              const kindIcon: UIconName = rec.isHoldDraw
                ? 'shield'
                : rec.kind === 'sparring'
                  ? 'two-swords'
                  : 'puzzle-piece';
              return (
                <span
                  key={rec.exerciseId}
                  data-hybrid-pill={rec.status}
                  data-hybrid-kind={rec.kind}
                  className={pillClass}
                >
                  <UiIcon name={kindIcon} size="xs" /> #{idx + 1}
                  {rec.status === 'solved'
                    ? ' ✓'
                    : rec.status === 'failed' || rec.status === 'timed_out'
                      ? ' ✕'
                      : ''}
                </span>
              );
            })}
          </div>

          {activeExercise && isPuzzleStep && activePuzzleItem && (
            <div id={ANCHORS.learnArenaPuzzleStatus} className="editorial-drill-card">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="m-0 min-w-0 flex-1 text-[11.5px] font-semibold text-[var(--ink)]">
                  {activePuzzleItem.exercise.prompt[lang]}
                </p>
                <EditorialTag tone="muted">
                  {c.endgamePlayingSideBadge(activePuzzleItem.exercise.playerColor)}
                </EditorialTag>
              </div>

              {!slot.puzzleSession?.isDiagnosticMix &&
                activePuzzleItem.exercise.themeTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {activePuzzleItem.exercise.themeTags.map((tag) => (
                      <span
                        key={tag}
                        data-theme-tag={tag}
                        className="editorial-tag editorial-tag--info"
                      >
                        {formatThemeTag(tag, lang)}
                      </span>
                    ))}
                    {vaultPrioritySet.has(activePuzzleItem.exercise.exerciseId) && (
                      <EditorialTag tone="warning">{c.puzzleVaultPriorityBadge}</EditorialTag>
                    )}
                  </div>
                )}

              {slot.puzzleSession?.isDiagnosticMix && (
                <p className="editorial-drill-banner editorial-drill-banner--danger m-0 font-semibold">
                  {c.puzzleDiagnosticBlindBanner}
                </p>
              )}
            </div>
          )}

          {activeExercise &&
            isSandboxStep &&
            activeSandbox &&
            slot.sandboxExercise && (
              <div id={ANCHORS.learnArenaSandboxStatus} className="editorial-drill-card">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="m-0 min-w-0 flex-1 text-[11.5px] font-semibold text-[var(--ink)]">
                    {slot.sandboxExercise.prompt[lang]}
                  </p>
                  <EditorialTag tone="muted">
                    {c.endgamePlayingSideBadge(activeSandbox.playerColor)}
                  </EditorialTag>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <EditorialTag tone="muted" className="editorial-tabular">
                    {c.sandboxMovesBadge(
                      activeSandbox.playerMoves,
                      activeSandbox.config.parMoves,
                      activeSandbox.config.maxMovesLimit,
                    )}
                  </EditorialTag>

                  <EditorialTag tone="info" className="editorial-tabular">
                    {c.sandboxBotBadge(
                      activeSandbox.config.botLevel,
                      BOT_LEVEL_ELO_LABELS[activeSandbox.config.botLevel],
                    )}
                  </EditorialTag>

                  {setupWasRandomized && (
                    <EditorialTag tone="info">{c.endgameRandomizedChip}</EditorialTag>
                  )}

                  {isHoldDrawStep ? (
                    <span
                      data-hold-draw-band={activeSandbox.withinDrawBand ? 'in' : 'out'}
                      className={`editorial-tag editorial-tabular ${
                        activeSandbox.latestPlayerEvalCp === null
                          ? 'editorial-tag--warning'
                          : activeSandbox.latestPlayerEvalCp >= -drawBandCp
                            ? 'editorial-tag--success'
                            : 'editorial-tag--danger'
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
                      <EditorialTag tone="info">
                        {c.endgameWinConvertBadge(activeSandbox.config.winCondition)}
                      </EditorialTag>
                    )
                  )}

                  {activeSandbox.outcome.status === 'playing' && (
                    <EditorialTag tone="muted">
                      {botThinking ? c.sandboxBotThinking : c.sandboxYourTurn}
                    </EditorialTag>
                  )}
                </div>
              </div>
            )}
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
        id={ANCHORS.learnArenaEndgame}
        aria-label={c.endgameArenaAria}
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

  const desktopMetaNode = !isPortrait ? (
    <div className="border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-[10px] text-[var(--muted)]">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span>{c.formatGateRule(mod.exitGate)}</span>
        <span className="editorial-tabular">
          {c.rubricSummary(
            mod.exitGate.starRubric.oneStarMin,
            mod.exitGate.starRubric.twoStarMin,
            mod.exitGate.starRubric.threeStarMin,
          )}
        </span>
      </div>
    </div>
  ) : null;

  return (
    <EditorialArenaShell
      id={ANCHORS.learnArena}
      ariaLabel={c.endgameArenaAria}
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
                {t.editorial.hybridHeaderSubtitle(phase.order, activeKindLabel)}
              </span>
            </div>
          }
          rightSlot={
            <span className="editorial-topbar-badge editorial-tabular">
              {c.endgameHybridProgressBadge(
                Math.min(currentIndex + 1, Math.max(1, totalItems)),
                totalItems,
              )}
            </span>
          }
        />
      }
      portraitTopSlot={deckNode}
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
          <div className="editorial-drill-side-body">
            {deckNode}
            {desktopMetaNode}
          </div>
          {actionBarNode}
        </aside>
      }
    />
  );
}
