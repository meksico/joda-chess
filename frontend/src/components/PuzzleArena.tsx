import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import { FILES, RANKS } from '../domain/boardGeometry';
import type { ArrowHint, SquareCoord } from '../domain/chessTypes';
import {
  advanceToNextPuzzle,
  applyModuleTimeout,
  applyPuzzleItemTimeout,
  buildPuzzleHintArrow,
  createPuzzleSession,
  formatThemeTag,
  getActivePuzzleItem,
  getPuzzleLegalTargets,
  isPuzzleHintAvailable,
  isSlowPuzzleSolve,
  requestPuzzleHint,
  revealSolutionAndSkipPuzzle,
  submitPuzzleMove,
  summarizePuzzleSession,
  toggleVaultFlag,
  willFlagForMistakeVault,
  type PuzzleSessionState,
} from '../domain/puzzleRunner';
import { analyzePosition } from '../domain/tacticalFacts';
import { CurriculumGateLockedError, type ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { LearnTab, PhaseId } from '../shared/routes';
import type {
  CurriculumPhaseSpec,
  CurriculumSessionCreateRequest,
  CurriculumSessionResponse,
  Lang,
  ModuleSpec,
  GamificationSummaryResponse,
  NewlyUnlockedBadge,
  PuzzleExerciseSpec,
  ToastTone,
  UserModuleProgress,
  VisualAidsState,
} from '../shared/types';
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
import { FatigueBanner } from './FatigueBanner';
import { LearnArenaPanelTabs } from './LearnArenaChrome';
import type { SettingsTab } from './SettingsModal';

export interface PuzzleArenaProps {
  t: CopyDictionary;
  lang: Lang;
  phase: CurriculumPhaseSpec;
  module: ModuleSpec;
  progress: UserModuleProgress;
  exercises: readonly PuzzleExerciseSpec[];
  mistakeVaultExerciseIds: readonly string[];
  visualAids: VisualAidsState;
  api: ApiPort;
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

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildPuzzleSessionId(moduleId: string, runNumber: number): string {
  const nonce = Math.random().toString(36).slice(2, 8);
  return `psess-${moduleId.replace(/[^a-zA-Z0-9_-]/g, '')}-${runNumber}-${nonce}`;
}

export function PuzzleArena({
  t,
  lang,
  phase,
  module: mod,
  progress,
  exercises,
  mistakeVaultExerciseIds,
  visualAids,
  api,
  gamificationSummary = null,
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
}: PuzzleArenaProps) {
  void _onBackToBoard;
  const [sessionState, setSessionState] = useState<PuzzleSessionState>(() =>
    createPuzzleSession(mod, exercises),
  );
  const [selectedSquare, setSelectedSquare] = useState<SquareCoord | null>(null);
  const [moduleElapsedSec, setModuleElapsedSec] = useState<number>(0);
  const [itemElapsedSec, setItemElapsedSec] = useState<number>(0);
  const [runCounter, setRunCounter] = useState<number>(1);
  const [stepBanner, setStepBanner] = useState<{ playerSan: string; replySan: string } | null>(
    null,
  );
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sessionResult, setSessionResult] = useState<CurriculumSessionResponse | null>(null);
  const [lockedPreview, setLockedPreview] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<boolean>(false);

  const sessionStartedAtRef = useRef<number>(Date.now());
  const itemStartedAtRef = useRef<number>(Date.now());
  const activeSessionIdRef = useRef<string>(buildPuzzleSessionId(mod.moduleId, 1));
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

  const exerciseSignature = useMemo(
    () => exercises.map((ex) => ex.exerciseId).join('|'),
    [exercises],
  );
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;
  const modRef = useRef(mod);
  modRef.current = mod;
  const lastInitKeyRef = useRef<string>(`${mod.moduleId}::${exerciseSignature}`);

  // Reset cleanly only when moduleId or drawn exerciseIds actually change
  useEffect(() => {
    const nextKey = `${mod.moduleId}::${exerciseSignature}`;
    if (lastInitKeyRef.current === nextKey) {
      return;
    }
    lastInitKeyRef.current = nextKey;
    const now = Date.now();
    sessionStartedAtRef.current = now;
    itemStartedAtRef.current = now;
    activeSessionIdRef.current = buildPuzzleSessionId(mod.moduleId, 1);
    submittedSessionIdRef.current = null;
    setSessionState(createPuzzleSession(modRef.current, exercisesRef.current));
    setSelectedSquare(null);
    setModuleElapsedSec(0);
    setItemElapsedSec(0);
    setRunCounter(1);
    setStepBanner(null);
    setSubmitting(false);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
  }, [mod.moduleId, exerciseSignature]);

  useEffect(() => {
    return () => {
      if (soundFxRef.current) {
        soundFxRef.current.dispose();
        soundFxRef.current = null;
      }
    };
  }, []);

  const activeItem = getActivePuzzleItem(sessionState);
  const isCompleted = sessionState.sessionStatus === 'completed';
  const isItemActive = !isCompleted && activeItem?.status === 'active';
  const moduleTimeLimitSec = sessionState.moduleTimeLimitSec;
  const itemTimeLimitSec = activeItem?.exercise.timeLimitSec ?? null;
  const vaultPrioritySet = useMemo(
    () => new Set(mistakeVaultExerciseIds),
    [mistakeVaultExerciseIds],
  );

  // Live module + per-puzzle timer enforcement (REQ-CURR-002)
  useEffect(() => {
    if (isCompleted) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      const now = Date.now();
      const nextModuleSec = Math.floor((now - sessionStartedAtRef.current) / 1000);
      const nextItemMs = now - itemStartedAtRef.current;
      const nextItemSec = Math.floor(nextItemMs / 1000);

      setModuleElapsedSec(nextModuleSec);
      if (isItemActive) {
        setItemElapsedSec(nextItemSec);
      }

      if (moduleTimeLimitSec !== null && nextModuleSec >= moduleTimeLimitSec) {
        setSelectedSquare(null);
        setStepBanner(null);
        setSessionState((prev) => applyModuleTimeout(prev, nextItemMs, nextModuleSec));
        onNotifyRef.current(tRef.current.toasts.puzzleModuleTimedOut, 'warning');
        return;
      }

      if (isItemActive && itemTimeLimitSec !== null && nextItemSec >= itemTimeLimitSec) {
        setSelectedSquare(null);
        setStepBanner(null);
        setSessionState((prev) => applyPuzzleItemTimeout(prev, nextItemMs));
        playSound('blunder');
        onNotifyRef.current(tRef.current.toasts.puzzleItemTimedOut, 'warning');
      }
    }, 500);

    return () => {
      window.clearInterval(timer);
    };
  }, [isCompleted, isItemActive, itemTimeLimitSec, moduleTimeLimitSec, playSound]);

  const localSummary = useMemo(() => {
    const durationSec = Math.max(
      1,
      sessionState.totalElapsedSec || moduleElapsedSec,
    );
    return summarizePuzzleSession(sessionState, mod, durationSec);
  }, [mod, moduleElapsedSec, sessionState]);

  const submitFinishedSession = useCallback(
    async (finishedState: PuzzleSessionState) => {
      const sessionId = activeSessionIdRef.current;
      const durationSec = Math.max(
        1,
        finishedState.totalElapsedSec ||
          Math.round((Date.now() - sessionStartedAtRef.current) / 1000),
      );
      const summary = summarizePuzzleSession(finishedState, mod, durationSec);
      const payload: CurriculumSessionCreateRequest = {
        sessionId,
        moduleId: mod.moduleId,
        durationSec,
        hintsUsed: summary.totalHintsUsed,
        completedLesson: true,
        attempts: summary.attempts,
      };

      setSubmitting(true);
      setSubmitError(false);
      setLockedPreview(false);

      try {
        const res = await api.submitCurriculumSession(payload);
        setSessionResult(res);
        onProgressUpdatedRef.current(res.progress);
        if (res.newlyUnlockedBadges && res.newlyUnlockedBadges.length > 0 && onBadgesUnlockedRef.current) {
          onBadgesUnlockedRef.current(res.newlyUnlockedBadges);
        } else {
          onRefreshGamificationRef.current?.();
          onNotifyRef.current(
            tRef.current.toasts.puzzleSessionSaved(res.score100, res.stars, res.passedGate),
            res.passedGate ? 'success' : 'warning',
          );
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
    [api, mod],
  );

  // Auto-submit once per completed run (idempotent via sessionId)
  useEffect(() => {
    if (!isCompleted || sessionState.items.length === 0) {
      return;
    }
    const sessionId = activeSessionIdRef.current;
    if (submittedSessionIdRef.current === sessionId) {
      return;
    }
    submittedSessionIdRef.current = sessionId;
    void submitFinishedSession(sessionState);
  }, [isCompleted, sessionState, submitFinishedSession]);

  const boardFen = activeItem?.currentFen ?? '4k3/8/8/8/8/8/8/4K3 w - - 0 1';

  const tacticalSummary = useMemo(() => {
    try {
      return analyzePosition(boardFen);
    } catch {
      return analyzePosition('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    }
  }, [boardFen]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !isItemActive) {
      return [];
    }
    return getPuzzleLegalTargets(boardFen, selectedSquare);
  }, [boardFen, isItemActive, selectedSquare]);

  const activeArrows: ArrowHint[] = useMemo(() => {
    if (!activeItem) {
      return [];
    }
    const arrow = buildPuzzleHintArrow(activeItem);
    return arrow ? [arrow] : [];
  }, [activeItem]);

  const boardVisualAids: VisualAidsState = useMemo(() => {
    if (sessionState.isDiagnosticMix) {
      // Diagnostic mixes suppress hanging halos & A/D hints so tactics stay unlabeled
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
  }, [sessionState.isDiagnosticMix, visualAids]);

  const handleTapSquare = (square: SquareCoord) => {
    if (!activeItem || !isItemActive) {
      return;
    }

    if (selectedSquare && legalTargets.includes(square)) {
      const solveTimeMs = Date.now() - itemStartedAtRef.current;
      const outcome = submitPuzzleMove(sessionState, selectedSquare, square, solveTimeMs);
      setSelectedSquare(null);

      if (outcome.kind === 'illegal') {
        return;
      }

      setSessionState(outcome.state);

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
    if (occupant && occupant.color === activeItem.exercise.playerColor && occupant.color === tacticalSummary.turn) {
      setSelectedSquare(square);
      return;
    }

    setSelectedSquare(null);
  };

  const handleHint = () => {
    const res = requestPuzzleHint(sessionState);
    if (!res.applied) {
      return;
    }
    setSessionState(res.state);
    onNotify(t.toasts.puzzleHintRevealed, 'info');
  };

  const handleSkip = () => {
    const solveTimeMs = Date.now() - itemStartedAtRef.current;
    setSelectedSquare(null);
    setStepBanner(null);
    setSessionState((prev) => revealSolutionAndSkipPuzzle(prev, solveTimeMs));
    playSound('blunder');
  };

  const handleToggleVaultFlag = () => {
    if (!activeItem) {
      return;
    }
    const nextFlagged = !activeItem.flaggedForVault;
    setSessionState((prev) => toggleVaultFlag(prev));
    onNotify(t.toasts.puzzleVaultFlagged(nextFlagged), 'info');
  };

  const handleNextOrFinish = () => {
    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - sessionStartedAtRef.current) / 1000),
    );
    setSelectedSquare(null);
    setStepBanner(null);
    itemStartedAtRef.current = Date.now();
    setItemElapsedSec(0);
    setSessionState((prev) => advanceToNextPuzzle(prev, elapsedSec));
  };

  const handleRestartSet = () => {
    const nextRun = runCounter + 1;
    const now = Date.now();
    sessionStartedAtRef.current = now;
    itemStartedAtRef.current = now;
    activeSessionIdRef.current = buildPuzzleSessionId(mod.moduleId, nextRun);
    submittedSessionIdRef.current = null;
    setRunCounter(nextRun);
    setSessionState(createPuzzleSession(mod, exercises));
    setSelectedSquare(null);
    setModuleElapsedSec(0);
    setItemElapsedSec(0);
    setStepBanner(null);
    setSubmitting(false);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
    onNotify(t.toasts.puzzleRestarted, 'info');
  };

  const c = t.curriculum;
  const totalPuzzles = sessionState.items.length;
  const isLastPuzzle = sessionState.currentIndex >= totalPuzzles - 1;
  const hintAvailable = isPuzzleHintAvailable(sessionState);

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
  const displayedRemedialIds = sessionResult
    ? sessionResult.remedialModuleIds
    : localSummary.remedialModuleIds;
  const nextUnlockedModuleId = sessionResult?.unlockedModuleIds[0] ?? null;

  const localGateReasonText = useMemo(() => {
    if (localSummary.gateReasonKey === 'hints_exceeded') {
      return c.puzzleGateLocalReasons.hints_exceeded(
        localSummary.gateDetailValue ?? localSummary.totalHintsUsed,
        localSummary.gateRequiredValue ?? 0,
      );
    }
    if (localSummary.gateReasonKey === 'time_exceeded') {
      return c.puzzleGateLocalReasons.time_exceeded(
        localSummary.gateDetailValue ?? moduleElapsedSec,
        localSummary.gateRequiredValue ?? moduleTimeLimitSec ?? 900,
      );
    }
    if (localSummary.gateReasonKey === 'accuracy_below_min') {
      return c.puzzleGateLocalReasons.accuracy_below_min(
        localSummary.gateDetailValue ?? localSummary.accuracyPct,
        localSummary.gateRequiredValue ?? mod.exitGate.minAccuracyPct ?? 80,
      );
    }
    if (localSummary.gateReasonKey === 'score_below_min') {
      return c.puzzleGateLocalReasons.score_below_min(
        localSummary.gateDetailValue ?? localSummary.score100,
        localSummary.gateRequiredValue ?? mod.exitGate.minScore100 ?? 60,
      );
    }
    return c.puzzleGateLocalReasons.passed;
  }, [c.puzzleGateLocalReasons, localSummary, mod.exitGate.minAccuracyPct, mod.exitGate.minScore100, moduleElapsedSec, moduleTimeLimitSec]);

  const expectedFirstUci =
    activeItem?.exercise.solutionTree.uciMoves[activeItem.plyIndex] ??
    activeItem?.exercise.solutionTree.uciMoves[0] ??
    '';

  const boardVisibleFiles = useMemo(
    () => (activeItem?.exercise.playerColor === 'b' ? [...FILES].reverse() : FILES),
    [activeItem?.exercise.playerColor],
  );
  const boardVisibleRanks = useMemo(
    () => (activeItem?.exercise.playerColor === 'b' ? [...RANKS].reverse() : RANKS),
    [activeItem?.exercise.playerColor],
  );

  return (
    <main
      id={ANCHORS.learnArena}
      aria-label={c.puzzleArenaAria}
      className="arena-shell"
    >
      <AppTopBar
        t={t}
        lang={lang}
        gamificationSummary={gamificationSummary}
        onToggleLang={onToggleLang}
        onOpenSettings={onOpenSettings}
        leftSlot={
          <>
            <button
              type="button"
              onClick={() => onBackToRoadmap(phase.phaseId)}
              className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-2 text-[10px] font-bold"
            >
              {c.learnBackRoadmap}
            </button>
            <div className="flex min-w-0 items-center gap-1 truncate rounded-full border border-white/15 bg-white/[0.08] px-2 py-0.5 text-[10px] font-bold text-slate-100">
              <span className="truncate text-sky-200">{mod.code}</span>
              <span className="text-white/40">·</span>
              <span className="shrink-0 text-slate-200">
                {c.puzzleProgressBadge(
                  Math.min(sessionState.currentIndex + 1, Math.max(1, totalPuzzles)),
                  totalPuzzles,
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={handleRestartSet}
              aria-label={c.sandboxRestartBtn}
              className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-2 text-[10px] font-bold"
            >
              {t.unifiedRestartBtn}
            </button>
          </>
        }
      />

      <div className="arena-stage">
        <div className="arena-stage__grid">
          <section className="arena-board-zone">
            <ChessBoard
              t={t}
              tacticalSummary={tacticalSummary}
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
              onTapSquare={handleTapSquare}
              onClearSelection={() => setSelectedSquare(null)}
              boardId={ANCHORS.learnArenaBoard}
              arrowsId={ANCHORS.learnArenaArrows}
              ariaLabel={c.puzzleBoardAria}
              visibleFiles={boardVisibleFiles}
              visibleRanks={boardVisibleRanks}
            />
          </section>

          <aside className="arena-panel-card">
            <LearnArenaPanelTabs
              activeTab="practice"
              tabsAriaLabel={c.learnTabsAria}
              lessonLabel={c.learnTabLesson}
              practiceLabel={c.learnTabPractice}
              lessonControlsId={ANCHORS.learnArenaLesson}
              practiceControlsId={ANCHORS.learnArenaPractice}
              onChangeTab={onChangeTab}
            />

            <div className="arena-panel-subbar flex shrink-0 flex-wrap items-center justify-between gap-1 px-2.5 py-1.5 text-[10px]">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-extrabold arena-text">{mod.title[lang]}</span>
                {sessionState.isDiagnosticMix ? (
                  <span className="arena-card--danger shrink-0 rounded border px-1.5 py-0.5 font-extrabold">
                    {c.diagnosticNoHintsBadge}
                  </span>
                ) : (
                  <span className="arena-card--purple shrink-0 rounded border px-1.5 py-0.5 font-bold">
                    {c.modeLabels[mod.primaryMode]}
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
                        ? 'arena-card--danger'
                        : 'arena-card--info'
                    }`}
                  >
                    {c.puzzleModuleTimerLabel(moduleClockText)}
                  </span>
                )}
                {!isCompleted && (
                  <span
                    className={`rounded border px-1.5 py-0.5 ${
                      itemTimeLimitSec !== null && itemTimeLimitSec - itemElapsedSec <= 10
                        ? 'arena-card--warning'
                        : 'arena-panel-badge'
                    }`}
                  >
                    {c.puzzleItemTimerLabel(itemClockText)}
                  </span>
                )}
                <span
                  aria-label={c.starsAria(progress.stars)}
                  className="arena-text-star hidden font-sans font-bold sm:inline"
                >
                  {'★'.repeat(progress.stars)}
                  {'☆'.repeat(Math.max(0, 3 - progress.stars))}
                </span>
              </div>
            </div>

            <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

            <div
              id={ANCHORS.learnArenaPractice}
              role="tabpanel"
              aria-label={c.learnTabPractice}
              className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 py-2"
            >
              <section
                id={ANCHORS.learnArenaPuzzle}
                aria-label={c.puzzleArenaAria}
                className="flex flex-col gap-2"
              >
                {/* Compact progress pill strip across items */}
                <div className="flex flex-wrap items-center gap-1" aria-label={c.puzzleArenaAria}>
                  {sessionState.items.map((item, idx) => {
                    const isCurrent = !isCompleted && idx === sessionState.currentIndex;
                    let pillClass = 'arena-panel-badge';
                    if (item.status === 'solved') {
                      pillClass =
                        item.mistakesCount === 0
                          ? 'arena-card--success border'
                          : 'arena-card--warning border';
                    } else if (item.status === 'failed' || item.status === 'timed_out') {
                      pillClass = 'arena-card--danger border';
                    } else if (isCurrent) {
                      pillClass = 'arena-card--info border';
                    }
                    return (
                      <span
                        key={item.exercise.exerciseId}
                        data-puzzle-pill={item.status}
                        className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${pillClass}`}
                      >
                        #{idx + 1}
                        {item.status === 'solved'
                          ? ' ✓'
                          : item.status === 'failed' || item.status === 'timed_out'
                            ? ' ✕'
                            : ''}
                      </span>
                    );
                  })}
                </div>

                {!isCompleted && activeItem && (
                  <div
                    id={ANCHORS.learnArenaPuzzleStatus}
                    className="arena-surface-card p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <p className="min-w-0 flex-1 text-[11px] font-semibold arena-text">
                        {activeItem.exercise.prompt[lang]}
                      </p>
                      <span className="arena-panel-badge shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold">
                        {c.turnToMoveLabel(activeItem.exercise.playerColor)}
                      </span>
                    </div>

                    {/* Guided mode shows theme tags; Diagnostic Mix hides theme tags (REQ-CURR-002) */}
                    {!sessionState.isDiagnosticMix && activeItem.exercise.themeTags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        {activeItem.exercise.themeTags.map((tag) => (
                          <span
                            key={tag}
                            data-theme-tag={tag}
                            className="arena-card--purple rounded border px-1.5 py-0.5 text-[9px] font-bold"
                          >
                            {formatThemeTag(tag, lang)}
                          </span>
                        ))}
                        {vaultPrioritySet.has(activeItem.exercise.exerciseId) && (
                          <span className="arena-card--warning rounded border px-1.5 py-0.5 text-[9px] font-extrabold">
                            {c.puzzleVaultPriorityBadge}
                          </span>
                        )}
                      </div>
                    )}

                    {sessionState.isDiagnosticMix && (
                      <p className="arena-card--danger mt-1.5 rounded-md border px-2 py-1 text-[10px] font-semibold">
                        {c.puzzleDiagnosticBlindBanner}
                      </p>
                    )}

                    {!sessionState.isDiagnosticMix &&
                      activeItem.hintRevealed &&
                      activeItem.exercise.hintText && (
                        <p
                          role="status"
                          className="arena-card--info mt-1.5 rounded-lg border px-2 py-1 text-[10px] font-semibold"
                        >
                          {activeItem.exercise.hintText[lang]}
                        </p>
                      )}

                    {stepBanner && activeItem.status === 'active' && (
                      <p
                        role="status"
                        className="arena-card--success mt-1.5 rounded-lg border px-2 py-1 text-[10px] font-bold"
                      >
                        {c.puzzleStepBanner(stepBanner.playerSan, stepBanner.replySan)}
                      </p>
                    )}

                    {activeItem.status === 'active' && activeItem.lastWrongMoveSan && (
                      <p
                        role="status"
                        className="arena-card--warning mt-1.5 rounded-lg border px-2 py-1 text-[10px] font-bold"
                      >
                        {c.puzzleWrongRetryBanner(activeItem.lastWrongMoveSan)}
                      </p>
                    )}

                    {activeItem.status === 'solved' && (
                      <div
                        role="status"
                        className="arena-card--success mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[10px] font-bold"
                      >
                        <span>
                          {c.puzzleSolvedBanner(
                            activeItem.lastMove?.san ?? '',
                            activeItem.matchedAltMove,
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={handleNextOrFinish}
                          className="arena-btn--primary shrink-0 rounded-md px-2.5 py-0.5 text-[10px] font-extrabold"
                        >
                          {isLastPuzzle ? c.puzzleFinishBtn : c.puzzleNextBtn}
                        </button>
                      </div>
                    )}

                    {activeItem.status === 'failed' && (
                      <div
                        role="status"
                        className="arena-card--danger mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[10px] font-bold"
                      >
                        <span>
                          {c.puzzleDiagnosticMissedBanner(
                            activeItem.lastWrongMoveSan ?? '—',
                            expectedFirstUci,
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={handleNextOrFinish}
                          className="arena-btn--danger shrink-0 rounded-md px-2.5 py-0.5 text-[10px] font-extrabold"
                        >
                          {isLastPuzzle ? c.puzzleFinishBtn : c.puzzleNextBtn}
                        </button>
                      </div>
                    )}

                    {activeItem.status === 'timed_out' && (
                      <div
                        role="status"
                        className="arena-card--warning mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[10px] font-bold"
                      >
                        <span>{c.puzzleTimedOutBanner(expectedFirstUci)}</span>
                        <button
                          type="button"
                          onClick={handleNextOrFinish}
                          className="arena-btn--primary shrink-0 rounded-md px-2.5 py-0.5 text-[10px] font-extrabold"
                        >
                          {isLastPuzzle ? c.puzzleFinishBtn : c.puzzleNextBtn}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {isCompleted && (
                  <section
                    id={ANCHORS.learnArenaResult}
                    aria-label={
                      displayedPassedGate ? c.puzzleResultTitlePassed : c.puzzleResultTitleReset
                    }
                    className={`rounded-xl border p-2.5 ${
                      displayedPassedGate
                        ? 'arena-card--success'
                        : 'arena-card--danger'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                            displayedPassedGate
                              ? 'arena-card--success border'
                              : 'arena-card--danger border'
                          }`}
                        >
                          {displayedPassedGate ? c.puzzleGatePassedBadge : c.puzzleGateResetBadge}
                        </span>
                        <h2 className="text-xs font-extrabold">
                          {displayedPassedGate
                            ? c.puzzleResultTitlePassed
                            : c.puzzleResultTitleReset}
                        </h2>
                      </div>
                      <span className="arena-panel-badge arena-text-star rounded-full px-2 py-0.5 text-[10px] font-extrabold">
                        {c.sandboxScoreSummary(displayedScore, displayedStars)}
                      </span>
                    </div>

                    <p className="mt-1 text-[11px] font-semibold arena-text">
                      {c.puzzleAccuracyLine(
                        displayedAccuracy,
                        localSummary.solvedCount,
                        localSummary.totalCount,
                        localSummary.firstTryAccuracyPct,
                      )}
                    </p>

                    {submitting && (
                      <p className="mt-1 text-[10px] font-semibold arena-text-info">
                        {c.sandboxSavingResult}
                      </p>
                    )}

                    <p
                      className={`mt-1 text-[10px] font-semibold ${
                        displayedPassedGate ? 'arena-text-success' : 'arena-text-danger'
                      }`}
                    >
                      {sessionResult ? sessionResult.gateReason : localGateReasonText}
                    </p>

                    {lockedPreview && (
                      <p className="mt-1 text-[10px] font-semibold arena-text-warning">
                        {c.sandboxLockedPreviewNote}
                      </p>
                    )}

                    {submitError && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void submitFinishedSession(sessionState)}
                          className="arena-btn--danger rounded-md px-2 py-0.5 text-[10px] font-bold"
                        >
                          {c.roadmapRetryBtn}
                        </button>
                      </div>
                    )}

                    <p className="mt-1.5 text-[10px] font-semibold arena-text-warning">
                      {c.puzzleVaultQueueSummary(localSummary.vaultFlaggedIds.length)}
                    </p>

                    {/* Compact per-puzzle solve time & Mistake Vault breakdown */}
                    <ul className="mt-1.5 flex flex-col gap-1 text-[10px]">
                      {sessionState.items.map((item, idx) => {
                        const slow = isSlowPuzzleSolve(
                          item.solveTimeMs,
                          item.timedOut,
                          item.exercise.timeLimitSec,
                        );
                        const inVault = willFlagForMistakeVault(item);
                        return (
                          <li
                            key={item.exercise.exerciseId}
                            className="arena-surface-subtle flex items-center justify-between gap-2 rounded px-2 py-0.5"
                          >
                            <span className="truncate font-semibold arena-text">
                              #{idx + 1} ·{' '}
                              {item.status === 'solved'
                                ? c.puzzleStatusSolved
                                : item.status === 'timed_out'
                                  ? c.puzzleStatusTimedOut
                                  : c.puzzleStatusMissed}
                              {item.mistakesCount > 0 ? ` (${item.mistakesCount}✕)` : ''}
                            </span>
                            <span className="flex shrink-0 items-center gap-1 font-mono text-[9px] arena-text-muted">
                              {slow && (
                                <span className="arena-card--warning rounded border px-1">
                                  {c.puzzleSlowBadge}
                                </span>
                              )}
                              {inVault && (
                                <span className="arena-card--danger rounded border px-1">
                                  Vault
                                </span>
                              )}
                              <span>{c.puzzleItemTimeSec(item.solveTimeMs)}</span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>

                    {displayedRemedialIds.length > 0 && onOpenModule && (
                      <div className="mt-2 flex flex-col gap-1">
                        <span className="text-[10px] font-bold arena-text-soft">
                          {c.puzzleRemedialHeading}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {displayedRemedialIds.map((remId) => (
                            <button
                              key={remId}
                              type="button"
                              onClick={() => onOpenModule(remId, 'lesson')}
                              className="arena-btn--active-warning rounded-md px-2 py-0.5 text-[10px] font-bold"
                            >
                              {remId.toUpperCase()} →
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleRestartSet}
                        className="arena-btn--info min-h-[26px] rounded-lg px-2.5 py-1 text-[10px] font-extrabold"
                      >
                        {c.puzzleRestartBtn}
                      </button>

                      {localSummary.vaultFlaggedIds.length > 0 && onOpenMistakeVault && (
                        <button
                          type="button"
                          onClick={() => onOpenMistakeVault(mod.moduleId)}
                          className="arena-btn--active-warning min-h-[26px] rounded-lg px-2.5 py-1 text-[10px] font-extrabold"
                        >
                          {c.puzzleOpenVaultBtn}
                        </button>
                      )}

                      {nextUnlockedModuleId && onOpenModule && (
                        <button
                          type="button"
                          onClick={() => onOpenModule(nextUnlockedModuleId, 'lesson')}
                          className="arena-btn--primary min-h-[26px] rounded-lg px-2.5 py-1 text-[10px] font-extrabold"
                        >
                          {c.sandboxNextModuleBtn}
                        </button>
                      )}
                    </div>
                  </section>
                )}

                <div className="arena-surface-subtle p-2 text-[10px] arena-text-muted">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span>
                      {sessionState.isDiagnosticMix && moduleTimeLimitSec !== null
                        ? c.puzzleGateDiagnosticRequirement(
                            mod.exitGate.minAccuracyPct ?? 80,
                            Math.round(moduleTimeLimitSec / 60),
                          )
                        : c.formatGateRule(mod.exitGate)}
                    </span>
                    <span>
                      {c.rubricSummary(
                        mod.exitGate.starRubric.oneStarMin,
                        mod.exitGate.starRubric.twoStarMin,
                        mod.exitGate.starRubric.threeStarMin,
                      )}
                    </span>
                  </div>
                  {activeItem && activeItem.moveHistory.length > 0 && !isCompleted && (
                    <p className="mt-1 truncate font-mono text-[10px] arena-text-soft">
                      {activeItem.moveHistory.join(' ')}
                    </p>
                  )}
                </div>
              </section>
            </div>

            <footer className="arena-panel-footer compact-coach-footer flex shrink-0 items-center justify-between gap-1 px-2 py-1.5">
              <button
                type="button"
                onClick={() => onChangeTab('lesson')}
                className="arena-btn min-h-[26px] shrink-0 rounded-md px-1.5 text-[9px] font-bold sm:px-2 sm:text-[10px]"
              >
                {`← ${c.learnTabLesson}`}
              </button>

              <div className="flex min-w-0 shrink-0 items-center gap-1">
                {!isCompleted && activeItem && (
                  <button
                    type="button"
                    aria-pressed={activeItem.flaggedForVault}
                    onClick={handleToggleVaultFlag}
                    className={`min-h-[26px] rounded-md px-1.5 text-[9px] font-bold sm:px-2 sm:text-[10px] ${
                      activeItem.flaggedForVault
                        ? 'arena-btn--active-warning'
                        : 'arena-btn'
                    }`}
                  >
                    {activeItem.flaggedForVault ? c.puzzleFlaggedVaultBtn : c.puzzleFlagVaultBtn}
                  </button>
                )}

                {isItemActive && !sessionState.isDiagnosticMix && (
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="arena-btn min-h-[26px] rounded-md px-1.5 text-[9px] font-bold sm:px-2 sm:text-[10px]"
                  >
                    {c.puzzleSkipBtn}
                  </button>
                )}

                {!isCompleted && !sessionState.isDiagnosticMix && sessionState.hintsAllowedPerPuzzle > 0 && (
                  <button
                    type="button"
                    disabled={!hintAvailable}
                    onClick={handleHint}
                    className="arena-btn--info min-h-[26px] rounded-md px-1.5 text-[9px] font-bold disabled:opacity-45 sm:px-2 sm:text-[10px]"
                  >
                    {activeItem && activeItem.hintsUsed >= sessionState.hintsAllowedPerPuzzle
                      ? c.puzzleHintUsedBadge
                      : c.puzzleHintRemainingBtn(
                          Math.max(
                            0,
                            sessionState.hintsAllowedPerPuzzle - (activeItem?.hintsUsed ?? 0),
                          ),
                          sessionState.hintsAllowedPerPuzzle,
                        )}
                  </button>
                )}
              </div>
            </footer>
          </aside>
        </div>
      </div>
    </main>
  );
}
