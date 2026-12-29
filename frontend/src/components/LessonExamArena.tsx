import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import { prependFeedEvent, type ArenaFeedEvent } from '../domain/arenaMessageFeed';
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
import { usePortraitLayout } from '../hooks/usePortraitLayout';
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
import { EditorialArenaActionBar, EditorialArenaShell } from './EditorialArenaShell';
import { EditorialMessageDeck, type ArenaDeckCard } from './EditorialMessageDeck';
import { EditorialSegmentedToggle, EditorialTag } from './EditorialPrimitives';
import { FatigueBanner } from './FatigueBanner';
import type { SettingsTab } from './SettingsModal';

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
  onOpenSettings?: (tab?: SettingsTab) => void;
  onProgressUpdated: (nextProgress: UserModuleProgress) => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const EXAM_COLOR_TIER_TAG_TONE: Record<YusupovColorTier, 'warning' | 'info' | 'success'> = {
  Orange: 'warning',
  Blue: 'info',
  Green: 'success',
};

function formatExamChapterFromId(moduleId: string, t: CopyDictionary): string {
  const yuMatch = /^yu_6_(\d+)_(\d+)$/i.exec(moduleId);
  if (yuMatch) {
    const tier = Number(yuMatch[1]);
    const idx = Number(yuMatch[2]);
    const book = (tier - 1) * 3 + Math.ceil(idx / 6);
    return t.editorial.examChapterLabel(book, idx);
  }
  return moduleId.replace(/_/g, ' ');
}

const ZERO_VISUAL_AIDS: VisualAidsState = {
  values: false,
  halos: false,
  arrows: false,
  ad: false,
  sound: false,
};

