import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import {
  prependFeedEvent,
  upsertFeedEventInPlace,
  type ArenaFeedEvent,
} from '../domain/arenaMessageFeed';
import { FILES, RANKS } from '../domain/boardGeometry';
import type { ArrowHint, SquareCoord } from '../domain/chessTypes';
import { formatThemeTag, getPuzzleLegalTargets } from '../domain/puzzleRunner';
import { analyzePosition } from '../domain/tacticalFacts';
import {
  advanceWoodpeckerItem,
  applyCheckpointedBatch,
  applyWoodpeckerModuleTimeout,
  assembleBottleneckQueue,
  buildWoodpeckerBatchPayload,
  buildWoodpeckerSessionPayload,
  buildWoodpeckerSolutionArrow,
  computeSpeedCompressionRatio,
  createWoodpeckerRun,
  formatCountdownSec,
  formatSolveTimeSec,
  formatWindowDuration,
  getActiveWoodpeckerItem,
  getBottleneckModeForModule,
  getCycleNumberForModule,
  getWindowSpec,
  skipWoodpeckerItem,
  submitWoodpeckerMove,
  summarizeWoodpeckerRun,
  toggleWoodpeckerVaultFlag,
  WOODPECKER_BATCH_CHECKPOINT_SIZE,
  WOODPECKER_BLIND_GUESS_PENALTY_PTS,
  WOODPECKER_RAPID_AUDIT_MODULE_ID,
  WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
  WOODPECKER_TRANSFER_BOSS_MODULE_ID,
  type BottleneckQueueAssembly,
  type WoodpeckerRunState,
} from '../domain/woodpeckerRunner';
import { CurriculumGateLockedError, type ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { LearnTab, PhaseId, WoodpeckerCycleNumber } from '../shared/routes';
import type {
  CurriculumPhaseSpec,
  CurriculumSessionResponse,
  GamificationSummaryResponse,
  Lang,
  ModuleSpec,
  NewlyUnlockedBadge,
  ToastTone,
  UserModuleProgress,
  VisualAidsState,
  WoodpeckerCycleRecord,
  WoodpeckerPuzzleExerciseSpec,
} from '../shared/types';
import { usePortraitLayout } from '../hooks/usePortraitLayout';
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
import { EditorialArenaActionBar, EditorialArenaShell } from './EditorialArenaShell';
import { EditorialMessageDeck, type ArenaDeckCard } from './EditorialMessageDeck';
import { EditorialKpiStrip, EditorialSegmentedToggle, EditorialTag } from './EditorialPrimitives';
import { FatigueBanner } from './FatigueBanner';
import type { SettingsTab } from './SettingsModal';

export interface WoodpeckerArenaProps {
  t: CopyDictionary;
  lang: Lang;
  phase: CurriculumPhaseSpec;
  module: ModuleSpec;
  progress: UserModuleProgress;
  exercises: readonly WoodpeckerPuzzleExerciseSpec[];
  visualAids: VisualAidsState;
  api: ApiPort;
  gamificationSummary?: GamificationSummaryResponse | null;
  batchSize?: number;
  onChangeTab: (tab: LearnTab) => void;
  onToggleLang: () => void;
  onBackToRoadmap: (phase?: PhaseId, cycle?: WoodpeckerCycleNumber) => void;
  onBackToBoard: () => void;
  onStartTransferRapid?: () => void;
  onOpenModule?: (moduleId: string, tab?: LearnTab) => void;
  onOpenSettings?: (tab?: SettingsTab) => void;
  onProgressUpdated: (nextProgress: UserModuleProgress) => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

type WoodpeckerFeedPayload =
  | { kind: 'prompt' }
  | { kind: 'step'; playerSan: string; replySan: string }
  | { kind: 'outcome'; status: 'solved' | 'failed'; san: string; timeMs: number; expectedUci: string }
  | { kind: 'blind_guess'; streak: number; penaltyPts: number; timeMs: number }
  | { kind: 'result' };

function createInitialWoodpeckerPromptEvent(): ArenaFeedEvent<WoodpeckerFeedPayload> {
  return {
    id: 'prompt',
    kind: 'prompt',
    tone: 'default',
    seq: 1,
    payload: { kind: 'prompt' },
  };
}

function buildBatchId(moduleId: string, cycleNum: number, seq: number): string {
  const nonce = Math.random().toString(36).slice(2, 8);
  return `wpb-${moduleId.replace(/[^a-zA-Z0-9_-]/g, '')}-c${cycleNum}-${seq}-${nonce}`;
}

function buildSessionId(moduleId: string, runNumber: number): string {
  const nonce = Math.random().toString(36).slice(2, 8);
  return `wpsess-${moduleId.replace(/[^a-zA-Z0-9_-]/g, '')}-${runNumber}-${nonce}`;
}

function formatClockMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function WoodpeckerArena({
  t,
  lang,
  phase,
  module: mod,
  progress,
  exercises,
  visualAids,
  api,
  gamificationSummary = null,
  batchSize = WOODPECKER_BATCH_CHECKPOINT_SIZE,
  onChangeTab,
  onToggleLang,
  onBackToRoadmap,
  onBackToBoard: _onBackToBoard,
  onStartTransferRapid,
  onOpenModule,
  onOpenSettings,
  onProgressUpdated,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: WoodpeckerArenaProps) {
  void _onBackToBoard;
  const cycleNumber = useMemo(() => getCycleNumberForModule(mod.moduleId), [mod.moduleId]);
  const bottleneckMode = useMemo(() => getBottleneckModeForModule(mod.moduleId), [mod.moduleId]);

  const [runState, setRunState] = useState<WoodpeckerRunState>(() =>
    createWoodpeckerRun({
      module: mod,
      exercises,
      cycleNumber,
      batchSize,
      bottleneckMode,
    }),
  );
  const [selectedSquare, setSelectedSquare] = useState<SquareCoord | null>(null);
  const [stepBanner, setStepBanner] = useState<{ playerSan: string; replySan: string } | null>(
    null,
  );
  const [itemElapsedMs, setItemElapsedMs] = useState<number>(0);
  const [runElapsedSec, setRunElapsedSec] = useState<number>(0);
  const [initialWindowRemainingSec, setInitialWindowRemainingSec] = useState<number | null>(null);
  const [bottleneckMeta, setBottleneckMeta] = useState<BottleneckQueueAssembly | null>(null);
  const [checkpointing, setCheckpointing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sessionResult, setSessionResult] = useState<CurriculumSessionResponse | null>(null);
  const [lockedPreview, setLockedPreview] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<boolean>(false);
  const [runCounter, setRunCounter] = useState<number>(1);
  const [telemetryLoaded, setTelemetryLoaded] = useState<boolean>(false);
  const [singleDaySprintVerified, setSingleDaySprintVerified] = useState<boolean>(false);
  const [feedEvents, setFeedEvents] = useState<ArenaFeedEvent<WoodpeckerFeedPayload>[]>(() => [
    createInitialWoodpeckerPromptEvent(),
  ]);

  const isTransferBoss = mod.moduleId === WOODPECKER_TRANSFER_BOSS_MODULE_ID;
  const isRapidAuditModule = mod.moduleId === WOODPECKER_RAPID_AUDIT_MODULE_ID;
  const moduleTimeLimitSec =
    cycleNumber === null && mod.exitGate.timeLimitSec ? mod.exitGate.timeLimitSec : null;

  const runStartedAtRef = useRef<number>(Date.now());
  const itemStartedAtRef = useRef<number>(Date.now());
  const batchSeqRef = useRef<number>(1);
  const activeSessionIdRef = useRef<string>(buildSessionId(mod.moduleId, 1));
  const submittedSessionIdRef = useRef<string | null>(null);
  const feedSeqRef = useRef<number>(1);
  const resultAddedForRunRef = useRef<boolean>(false);
  const prevBlindGuessKeyRef = useRef<string>('');
  const soundFxRef = useRef<SoundFxPort | null>(null);

  const pushFeedEvent = useCallback((event: Omit<ArenaFeedEvent<WoodpeckerFeedPayload>, 'seq'>) => {
    const nextSeq = feedSeqRef.current + 1;
    feedSeqRef.current = nextSeq;
    setFeedEvents((prev) => prependFeedEvent(prev, { ...event, seq: nextSeq }));
  }, []);

  const resetItemFeed = useCallback(() => {
    feedSeqRef.current = 1;
    prevBlindGuessKeyRef.current = '';
    setFeedEvents([createInitialWoodpeckerPromptEvent()]);
  }, []);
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

  useEffect(() => {
    return () => {
      if (soundFxRef.current) {
        soundFxRef.current.dispose();
        soundFxRef.current = null;
      }
    };
  }, []);

  const exerciseSignature = useMemo(
    () => exercises.map((ex) => ex.exerciseId).join('|'),
    [exercises],
  );
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;
  const modRef = useRef(mod);
  modRef.current = mod;

  // Hydrate resumable cycle state, Cycle 1 baseline, and dynamic Bottleneck Queue
  useEffect(() => {
    let active = true;
    const currentMod = modRef.current;
    const currentExercises = exercisesRef.current;
    const now = Date.now();
    runStartedAtRef.current = now;
    itemStartedAtRef.current = now;
    activeSessionIdRef.current = buildSessionId(currentMod.moduleId, 1);
    submittedSessionIdRef.current = null;
    batchSeqRef.current = 1;
    feedSeqRef.current = 1;
    resultAddedForRunRef.current = false;
    prevBlindGuessKeyRef.current = '';
    setSelectedSquare(null);
    setStepBanner(null);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
    setItemElapsedMs(0);
    setRunElapsedSec(0);
    setTelemetryLoaded(false);
    setFeedEvents([createInitialWoodpeckerPromptEvent()]);

    const hydrate = async () => {
      let existingCycle: WoodpeckerCycleRecord | null = null;
      let cycle1BaselineAvgSec: number | null = null;
      let cycles: WoodpeckerCycleRecord[] = [];
      let verifiedSingleDay = false;

      if (api.getWoodpeckerCycles) {
        try {
          const listRes = await api.getWoodpeckerCycles();
          cycles = listRes.cycles;
          cycle1BaselineAvgSec = listRes.cycle1BaselineAvgSec ?? null;
          verifiedSingleDay = Boolean(listRes.singleDaySprintVerified);
          if (cycleNumber !== null) {
            existingCycle =
              listRes.cycles.find((item) => item.cycleNumber === cycleNumber) ?? null;
          }
        } catch {
          // Proceed with local run state if cycles fetch fails
        }
      }

      if (!active) {
        return;
      }
      setSingleDaySprintVerified(verifiedSingleDay);

      let queueExercises: readonly WoodpeckerPuzzleExerciseSpec[] = currentExercises;
      let priorTimingsById: Record<string, number> = {};
      if (bottleneckMode !== null) {
        const assembled = assembleBottleneckQueue(
          currentExercises,
          cycles,
          bottleneckMode,
          currentMod.sessionDrawCount,
        );
        queueExercises = assembled.exercises;
        priorTimingsById = assembled.priorTimingsById;
        setBottleneckMeta(assembled);
      } else {
        setBottleneckMeta(null);
      }

      const initialRun = createWoodpeckerRun({
        module: currentMod,
        exercises: queueExercises,
        cycleNumber,
        existingCycle,
        cycle1BaselineAvgSec,
        batchSize,
        bottleneckMode,
        priorTimingsById,
      });

      setRunState(initialRun);
      if (existingCycle?.status === 'in_progress' && existingCycle.windowRemainingSec !== undefined) {
        setInitialWindowRemainingSec(existingCycle.windowRemainingSec ?? null);
      } else if (cycleNumber !== null) {
        setInitialWindowRemainingSec(getWindowSpec(cycleNumber).targetWindowHours * 3600);
      } else {
        setInitialWindowRemainingSec(null);
      }
      setTelemetryLoaded(true);
    };

    void hydrate();

    return () => {
      active = false;
    };
  }, [api, batchSize, bottleneckMode, cycleNumber, exerciseSignature, mod.moduleId]);

  const activeItem = getActiveWoodpeckerItem(runState);
  const isCompleted = runState.runStatus === 'completed';
  const isItemActive = !isCompleted && activeItem?.status === 'active';

  // Live stopwatch + cycle window / boss countdown enforcement (REQ-WP-003/004)
  useEffect(() => {
    if (isCompleted) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      const now = Date.now();
      const nextRunSec = Math.floor((now - runStartedAtRef.current) / 1000);
      const nextItemMs = now - itemStartedAtRef.current;
      setRunElapsedSec(nextRunSec);
      if (isItemActive) {
        setItemElapsedMs(nextItemMs);
      }
      if (moduleTimeLimitSec !== null && nextRunSec >= moduleTimeLimitSec) {
        setSelectedSquare(null);
        setStepBanner(null);
        setRunState((prev) => applyWoodpeckerModuleTimeout(prev, nextItemMs, nextRunSec));
      }
    }, 500);
    return () => {
      window.clearInterval(timer);
    };
  }, [isCompleted, isItemActive, moduleTimeLimitSec]);

  const windowRemainingSec =
    initialWindowRemainingSec !== null
      ? Math.max(0, initialWindowRemainingSec - runElapsedSec)
      : null;
  const bossRemainingSec =
    moduleTimeLimitSec !== null
      ? Math.max(0, moduleTimeLimitSec - runElapsedSec)
      : null;

  const flushBatchCheckpoint = useCallback(
    async (targetState: WoodpeckerRunState, resetCycle = false) => {
      if (
        targetState.cycleNumber === null ||
        !api.submitWoodpeckerBatch ||
        targetState.pendingBatchAttempts.length === 0
      ) {
        return;
      }
      const seq = batchSeqRef.current;
      batchSeqRef.current += 1;
      const batchId = buildBatchId(targetState.moduleId, targetState.cycleNumber, seq);
      const payload = buildWoodpeckerBatchPayload(targetState, batchId, resetCycle);
      if (!payload) {
        return;
      }

      setCheckpointing(true);
      try {
        const res = await api.submitWoodpeckerBatch(targetState.cycleNumber, payload);
        setRunState((prev) => applyCheckpointedBatch(prev, payload.attempts.length, res));
        if (res.cycle.windowRemainingSec !== undefined && res.cycle.windowRemainingSec !== null) {
          setInitialWindowRemainingSec(res.cycle.windowRemainingSec + runElapsedSec);
        }
      } catch {
        onNotifyRef.current(tRef.current.toasts.woodpeckerBatchError, 'error');
      } finally {
        setCheckpointing(false);
      }
    },
    [api, runElapsedSec],
  );

  const submitFinishedSession = useCallback(
    async (finishedState: WoodpeckerRunState) => {
      const sessionId = activeSessionIdRef.current;
      const durationSec = Math.max(
        1,
        finishedState.totalElapsedSec ||
          Math.round((Date.now() - runStartedAtRef.current) / 1000),
      );

      // Flush any remaining pending batch attempts first
      if (
        finishedState.cycleNumber !== null &&
        finishedState.pendingBatchAttempts.length > 0
      ) {
        await flushBatchCheckpoint(finishedState);
      }

      const payload = buildWoodpeckerSessionPayload(
        finishedState,
        mod,
        sessionId,
        durationSec,
      );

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
          onNotifyRef.current(tRef.current.toasts.woodpeckerSessionError, 'error');
        }
      } finally {
        setSubmitting(false);
      }
    },
    [api, flushBatchCheckpoint, mod],
  );

  // Prepend anti-guess alert card whenever blindGuessAlertActive triggers for a new guess
  useEffect(() => {
    if (!runState.blindGuessAlertActive) {
      return;
    }
    const key = `${runState.currentIndex}:${runState.totalBlindGuesses}`;
    if (prevBlindGuessKeyRef.current === key) {
      return;
    }
    prevBlindGuessKeyRef.current = key;
    pushFeedEvent({
      id: `blind-guess-${runState.totalBlindGuesses}-${feedSeqRef.current + 1}`,
      kind: 'blind_guess',
      tone: 'danger',
      payload: {
        kind: 'blind_guess',
        streak: runState.consecutiveBlindGuesses,
        penaltyPts: runState.blindGuessPenaltyPts,
        timeMs: runState.lastBlindGuessMs ?? 0,
      },
    });
  }, [
    pushFeedEvent,
    runState.blindGuessAlertActive,
    runState.blindGuessPenaltyPts,
    runState.consecutiveBlindGuesses,
    runState.currentIndex,
    runState.lastBlindGuessMs,
    runState.totalBlindGuesses,
  ]);

  // Auto-submit once per completed run (idempotent via sessionId) and prepend Result at 1/N
  useEffect(() => {
    if (!telemetryLoaded || !isCompleted || runState.items.length === 0) {
      return;
    }
    if (!resultAddedForRunRef.current) {
      resultAddedForRunRef.current = true;
      const nextSeq = feedSeqRef.current + 1;
      feedSeqRef.current = nextSeq;
      const passed =
        sessionResult?.passedGate ??
        summarizeWoodpeckerRun(runState, mod, Math.max(1, runState.totalElapsedSec || runElapsedSec))
          .passedGate;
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
    void submitFinishedSession(runState);
  }, [isCompleted, mod, runElapsedSec, runState, sessionResult, submitFinishedSession, telemetryLoaded]);

  const currentFen = activeItem?.currentFen ?? exercises[0]?.fen ?? '8/8/8/8/8/8/8/8 w - - 0 1';
  const analysis = useMemo(() => analyzePosition(currentFen), [currentFen]);
  const playerColor = activeItem?.exercise.playerColor ?? 'w';

  const legalTargets = useMemo(
    () =>
      selectedSquare && isItemActive
        ? getPuzzleLegalTargets(currentFen, selectedSquare)
        : [],
    [currentFen, isItemActive, selectedSquare],
  );
  const legalTargetSet = useMemo(() => new Set(legalTargets), [legalTargets]);

  const activeArrows: ArrowHint[] = useMemo(() => {
    if (!activeItem) {
      return [];
    }
    const arrow = buildWoodpeckerSolutionArrow(activeItem);
    return arrow ? [arrow] : [];
  }, [activeItem]);

  const liveMetrics = useMemo(() => {
    const doneItems = runState.items.filter((item) => item.status !== 'active');
    const doneCount = doneItems.length;
    const solvedCount = doneItems.filter((item) => item.status === 'solved').length;
    const accuracyPct =
      doneCount > 0 ? Math.round((1000 * solvedCount) / doneCount) / 10 : 0;
    const totalMs = doneItems.reduce((sum, item) => sum + item.timeSpentMs, 0);
    const avgSec = doneCount > 0 && totalMs > 0 ? totalMs / doneCount / 1000 : 0;
    const ratio = computeSpeedCompressionRatio(
      runState.cycleNumber,
      avgSec,
      runState.cycle1BaselineAvgSec,
    );
    return { doneCount, solvedCount, accuracyPct, avgSec, ratio };
  }, [runState]);

  const localSummary = useMemo(() => {
    const durationSec = Math.max(1, runState.totalElapsedSec || runElapsedSec);
    return summarizeWoodpeckerRun(runState, mod, durationSec);
  }, [mod, runElapsedSec, runState]);

  const handleSquareClick = (square: SquareCoord) => {
    if (!isItemActive || !activeItem) {
      return;
    }
    const piece = analysis.attackerDefenderMap[square]?.occupant ?? null;

    if (selectedSquare && legalTargetSet.has(square)) {
      const elapsedMs = Date.now() - itemStartedAtRef.current;
      const outcome = submitWoodpeckerMove(runState, selectedSquare, square, elapsedMs);
      setSelectedSquare(null);
      if (outcome.kind === 'illegal') {
        return;
      }

      setRunState(outcome.state);
      setItemElapsedMs(elapsedMs);
      const updatedItem = getActiveWoodpeckerItem(outcome.state);
      const nextExpectedUci =
        updatedItem?.exercise.solutionTree.uciMoves[updatedItem.plyIndex] ?? '';

      if (outcome.kind === 'solved') {
        setStepBanner(null);
        playSound(outcome.isCapture ? 'capture' : 'win');
        pushFeedEvent({
          id: `outcome-solved-${runState.currentIndex}-${feedSeqRef.current + 1}`,
          kind: 'outcome',
          tone: 'success',
          payload: {
            kind: 'outcome',
            status: 'solved',
            san: updatedItem?.lastMove?.san ?? '',
            timeMs: updatedItem?.timeSpentMs ?? elapsedMs,
            expectedUci: nextExpectedUci,
          },
        });
      } else if (outcome.kind === 'correct_step') {
        playSound(outcome.isCapture ? 'capture' : 'move');
        if (outcome.playerMoveSan && outcome.opponentReplySan) {
          setStepBanner({
            playerSan: outcome.playerMoveSan,
            replySan: outcome.opponentReplySan,
          });
          pushFeedEvent({
            id: `step-${feedSeqRef.current + 1}`,
            kind: 'step',
            tone: 'info',
            payload: {
              kind: 'step',
              playerSan: outcome.playerMoveSan,
              replySan: outcome.opponentReplySan,
            },
          });
        }
      } else if (outcome.kind === 'wrong_failed') {
        setStepBanner(null);
        playSound('blunder');
        pushFeedEvent({
          id: `outcome-failed-${runState.currentIndex}-${feedSeqRef.current + 1}`,
          kind: 'outcome',
          tone: 'warning',
          payload: {
            kind: 'outcome',
            status: 'failed',
            san: updatedItem?.lastWrongMoveSan ?? '—',
            timeMs: updatedItem?.timeSpentMs ?? elapsedMs,
            expectedUci: nextExpectedUci,
          },
        });
      }

      if (outcome.shouldCheckpointBatch) {
        void flushBatchCheckpoint(outcome.state);
      }
      return;
    }

    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    if (piece && piece.color === playerColor && piece.color === analysis.turn) {
      setSelectedSquare(square);
      return;
    }

    setSelectedSquare(null);
  };

  const handleSkipReveal = () => {
    if (!isItemActive) {
      return;
    }
    const elapsedMs = Date.now() - itemStartedAtRef.current;
    const expectedUci = activeItem?.exercise.solutionTree.uciMoves[activeItem.plyIndex] ?? '';
    const wrongSan = activeItem?.lastWrongMoveSan ?? '—';
    const { state: nextState, shouldCheckpointBatch } = skipWoodpeckerItem(runState, elapsedMs);
    setSelectedSquare(null);
    setStepBanner(null);
    setRunState(nextState);
    pushFeedEvent({
      id: `outcome-skip-${runState.currentIndex}-${feedSeqRef.current + 1}`,
      kind: 'outcome',
      tone: 'warning',
      payload: {
        kind: 'outcome',
        status: 'failed',
        san: wrongSan,
        timeMs: elapsedMs,
        expectedUci,
      },
    });
    playSound('blunder');
    if (shouldCheckpointBatch) {
      void flushBatchCheckpoint(nextState);
    }
  };

  const handleAdvance = () => {
    const elapsedSec = Math.max(1, Math.round((Date.now() - runStartedAtRef.current) / 1000));
    setSelectedSquare(null);
    setStepBanner(null);
    itemStartedAtRef.current = Date.now();
    setItemElapsedMs(0);
    if (!isLastItem) {
      resetItemFeed();
    }
    setRunState((prev) => advanceWoodpeckerItem(prev, elapsedSec));
  };

  const handleRestart = () => {
    const nextRun = runCounter + 1;
    const now = Date.now();
    runStartedAtRef.current = now;
    itemStartedAtRef.current = now;
    activeSessionIdRef.current = buildSessionId(mod.moduleId, nextRun);
    submittedSessionIdRef.current = null;
    resultAddedForRunRef.current = false;
    resetItemFeed();
    setRunCounter(nextRun);
    setSelectedSquare(null);
    setStepBanner(null);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
    setItemElapsedMs(0);
    setRunElapsedSec(0);
    setRunState(
      createWoodpeckerRun({
        module: mod,
        exercises: bottleneckMeta ? bottleneckMeta.exercises : exercises,
        cycleNumber,
        cycle1BaselineAvgSec: runState.cycle1BaselineAvgSec,
        batchSize,
        bottleneckMode,
        priorTimingsById: bottleneckMeta?.priorTimingsById ?? {},
      }),
    );
  };

  const w = t.woodpecker;
  const c = t.curriculum;
  const isSprintExempt = runState.sessionType === 'woodpecker_sprint';
  const expectedFirstUci = activeItem?.exercise.solutionTree.uciMoves[activeItem.plyIndex] ?? '';
  const windowSpec = cycleNumber !== null ? getWindowSpec(cycleNumber) : null;
  const isLastItem = runState.currentIndex + 1 >= runState.items.length;

  const boardVisibleFiles = useMemo(
    () => (playerColor === 'b' ? [...FILES].reverse() : FILES),
    [playerColor],
  );
  const boardVisibleRanks = useMemo(
    () => (playerColor === 'b' ? [...RANKS].reverse() : RANKS),
    [playerColor],
  );
  const boardVisualAids = useMemo<VisualAidsState>(
    () => ({
      ...visualAids,
      halos: false,
      ad: false,
    }),
    [visualAids],
  );

  const isPortrait = usePortraitLayout();
  const topbarClockText =
    bossRemainingSec !== null
      ? w.transfer546BossClockLabel(formatClockMmSs(bossRemainingSec))
      : windowRemainingSec !== null
        ? formatCountdownSec(windowRemainingSec, lang)
        : formatClockMmSs(runElapsedSec);

  const kpiStripNode = (
    <EditorialKpiStrip
      compact={true}
      ariaLabel={w.arenaAria}
      className="editorial-kpi-strip--flush"
      items={[
        {
          key: 'solved',
          label: t.editorial.woodpeckerKpiSolved,
          value: `${liveMetrics.doneCount}/${runState.items.length}`,
        },
        {
          key: 'accuracy',
          label: t.editorial.woodpeckerKpiAccuracy,
          value: `${liveMetrics.accuracyPct}%`,
        },
        {
          key: 'avg',
          label: t.editorial.woodpeckerKpiAvg,
          value:
            liveMetrics.avgSec > 0
              ? `${liveMetrics.avgSec.toFixed(1)}s`
              : formatSolveTimeSec(itemElapsedMs),
        },
      ]}
    />
  );

  const boardNode = (
    <ChessBoard
      t={t}
      tacticalSummary={analysis}
      selectedSquare={selectedSquare}
      legalTargets={legalTargets}
      lastMove={
        activeItem?.lastMove
          ? { from: activeItem.lastMove.from, to: activeItem.lastMove.to }
          : null
      }
      pendingBlunder={null}
      arrows={activeArrows}
      visualAids={boardVisualAids}
      onTapSquare={handleSquareClick}
      onClearSelection={() => setSelectedSquare(null)}
      boardId={ANCHORS.learnArenaBoard}
      arrowsId={ANCHORS.learnArenaArrows}
      ariaLabel={w.boardAria}
      visibleFiles={boardVisibleFiles}
      visibleRanks={boardVisibleRanks}
    />
  );

  const statusBarNode = (
    <div className="editorial-play-status-bar">
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate font-bold text-[var(--ink)]">
          {cycleNumber !== null
            ? w.batchBufferLabel(
                runState.pendingBatchAttempts.length,
                runState.batchSize,
                runState.checkpointsSaved,
              )
            : w.zeroHintsLockedBadge}
        </span>
        <span className="editorial-tabular shrink-0 text-[var(--muted)]">
          {formatSolveTimeSec(itemElapsedMs)}
        </span>
      </div>
      <span className="editorial-tabular shrink-0 text-[var(--muted)]">
        {c.turnToMoveLabel(playerColor)}
      </span>
    </div>
  );

  const actionBarNode = isCompleted ? (
    <EditorialArenaActionBar columns={sessionResult?.unlockedModuleIds?.[0] && onOpenModule ? 3 : 2}>
      <button
        type="button"
        onClick={handleRestart}
        className="editorial-play-action-btn"
      >
        {w.restartRunBtn}
      </button>
      {sessionResult?.unlockedModuleIds?.[0] && onOpenModule && (
        <button
          type="button"
          onClick={() => onOpenModule(sessionResult.unlockedModuleIds[0], 'lesson')}
          className="editorial-play-action-btn"
        >
          {c.sandboxNextModuleBtn}
        </button>
      )}
      <button
        type="button"
        onClick={() => onBackToRoadmap('phase_5', cycleNumber ?? undefined)}
        className="editorial-play-action-btn arena-btn--primary"
      >
        {c.learnBackRoadmap}
      </button>
    </EditorialArenaActionBar>
  ) : activeItem ? (
    <EditorialArenaActionBar columns={3}>
      <button
        type="button"
        disabled={!isItemActive}
        onClick={handleSkipReveal}
        className="editorial-play-action-btn"
      >
        {w.skipRevealBtn}
      </button>
      {cycleNumber !== null ? (
        <button
          type="button"
          disabled={checkpointing || runState.pendingBatchAttempts.length === 0}
          onClick={() => void flushBatchCheckpoint(runState)}
          className="editorial-play-action-btn"
        >
          {checkpointing ? w.checkpointSavingBtn : w.checkpointNowBtn}
        </button>
      ) : (
        <button
          type="button"
          aria-pressed={activeItem.flaggedForVault}
          onClick={() => setRunState((prev) => toggleWoodpeckerVaultFlag(prev))}
          className={`editorial-play-action-btn${
            activeItem.flaggedForVault ? ' arena-btn--active-warning' : ''
          }`}
        >
          {activeItem.flaggedForVault ? c.puzzleFlaggedVaultBtn : c.puzzleFlagVaultBtn}
        </button>
      )}
      <button
        type="button"
        disabled={isItemActive}
        onClick={handleAdvance}
        className="editorial-play-action-btn arena-btn--primary"
      >
        {isLastItem ? w.finishRunBtn : w.nextItemBtn}
      </button>
    </EditorialArenaActionBar>
  ) : null;

  void stepBanner;
  void expectedFirstUci;

  const deckCards: ArenaDeckCard[] = feedEvents.map((event) => {
    const payload = event.payload;
    if (payload.kind === 'result') {
      return {
        id: event.id,
        tone: (sessionResult?.passedGate ?? localSummary.passedGate) ? 'success' : 'warning',
        content: (
          <section
            id={ANCHORS.learnArenaResult}
            aria-label={w.resultPassedTitle}
            className={`editorial-drill-result${
              (sessionResult?.passedGate ?? localSummary.passedGate)
                ? ' editorial-drill-result--success'
                : ' editorial-drill-result--warning'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="editorial-display m-0 text-[18px]">
                {(sessionResult?.passedGate ?? localSummary.passedGate)
                  ? w.resultPassedTitle
                  : w.resultRetryTitle}
              </h2>
              <EditorialTag tone="accent" className="editorial-tabular">
                {c.sandboxScoreSummary(
                  sessionResult?.score100 ?? localSummary.score100,
                  sessionResult?.stars ?? localSummary.stars,
                )}
              </EditorialTag>
            </div>

            <p className="editorial-tabular m-0 text-[11px] font-semibold text-[var(--ink)]">
              {w.resultSummaryLine(
                localSummary.solvedCount,
                localSummary.totalCount,
                localSummary.accuracyPct,
                `${localSummary.avgSolveTimeSec.toFixed(1)}s`,
              )}
            </p>

            {localSummary.speedCompressionRatio !== null && (
              <p className="editorial-tabular m-0 text-[10.5px] font-bold text-[var(--panel-success-text)]">
                {w.speedRatioBadge(localSummary.speedCompressionRatio)}
              </p>
            )}

            {isSprintExempt && (
              <p
                data-testid="woodpecker-result-strk06"
                className="editorial-drill-banner editorial-drill-banner--success m-0 font-bold"
              >
                {w.resultSprintExemptConfirmed}
              </p>
            )}

            {sessionResult?.unlockedPhaseIds.includes('phase_6') && (
              <div
                role="status"
                data-phase-unlocked="phase_6"
                className="editorial-drill-banner editorial-drill-banner--success font-extrabold"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{w.transferPhase6UnlockedBanner}</span>
                  <button
                    type="button"
                    onClick={() => onBackToRoadmap('phase_6')}
                    className="editorial-inline-btn"
                  >
                    {w.transferOpenPhase6Btn}
                  </button>
                </div>
              </div>
            )}

            {sessionResult?.newlyUnlockedBadges &&
              sessionResult.newlyUnlockedBadges.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {sessionResult.newlyUnlockedBadges.map((badge) => (
                    <span
                      key={badge.badgeId}
                      data-badge-unlocked={badge.badgeId}
                      className="editorial-tag editorial-tag--warning"
                    >
                      {badge.title[lang]}
                    </span>
                  ))}
                </div>
              )}

            {localSummary.totalBlindGuesses > 0 && (
              <p className="editorial-drill-banner editorial-drill-banner--danger m-0 font-semibold">
                {w.resultPenaltyNote(
                  localSummary.totalBlindGuesses,
                  localSummary.blindGuessPenaltyPts,
                )}
              </p>
            )}

            {submitting && (
              <p className="m-0 text-[10px] font-semibold text-[var(--muted)]">
                {c.sandboxSavingResult}
              </p>
            )}
            {lockedPreview && (
              <p className="editorial-drill-banner editorial-drill-banner--warning m-0 font-semibold">
                {t.toasts.woodpeckerSessionLockedPreview}
              </p>
            )}
            {submitError && (
              <p className="editorial-drill-banner editorial-drill-banner--danger m-0 font-semibold">
                {t.toasts.woodpeckerSessionError}
              </p>
            )}
          </section>
        ),
      };
    }

    if (payload.kind === 'blind_guess') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <div
            role="status"
            aria-live="polite"
            data-testid="woodpecker-anti-guess-alert"
            className="editorial-drill-banner editorial-drill-banner--danger font-bold"
          >
            {payload.streak >= 3
              ? w.antiGuessStreakBanner(payload.streak, payload.penaltyPts)
              : w.antiGuessBanner(
                  formatSolveTimeSec(payload.timeMs),
                  WOODPECKER_BLIND_GUESS_PENALTY_PTS,
                  payload.streak,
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
          <div
            role="status"
            aria-live="polite"
            className="editorial-drill-banner editorial-drill-banner--info font-bold"
          >
            {w.stepBanner(payload.playerSan, payload.replySan)}
          </div>
        ),
      };
    }

    if (payload.kind === 'outcome') {
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <div
            role="status"
            aria-live="polite"
            className={`editorial-drill-banner font-bold ${
              payload.status === 'solved'
                ? 'editorial-drill-banner--success'
                : 'editorial-drill-banner--warning'
            }`}
          >
            {payload.status === 'solved'
              ? w.solvedBanner(payload.san, formatSolveTimeSec(payload.timeMs))
              : w.missedBanner(payload.san, payload.expectedUci)}
          </div>
        ),
      };
    }

    return {
      id: event.id,
      tone: event.tone,
      content: (
        <div className="flex min-w-0 flex-col gap-1.5">
          <div
            id={ANCHORS.learnArenaWoodpeckerStatus}
            className="flex flex-wrap items-center justify-between gap-1"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-1">
              <EditorialTag tone="info" className="editorial-tabular">
                {w.progressBadge(
                  Math.min(runState.currentIndex + 1, Math.max(1, runState.items.length)),
                  runState.items.length,
                )}
              </EditorialTag>
              {runState.resumedCompletedCount > 0 && (
                <EditorialTag tone="muted" className="editorial-tabular">
                  {w.deckResumedBadge(runState.resumedCompletedCount, runState.deckSize)}
                </EditorialTag>
              )}
              {liveMetrics.ratio !== null && (
                <EditorialTag tone="success" className="editorial-tabular">
                  {w.speedRatioBadge(liveMetrics.ratio)}
                </EditorialTag>
              )}
              {isSprintExempt && (
                <EditorialTag tone="success" testId="woodpecker-arena-strk06">
                  {w.strk06ExemptBadge}
                </EditorialTag>
              )}
            </div>
            <span className="editorial-tabular text-[10px] font-bold text-[var(--muted)]">
              {c.statusLabels[progress.status]}
            </span>
          </div>

          {cycleNumber !== null && (
            <div
              id={ANCHORS.learnArenaWoodpeckerBatchBar}
              className="flex flex-wrap items-center justify-between gap-1 border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[10px]"
            >
              <span className="editorial-tabular font-bold text-[var(--ink)]">
                {w.batchBufferLabel(
                  runState.pendingBatchAttempts.length,
                  runState.batchSize,
                  runState.checkpointsSaved,
                )}
              </span>
              <div className="flex items-center gap-1">
                {runState.totalBlindGuesses > 0 && (
                  <EditorialTag tone="danger" className="editorial-tabular">
                    {w.antiGuessCountBadge(runState.totalBlindGuesses)}
                  </EditorialTag>
                )}
                {activeItem && !isCompleted && (
                  <button
                    type="button"
                    aria-pressed={activeItem.flaggedForVault}
                    onClick={() => setRunState((prev) => toggleWoodpeckerVaultFlag(prev))}
                    className={`editorial-inline-btn${
                      activeItem.flaggedForVault ? ' editorial-inline-btn--active' : ''
                    }`}
                  >
                    {activeItem.flaggedForVault ? c.puzzleFlaggedVaultBtn : c.puzzleFlagVaultBtn}
                  </button>
                )}
              </div>
            </div>
          )}

          {isTransferBoss && (
            <div
              data-testid="wp546-cycle-gate-banner"
              data-cycle-gate-verified={String(singleDaySprintVerified)}
              className={`editorial-drill-banner font-semibold ${
                singleDaySprintVerified
                  ? 'editorial-drill-banner--success'
                  : 'editorial-drill-banner--warning'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="min-w-0 flex-1">
                  {singleDaySprintVerified
                    ? w.transfer546BossBannerVerified
                    : w.transfer546BossBannerLocked}
                </span>
                {!singleDaySprintVerified && (
                  <button
                    type="button"
                    onClick={() => onBackToRoadmap('phase_5', 6)}
                    className="editorial-inline-btn editorial-inline-btn--active"
                  >
                    {w.transfer546VerifyCycleBtn}
                  </button>
                )}
              </div>
            </div>
          )}

          {isRapidAuditModule && (
            <div
              data-testid="wp545-rapid-audit-banner"
              className="editorial-drill-banner editorial-drill-banner--info"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold">{w.transfer545BannerTitle}</div>
                  <div className="editorial-tabular mt-0.5 font-semibold">
                    {w.transfer545ProgressLine(
                      Math.min(
                        WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
                        gamificationSummary?.streak.validRapidGamesCount ?? 0,
                      ),
                      Math.min(
                        WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
                        gamificationSummary?.streak.validSelfReviewsCount ?? 0,
                      ),
                      WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
                    )}
                  </div>
                </div>
                {onStartTransferRapid && (
                  <button
                    type="button"
                    onClick={onStartTransferRapid}
                    className="editorial-inline-btn"
                  >
                    {w.transfer545LaunchRapidBtn}
                  </button>
                )}
              </div>
            </div>
          )}

          {bottleneckMode !== null && (
            <div
              data-testid="woodpecker-bottleneck-banner"
              className="editorial-drill-banner editorial-drill-banner--warning font-semibold"
            >
              <div className="font-extrabold">
                {bottleneckMode === 'outliers_over_15s'
                  ? w.bottleneck533Badge
                  : w.bottleneck522Badge}
              </div>
              <div className="opacity-90">
                {bottleneckMeta?.fromLiveTelemetry
                  ? w.bottleneckLiveSourceNote(
                      bottleneckMeta.missedCount,
                      bottleneckMeta.slowCount,
                      bottleneckMeta.outlierCount,
                    )
                  : w.bottleneckFallbackSourceNote}
              </div>
            </div>
          )}

          {activeItem && (
            <div className="editorial-drill-card">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex min-w-0 flex-wrap items-center gap-1">
                  <EditorialTag tone="muted">{w.zeroHintsLockedBadge}</EditorialTag>
                  {activeItem.exercise.deckIndex !== null &&
                    activeItem.exercise.deckIndex !== undefined && (
                      <EditorialTag tone="default" className="editorial-tabular">
                        #{activeItem.exercise.deckIndex}/700
                      </EditorialTag>
                    )}
                  {activeItem.priorTimeMs !== null && (
                    <EditorialTag tone="danger" className="editorial-tabular">
                      {w.priorSolveTimeBadge(formatSolveTimeSec(activeItem.priorTimeMs))}
                    </EditorialTag>
                  )}
                </div>
                <EditorialTag tone="warning" className="editorial-tabular">
                  Elo ~{activeItem.exercise.ratingBand}
                </EditorialTag>
              </div>

              <p className="m-0 text-[11.5px] font-bold text-[var(--ink)]">
                {activeItem.exercise.prompt[lang]}
              </p>

              {!mod.isDiagnosticMix && activeItem.exercise.themeTags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {activeItem.exercise.themeTags.slice(0, 3).map((tag) => (
                    <EditorialTag key={tag} tone="info">
                      {formatThemeTag(tag, lang)}
                    </EditorialTag>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ),
    };
  });

  const deckNode = (
    <div
      id={ANCHORS.learnArenaWoodpecker}
      data-session-type={runState.sessionType}
      data-cycle-number={cycleNumber ?? 'none'}
      data-module-id={mod.moduleId}
      data-module-code={mod.code}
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
    </div>
  );

  return (
    <EditorialArenaShell
      id={ANCHORS.learnArena}
      ariaLabel={w.arenaAria}
      isPortrait={isPortrait}
      topBar={
        <AppTopBar
          variant="editorial-game"
          t={t}
          lang={lang}
          gamificationSummary={gamificationSummary}
          onToggleLang={onToggleLang}
          onOpenSettings={onOpenSettings}
          onBack={() => onBackToRoadmap(phase.phaseId, cycleNumber ?? undefined)}
          backAriaLabel={c.learnBackRoadmap}
          showMenuButton={true}
          leftSlot={
            <div className="flex min-w-0 flex-col justify-center">
              <h1 className="editorial-header-title m-0">{mod.title[lang]}</h1>
              <span className="editorial-header-subtitle">
                {windowSpec
                  ? w.cycleBadge(
                      windowSpec.cycleNumber,
                      formatWindowDuration(windowSpec.targetWindowHours, lang),
                    )
                  : t.editorial.woodpeckerHeaderSubtitle(phase.order, c.modeLabels[mod.primaryMode])}
              </span>
            </div>
          }
          rightSlot={
            <span
              id={ANCHORS.learnArenaTimer}
              role="timer"
              className={`editorial-topbar-badge editorial-tabular${
                bossRemainingSec !== null && bossRemainingSec <= 60
                  ? ' editorial-topbar-badge--danger'
                  : ''
              }`}
            >
              {topbarClockText}
            </span>
          }
        />
      }
      portraitTopSlot={
        <>
          {kpiStripNode}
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
                controlsId: ANCHORS.learnArenaWoodpecker,
              },
            ]}
          />
          {kpiStripNode}
          <div className="editorial-drill-side-body">{deckNode}</div>
          {actionBarNode}
        </aside>
      }
    />
  );
}
