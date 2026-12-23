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
  NewlyUnlockedBadge,
  PuzzleExerciseSpec,
  ToastTone,
  UserModuleProgress,
  VisualAidsState,
} from '../shared/types';
import { ChessBoard } from './ChessBoard';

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
}: PuzzleArenaProps) {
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
            <span className="text-slate-400">·</span>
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

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-sky-500/25 bg-sky-500/10 px-2 py-1 text-[10px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-extrabold text-slate-100">{mod.title[lang]}</span>
            {sessionState.isDiagnosticMix ? (
              <span className="shrink-0 rounded bg-rose-500/25 px-1.5 py-0.5 font-extrabold text-rose-100">
                {c.diagnosticNoHintsBadge}
              </span>
            ) : (
              <span className="shrink-0 rounded bg-indigo-500/25 px-1.5 py-0.5 font-bold text-indigo-100">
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
                    ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                    : 'border-sky-500/60 bg-slate-900 text-sky-200'
                }`}
              >
                {c.puzzleModuleTimerLabel(moduleClockText)}
              </span>
            )}
            {!isCompleted && (
              <span
                className={`rounded border px-1.5 py-0.5 ${
                  itemTimeLimitSec !== null && itemTimeLimitSec - itemElapsedSec <= 10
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
            id={ANCHORS.learnArenaPuzzle}
            aria-label={c.puzzleArenaAria}
            className="flex flex-col gap-2"
          >
            {/* Compact progress pill strip across items */}
            <div className="flex flex-wrap items-center gap-1" aria-label={c.puzzleArenaAria}>
              {sessionState.items.map((item, idx) => {
                const isCurrent = !isCompleted && idx === sessionState.currentIndex;
                let pillClass = 'border-slate-700 bg-slate-800 text-slate-400';
                if (item.status === 'solved') {
                  pillClass =
                    item.mistakesCount === 0
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                      : 'border-amber-400/70 bg-amber-500/20 text-amber-100';
                } else if (item.status === 'failed' || item.status === 'timed_out') {
                  pillClass = 'border-rose-400/70 bg-rose-500/20 text-rose-100';
                } else if (isCurrent) {
                  pillClass = 'border-sky-400 bg-sky-500/25 text-sky-50';
                }
                return (
                  <span
                    key={item.exercise.exerciseId}
                    data-puzzle-pill={item.status}
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold ${pillClass}`}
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
                className="rounded-xl border border-slate-700/80 bg-slate-800/85 p-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="min-w-0 flex-1 text-[11px] font-semibold text-slate-100">
                    {activeItem.exercise.prompt[lang]}
                  </p>
                  <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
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
                        className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold text-indigo-200"
                      >
                        {formatThemeTag(tag, lang)}
                      </span>
                    ))}
                    {vaultPrioritySet.has(activeItem.exercise.exerciseId) && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-200">
                        {c.puzzleVaultPriorityBadge}
                      </span>
                    )}
                  </div>
                )}

                {sessionState.isDiagnosticMix && (
                  <p className="mt-1.5 rounded-md border border-rose-400/40 bg-rose-500/10 px-2 py-1 text-[10px] font-semibold text-rose-100">
                    {c.puzzleDiagnosticBlindBanner}
                  </p>
                )}

                {!sessionState.isDiagnosticMix &&
                  activeItem.hintRevealed &&
                  activeItem.exercise.hintText && (
                    <p
                      role="status"
                      className="mt-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-2 py-1 text-[10px] font-semibold text-sky-100"
                    >
                      {activeItem.exercise.hintText[lang]}
                    </p>
                  )}

                {stepBanner && activeItem.status === 'active' && (
                  <p
                    role="status"
                    className="mt-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-100"
                  >
                    {c.puzzleStepBanner(stepBanner.playerSan, stepBanner.replySan)}
                  </p>
                )}

                {activeItem.status === 'active' && activeItem.lastWrongMoveSan && (
                  <p
                    role="status"
                    className="mt-1.5 rounded-lg border border-amber-400/60 bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-100"
                  >
                    {c.puzzleWrongRetryBanner(activeItem.lastWrongMoveSan)}
                  </p>
                )}

                {activeItem.status === 'solved' && (
                  <div
                    role="status"
                    className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/70 bg-emerald-500/15 px-2 py-1.5 text-[10px] font-bold text-emerald-100"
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
                      className="shrink-0 rounded-md border border-emerald-300 bg-emerald-500/30 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/45"
                    >
                      {isLastPuzzle ? c.puzzleFinishBtn : c.puzzleNextBtn}
                    </button>
                  </div>
                )}

                {activeItem.status === 'failed' && (
                  <div
                    role="status"
                    className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-400/70 bg-rose-500/15 px-2 py-1.5 text-[10px] font-bold text-rose-100"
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
                      className="shrink-0 rounded-md border border-rose-300 bg-rose-500/30 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-50 hover:bg-rose-500/45"
                    >
                      {isLastPuzzle ? c.puzzleFinishBtn : c.puzzleNextBtn}
                    </button>
                  </div>
                )}

                {activeItem.status === 'timed_out' && (
                  <div
                    role="status"
                    className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/70 bg-amber-500/15 px-2 py-1.5 text-[10px] font-bold text-amber-100"
                  >
                    <span>{c.puzzleTimedOutBanner(expectedFirstUci)}</span>
                    <button
                      type="button"
                      onClick={handleNextOrFinish}
                      className="shrink-0 rounded-md border border-amber-300 bg-amber-500/30 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-50 hover:bg-amber-500/45"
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
                    ? 'border-emerald-400/70 bg-emerald-500/15'
                    : 'border-rose-400/70 bg-rose-500/15'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                        displayedPassedGate
                          ? 'bg-emerald-500 text-emerald-950'
                          : 'bg-rose-500 text-rose-50'
                      }`}
                    >
                      {displayedPassedGate ? c.puzzleGatePassedBadge : c.puzzleGateResetBadge}
                    </span>
                    <h2 className="text-xs font-extrabold text-slate-50">
                      {displayedPassedGate
                        ? c.puzzleResultTitlePassed
                        : c.puzzleResultTitleReset}
                    </h2>
                  </div>
                  <span className="rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                    {c.sandboxScoreSummary(displayedScore, displayedStars)}
                  </span>
                </div>

                <p className="mt-1 text-[11px] font-semibold text-slate-100">
                  {c.puzzleAccuracyLine(
                    displayedAccuracy,
                    localSummary.solvedCount,
                    localSummary.totalCount,
                    localSummary.firstTryAccuracyPct,
                  )}
                </p>

                {submitting && (
                  <p className="mt-1 text-[10px] font-semibold text-sky-200">
                    {c.sandboxSavingResult}
                  </p>
                )}

                <p
                  className={`mt-1 text-[10px] font-semibold ${
                    displayedPassedGate ? 'text-emerald-200' : 'text-rose-200'
                  }`}
                >
                  {sessionResult ? sessionResult.gateReason : localGateReasonText}
                </p>

                {lockedPreview && (
                  <p className="mt-1 text-[10px] font-semibold text-amber-200">
                    {c.sandboxLockedPreviewNote}
                  </p>
                )}

                {submitError && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void submitFinishedSession(sessionState)}
                      className="rounded-md border border-rose-400 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-100 hover:bg-rose-500/35"
                    >
                      {c.roadmapRetryBtn}
                    </button>
                  </div>
                )}

                <p className="mt-1.5 text-[10px] font-semibold text-amber-200">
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
                        className="flex items-center justify-between gap-2 rounded border border-slate-700/70 bg-slate-900/75 px-2 py-0.5 text-slate-200"
                      >
                        <span className="truncate font-semibold">
                          #{idx + 1} ·{' '}
                          {item.status === 'solved'
                            ? c.puzzleStatusSolved
                            : item.status === 'timed_out'
                              ? c.puzzleStatusTimedOut
                              : c.puzzleStatusMissed}
                          {item.mistakesCount > 0 ? ` (${item.mistakesCount}✕)` : ''}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 font-mono text-[9px] text-slate-300">
                          {slow && (
                            <span className="rounded bg-amber-500/25 px-1 text-amber-200">
                              {c.puzzleSlowBadge}
                            </span>
                          )}
                          {inVault && (
                            <span className="rounded bg-rose-500/25 px-1 text-rose-200">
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
                    <span className="text-[10px] font-bold text-slate-200">
                      {c.puzzleRemedialHeading}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {displayedRemedialIds.map((remId) => (
                        <button
                          key={remId}
                          type="button"
                          onClick={() => onOpenModule(remId, 'lesson')}
                          className="rounded-md border border-amber-400/60 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-100 hover:bg-amber-500/30"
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
                    className="min-h-[26px] rounded-lg border border-sky-400 bg-sky-500/20 px-2.5 py-1 text-[10px] font-extrabold text-sky-50 hover:bg-sky-500/35"
                  >
                    {c.puzzleRestartBtn}
                  </button>

                  {localSummary.vaultFlaggedIds.length > 0 && onOpenMistakeVault && (
                    <button
                      type="button"
                      onClick={() => onOpenMistakeVault(mod.moduleId)}
                      className="min-h-[26px] rounded-lg border border-amber-400 bg-amber-500/20 px-2.5 py-1 text-[10px] font-extrabold text-amber-50 hover:bg-amber-500/35"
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
                <p className="mt-1 truncate font-mono text-[10px] text-slate-400">
                  {activeItem.moveHistory.join(' ')}
                </p>
              )}
            </div>
          </section>
        </div>

        <footer className="compact-coach-footer flex shrink-0 items-center justify-between gap-1 border-t border-slate-700/60 bg-slate-800 px-1.5 py-1 sm:px-2">
          <button
            type="button"
            onClick={() => onChangeTab('lesson')}
            className="min-h-[26px] shrink-0 rounded-md border border-slate-600 bg-slate-700 px-1.5 text-[9px] font-bold text-slate-100 hover:bg-slate-600 sm:px-2 sm:text-[10px]"
          >
            {`← ${c.learnTabLesson}`}
          </button>

          <div className="flex min-w-0 shrink-0 items-center gap-1">
            {!isCompleted && activeItem && (
              <button
                type="button"
                aria-pressed={activeItem.flaggedForVault}
                onClick={handleToggleVaultFlag}
                className={`min-h-[26px] rounded-md border px-1.5 text-[9px] font-bold sm:px-2 sm:text-[10px] ${
                  activeItem.flaggedForVault
                    ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                    : 'border-slate-600 bg-slate-700 text-slate-200 hover:bg-slate-600'
                }`}
              >
                {activeItem.flaggedForVault ? c.puzzleFlaggedVaultBtn : c.puzzleFlagVaultBtn}
              </button>
            )}

            {isItemActive && !sessionState.isDiagnosticMix && (
              <button
                type="button"
                onClick={handleSkip}
                className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-1.5 text-[9px] font-bold text-slate-200 hover:bg-slate-600 sm:px-2 sm:text-[10px]"
              >
                {c.puzzleSkipBtn}
              </button>
            )}

            {!isCompleted && !sessionState.isDiagnosticMix && sessionState.hintsAllowedPerPuzzle > 0 && (
              <button
                type="button"
                disabled={!hintAvailable}
                onClick={handleHint}
                className="min-h-[26px] rounded-md border border-sky-400/60 bg-sky-500/15 px-1.5 text-[9px] font-bold text-sky-100 hover:bg-sky-500/25 disabled:opacity-45 sm:px-2 sm:text-[10px]"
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
    </main>
  );
}