type ExamTransientPayload =
  | { kind: 'continue_line'; playerSan: string; replySan: string }
  | { kind: 'answer_recorded'; uciMoves: string };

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
  onBackToBoard: _onBackToBoard,
  onOpenModule,
  onOpenSettings,
  onProgressUpdated,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: LessonExamArenaProps) {
  void _onBackToBoard;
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
  const [examFeedEvents, setExamFeedEvents] = useState<ArenaFeedEvent<ExamTransientPayload>[]>([]);

  const runStateRef = useRef<ExamRunState>(runState);
  runStateRef.current = runState;
  const questionEnteredAtRef = useRef<number>(Date.now());
  const activeSessionIdRef = useRef<string>(buildExamSessionId(mod.moduleId, 1));
  const submittingRef = useRef<boolean>(false);
  const feedSeqRef = useRef<number>(0);
  const soundFxRef = useRef<SoundFxPort | null>(null);

  const pushExamEvent = useCallback((event: Omit<ArenaFeedEvent<ExamTransientPayload>, 'seq'>) => {
    const nextSeq = feedSeqRef.current + 1;
    feedSeqRef.current = nextSeq;
    setExamFeedEvents((prev) => prependFeedEvent(prev, { ...event, seq: nextSeq }));
  }, []);

  const resetExamFeed = useCallback(() => {
    feedSeqRef.current = 0;
    setExamFeedEvents([]);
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
    feedSeqRef.current = 0;
    setSelectedSquare(null);
    setContinueBanner(null);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
    setHydrated(false);
    setExamFeedEvents([]);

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
        } else if (err instanceof CurriculumGateLockedError) {
          // Silent local preview checkpoint when module is locked
        } else if (options.showToast) {
          onNotifyRef.current(tRef.current.toasts.examCheckpointError, 'error');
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
          } else if (res.resetModuleIds && res.resetModuleIds.length > 0) {
            playSound('blunder');
          } else if (res.cooldownUntil) {
            playSound('blunder');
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
        } else if (err instanceof CurriculumGateLockedError) {
          setLockedPreview(true);
        } else {
          setSubmitError(true);
          onNotifyRef.current(tRef.current.toasts.examSubmitError, 'error');
        }
      } finally {
        setSubmitting(false);
        submittingRef.current = false;
      }
    },
    [api, cooldownState.active, examConfig, playSound],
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
    resetExamFeed();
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
      const updatedItem = outcome.state.items[outcome.state.currentIndex];
      if (outcome.kind === 'continue_line' && outcome.playerMoveSan && outcome.opponentReplySan) {
        setContinueBanner({
          playerSan: outcome.playerMoveSan,
          replySan: outcome.opponentReplySan,
        });
        pushExamEvent({
          id: `exam-continue-${feedSeqRef.current + 1}`,
          kind: 'continue_line',
          tone: 'info',
          payload: {
            kind: 'continue_line',
            playerSan: outcome.playerMoveSan,
            replySan: outcome.opponentReplySan,
          },
        });
      } else {
        setContinueBanner(null);
        if (updatedItem?.status === 'answered') {
          pushExamEvent({
            id: `exam-answer-${outcome.state.currentIndex}`,
            kind: 'answer_recorded',
            tone: 'info',
            payload: {
              kind: 'answer_recorded',
              uciMoves: updatedItem.submittedUciMoves.join(' '),
            },
          });
        }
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
    resetExamFeed();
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
    resetExamFeed();
    const fresh = createExamRunState({ module: mod, exercises });
    setRunState(fresh);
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
    resetExamFeed();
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

  const isPortrait = usePortraitLayout();
  const formattedClock = formatExamClock(runState.remainingSec);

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
  );

  const statusBarNode = (
    <div className="editorial-play-status-bar">
      <span className="editorial-tabular min-w-0 truncate text-[var(--ink)]">
        {activeItem && activeItem.submittedUciMoves.length > 0
          ? activeItem.submittedUciMoves.join(' ')
          : activeItem
            ? c.turnToMoveLabel(activeItem.exercise.playerColor)
            : e.progressBadge(answeredCount, runState.items.length)}
      </span>
      <span className="editorial-tabular shrink-0 text-[var(--muted)]">
        {activeItem
          ? t.editorial.examQuestionPointsMeta(activeItem.exercise.examSlot, activeItem.exercise.maxPoints)
          : `${answeredCount}/${runState.items.length}`}
      </span>
    </div>
  );

  const actionBarNode = isLockedByCooldown ? (
    <EditorialArenaActionBar columns={2}>
      <button
        type="button"
        onClick={() => onBackToRoadmap('phase_6')}
        className="editorial-play-action-btn"
      >
        {e.backToRoadmapBtn}
      </button>
      <button
        type="button"
        onClick={() => onChangeTab('lesson')}
        className="editorial-play-action-btn arena-btn--primary"
      >
        {e.cooldownReviewLessonBtn}
      </button>
    </EditorialArenaActionBar>
  ) : isSubmitted ? (
    <EditorialArenaActionBar columns={!cooldownState.active ? 3 : 2}>
      <button
        type="button"
        onClick={() => onBackToRoadmap('phase_6')}
        className="editorial-play-action-btn"
      >
        {e.backToRoadmapBtn}
      </button>
      {!cooldownState.active && (
        <button
          type="button"
          onClick={handleRetakeExam}
          className="editorial-play-action-btn"
        >
          {e.retakeExamBtn}
        </button>
      )}
      {resolvedPassed && nextUnlockedModuleId && onOpenModule ? (
        <button
          type="button"
          onClick={() => onOpenModule(nextUnlockedModuleId, 'lesson')}
          className="editorial-play-action-btn arena-btn--primary"
        >
          {e.nextModuleBtn}
        </button>
      ) : resolvedResetModuleIds.length > 0 && onOpenModule ? (
        <button
          type="button"
          data-module-id={resolvedResetModuleIds[0]}
          data-module-code={formatModuleCodeFromId(resolvedResetModuleIds[0])}
          onClick={() => onOpenModule(resolvedResetModuleIds[0], 'lesson')}
          className="editorial-play-action-btn arena-btn--primary"
        >
          {e.resetStartFromBtn(formatExamChapterFromId(resolvedResetModuleIds[0], t))}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onChangeTab('lesson')}
          className="editorial-play-action-btn arena-btn--primary"
        >
          {t.editorial.lessonBackToLessonCta}
        </button>
      )}
    </EditorialArenaActionBar>
  ) : (
    <EditorialArenaActionBar columns={3}>
      <button
        type="button"
        disabled={!activeItem || activeItem.submittedUciMoves.length === 0}
        onClick={handleClearAnswer}
        className="editorial-play-action-btn"
      >
        {e.clearAnswerBtn}
      </button>
      <button
        type="button"
        disabled={checkpointSaving}
        onClick={() => void syncCheckpoint(runState, { showToast: true })}
        className="editorial-play-action-btn"
      >
        {checkpointSaving ? e.savingCheckpointBtn : e.saveCheckpointBtn}
      </button>
      <button
        type="button"
        disabled={submitting}
        onClick={() => void submitExamForGrading(runState, false)}
        className="editorial-play-action-btn arena-btn--primary"
      >
        {submitting
          ? e.submittingExamBtn
          : e.submitExamBtn(answeredCount, runState.items.length)}
      </button>
    </EditorialArenaActionBar>
  );

  void continueBanner;

  const examSlotButtons = runState.items.map((item, idx) => {
    const isCurrent = idx === runState.currentIndex;
    const breakdownRow = localSummary.breakdown[idx];
    let slotClass = 'editorial-exam-slot';
    let statusText = e.navStatusUnanswered;

    if (isSubmitted && breakdownRow) {
      statusText = e.navStatusPoints(breakdownRow.pointsEarned, breakdownRow.maxPoints);
      if (breakdownRow.pointsEarned >= breakdownRow.maxPoints) {
        slotClass += ' editorial-exam-slot--full';
      } else if (breakdownRow.pointsEarned > 0) {
        slotClass += ' editorial-exam-slot--partial';
      } else {
        slotClass += ' editorial-exam-slot--zero';
      }
    } else if (item.status === 'answered') {
      statusText = e.navStatusAnswered;
      slotClass += ' editorial-exam-slot--answered';
    } else if (item.status === 'in_progress') {
      statusText = e.navStatusInProgress;
      slotClass += ' editorial-exam-slot--in-progress';
    }

    if (isCurrent) {
      slotClass += ' editorial-exam-slot--current';
    }

    return (
      <button
        key={item.exercise.exerciseId}
        type="button"
        aria-current={isCurrent ? 'step' : undefined}
        aria-label={e.questionNavBtnAria(item.exercise.examSlot, statusText)}
        onClick={() => handleSelectQuestion(idx)}
        className={slotClass}
      >
        {item.exercise.examSlot}
      </button>
    );
  });

  const examNavNode = isPortrait ? (
    <nav
      id={ANCHORS.learnArenaExamNav}
      aria-label={e.navigatorAria}
      data-scroll-x="true"
      className="editorial-exam-nav-strip"
    >
      {examSlotButtons}
    </nav>
  ) : (
    <nav
      id={ANCHORS.learnArenaExamNav}
      aria-label={e.navigatorAria}
      className="border border-[var(--border-strong)] bg-[var(--surface)] p-1.5"
    >
      <div className="editorial-exam-nav-grid">{examSlotButtons}</div>
    </nav>
  );

  const cooldownCardContent = showCooldownBanner ? (
    <section
      id={ANCHORS.examCooldownBanner}
      aria-label={e.cooldownBannerAria}
      data-cooldown-days={examConfig.cooldownDays}
      className="editorial-drill-result editorial-drill-result--warning"
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="editorial-display m-0 text-[16px]">
          {e.cooldownBannerTitle(examConfig.cooldownDays)}
        </h2>
        <EditorialTag tone="warning" className="editorial-tabular">
          {formatCooldownCountdown(
            resolvedCooldownRemainingSec || examConfig.cooldownDays * 86400,
            lang,
          )}
        </EditorialTag>
      </div>

      <p className="editorial-tabular m-0 text-[10.5px] font-bold text-[var(--ink)]">
        {e.cooldownCountdownLine(
          formatCooldownCountdown(
            resolvedCooldownRemainingSec || examConfig.cooldownDays * 86400,
            lang,
          ),
          formatIsoDateShort(resolvedCooldownUntil),
        )}
      </p>

      <p className="m-0 text-[10px] leading-snug text-[var(--muted)]">
        {e.cooldownExplanation(examConfig.passPoints, examConfig.partialMinPoints)}
      </p>

      {onOpenModule && remedialLinks.length > 0 && (
        <div className="flex flex-col gap-1 pt-0.5">
          <span className="text-[9.5px] font-bold uppercase tracking-[0.05em] text-[var(--muted)]">
            {e.cooldownRemedialHeading}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {remedialLinks.slice(0, 6).map((remId) => (
              <button
                key={remId}
                type="button"
                data-module-id={remId}
                data-module-code={formatModuleCodeFromId(remId)}
                onClick={() => onOpenModule(remId, 'lesson')}
                className="editorial-inline-btn"
              >
                {e.breakdownRemedialBtn(formatExamChapterFromId(remId, t))}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  ) : null;

  const resultCardContent = isSubmitted ? (
    <section
      id={ANCHORS.learnArenaResult}
      aria-label={e.breakdownHeading}
      className={`editorial-drill-result${
        resolvedPassed
          ? ' editorial-drill-result--success'
          : resolvedResetModuleIds.length > 0
            ? ' editorial-drill-result--danger'
            : ' editorial-drill-result--warning'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="editorial-display m-0 text-[17px]">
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
            className="editorial-tabular m-0 mt-0.5 text-[13px] font-black text-[var(--ink)]"
          >
            {e.pointsHeadline(resolvedPointsEarned, resolvedPointsMax, resolvedScore100)}
          </p>
        </div>

        <div className="flex flex-col items-end gap-0.5">
          <EditorialTag tone="muted" ariaLabel={c.starsAria(resolvedStars)}>
            {'★'.repeat(resolvedStars)}
            {'☆'.repeat(Math.max(0, 3 - resolvedStars))}
          </EditorialTag>
          <span className="editorial-tabular text-[10px] font-semibold text-[var(--muted)]">
            {e.creditSplitLine(
              localSummary.fullCreditCount,
              localSummary.partialCreditCount,
              localSummary.zeroCreditCount,
            )}
          </span>
        </div>
      </div>

      {unlockedGraduationBadge && (
        <div
          data-badge-unlocked={YUSUPOV_GRADUATION_BADGE_ID}
          className="editorial-drill-banner editorial-drill-banner--success font-extrabold"
        >
          {e.grandGradAchievedBanner}
        </div>
      )}

      {!resolvedPassed &&
        examConfig.isGrandGraduation &&
        resolvedPointsEarned >= examConfig.passPoints && (
          <p
            data-testid="exam-grand-grad-pending-rapid"
            className="editorial-drill-banner editorial-drill-banner--info m-0 font-semibold"
          >
            {e.grandGradPendingRapidNote(
              annotatedRapidGamesCount,
              localSummary.annotatedRapidGamesRequired,
            )}
          </p>
        )}

      {resolvedResetModuleIds.length > 0 && !resolvedPassed && (
        <div
          data-testid="exam-reset-notice"
          className="editorial-drill-banner editorial-drill-banner--danger"
        >
          <strong className="font-extrabold">{e.resetNoticeTitle}</strong>
          <p className="m-0 opacity-90">
            {e.resetNoticeBody(resolvedResetModuleIds.length, examConfig.partialMinPoints)}
          </p>
          <div className="flex flex-wrap items-center gap-1">
            {resolvedResetModuleIds.map((resetId) => (
              <button
                key={resetId}
                type="button"
                data-module-id={resetId}
                data-module-code={formatModuleCodeFromId(resetId)}
                onClick={() => onOpenModule?.(resetId, 'lesson')}
                className="editorial-inline-btn"
              >
                {formatExamChapterFromId(resetId, t)}
              </button>
            ))}
          </div>
        </div>
      )}

      {lockedPreview && (
        <p className="editorial-drill-banner editorial-drill-banner--warning m-0 font-semibold">
          {e.lockedPreviewNote}
        </p>
      )}

      {submitError && (
        <div className="editorial-drill-banner editorial-drill-banner--danger">
          <div className="flex items-center justify-between gap-2">
            <span>{t.toasts.examSubmitError}</span>
            <button
              type="button"
              onClick={() => void submitExamForGrading(runState)}
              className="editorial-inline-btn"
            >
              {e.retrySubmitBtn}
            </button>
          </div>
        </div>
      )}

      <div
        id={ANCHORS.learnArenaExamBreakdown}
        aria-label={e.breakdownAria}
        className="flex flex-col gap-1 border-t border-[var(--border)] pt-2"
      >
        <h3 className="m-0 text-[9.5px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
          {e.breakdownHeading}
        </h3>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {localSummary.breakdown.map((row, idx) => {
            const rowClass =
              row.pointsEarned >= row.maxPoints
                ? 'editorial-drill-banner editorial-drill-banner--success'
                : row.pointsEarned > 0
                  ? 'editorial-drill-banner editorial-drill-banner--warning'
                  : 'editorial-drill-banner editorial-drill-banner--danger';
            return (
              <li
                key={row.exerciseId}
                data-exam-slot={row.slot}
                data-exam-points={row.pointsEarned}
                className={rowClass}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="editorial-tabular font-extrabold">#{row.slot}</span>
                    <span className="editorial-tabular font-black">
                      {e.breakdownRowPoints(row.pointsEarned, row.maxPoints)}
                    </span>
                    <span className="font-mono text-[9.5px]">
                      {e.breakdownSubmittedLabel}:{' '}
                      {row.answered
                        ? row.submittedUciMoves.join(' ')
                        : e.breakdownUnansweredLabel}
                    </span>
                    <span className="font-mono text-[9.5px]">
                      · {e.breakdownSolutionLabel}: {row.solutionUciMoves.join(' ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSelectQuestion(idx)}
                      className="editorial-inline-btn"
                    >
                      {e.breakdownInspectBtn}
                    </button>
                    {row.pointsEarned < row.maxPoints &&
                      row.remedialModuleId &&
                      onOpenModule && (
                        <button
                          type="button"
                          data-module-id={row.remedialModuleId}
                          data-module-code={formatModuleCodeFromId(row.remedialModuleId)}
                          onClick={() => onOpenModule(row.remedialModuleId!, 'lesson')}
                          className="editorial-inline-btn"
                        >
                          {e.breakdownRemedialBtn(
                            formatExamChapterFromId(row.remedialModuleId, t),
                          )}
                        </button>
                      )}
                  </div>
                </div>
                {row.matchedPartialNote && (
                  <p className="m-0 text-[9.5px] leading-snug">
                    {row.matchedPartialNote[lang]}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  ) : null;

  const deckCards: ArenaDeckCard[] = [];
  if (isLockedByCooldown && cooldownCardContent) {
    deckCards.push({
      id: 'exam-cooldown',
      tone: 'warning',
      content: cooldownCardContent,
    });
  } else if (isSubmitted && resultCardContent) {
    deckCards.push({
      id: 'exam-result',
      tone: resolvedPassed
        ? 'success'
        : resolvedResetModuleIds.length > 0
          ? 'danger'
          : 'warning',
      content: resultCardContent,
    });
    if (showCooldownBanner && cooldownCardContent) {
      deckCards.push({
        id: 'exam-cooldown',
        tone: 'warning',
        content: cooldownCardContent,
      });
    }
  }

  for (const event of examFeedEvents) {
    const payload = event.payload;
    if (payload.kind === 'continue_line') {
      deckCards.push({
        id: event.id,
        tone: event.tone,
        content: (
          <p
            role="status"
            className="editorial-drill-banner editorial-drill-banner--info m-0 font-bold"
          >
            {e.continueLineBanner(payload.playerSan, payload.replySan)}
          </p>
        ),
      });
    } else if (!isSubmitted) {
      deckCards.push({
        id: event.id,
        tone: event.tone,
        content: (
          <p
            role="status"
            data-testid="exam-answer-recorded"
            className="editorial-drill-banner editorial-drill-banner--info editorial-tabular m-0 font-bold"
          >
            {e.answerRecordedBanner(payload.uciMoves)}
          </p>
        ),
      });
    }
  }

  if (
    !isSubmitted &&
    activeItem?.status === 'answered' &&
    !examFeedEvents.some((ev) => ev.id === `exam-answer-${runState.currentIndex}`)
  ) {
    deckCards.push({
      id: `exam-answer-${runState.currentIndex}`,
      tone: 'info',
      content: (
        <p
          role="status"
          data-testid="exam-answer-recorded"
          className="editorial-drill-banner editorial-drill-banner--info editorial-tabular m-0 font-bold"
        >
          {e.answerRecordedBanner(activeItem.submittedUciMoves.join(' '))}
        </p>
      ),
    });
  }

  deckCards.push({
    id: 'exam-question',
    tone: 'default',
    content: (
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
            <EditorialTag tone="accent" className="editorial-tabular">
              {t.editorial.examTargetPointsLabel(examConfig.passPoints, 24)}
            </EditorialTag>
            <EditorialTag tone={EXAM_COLOR_TIER_TAG_TONE[bookInfo.colorTier]}>
              {e.colorTierLabels[bookInfo.colorTier]}
            </EditorialTag>
            {examConfig.isGrandGraduation ? (
              <EditorialTag tone="warning">{e.grandGradBadge}</EditorialTag>
            ) : examConfig.isSynthesisExam ? (
              <EditorialTag tone="info">{e.synthesisExamBadge}</EditorialTag>
            ) : null}
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
            <EditorialTag tone="danger" testId="exam-zero-hints-badge">
              {e.zeroHintsBadge}
            </EditorialTag>
            {runState.resumedFromServer && !isSubmitted && (
              <EditorialTag tone="info" testId="exam-resumed-badge">
                {e.resumedSessionBadge}
              </EditorialTag>
            )}
            <EditorialTag tone="muted" className="editorial-tabular">
              {e.progressBadge(answeredCount, runState.items.length)}
            </EditorialTag>
          </div>
        </div>

        {activeItem && !isLockedByCooldown && (
          <section className="editorial-drill-card">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h2 className="editorial-display m-0 text-[15px]">
                {e.questionSlotTitle(
                  activeItem.exercise.examSlot,
                  runState.items.length,
                  activeItem.exercise.maxPoints,
                )}
              </h2>
              <div className="flex items-center gap-1">
                <EditorialTag tone="muted">
                  {c.turnToMoveLabel(activeItem.exercise.playerColor)}
                </EditorialTag>
                <EditorialTag tone="default" className="editorial-tabular">
                  ~{activeItem.exercise.ratingBand}
                </EditorialTag>
              </div>
            </div>

            <p className="m-0 text-[11px] leading-snug text-[var(--ink)]">
              {activeItem.exercise.prompt[lang]}
            </p>

            {!isSubmitted && (
              <>
                {activeItem.status !== 'answered' && (
                  <p className="m-0 text-[10px] text-[var(--muted)]">{e.unansweredPromptHint}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={runState.currentIndex === 0}
                      onClick={() => handleSelectQuestion(runState.currentIndex - 1)}
                      className="editorial-inline-btn"
                    >
                      {e.prevQuestionBtn}
                    </button>
                    <button
                      type="button"
                      disabled={runState.currentIndex >= runState.items.length - 1}
                      onClick={() => handleSelectQuestion(runState.currentIndex + 1)}
                      className="editorial-inline-btn"
                    >
                      {e.nextQuestionBtn}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleResetDraft()}
                    className="editorial-inline-btn"
                  >
                    {e.resetSessionBtn}
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    ),
  });

  const deckNode = (
    <div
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
          <>
            <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
            {examNavNode}
          </>
        }
      />
    </div>
  );

  return (
    <EditorialArenaShell
      id={ANCHORS.learnArenaExam}
      ariaLabel={e.arenaAria}
      isPortrait={isPortrait}
      mainDataAttrs={{
        'data-color-tier': bookInfo.colorTier,
        'data-book-number': String(bookInfo.bookNumber),
        'data-exam-status': isLockedByCooldown ? 'cooldown' : runState.runStatus,
        'data-module-id': mod.moduleId,
        'data-module-code': mod.code,
      }}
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
                {t.editorial.examHeaderSubtitle(
                  bookInfo.bookNumber,
                  e.colorTierLabels[bookInfo.colorTier],
                  e.zeroHintsBadge,
                )}
              </span>
            </div>
          }
          rightSlot={
            <span
              id={ANCHORS.learnArenaTimer}
              aria-label={e.clockLabel(formattedClock)}
              className={`editorial-topbar-badge editorial-tabular ${
                isLowClock ? 'editorial-topbar-badge--danger' : 'editorial-topbar-badge--inverted'
              }`}
            >
              {formattedClock}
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
                controlsId: ANCHORS.learnArenaExam,
              },
            ]}
          />
          <div className="editorial-drill-side-body">{deckNode}</div>
          {actionBarNode}
        </aside>
      }
    />
  );
}
