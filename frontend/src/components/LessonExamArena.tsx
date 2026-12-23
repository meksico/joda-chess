import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import { FILES, RANKS } from '../domain/boardGeometry';
import type { ArrowHint, SquareCoord } from '../domain/chessTypes';
import {
  buildExamCurriculumSessionPayload,
  buildExamSessionUpsertPayload,
  buildExamSolutionArrow,
  clearExamQuestionAnswer,
  collectModuleRemedialLinks,
  computeCooldownRemainingSecFromIso,
  computeLocalExamSummary,
  createExamRunState,
  formatCooldownCountdown,
  formatExamClock,
  formatModuleCodeFromId,
  getYusupovBookInfo,
  getYusupovExamConfig,
  selectExamQuestion,
  submitExamMove,
  YUSUPOV_GRADUATION_BADGE_ID,
  type ExamRunState,
} from '../domain/lessonExam';
import { getPuzzleLegalTargets } from '../domain/puzzleRunner';
import { analyzePosition } from '../domain/tacticalFacts';
import {
  CurriculumGateLockedError,
  ExamCooldownActiveError,
  type ApiPort,
} from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { LearnTab, PhaseId } from '../shared/routes';
import type {
  CurriculumPhaseSpec,
  CurriculumSessionResponse,
  ExamExerciseSpec,
  GamificationSummaryResponse,
  Lang,
  ModuleSpec,
  NewlyUnlockedBadge,
  ToastTone,
  UserModuleProgress,
  VisualAidsState,
  YusupovColorTier,
} from '../shared/types';
import { ChessBoard } from './ChessBoard';
import { FatigueBanner } from './FatigueBanner';

export interface LessonExamArenaProps {
  t: CopyDictionary;
  lang: Lang;
  phase: CurriculumPhaseSpec;
  module: ModuleSpec;
  progress: UserModuleProgress;
  exercises: readonly ExamExerciseSpec[];
  visualAids: VisualAidsState;
  api: ApiPort;
  gamificationSummary?: GamificationSummaryResponse | null;
  onChangeTab: (tab: LearnTab) => void;
  onToggleLang: () => void;
  onBackToRoadmap: (phase?: PhaseId) => void;
  onBackToBoard: () => void;
  onOpenModule?: (moduleId: string, tab?: LearnTab) => void;
  onOpenSettings?: () => void;
  onProgressUpdated: (nextProgress: UserModuleProgress) => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const EXAM_COLOR_TIER_PILL: Record<YusupovColorTier, string> = {
  Orange: 'border-orange-400/60 bg-orange-500/20 text-orange-100',
  Blue: 'border-sky-400/60 bg-sky-500/20 text-sky-100',
  Green: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100',
};

const ZERO_VISUAL_AIDS: VisualAidsState = {
  values: false,
  halos: false,
  arrows: false,
  ad: false,
  sound: false,
};

function buildExamSessionId(moduleId: string, attemptSeq: number): string {
  const nonce = Math.random().toString(36).slice(2, 8);
  return `yexam-${moduleId.replace(/[^a-zA-Z0-9_-]/g, '')}-${attemptSeq}-${nonce}`;
}

function formatIsoDateShort(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) {
    return iso;
  }
  return new Date(parsed).toISOString().slice(0, 10);
}

