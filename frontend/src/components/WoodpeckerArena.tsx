import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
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
import { ChessBoard } from './ChessBoard';
import { FatigueBanner } from './FatigueBanner';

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
  onBackToRoadmap: (phase?: PhaseId) => void;
  onBackToBoard: () => void;
  onOpenWoodpeckerDashboard?: (cycle?: WoodpeckerCycleNumber) => void;
  onStartTransferRapid?: () => void;
  onOpenModule?: (moduleId: string, tab?: LearnTab) => void;
  onOpenSettings?: () => void;
  onProgressUpdated: (nextProgress: UserModuleProgress) => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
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
  onBackToBoard,
  onOpenWoodpeckerDashboard,
  onStartTransferRapid,
  onOpenModule,
  onOpenSettings,
  onProgressUpdated,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: WoodpeckerArenaProps) {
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

  const isTransferBoss = mod.moduleId === WOODPECKER_TRANSFER_BOSS_MODULE_ID;
  const isRapidAuditModule = mod.moduleId === WOODPECKER_RAPID_AUDIT_MODULE_ID;
  const moduleTimeLimitSec =
    cycleNumber === null && mod.exitGate.timeLimitSec ? mod.exitGate.timeLimitSec : null;

  const runStartedAtRef = useRef<number>(Date.now());
  const itemStartedAtRef = useRef<number>(Date.now());
  const batchSeqRef = useRef<number>(1);
  const activeSessionIdRef = useRef<string>(buildSessionId(mod.moduleId, 1));
  const submittedSessionIdRef = useRef<string | null>(null);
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
    setSelectedSquare(null);
    setStepBanner(null);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
    setItemElapsedMs(0);
    setRunElapsedSec(0);
    setTelemetryLoaded(false);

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
        onNotifyRef.current(tRef.current.toasts.woodpeckerBossClockExpired, 'warning');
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
        if (res.cycleCompletedNow) {
          onNotifyRef.current(
            tRef.current.toasts.woodpeckerCycleCompleted(
              res.cycle.cycleNumber,
              res.cycle.accuracyPct,
            ),
            'success',
          );
        } else {
          onNotifyRef.current(
            tRef.current.toasts.woodpeckerBatchSaved(
              res.acceptedAttemptsCount || payload.attempts.length,
              res.cycle.cycleNumber,
              res.cycle.completedCount,
              res.cycle.deckSize,
            ),
            'success',
          );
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
        const sprintExempt =
          res.streakDelta?.woodpeckerSprintExempt ??
          payload.sessionType === 'woodpecker_sprint';
        if (
          res.newlyUnlockedBadges &&
          res.newlyUnlockedBadges.length > 0 &&
          onBadgesUnlockedRef.current
        ) {
          onBadgesUnlockedRef.current(res.newlyUnlockedBadges);
        } else {
          onRefreshGamificationRef.current?.();
          if (res.unlockedPhaseIds.includes('phase_6')) {
            onNotifyRef.current(
              tRef.current.toasts.woodpeckerPhase6Unlocked(res.score100, res.stars),
              'success',
            );
          } else {
            onNotifyRef.current(
              tRef.current.toasts.woodpeckerSessionSaved(res.score100, res.stars, sprintExempt),
              res.passedGate ? 'success' : 'warning',
            );
          }
        }
      } catch (err: unknown) {
        if (err instanceof CurriculumGateLockedError) {
          setLockedPreview(true);
          onNotifyRef.current(tRef.current.toasts.woodpeckerSessionLockedPreview, 'warning');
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

  // Auto-submit once per completed run (idempotent via sessionId)
  useEffect(() => {
    if (!telemetryLoaded || !isCompleted || runState.items.length === 0) {
      return;
    }
    const sessionId = activeSessionIdRef.current;
    if (submittedSessionIdRef.current === sessionId) {
      return;
    }
    submittedSessionIdRef.current = sessionId;
    void submitFinishedSession(runState);
  }, [isCompleted, runState, submitFinishedSession, telemetryLoaded]);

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

      if (outcome.kind === 'solved') {
        setStepBanner(null);
        playSound(outcome.isCapture ? 'capture' : 'win');
      } else if (outcome.kind === 'correct_step') {
        playSound(outcome.isCapture ? 'capture' : 'move');
        if (outcome.playerMoveSan && outcome.opponentReplySan) {
          setStepBanner({
            playerSan: outcome.playerMoveSan,
            replySan: outcome.opponentReplySan,
          });
        }
      } else if (outcome.kind === 'wrong_failed') {
        setStepBanner(null);
        playSound('blunder');
        if (outcome.blindGuessStreakAlert) {
          onNotify(
            t.toasts.woodpeckerBlindGuessStreakAlert(outcome.state.consecutiveBlindGuesses),
            'warning',
          );
        } else if (outcome.blindGuessTriggered) {
          onNotify(
            t.toasts.woodpeckerBlindGuessWarning(
              formatSolveTimeSec(elapsedMs),
              WOODPECKER_BLIND_GUESS_PENALTY_PTS,
            ),
            'warning',
          );
        }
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
    const { state: nextState, shouldCheckpointBatch } = skipWoodpeckerItem(runState, elapsedMs);
    setSelectedSquare(null);
    setStepBanner(null);
    setRunState(nextState);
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
    setRunState((prev) => advanceWoodpeckerItem(prev, elapsedSec));
  };

  const handleRestart = () => {
    const nextRun = runCounter + 1;
    const now = Date.now();
    runStartedAtRef.current = now;
    itemStartedAtRef.current = now;
    activeSessionIdRef.current = buildSessionId(mod.moduleId, nextRun);
    submittedSessionIdRef.current = null;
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

  return (
    <main
      id={ANCHORS.learnArena}
      aria-label={w.arenaAria}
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

          <div className="flex min-w-0 items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-sky-200">
            <span className="truncate">{mod.code}</span>
            {windowSpec && (
              <span className="hidden truncate text-emerald-300 sm:inline">
                · {w.cycleBadge(windowSpec.cycleNumber, formatWindowDuration(windowSpec.targetWindowHours, lang))}
              </span>
            )}
          </div>

          {onOpenWoodpeckerDashboard && (
            <button
              type="button"
              onClick={() => onOpenWoodpeckerDashboard(cycleNumber ?? undefined)}
              className="min-h-[28px] shrink-0 rounded-lg border border-amber-400/50 bg-amber-500/15 px-2 text-[10px] font-bold text-amber-100 hover:bg-amber-500/25"
            >
              🪶 {w.openDashboardBtn}
            </button>
          )}
        </header>

        <div className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center">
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
        </div>
      </section>

      <aside
        id={ANCHORS.learnArenaWoodpecker}
        data-session-type={runState.sessionType}
        data-cycle-number={cycleNumber ?? 'none'}
        className="flex h-full min-w-0 flex-1 flex-col bg-slate-900"
      >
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
              aria-controls={ANCHORS.learnArenaWoodpecker}
              onClick={() => onChangeTab('practice')}
              className="min-h-[26px] rounded-md border border-emerald-400 bg-emerald-500/20 px-2 text-[10px] font-bold text-emerald-100"
            >
              {c.learnTabPractice}
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1">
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
              className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-600"
            >
              {t.backBoard}
            </button>
          </div>
        </header>

        <div
          id={ANCHORS.learnArenaWoodpeckerStatus}
          className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-slate-800 bg-slate-900/95 px-2 py-1 text-[10px]"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-extrabold text-sky-200 tabular-nums">
              {w.progressBadge(
                Math.min(runState.currentIndex + 1, Math.max(1, runState.items.length)),
                runState.items.length,
              )}
            </span>
            {runState.resumedCompletedCount > 0 && (
              <span className="rounded bg-indigo-500/25 px-1.5 py-0.5 font-bold text-indigo-100 tabular-nums">
                {w.deckResumedBadge(runState.resumedCompletedCount, runState.deckSize)}
              </span>
            )}
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-bold text-slate-200 tabular-nums">
              {liveMetrics.accuracyPct}%
            </span>
            {liveMetrics.avgSec > 0 && (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-bold text-slate-300 tabular-nums">
                {w.avgSolveLabel(`${liveMetrics.avgSec.toFixed(1)}s`)}
              </span>
            )}
            {liveMetrics.ratio !== null && (
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-extrabold text-emerald-200 tabular-nums">
                {w.speedRatioBadge(liveMetrics.ratio)}
              </span>
            )}
            {isSprintExempt && (
              <span
                data-testid="woodpecker-arena-strk06"
                className="rounded bg-emerald-500/25 px-1.5 py-0.5 font-extrabold text-emerald-100"
              >
                {w.strk06ExemptBadge}
              </span>
            )}
          </div>

          <div
            id={ANCHORS.learnArenaTimer}
            role="timer"
            className={`flex shrink-0 items-center gap-1 font-mono text-[10px] font-bold tabular-nums ${
              bossRemainingSec !== null && bossRemainingSec <= 60
                ? 'text-rose-200'
                : 'text-amber-200'
            }`}
          >
            <span>{formatSolveTimeSec(itemElapsedMs)}</span>
            <span className="text-slate-500">·</span>
            <span>
              {bossRemainingSec !== null
                ? w.transfer546BossClockLabel(formatClockMmSs(bossRemainingSec))
                : windowRemainingSec !== null
                  ? formatCountdownSec(windowRemainingSec, lang)
                  : formatClockMmSs(runElapsedSec)}
            </span>
          </div>
        </div>

        <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

        {cycleNumber !== null && (
          <div
            id={ANCHORS.learnArenaWoodpeckerBatchBar}
            className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800 bg-slate-950/70 px-2 py-1 text-[10px]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="font-bold text-slate-200 tabular-nums">
                {w.batchBufferLabel(
                  runState.pendingBatchAttempts.length,
                  runState.batchSize,
                  runState.checkpointsSaved,
                )}
              </span>
              {runState.totalBlindGuesses > 0 && (
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-bold text-rose-200">
                  {w.antiGuessCountBadge(runState.totalBlindGuesses)}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={checkpointing || runState.pendingBatchAttempts.length === 0}
              onClick={() => void flushBatchCheckpoint(runState)}
              className="min-h-[24px] shrink-0 rounded-md border border-sky-400/60 bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {checkpointing ? w.checkpointSavingBtn : w.checkpointNowBtn}
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
          {isTransferBoss && (
            <div
              data-testid="wp546-cycle-gate-banner"
              data-cycle-gate-verified={String(singleDaySprintVerified)}
              className={`flex flex-wrap items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold ${
                singleDaySprintVerified
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                  : 'border-amber-400/60 bg-amber-500/15 text-amber-100'
              }`}
            >
              <span className="min-w-0 flex-1">
                {singleDaySprintVerified
                  ? w.transfer546BossBannerVerified
                  : w.transfer546BossBannerLocked}
              </span>
              {!singleDaySprintVerified && onOpenWoodpeckerDashboard && (
                <button
                  type="button"
                  onClick={() => onOpenWoodpeckerDashboard(6)}
                  className="min-h-[24px] shrink-0 rounded-md border border-amber-300 bg-amber-400/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-50 hover:bg-amber-400/35"
                >
                  {w.transfer546VerifyCycleBtn}
                </button>
              )}
            </div>
          )}

          {isRapidAuditModule && (
            <div
              data-testid="wp545-rapid-audit-banner"
              className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/10 px-2.5 py-1.5 text-[10px]"
            >
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-sky-100">⏱ {w.transfer545BannerTitle}</div>
                <div className="mt-0.5 font-semibold text-slate-200 tabular-nums">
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
                  className="min-h-[26px] shrink-0 rounded-md border border-sky-400 bg-sky-500/25 px-2 py-0.5 text-[10px] font-extrabold text-sky-50 hover:bg-sky-500/35"
                >
                  {w.transfer545LaunchRapidBtn}
                </button>
              )}
            </div>
          )}

          {bottleneckMode !== null && (
            <div
              data-testid="woodpecker-bottleneck-banner"
              className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-amber-100"
            >
              <div className="font-extrabold">
                🎯{' '}
                {bottleneckMode === 'outliers_over_15s'
                  ? w.bottleneck533Badge
                  : w.bottleneck522Badge}
              </div>
              <div className="mt-0.5 text-amber-100/90">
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

          {runState.blindGuessAlertActive && (
            <div
              role="status"
              aria-live="polite"
              data-testid="woodpecker-anti-guess-alert"
              className="rounded-lg border border-rose-400/70 bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-100"
            >
              {runState.consecutiveBlindGuesses >= 3
                ? w.antiGuessStreakBanner(
                    runState.consecutiveBlindGuesses,
                    runState.blindGuessPenaltyPts,
                  )
                : w.antiGuessBanner(
                    formatSolveTimeSec(runState.lastBlindGuessMs ?? 0),
                    WOODPECKER_BLIND_GUESS_PENALTY_PTS,
                    runState.consecutiveBlindGuesses,
                  )}
            </div>
          )}

          {isCompleted ? (
            <section
              id={ANCHORS.learnArenaResult}
              aria-label={w.resultPassedTitle}
              className="flex flex-col gap-2 rounded-xl border border-slate-700 bg-slate-800/90 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-slate-50">
                  {(sessionResult?.passedGate ?? localSummary.passedGate)
                    ? w.resultPassedTitle
                    : w.resultRetryTitle}
                </h2>
                <span className="rounded-full border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-xs font-extrabold text-amber-200">
                  {c.sandboxScoreSummary(
                    sessionResult?.score100 ?? localSummary.score100,
                    sessionResult?.stars ?? localSummary.stars,
                  )}
                </span>
              </div>

              <p className="text-xs font-semibold text-slate-200">
                {w.resultSummaryLine(
                  localSummary.solvedCount,
                  localSummary.totalCount,
                  localSummary.accuracyPct,
                  `${localSummary.avgSolveTimeSec.toFixed(1)}s`,
                )}
              </p>

              {localSummary.speedCompressionRatio !== null && (
                <p className="text-[11px] font-bold text-emerald-300">
                  {w.speedRatioBadge(localSummary.speedCompressionRatio)}
                </p>
              )}

              {isSprintExempt && (
                <p
                  data-testid="woodpecker-result-strk06"
                  className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100"
                >
                  {w.resultSprintExemptConfirmed}
                </p>
              )}

              {sessionResult?.unlockedPhaseIds.includes('phase_6') && (
                <div
                  role="status"
                  data-phase-unlocked="phase_6"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-100"
                >
                  <span>🎓 {w.transferPhase6UnlockedBanner}</span>
                  <button
                    type="button"
                    onClick={() => onBackToRoadmap('phase_6')}
                    className="min-h-[26px] shrink-0 rounded-md border border-emerald-300 bg-emerald-400/25 px-2 py-0.5 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-400/35"
                  >
                    {w.transferOpenPhase6Btn}
                  </button>
                </div>
              )}

              {sessionResult?.newlyUnlockedBadges &&
                sessionResult.newlyUnlockedBadges.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sessionResult.newlyUnlockedBadges.map((badge) => (
                      <span
                        key={badge.badgeId}
                        data-badge-unlocked={badge.badgeId}
                        className="rounded-full border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-100"
                      >
                        🏅 {badge.title[lang]}
                      </span>
                    ))}
                  </div>
                )}

              {localSummary.totalBlindGuesses > 0 && (
                <p className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-rose-200">
                  {w.resultPenaltyNote(
                    localSummary.totalBlindGuesses,
                    localSummary.blindGuessPenaltyPts,
                  )}
                </p>
              )}

              {submitting && (
                <p className="text-[11px] font-semibold text-sky-200">
                  {c.sandboxSavingResult}
                </p>
              )}
              {lockedPreview && (
                <p className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-amber-100">
                  {t.toasts.woodpeckerSessionLockedPreview}
                </p>
              )}
              {submitError && (
                <p className="rounded-lg border border-rose-400/50 bg-rose-500/15 px-2.5 py-1.5 text-[10px] font-semibold text-rose-100">
                  {t.toasts.woodpeckerSessionError}
                </p>
              )}

              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {onOpenWoodpeckerDashboard && (
                  <button
                    type="button"
                    onClick={() => onOpenWoodpeckerDashboard(cycleNumber ?? undefined)}
                    className="min-h-[30px] rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-3 py-1 text-[11px] font-extrabold text-emerald-100 hover:bg-emerald-500/30"
                  >
                    🪶 {w.openDashboardBtn}
                  </button>
                )}
                {sessionResult?.unlockedModuleIds?.[0] && onOpenModule && (
                  <button
                    type="button"
                    onClick={() => onOpenModule(sessionResult.unlockedModuleIds[0], 'lesson')}
                    className="min-h-[30px] rounded-lg border border-sky-400/70 bg-sky-500/20 px-3 py-1 text-[11px] font-extrabold text-sky-100 hover:bg-sky-500/30"
                  >
                    {c.sandboxNextModuleBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRestart}
                  className="min-h-[30px] rounded-lg border border-slate-600 bg-slate-700 px-3 py-1 text-[11px] font-bold text-slate-100 hover:bg-slate-600"
                >
                  {w.restartRunBtn}
                </button>
              </div>
            </section>
          ) : activeItem ? (
            <>
              <div className="rounded-xl border border-slate-700/80 bg-slate-800/80 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-1">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-300">
                      {w.zeroHintsLockedBadge}
                    </span>
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                      {c.turnToMoveLabel(playerColor)}
                    </span>
                    {activeItem.exercise.deckIndex !== null &&
                      activeItem.exercise.deckIndex !== undefined && (
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-300">
                          #{activeItem.exercise.deckIndex}/700
                        </span>
                      )}
                    {activeItem.priorTimeMs !== null && (
                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-200 tabular-nums">
                        {w.priorSolveTimeBadge(formatSolveTimeSec(activeItem.priorTimeMs))}
                      </span>
                    )}
                  </div>
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 tabular-nums">
                    Elo ~{activeItem.exercise.ratingBand}
                  </span>
                </div>

                <p className="mt-1.5 text-xs font-bold text-slate-100">
                  {activeItem.exercise.prompt[lang]}
                </p>

                {!mod.isDiagnosticMix && activeItem.exercise.themeTags.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {activeItem.exercise.themeTags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[9px] font-semibold text-slate-300"
                      >
                        {formatThemeTag(tag, lang)}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {stepBanner && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-lg border border-sky-400/50 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-bold text-sky-100"
                >
                  {w.stepBanner(stepBanner.playerSan, stepBanner.replySan)}
                </div>
              )}

              {activeItem.status === 'solved' && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100"
                >
                  {w.solvedBanner(
                    activeItem.lastMove?.san ?? '',
                    formatSolveTimeSec(activeItem.timeSpentMs),
                  )}
                </div>
              )}

              {activeItem.status === 'failed' && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-lg border border-amber-400/60 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-100"
                >
                  {w.missedBanner(activeItem.lastWrongMoveSan ?? '—', expectedFirstUci)}
                </div>
              )}

              <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-800 pt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {isItemActive ? (
                    <button
                      type="button"
                      onClick={handleSkipReveal}
                      className="min-h-[30px] rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/25"
                    >
                      {w.skipRevealBtn}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAdvance}
                      className="min-h-[30px] rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-3 py-1 text-[11px] font-extrabold text-emerald-100 hover:bg-emerald-500/30"
                    >
                      {isLastItem ? w.finishRunBtn : w.nextItemBtn}
                    </button>
                  )}

                  <button
                    type="button"
                    aria-pressed={activeItem.flaggedForVault}
                    onClick={() => setRunState((prev) => toggleWoodpeckerVaultFlag(prev))}
                    className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      activeItem.flaggedForVault
                        ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {activeItem.flaggedForVault
                      ? c.puzzleFlaggedVaultBtn
                      : c.puzzleFlagVaultBtn}
                  </button>
                </div>

                <span className="text-[10px] font-semibold text-slate-400">
                  {c.statusLabels[progress.status]}
                </span>
              </div>
            </>
          ) : null}
        </div>
      </aside>
    </main>
  );
}