export function LessonExamArena({
  t,
  lang,
  phase,
  module: mod,
  progress,
  exercises,
  visualAids,
  api,
  gamificationSummary = null,
  onChangeTab,
  onToggleLang,
  onBackToRoadmap,
  onBackToBoard,
  onOpenModule,
  onOpenSettings,
  onProgressUpdated,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: LessonExamArenaProps) {
  const examConfig = useMemo(
    () => getYusupovExamConfig(mod, exercises.length),
    [exercises.length, mod],
  );
  const bookInfo = useMemo(() => getYusupovBookInfo(mod), [mod]);

  const [runState, setRunState] = useState<ExamRunState>(() =>
    createExamRunState({ module: mod, exercises }),
  );
  const [selectedSquare, setSelectedSquare] = useState<SquareCoord | null>(null);
  const [continueBanner, setContinueBanner] = useState<{
    playerSan: string;
    replySan: string;
  } | null>(null);
  const [cooldownState, setCooldownState] = useState<{
    active: boolean;
    until: string | null;
    remainingSec: number;
    resetBlockModuleIds: string[];
  }>(() => {
    const initialRem =
      progress.status === 'cooldown'
        ? computeCooldownRemainingSecFromIso(progress.cooldownUntil)
        : 0;
    return {
      active: initialRem > 0,
      until: initialRem > 0 ? (progress.cooldownUntil ?? null) : null,
      remainingSec: initialRem,
      resetBlockModuleIds: examConfig.resetBlockModuleIds,
    };
  });
  const [checkpointSaving, setCheckpointSaving] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sessionResult, setSessionResult] = useState<CurriculumSessionResponse | null>(null);
  const [lockedPreview, setLockedPreview] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<boolean>(false);
  const [attemptSeq, setAttemptSeq] = useState<number>(1);
  const [hydrated, setHydrated] = useState<boolean>(false);

  const runStateRef = useRef<ExamRunState>(runState);
  runStateRef.current = runState;
  const questionEnteredAtRef = useRef<number>(Date.now());
  const activeSessionIdRef = useRef<string>(buildExamSessionId(mod.moduleId, 1));
  const submittingRef = useRef<boolean>(false);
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
  const langRef = useRef(lang);
  langRef.current = lang;
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;
  const modRef = useRef(mod);
  modRef.current = mod;
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const exerciseSignature = useMemo(
    () => exercises.map((ex) => ex.exerciseId).join('|'),
    [exercises],
  );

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

  // Hydrate resumable server checkpoint & cooldown status on mount / module change
  useEffect(() => {
    let active = true;
    const currentMod = modRef.current;
    const currentExercises = exercisesRef.current;
    const cfg = getYusupovExamConfig(currentMod, currentExercises.length);

    activeSessionIdRef.current = buildExamSessionId(currentMod.moduleId, 1);
    questionEnteredAtRef.current = Date.now();
    submittingRef.current = false;
    setSelectedSquare(null);
    setContinueBanner(null);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
    setHydrated(false);

    const hydrate = async () => {
      let savedSession = null;
      let nextCooldown = {
        active: false,
        until: null as string | null,
        remainingSec: 0,
        resetBlockModuleIds: cfg.resetBlockModuleIds,
      };

      const initialProgress = progressRef.current;
      const progRem =
        initialProgress.status === 'cooldown'
          ? computeCooldownRemainingSecFromIso(initialProgress.cooldownUntil)
          : 0;
      if (progRem > 0) {
        nextCooldown = {
          active: true,
          until: initialProgress.cooldownUntil ?? null,
          remainingSec: progRem,
          resetBlockModuleIds: cfg.resetBlockModuleIds,
        };
      }

      if (api.getExamSession) {
        try {
          const res = await api.getExamSession(currentMod.moduleId);
          if (!active) {
            return;
          }
          if (res.cooldownActive && res.cooldownRemainingSec > 0) {
            nextCooldown = {
              active: true,
              until: res.cooldownUntil ?? null,
              remainingSec: res.cooldownRemainingSec,
              resetBlockModuleIds:
                res.resetBlockModuleIds.length > 0
                  ? res.resetBlockModuleIds
                  : cfg.resetBlockModuleIds,
            };
          } else if (res.session && res.session.status === 'in_progress') {
            savedSession = res.session;
          }
        } catch {
          // Graceful local preview fallback when module is locked or v0.4.0 is preview-only
        }
      }

      if (!active) {
        return;
      }
      setCooldownState(nextCooldown);
      setRunState(
        createExamRunState({
          module: currentMod,
          exercises: currentExercises,
          savedSession,
        }),
      );
      setHydrated(true);
    };

    void hydrate();

    return () => {
      active = false;
    };
  }, [api, exerciseSignature, mod.moduleId]);

  const syncCheckpoint = useCallback(
    async (
      targetState: ExamRunState,
      options: { showToast?: boolean; resetSession?: boolean } = {},
    ) => {
      if (!api.putExamSession || targetState.runStatus !== 'running' || cooldownState.active) {
        return;
      }
      const payload = buildExamSessionUpsertPayload(
        targetState,
        targetState.remainingSec,
        'in_progress',
        Boolean(options.resetSession),
      );
      setCheckpointSaving(true);
      try {
        const res = await api.putExamSession(targetState.moduleId, payload);
        setRunState((prev) => ({
          ...prev,
          lastSavedAt: res.session?.updatedAt ?? new Date().toISOString(),
        }));
        if (options.showToast) {
          const answered = targetState.items.filter((i) => i.submittedUciMoves.length > 0).length;
          onNotifyRef.current(
            tRef.current.toasts.examCheckpointSaved(answered, targetState.items.length),
            'success',
          );
        }
      } catch (err: unknown) {
        if (err instanceof ExamCooldownActiveError) {
          const remSec =
            err.details.cooldownRemainingSec ??
            computeCooldownRemainingSecFromIso(err.details.cooldownUntil);
          setCooldownState({
            active: true,
            until: err.details.cooldownUntil ?? null,
            remainingSec: Math.max(60, remSec),
            resetBlockModuleIds:
              err.details.resetBlockModuleIds && err.details.resetBlockModuleIds.length > 0
                ? err.details.resetBlockModuleIds
                : examConfig.resetBlockModuleIds,
          });
          onNotifyRef.current(
            tRef.current.toasts.examCooldownBlocked(
              formatCooldownCountdown(Math.max(60, remSec), langRef.current),
            ),
            'warning',
          );
        } else if (err instanceof CurriculumGateLockedError) {
          // Silent local preview checkpoint when module is locked
        } else if (options.showToast) {
          onNotifyRef.current(tRef.current.toasts.examCheckpointError, 'warning');
        }
      } finally {
        setCheckpointSaving(false);
      }
    },
    [api, cooldownState.active, examConfig.resetBlockModuleIds],
  );

  const annotatedRapidGamesCount = gamificationSummary?.streak.validSelfReviewsCount ?? 0;

  const submitExamForGrading = useCallback(
    async (targetState: ExamRunState, timedOut = false) => {
      if (submittingRef.current || cooldownState.active) {
        return;
      }
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(false);
      setLockedPreview(false);

      const finalizedState: ExamRunState = {
        ...targetState,
        runStatus: 'submitted',
        timedOut: targetState.timedOut || timedOut,
      };
      setRunState(finalizedState);
      setSelectedSquare(null);
      setContinueBanner(null);

      const elapsedSec = Math.max(
        1,
        finalizedState.totalLimitSec - finalizedState.remainingSec,
      );
      const payload = buildExamCurriculumSessionPayload(
        finalizedState,
        activeSessionIdRef.current,
        elapsedSec,
      );

      try {
        const res = await api.submitCurriculumSession(payload);
        setSessionResult(res);
        onProgressUpdatedRef.current(res.progress);

        const earnedPts =
          res.examPointsEarned ??
          computeLocalExamSummary(finalizedState, mod, annotatedRapidGamesCount).pointsEarned;
        const maxPts = res.examPointsMax ?? 24;

        if (res.progress.status === 'cooldown' && res.cooldownUntil) {
          const remSec = computeCooldownRemainingSecFromIso(res.cooldownUntil);
          setCooldownState({
            active: true,
            until: res.cooldownUntil,
            remainingSec: Math.max(60, remSec),
            resetBlockModuleIds:
              res.resetModuleIds && res.resetModuleIds.length > 0
                ? res.resetModuleIds
                : examConfig.resetBlockModuleIds,
          });
        }

        if (
          res.newlyUnlockedBadges &&
          res.newlyUnlockedBadges.length > 0 &&
          onBadgesUnlockedRef.current
        ) {
          onBadgesUnlockedRef.current(res.newlyUnlockedBadges);
        } else {
          onRefreshGamificationRef.current?.();
          if (res.passedGate) {
            playSound('win');
            onNotifyRef.current(
              tRef.current.toasts.examPassed(earnedPts, maxPts, res.stars),
              'success',
            );
          } else if (res.resetModuleIds && res.resetModuleIds.length > 0) {
            playSound('blunder');
            onNotifyRef.current(
              tRef.current.toasts.examBlockResetApplied(
                earnedPts,
                maxPts,
                res.resetModuleIds.length,
              ),
              'warning',
            );
          } else if (res.cooldownUntil) {
            playSound('blunder');
            onNotifyRef.current(
              tRef.current.toasts.examCooldownApplied(
                earnedPts,
                maxPts,
                examConfig.cooldownDays,
              ),
              'warning',
            );
          } else if (
            examConfig.isGrandGraduation &&
            earnedPts >= examConfig.passPoints
          ) {
            onNotifyRef.current(
              tRef.current.toasts.examGrandGradPendingRapid(earnedPts, maxPts),
              'info',
            );
          } else {
            onNotifyRef.current(
              tRef.current.toasts.examPassed(earnedPts, maxPts, res.stars),
              'info',
            );
          }
        }
      } catch (err: unknown) {
        if (err instanceof ExamCooldownActiveError) {
          const remSec =
            err.details.cooldownRemainingSec ??
            computeCooldownRemainingSecFromIso(err.details.cooldownUntil);
          setCooldownState({
            active: true,
            until: err.details.cooldownUntil ?? null,
            remainingSec: Math.max(60, remSec),
            resetBlockModuleIds:
              err.details.resetBlockModuleIds && err.details.resetBlockModuleIds.length > 0
                ? err.details.resetBlockModuleIds
                : examConfig.resetBlockModuleIds,
          });
          onNotifyRef.current(
            tRef.current.toasts.examCooldownBlocked(
              formatCooldownCountdown(Math.max(60, remSec), langRef.current),
            ),
            'warning',
          );
        } else if (err instanceof CurriculumGateLockedError) {
          setLockedPreview(true);
          onNotifyRef.current(tRef.current.toasts.examLockedPreview, 'warning');
        } else {
          setSubmitError(true);
          onNotifyRef.current(tRef.current.toasts.examSubmitError, 'error');
        }
      } finally {
        setSubmitting(false);
        submittingRef.current = false;
      }
    },
    [annotatedRapidGamesCount, api, cooldownState.active, examConfig, mod, playSound],
  );

  // Live 60–180m exam countdown clock & periodic 30s server checkpoint sync
  useEffect(() => {
    if (!hydrated || cooldownState.active || runState.runStatus !== 'running') {
      return undefined;
    }
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      const current = runStateRef.current;
      if (current.runStatus !== 'running') {
        return;
      }
      const nextRem = Math.max(0, current.remainingSec - 1);
      const nextState: ExamRunState = {
        ...current,
        remainingSec: nextRem,
      };
      setRunState(nextState);
      if (nextRem === 0) {
        onNotifyRef.current(tRef.current.toasts.examClockExpired, 'warning');
        void submitExamForGrading(nextState, true);
        return;
      }
      if (ticks % 30 === 0) {
        void syncCheckpoint(nextState);
      }
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [cooldownState.active, hydrated, runState.runStatus, submitExamForGrading, syncCheckpoint]);

  // Live cooldown countdown tick (updates every 60s)
  useEffect(() => {
    if (!cooldownState.active) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setCooldownState((prev) => {
        if (!prev.active) {
          return prev;
        }
        const nextRem = prev.until
          ? computeCooldownRemainingSecFromIso(prev.until)
          : Math.max(0, prev.remainingSec - 60);
        if (nextRem <= 0) {
          return { ...prev, active: false, remainingSec: 0 };
        }
        return { ...prev, remainingSec: nextRem };
      });
    }, 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [cooldownState.active]);

  // Escape clears selected square
  useEffect(() => {
    if (!selectedSquare) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedSquare(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedSquare]);

  const activeItem = runState.items[runState.currentIndex] ?? null;
  const isSubmitted = runState.runStatus === 'submitted';
  const isLockedByCooldown = cooldownState.active && !isSubmitted;

  const localSummary = useMemo(
    () => computeLocalExamSummary(runState, mod, annotatedRapidGamesCount),
    [annotatedRapidGamesCount, mod, runState],
  );

  const remedialLinks = useMemo(
    () =>
      collectModuleRemedialLinks(
        exercises,
        mod,
        sessionResult?.remedialModuleIds ?? localSummary.remedialModuleIds,
      ),
    [exercises, localSummary.remedialModuleIds, mod, sessionResult?.remedialModuleIds],
  );

  const answeredCount = useMemo(
    () => runState.items.filter((item) => item.status === 'answered').length,
    [runState.items],
  );

  const displayFen = activeItem ? activeItem.currentFen : '8/8/8/8/8/8/8/8 w - - 0 1';
  const analysis = useMemo(() => analyzePosition(displayFen), [displayFen]);

  const legalTargets = useMemo(() => {
    if (
      !selectedSquare ||
      !activeItem ||
      isSubmitted ||
      isLockedByCooldown ||
      activeItem.status === 'answered'
    ) {
      return [];
    }
    return getPuzzleLegalTargets(activeItem.currentFen, selectedSquare);
  }, [activeItem, isLockedByCooldown, isSubmitted, selectedSquare]);

  const boardArrows: ArrowHint[] = useMemo(() => {
    if (!isSubmitted || !activeItem) {
      return [];
    }
    const arrow = buildExamSolutionArrow(activeItem.exercise);
    return arrow ? [arrow] : [];
  }, [activeItem, isSubmitted]);

  const boardVisualAids: VisualAidsState = useMemo(
    () => ({
      ...ZERO_VISUAL_AIDS,
      arrows: isSubmitted,
    }),
    [isSubmitted],
  );

  const handleSelectQuestion = (index: number) => {
    questionEnteredAtRef.current = Date.now();
    setSelectedSquare(null);
    setContinueBanner(null);
    setRunState((prev) => selectExamQuestion(prev, index));
  };

  const handleTapSquare = (square: SquareCoord) => {
    if (!activeItem || isSubmitted || isLockedByCooldown || activeItem.status === 'answered') {
      return;
    }
    const piece = analysis.attackerDefenderMap[square]?.occupant ?? null;
    if (selectedSquare && legalTargets.includes(square)) {
      const elapsedSec = Math.max(
        1,
        Math.round((Date.now() - questionEnteredAtRef.current) / 1000),
      );
      questionEnteredAtRef.current = Date.now();
      const outcome = submitExamMove(runState, selectedSquare, square, elapsedSec);
      setSelectedSquare(null);
      if (outcome.kind === 'illegal') {
        return;
      }
      playSound(outcome.isCapture ? 'capture' : 'move');
      setRunState(outcome.state);
      if (outcome.kind === 'continue_line' && outcome.playerMoveSan && outcome.opponentReplySan) {
        setContinueBanner({
          playerSan: outcome.playerMoveSan,
          replySan: outcome.opponentReplySan,
        });
      } else {
        setContinueBanner(null);
      }
      void syncCheckpoint(outcome.state);
      return;
    }

    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    if (piece && piece.color === activeItem.exercise.playerColor) {
      setSelectedSquare(square);
      return;
    }
    setSelectedSquare(null);
  };

  const handleClearAnswer = () => {
    if (isSubmitted || isLockedByCooldown) {
      return;
    }
    questionEnteredAtRef.current = Date.now();
    setSelectedSquare(null);
    setContinueBanner(null);
    const nextState = clearExamQuestionAnswer(runState);
    setRunState(nextState);
    void syncCheckpoint(nextState);
  };

  const handleResetDraft = async () => {
    if (isSubmitted || isLockedByCooldown) {
      return;
    }
    if (api.deleteExamSession) {
      try {
        await api.deleteExamSession(mod.moduleId);
      } catch {
        // Proceed with local reset
      }
    }
    questionEnteredAtRef.current = Date.now();
    setSelectedSquare(null);
    setContinueBanner(null);
    const fresh = createExamRunState({ module: mod, exercises });
    setRunState(fresh);
    onNotify(t.toasts.examSessionReset, 'info');
  };

  const handleRetakeExam = () => {
    if (cooldownState.active) {
      return;
    }
    const nextSeq = attemptSeq + 1;
    setAttemptSeq(nextSeq);
    activeSessionIdRef.current = buildExamSessionId(mod.moduleId, nextSeq);
    questionEnteredAtRef.current = Date.now();
    setSelectedSquare(null);
    setContinueBanner(null);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
    setRunState(createExamRunState({ module: mod, exercises }));
  };

  const c = t.curriculum;
  const e = t.exam;

  const resolvedPointsEarned = sessionResult?.examPointsEarned ?? localSummary.pointsEarned;
  const resolvedPointsMax = sessionResult?.examPointsMax ?? localSummary.pointsMax;
  const resolvedScore100 = sessionResult?.score100 ?? localSummary.score100;
  const resolvedStars = sessionResult?.stars ?? localSummary.stars;
  const resolvedPassed = sessionResult?.passedGate ?? localSummary.passedGate;
  const resolvedResetModuleIds =
    sessionResult?.resetModuleIds && sessionResult.resetModuleIds.length > 0
      ? sessionResult.resetModuleIds
      : localSummary.outcomeBand === 'reset'
        ? localSummary.resetBlockModuleIds
        : [];
  const resolvedCooldownUntil =
    sessionResult?.cooldownUntil ?? (cooldownState.active ? cooldownState.until : null);
  const resolvedCooldownRemainingSec = resolvedCooldownUntil
    ? Math.max(cooldownState.remainingSec, computeCooldownRemainingSecFromIso(resolvedCooldownUntil))
    : cooldownState.remainingSec;

  const unlockedGraduationBadge = Boolean(
    sessionResult?.newlyUnlockedBadges?.some((b) => b.badgeId === YUSUPOV_GRADUATION_BADGE_ID),
  );
  const nextUnlockedModuleId = sessionResult?.unlockedModuleIds?.[0] ?? null;
  const showCooldownBanner =
    cooldownState.active ||
    (isSubmitted && !resolvedPassed && Boolean(resolvedCooldownUntil)) ||
    (isSubmitted && localSummary.outcomeBand === 'cooldown' && !resolvedPassed && lockedPreview);

  const isLowClock = runState.remainingSec <= 300;
  const isBoardFlipped = activeItem?.exercise.playerColor === 'b';
  const boardVisibleFiles = useMemo(
    () => (isBoardFlipped ? [...FILES].reverse() : FILES),
    [isBoardFlipped],
  );
  const boardVisibleRanks = useMemo(
    () => (isBoardFlipped ? [...RANKS].reverse() : RANKS),
    [isBoardFlipped],
  );

  return (
    <main
      id={ANCHORS.learnArenaExam}
      aria-label={e.arenaAria}
      data-color-tier={bookInfo.colorTier}
      data-book-number={bookInfo.bookNumber}
      data-exam-status={isLockedByCooldown ? 'cooldown' : runState.runStatus}
      className="flex h-[100dvh] w-full flex-row overflow-hidden bg-slate-950 text-slate-100"
    >
      {/* Left column: Zero-Hint Exam Chessboard */}
      <section className="flex h-full w-[min(48%,100dvh)] min-w-0 shrink-0 flex-col gap-1 border-r border-slate-800 p-1.5">
        <header className="compact-arena-hud flex h-[34px] shrink-0 min-w-0 items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => onBackToRoadmap(phase.phaseId)}
            className="min-h-[28px] shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-700"
          >
            {c.learnBackRoadmap}
          </button>

          <div className="flex min-w-0 items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-100">
            <span className="truncate text-sky-200">{mod.code}</span>
            <span
              className={`hidden shrink-0 rounded border px-1 py-0 text-[9px] font-extrabold sm:inline ${EXAM_COLOR_TIER_PILL[bookInfo.colorTier]}`}
            >
              {e.bookTierBadge(bookInfo.bookNumber, e.colorTierLabels[bookInfo.colorTier])}
            </span>
          </div>

          <div
            id={ANCHORS.learnArenaTimer}
            className={`shrink-0 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-extrabold tabular-nums ${
              isLowClock
                ? 'border-rose-400/70 bg-rose-500/20 text-rose-100'
                : 'border-indigo-400/60 bg-indigo-500/15 text-indigo-100'
            }`}
          >
            {e.clockLabel(formatExamClock(runState.remainingSec))}
          </div>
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
            arrows={boardArrows}
            visualAids={boardVisualAids}
            onTapSquare={handleTapSquare}
            onClearSelection={() => setSelectedSquare(null)}
            boardId={ANCHORS.learnArenaBoard}
            arrowsId={ANCHORS.learnArenaArrows}
            ariaLabel={e.boardAria}
            visibleFiles={boardVisibleFiles}
            visibleRanks={boardVisibleRanks}
          />
        </div>
      </section>

      {/* Right column: Navigator, Prompt, Cooldown Banner & 24-Pt Breakdown */}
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
              onClick={() => onChangeTab('lesson')}
              className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-300 hover:bg-slate-600"
            >
              {c.learnTabLesson}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={true}
              className="min-h-[26px] rounded-md border border-emerald-400 bg-emerald-500/20 px-2 text-[10px] font-bold text-emerald-100"
            >
              {c.learnTabPractice}
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <span
              data-testid="exam-zero-hints-badge"
              className="rounded border border-rose-400/50 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-200"
            >
              {e.zeroHintsBadge}
            </span>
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

        {/* Status strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-slate-700/60 bg-slate-800/60 px-2 py-1 text-[10px]">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <span className="truncate font-extrabold text-slate-100">{mod.title[lang]}</span>
            <span
              className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold ${EXAM_COLOR_TIER_PILL[bookInfo.colorTier]}`}
            >
              {e.colorTierLabels[bookInfo.colorTier]}
            </span>
            {examConfig.isGrandGraduation ? (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-200">
                {e.grandGradBadge}
              </span>
            ) : examConfig.isSynthesisExam ? (
              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold text-indigo-200">
                {e.synthesisExamBadge}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {runState.resumedFromServer && !isSubmitted && (
              <span
                data-testid="exam-resumed-badge"
                className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-200"
              >
                {e.resumedSessionBadge}
              </span>
            )}
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-bold text-slate-200 tabular-nums">
              {e.progressBadge(answeredCount, runState.items.length)}
            </span>
          </div>
        </div>

        <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

        {/* Scrollable body */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
          {/* Active 21d / 30d Cooldown Lockout Banner */}
          {showCooldownBanner && (
            <section
              id={ANCHORS.examCooldownBanner}
              aria-label={e.cooldownBannerAria}
              data-cooldown-days={examConfig.cooldownDays}
              className="flex flex-col gap-1.5 rounded-xl border border-amber-400/70 bg-amber-500/15 p-2.5 text-[11px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h2 className="text-xs font-extrabold text-amber-100">
                  ⏳ {e.cooldownBannerTitle(examConfig.cooldownDays)}
                </h2>
                <span className="rounded-full bg-amber-400/25 px-2 py-0.5 font-mono text-[10px] font-extrabold text-amber-100 tabular-nums">
                  {formatCooldownCountdown(
                    resolvedCooldownRemainingSec || examConfig.cooldownDays * 86400,
                    lang,
                  )}
                </span>
              </div>

              <p className="text-[11px] font-bold text-amber-50">
                {e.cooldownCountdownLine(
                  formatCooldownCountdown(
                    resolvedCooldownRemainingSec || examConfig.cooldownDays * 86400,
                    lang,
                  ),
                  formatIsoDateShort(resolvedCooldownUntil),
                )}
              </p>

              <p className="text-[10px] leading-snug text-amber-100/90">
                {e.cooldownExplanation(examConfig.passPoints, examConfig.partialMinPoints)}
              </p>

              <div className="flex flex-col gap-1 pt-0.5">
                <span className="text-[10px] font-extrabold tracking-wide text-amber-200 uppercase">
                  {e.cooldownRemedialHeading}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeTab('lesson')}
                    className="min-h-[26px] rounded-md border border-amber-300/70 bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-50 hover:bg-amber-400/30"
                  >
                    {e.cooldownReviewLessonBtn}
                  </button>
                  {onOpenModule &&
                    remedialLinks.slice(0, 6).map((remId) => (
                      <button
                        key={remId}
                        type="button"
                        onClick={() => onOpenModule(remId, 'lesson')}
                        className="min-h-[26px] rounded-md border border-sky-400/60 bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30"
                      >
                        {e.breakdownRemedialBtn(formatModuleCodeFromId(remId))}
                      </button>
                    ))}
                </div>
              </div>
            </section>
          )}

          {/* 1..12 or 1..24 Question Navigator */}
          <nav
            id={ANCHORS.learnArenaExamNav}
            aria-label={e.navigatorAria}
            className="rounded-xl border border-slate-700/80 bg-slate-800/70 p-2"
          >
            <div className="grid grid-cols-6 gap-1 sm:grid-cols-6 lg:grid-cols-12">
              {runState.items.map((item, idx) => {
                const isCurrent = idx === runState.currentIndex;
                const breakdownRow = localSummary.breakdown[idx];
                let slotTone =
                  'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500';
                let statusText = e.navStatusUnanswered;

                if (isSubmitted && breakdownRow) {
                  statusText = e.navStatusPoints(
                    breakdownRow.pointsEarned,
                    breakdownRow.maxPoints,
                  );
                  if (breakdownRow.pointsEarned >= breakdownRow.maxPoints) {
                    slotTone = 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100';
                  } else if (breakdownRow.pointsEarned > 0) {
                    slotTone = 'border-amber-400/70 bg-amber-500/20 text-amber-100';
                  } else {
                    slotTone = 'border-rose-400/70 bg-rose-500/20 text-rose-100';
                  }
                } else if (item.status === 'answered') {
                  statusText = e.navStatusAnswered;
                  slotTone = 'border-sky-400/70 bg-sky-500/20 text-sky-100';
                } else if (item.status === 'in_progress') {
                  statusText = e.navStatusInProgress;
                  slotTone = 'border-indigo-400/70 bg-indigo-500/20 text-indigo-100';
                }

                return (
                  <button
                    key={item.exercise.exerciseId}
                    type="button"
                    aria-current={isCurrent ? 'step' : undefined}
                    aria-label={e.questionNavBtnAria(item.exercise.examSlot, statusText)}
                    onClick={() => handleSelectQuestion(idx)}
                    className={`min-h-[26px] rounded-md border px-1 py-0.5 text-[10px] font-extrabold tabular-nums transition-colors ${slotTone} ${
                      isCurrent ? 'ring-2 ring-sky-300 ring-offset-1 ring-offset-slate-900' : ''
                    }`}
                  >
                    {item.exercise.examSlot}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Active Question Card (during exam OR post-exam board inspection) */}
          {activeItem && !isLockedByCooldown && (
            <section className="flex flex-col gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/80 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h2 className="text-xs font-extrabold text-slate-50">
                  {e.questionSlotTitle(
                    activeItem.exercise.examSlot,
                    runState.items.length,
                    activeItem.exercise.maxPoints,
                  )}
                </h2>
                <div className="flex items-center gap-1 text-[10px] font-bold">
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-slate-300">
                    {c.turnToMoveLabel(activeItem.exercise.playerColor)}
                  </span>
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-slate-400 tabular-nums">
                    ~{activeItem.exercise.ratingBand}
                  </span>
                </div>
              </div>

              <p className="text-[11px] leading-snug text-slate-200">
                {activeItem.exercise.prompt[lang]}
              </p>

              {!isSubmitted && (
                <>
                  {continueBanner ? (
                    <p
                      role="status"
                      className="rounded-lg border border-indigo-400/50 bg-indigo-500/15 px-2 py-1 text-[10px] font-bold text-indigo-100"
                    >
                      {e.continueLineBanner(continueBanner.playerSan, continueBanner.replySan)}
                    </p>
                  ) : activeItem.status === 'answered' ? (
                    <p
                      role="status"
                      data-testid="exam-answer-recorded"
                      className="rounded-lg border border-sky-400/50 bg-sky-500/15 px-2 py-1 text-[10px] font-bold text-sky-100"
                    >
                      {e.answerRecordedBanner(activeItem.submittedUciMoves.join(' '))}
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400">{e.unansweredPromptHint}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        disabled={runState.currentIndex === 0}
                        onClick={() => handleSelectQuestion(runState.currentIndex - 1)}
                        className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-600 disabled:opacity-40"
                      >
                        {e.prevQuestionBtn}
                      </button>
                      <button
                        type="button"
                        disabled={runState.currentIndex >= runState.items.length - 1}
                        onClick={() => handleSelectQuestion(runState.currentIndex + 1)}
                        className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-600 disabled:opacity-40"
                      >
                        {e.nextQuestionBtn}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {activeItem.submittedUciMoves.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAnswer}
                          className="min-h-[26px] rounded-md border border-amber-400/60 bg-amber-500/15 px-2 text-[10px] font-bold text-amber-100 hover:bg-amber-500/25"
                        >
                          {e.clearAnswerBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={checkpointSaving}
                        onClick={() => void syncCheckpoint(runState, { showToast: true })}
                        className="min-h-[26px] rounded-md border border-sky-400/60 bg-sky-500/15 px-2 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25 disabled:opacity-50"
                      >
                        {checkpointSaving ? e.savingCheckpointBtn : e.saveCheckpointBtn}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {/* Post-Exam Result & 24-Point Partial-Credit Breakdown */}
          {isSubmitted && (
            <section
              id={ANCHORS.learnArenaResult}
              aria-label={e.breakdownHeading}
              className="flex flex-col gap-2 rounded-xl border border-slate-700 bg-slate-800/90 p-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-extrabold text-slate-50">
                    {resolvedPassed
                      ? e.resultPassedTitle
                      : resolvedResetModuleIds.length > 0
                        ? e.resultResetTitle
                        : resolvedCooldownUntil || localSummary.outcomeBand === 'cooldown'
                          ? e.resultCooldownTitle(examConfig.cooldownDays)
                          : localSummary.outcomeBand === 'passed_pending_rapid'
                            ? e.resultPassedPendingRapidTitle
                            : e.resultResetTitle}
                  </h2>
                  <p
                    data-testid="exam-points-headline"
                    className="mt-0.5 text-sm font-black text-emerald-300 tabular-nums"
                  >
                    {e.pointsHeadline(resolvedPointsEarned, resolvedPointsMax, resolvedScore100)}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-0.5 text-[10px]">
                  <span
                    aria-label={c.starsAria(resolvedStars)}
                    className="text-xs font-bold text-amber-400"
                  >
                    {'★'.repeat(resolvedStars)}
                    {'☆'.repeat(Math.max(0, 3 - resolvedStars))}
                  </span>
                  <span className="font-semibold text-slate-300 tabular-nums">
                    {e.creditSplitLine(
                      localSummary.fullCreditCount,
                      localSummary.partialCreditCount,
                      localSummary.zeroCreditCount,
                    )}
                  </span>
                </div>
              </div>

              {/* ACH-PH-08 Graduation Celebration */}
              {unlockedGraduationBadge && (
                <div
                  data-badge-unlocked={YUSUPOV_GRADUATION_BADGE_ID}
                  className="rounded-lg border border-emerald-400 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-100"
                >
                  🏆 {e.grandGradAchievedBanner}
                </div>
              )}

              {/* YU-6.3.18 Passed Exam Score but <10 Annotated Rapid Games */}
              {!resolvedPassed &&
                examConfig.isGrandGraduation &&
                resolvedPointsEarned >= examConfig.passPoints && (
                  <p
                    data-testid="exam-grand-grad-pending-rapid"
                    className="rounded-lg border border-sky-400/60 bg-sky-500/15 px-2.5 py-1.5 text-[10px] font-semibold text-sky-100"
                  >
                    {e.grandGradPendingRapidNote(
                      annotatedRapidGamesCount,
                      localSummary.annotatedRapidGamesRequired,
                    )}
                  </p>
                )}

              {/* Mandatory 4-Chapter / Block Reset Notice (<= 12/24 or <= 13/24) */}
              {resolvedResetModuleIds.length > 0 && !resolvedPassed && (
                <div
                  data-testid="exam-reset-notice"
                  className="flex flex-col gap-1.5 rounded-lg border border-rose-400/70 bg-rose-500/15 p-2 text-[10px]"
                >
                  <strong className="font-extrabold text-rose-100">
                    ↺ {e.resetNoticeTitle}
                  </strong>
                  <p className="text-rose-100/90">
                    {e.resetNoticeBody(resolvedResetModuleIds.length, examConfig.partialMinPoints)}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    {resolvedResetModuleIds.map((resetId) => (
                      <button
                        key={resetId}
                        type="button"
                        onClick={() => onOpenModule?.(resetId, 'lesson')}
                        className="min-h-[24px] rounded border border-rose-300/60 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-50 hover:bg-rose-500/35"
                      >
                        {formatModuleCodeFromId(resetId)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {lockedPreview && (
                <p className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-100">
                  {e.lockedPreviewNote}
                </p>
              )}

              {submitError && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-400/60 bg-rose-500/15 px-2 py-1 text-[10px] text-rose-100">
                  <span>{t.toasts.examSubmitError}</span>
                  <button
                    type="button"
                    onClick={() => void submitExamForGrading(runState)}
                    className="rounded border border-rose-300 bg-rose-500/25 px-2 py-0.5 font-extrabold text-rose-50 hover:bg-rose-500/40"
                  >
                    {e.retrySubmitBtn}
                  </button>
                </div>
              )}

              {/* Post-Exam Action Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                {resolvedPassed && nextUnlockedModuleId && onOpenModule && (
                  <button
                    type="button"
                    onClick={() => onOpenModule(nextUnlockedModuleId, 'lesson')}
                    className="min-h-[28px] rounded-lg border border-emerald-400 bg-emerald-500/25 px-2.5 py-1 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/35"
                  >
                    {e.nextModuleBtn}
                  </button>
                )}
                {resolvedResetModuleIds.length > 0 && onOpenModule && (
                  <button
                    type="button"
                    onClick={() => onOpenModule(resolvedResetModuleIds[0], 'lesson')}
                    className="min-h-[28px] rounded-lg border border-rose-400 bg-rose-500/25 px-2.5 py-1 text-[10px] font-extrabold text-rose-50 hover:bg-rose-500/35"
                  >
                    {e.resetStartFromBtn(formatModuleCodeFromId(resolvedResetModuleIds[0]))}
                  </button>
                )}
                {!cooldownState.active && (
                  <button
                    type="button"
                    onClick={handleRetakeExam}
                    className="min-h-[28px] rounded-lg border border-sky-400/60 bg-sky-500/15 px-2.5 py-1 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25"
                  >
                    {e.retakeExamBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onBackToRoadmap('phase_6')}
                  className="min-h-[28px] rounded-lg border border-slate-600 bg-slate-700 px-2.5 py-1 text-[10px] font-bold text-slate-100 hover:bg-slate-600"
                >
                  {e.backToRoadmapBtn}
                </button>
              </div>

              {/* 24-Pt Per-Question Breakdown List */}
              <div
                id={ANCHORS.learnArenaExamBreakdown}
                aria-label={e.breakdownAria}
                className="flex flex-col gap-1 border-t border-slate-700 pt-2"
              >
                <h3 className="text-[10px] font-extrabold tracking-wide text-slate-300 uppercase">
                  {e.breakdownHeading}
                </h3>
                <ul className="flex flex-col gap-1">
                  {localSummary.breakdown.map((row, idx) => {
                    const rowTone =
                      row.pointsEarned >= row.maxPoints
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : row.pointsEarned > 0
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : 'border-rose-500/40 bg-rose-500/10';
                    const ptsTone =
                      row.pointsEarned >= row.maxPoints
                        ? 'text-emerald-200'
                        : row.pointsEarned > 0
                          ? 'text-amber-200'
                          : 'text-rose-200';
                    return (
                      <li
                        key={row.exerciseId}
                        data-exam-slot={row.slot}
                        data-exam-points={row.pointsEarned}
                        className={`flex flex-col gap-1 rounded-lg border p-1.5 text-[10px] ${rowTone}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-slate-100 tabular-nums">
                              #{row.slot}
                            </span>
                            <span className={`font-black tabular-nums ${ptsTone}`}>
                              {e.breakdownRowPoints(row.pointsEarned, row.maxPoints)}
                            </span>
                            <span className="font-mono text-[9px] text-slate-300">
                              {e.breakdownSubmittedLabel}:{' '}
                              {row.answered
                                ? row.submittedUciMoves.join(' ')
                                : e.breakdownUnansweredLabel}
                            </span>
                            <span className="font-mono text-[9px] text-emerald-200">
                              · {e.breakdownSolutionLabel}: {row.solutionUciMoves.join(' ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSelectQuestion(idx)}
                              className="rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-100 hover:bg-slate-700"
                            >
                              {e.breakdownInspectBtn}
                            </button>
                            {row.pointsEarned < row.maxPoints &&
                              row.remedialModuleId &&
                              onOpenModule && (
                                <button
                                  type="button"
                                  onClick={() => onOpenModule(row.remedialModuleId!, 'lesson')}
                                  className="rounded border border-sky-400/60 bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-100 hover:bg-sky-500/30"
                                >
                                  {e.breakdownRemedialBtn(
                                    formatModuleCodeFromId(row.remedialModuleId),
                                  )}
                                </button>
                              )}
                          </div>
                        </div>
                        {row.matchedPartialNote && (
                          <p className="text-[9px] leading-snug text-amber-100">
                            {row.matchedPartialNote[lang]}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}
        </div>

        {/* Footer Controls */}
        <footer className="compact-coach-footer flex shrink-0 items-center justify-between gap-1.5 border-t border-slate-700/60 bg-slate-800 px-2 py-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChangeTab('lesson')}
              className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-600"
            >
              ← {c.learnTabLesson}
            </button>
            {!isSubmitted && !isLockedByCooldown && (
              <button
                type="button"
                onClick={() => void handleResetDraft()}
                className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-200 hover:bg-slate-600"
              >
                {e.resetSessionBtn}
              </button>
            )}
          </div>

          {!isSubmitted && !isLockedByCooldown && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitExamForGrading(runState, false)}
              className="min-h-[28px] shrink-0 rounded-md border border-emerald-400 bg-emerald-500/25 px-3 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/35 disabled:opacity-50"
            >
              {submitting
                ? e.submittingExamBtn
                : e.submitExamBtn(answeredCount, runState.items.length)}
            </button>
          )}
        </footer>
      </aside>
    </main>
  );
}
