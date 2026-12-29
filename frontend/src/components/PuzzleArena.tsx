import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWebAudioSoundFx, type SoundFxPort } from '../audio/soundFx';
import {
  prependFeedEvent,
  upsertFeedEventInPlace,
  type ArenaFeedEvent,
} from '../domain/arenaMessageFeed';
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
import { usePortraitLayout } from '../hooks/usePortraitLayout';
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
import { EditorialArenaActionBar, EditorialArenaShell } from './EditorialArenaShell';
import { EditorialMessageDeck, type ArenaDeckCard } from './EditorialMessageDeck';
import { EditorialSegmentedToggle, EditorialTag } from './EditorialPrimitives';
import { FatigueBanner } from './FatigueBanner';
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

type PuzzleFeedPayload =
  | { kind: 'prompt' }
  | { kind: 'hint'; text: string }
  | { kind: 'step'; playerSan: string; replySan: string }
  | { kind: 'wrong_retry'; wrongSan: string }
  | {
      kind: 'outcome';
      status: 'solved' | 'failed' | 'timed_out';
      san: string;
      matchedAltMove: boolean;
      expectedUci: string;
    }
  | { kind: 'result' };

function createInitialPuzzlePromptEvent(): ArenaFeedEvent<PuzzleFeedPayload> {
  return {
    id: 'prompt',
    kind: 'prompt',
    tone: 'default',
    seq: 1,
    payload: { kind: 'prompt' },
  };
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
  const [feedEvents, setFeedEvents] = useState<ArenaFeedEvent<PuzzleFeedPayload>[]>(() => [
    createInitialPuzzlePromptEvent(),
  ]);

  const sessionStartedAtRef = useRef<number>(Date.now());
  const itemStartedAtRef = useRef<number>(Date.now());
  const activeSessionIdRef = useRef<string>(buildPuzzleSessionId(mod.moduleId, 1));
  const submittedSessionIdRef = useRef<string | null>(null);
  const feedSeqRef = useRef<number>(1);
  const timeoutOutcomeIdxRef = useRef<number | null>(null);
  const resultAddedForRunRef = useRef<boolean>(false);
  const soundFxRef = useRef<SoundFxPort | null>(null);

  const pushFeedEvent = useCallback((event: Omit<ArenaFeedEvent<PuzzleFeedPayload>, 'seq'>) => {
    const nextSeq = feedSeqRef.current + 1;
    feedSeqRef.current = nextSeq;
    setFeedEvents((prev) => prependFeedEvent(prev, { ...event, seq: nextSeq }));
  }, []);

  const resetItemFeed = useCallback(() => {
    feedSeqRef.current = 1;
    timeoutOutcomeIdxRef.current = null;
    setFeedEvents([createInitialPuzzlePromptEvent()]);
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
    feedSeqRef.current = 1;
    timeoutOutcomeIdxRef.current = null;
    resultAddedForRunRef.current = false;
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
    setFeedEvents([createInitialPuzzlePromptEvent()]);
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
        return;
      }

      if (isItemActive && itemTimeLimitSec !== null && nextItemSec >= itemTimeLimitSec) {
        setSelectedSquare(null);
        setStepBanner(null);
        const currentIdx = sessionState.currentIndex;
        const expectedUci =
          activeItem?.exercise.solutionTree.uciMoves[activeItem.plyIndex] ??
          activeItem?.exercise.solutionTree.uciMoves[0] ??
          '';
        setSessionState((prev) => applyPuzzleItemTimeout(prev, nextItemMs));
        if (timeoutOutcomeIdxRef.current !== currentIdx) {
          timeoutOutcomeIdxRef.current = currentIdx;
          pushFeedEvent({
            id: `outcome-timeout-${currentIdx}`,
            kind: 'outcome',
            tone: 'warning',
            payload: {
              kind: 'outcome',
              status: 'timed_out',
              san: '',
              matchedAltMove: false,
              expectedUci,
            },
          });
        }
        playSound('blunder');
      }
    }, 500);

    return () => {
      window.clearInterval(timer);
    };
  }, [
    activeItem,
    isCompleted,
    isItemActive,
    itemTimeLimitSec,
    moduleTimeLimitSec,
    playSound,
    pushFeedEvent,
    sessionState.currentIndex,
  ]);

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
    [api, mod],
  );

  // Auto-submit once per completed run (idempotent via sessionId) and prepend Result at 1/N
  useEffect(() => {
    if (!isCompleted || sessionState.items.length === 0) {
      return;
    }
    if (!resultAddedForRunRef.current) {
      resultAddedForRunRef.current = true;
      const nextSeq = feedSeqRef.current + 1;
      feedSeqRef.current = nextSeq;
      const tone = sessionResult
        ? sessionResult.passedGate
          ? 'success'
          : 'danger'
        : localSummary.passedGate
          ? 'success'
          : 'danger';
      setFeedEvents((prev) =>
        upsertFeedEventInPlace(prev, {
          id: 'result',
          kind: 'result',
          tone,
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
    void submitFinishedSession(sessionState);
  }, [isCompleted, localSummary.passedGate, sessionResult, sessionState, submitFinishedSession]);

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
      const nextItem = getActivePuzzleItem(outcome.state);
      const nextExpectedUci =
        nextItem?.exercise.solutionTree.uciMoves[nextItem.plyIndex] ??
        nextItem?.exercise.solutionTree.uciMoves[0] ??
        '';

      if (outcome.kind === 'solved') {
        setStepBanner(null);
        playSound('win');
        pushFeedEvent({
          id: `outcome-solved-${sessionState.currentIndex}-${feedSeqRef.current + 1}`,
          kind: 'outcome',
          tone: 'success',
          payload: {
            kind: 'outcome',
            status: 'solved',
            san: nextItem?.lastMove?.san ?? '',
            matchedAltMove: Boolean(nextItem?.matchedAltMove),
            expectedUci: nextExpectedUci,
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
          id: `outcome-failed-${sessionState.currentIndex}-${feedSeqRef.current + 1}`,
          kind: 'outcome',
          tone: 'danger',
          payload: {
            kind: 'outcome',
            status: 'failed',
            san: nextItem?.lastWrongMoveSan ?? '—',
            matchedAltMove: false,
            expectedUci: nextExpectedUci,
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
    const updated = getActivePuzzleItem(res.state);
    const fallbackUci =
      updated?.exercise.solutionTree.uciMoves[updated.plyIndex] ??
      updated?.exercise.solutionTree.uciMoves[0] ??
      '';
    const hintText =
      updated?.exercise.hintText?.[lang] ?? t.editorial.msgDeckHintMove(fallbackUci);
    pushFeedEvent({
      id: `hint-${feedSeqRef.current + 1}`,
      kind: 'hint',
      tone: 'info',
      payload: { kind: 'hint', text: hintText },
    });
  };

  const handleSkip = () => {
    const solveTimeMs = Date.now() - itemStartedAtRef.current;
    const expectedUci =
      activeItem?.exercise.solutionTree.uciMoves[activeItem.plyIndex] ??
      activeItem?.exercise.solutionTree.uciMoves[0] ??
      '';
    const wrongSan = activeItem?.lastWrongMoveSan ?? '—';
    setSelectedSquare(null);
    setStepBanner(null);
    setSessionState((prev) => revealSolutionAndSkipPuzzle(prev, solveTimeMs));
    pushFeedEvent({
      id: `outcome-skip-${sessionState.currentIndex}-${feedSeqRef.current + 1}`,
      kind: 'outcome',
      tone: 'danger',
      payload: {
        kind: 'outcome',
        status: 'failed',
        san: wrongSan,
        matchedAltMove: false,
        expectedUci,
      },
    });
    playSound('blunder');
  };

  const handleToggleVaultFlag = () => {
    if (!activeItem) {
      return;
    }
    setSessionState((prev) => toggleVaultFlag(prev));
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
    if (!isLastPuzzle) {
      resetItemFeed();
    }
    setSessionState((prev) => advanceToNextPuzzle(prev, elapsedSec));
  };

  const handleRestartSet = () => {
    const nextRun = runCounter + 1;
    const now = Date.now();
    sessionStartedAtRef.current = now;
    itemStartedAtRef.current = now;
    activeSessionIdRef.current = buildPuzzleSessionId(mod.moduleId, nextRun);
    submittedSessionIdRef.current = null;
    resultAddedForRunRef.current = false;
    resetItemFeed();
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

  const isPortrait = usePortraitLayout();
  const boardVisibleFiles = useMemo(
    () => (activeItem?.exercise.playerColor === 'b' ? [...FILES].reverse() : FILES),
    [activeItem?.exercise.playerColor],
  );
  const boardVisibleRanks = useMemo(
    () => (activeItem?.exercise.playerColor === 'b' ? [...RANKS].reverse() : RANKS),
    [activeItem?.exercise.playerColor],
  );

  const resolvedCount = sessionState.items.filter((item) => item.status !== 'active').length;
  const progressPct = totalPuzzles > 0 ? Math.min(100, Math.round((resolvedCount / totalPuzzles) * 100)) : 0;
  const showHintBtn =
    !isCompleted &&
    isItemActive &&
    !sessionState.isDiagnosticMix &&
    sessionState.hintsAllowedPerPuzzle > 0;
  const hasNextModule = Boolean(nextUnlockedModuleId && onOpenModule);
  const starText = `${'★'.repeat(progress.stars)}${'☆'.repeat(Math.max(0, 3 - progress.stars))}`;

  const actionColumns = isCompleted
    ? hasNextModule
      ? 3
      : 2
    : isItemActive
      ? sessionState.isDiagnosticMix
        ? 3
        : 3 + (showHintBtn ? 1 : 0)
      : 3;

  const progressBarNode = (
    <div
      role="progressbar"
      aria-label={c.puzzleArenaAria}
      aria-valuenow={resolvedCount}
      aria-valuemin={0}
      aria-valuemax={Math.max(1, totalPuzzles)}
      className="editorial-drill-progress-track"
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
  );

  const statusBarNode = (
    <div className="editorial-play-status-bar">
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          aria-hidden="true"
          className={`editorial-turn-swatch${
            activeItem?.exercise.playerColor === 'b' ? ' editorial-turn-swatch--black' : ''
          }`}
        />
        <span className="truncate font-semibold">
          {c.turnToMoveLabel(activeItem?.exercise.playerColor ?? 'w')}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {!isCompleted && moduleTimeLimitSec !== null && itemTimeLimitSec !== null ? (
          <span
            className={`editorial-play-stat editorial-tabular${
              itemTimeLimitSec - itemElapsedSec <= 10
                ? ' font-bold text-[var(--panel-warning-text)]'
                : ''
            }`}
          >
            {c.puzzleItemTimerLabel(itemClockText)}
          </span>
        ) : (
          <span className="editorial-play-stat editorial-tabular">
            {t.editorial.drillScoreCompact(displayedScore)}
          </span>
        )}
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
      {isCompleted ? (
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
      ) : isItemActive && activeItem ? (
        sessionState.isDiagnosticMix ? (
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
              aria-pressed={activeItem.flaggedForVault}
              onClick={handleToggleVaultFlag}
              className={`editorial-play-action-btn${
                activeItem.flaggedForVault ? ' arena-btn--active-warning' : ''
              }`}
            >
              {activeItem.flaggedForVault ? c.puzzleFlaggedVaultBtn : c.puzzleFlagVaultBtn}
            </button>
            <button
              type="button"
              onClick={handleRestartSet}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {c.puzzleRestartBtn}
            </button>
          </>
        ) : (
          <>
            {showHintBtn && (
              <button
                type="button"
                disabled={!hintAvailable}
                onClick={handleHint}
                className="editorial-play-action-btn"
              >
                {activeItem.hintsUsed >= sessionState.hintsAllowedPerPuzzle
                  ? c.puzzleHintUsedBadge
                  : c.puzzleHintRemainingBtn(
                      Math.max(0, sessionState.hintsAllowedPerPuzzle - activeItem.hintsUsed),
                      sessionState.hintsAllowedPerPuzzle,
                    )}
              </button>
            )}
            <button
              type="button"
              aria-pressed={activeItem.flaggedForVault}
              onClick={handleToggleVaultFlag}
              className={`editorial-play-action-btn${
                activeItem.flaggedForVault ? ' arena-btn--active-warning' : ''
              }`}
            >
              {activeItem.flaggedForVault ? c.puzzleFlaggedVaultBtn : c.puzzleFlagVaultBtn}
            </button>
            <button
              type="button"
              onClick={handleSkip}
              className="editorial-play-action-btn"
            >
              {c.puzzleSkipBtn}
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('lesson')}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {t.editorial.lessonBackToLessonCta}
            </button>
          </>
        )
      ) : (
        <>
          <button
            type="button"
            onClick={() => onChangeTab('lesson')}
            className="editorial-play-action-btn"
          >
            {t.editorial.lessonBackToLessonCta}
          </button>
          {activeItem && (
            <button
              type="button"
              aria-pressed={activeItem.flaggedForVault}
              onClick={handleToggleVaultFlag}
              className={`editorial-play-action-btn${
                activeItem.flaggedForVault ? ' arena-btn--active-warning' : ''
              }`}
            >
              {activeItem.flaggedForVault ? c.puzzleFlaggedVaultBtn : c.puzzleFlagVaultBtn}
            </button>
          )}
          <button
            type="button"
            onClick={handleNextOrFinish}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {isLastPuzzle ? c.puzzleFinishBtn : c.puzzleNextBtn}
          </button>
        </>
      )}
    </EditorialArenaActionBar>
  );

  const deckCards: ArenaDeckCard[] = feedEvents.map((event) => {
    const payload = event.payload;
    if (payload.kind === 'result') {
      return {
        id: event.id,
        tone: displayedPassedGate ? 'success' : 'danger',
        content: (
          <section
            id={ANCHORS.learnArenaResult}
            aria-label={
              displayedPassedGate ? c.puzzleResultTitlePassed : c.puzzleResultTitleReset
            }
            className={`editorial-drill-result${
              displayedPassedGate
                ? ' editorial-drill-result--success'
                : ' editorial-drill-result--danger'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <EditorialTag tone={displayedPassedGate ? 'success' : 'danger'}>
                  {displayedPassedGate ? c.puzzleGatePassedBadge : c.puzzleGateResetBadge}
                </EditorialTag>
                <h2 className="editorial-display m-0 text-[18px]">
                  {displayedPassedGate
                    ? c.puzzleResultTitlePassed
                    : c.puzzleResultTitleReset}
                </h2>
              </div>
              <EditorialTag tone="accent" className="editorial-tabular">
                {c.sandboxScoreSummary(displayedScore, displayedStars)}
              </EditorialTag>
            </div>

            <p className="m-0 text-[11px] font-semibold text-[var(--ink)]">
              {c.puzzleAccuracyLine(
                displayedAccuracy,
                localSummary.solvedCount,
                localSummary.totalCount,
                localSummary.firstTryAccuracyPct,
              )}
            </p>

            {submitting && (
              <p className="m-0 text-[10px] font-semibold text-[var(--muted)]">
                {c.sandboxSavingResult}
              </p>
            )}

            <p
              className={`m-0 text-[10px] font-semibold ${
                displayedPassedGate
                  ? 'text-[var(--panel-success-text)]'
                  : 'text-[var(--panel-danger-text)]'
              }`}
            >
              {sessionResult ? sessionResult.gateReason : localGateReasonText}
            </p>

            {lockedPreview && (
              <p className="m-0 text-[10px] font-semibold text-[var(--panel-warning-text)]">
                {c.sandboxLockedPreviewNote}
              </p>
            )}

            {submitError && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void submitFinishedSession(sessionState)}
                  className="arena-btn--danger px-2 py-0.5 text-[10px] font-bold uppercase"
                >
                  {c.roadmapRetryBtn}
                </button>
              </div>
            )}

            <p className="m-0 text-[10px] font-semibold text-[var(--panel-warning-text)]">
              {c.puzzleVaultQueueSummary(localSummary.vaultFlaggedIds.length)}
            </p>

            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[10px]">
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
                    className="flex items-center justify-between gap-2 border border-[var(--border)] bg-[var(--bg)] px-2 py-1"
                  >
                    <span className="truncate font-semibold text-[var(--ink)]">
                      #{idx + 1} ·{' '}
                      {item.status === 'solved'
                        ? c.puzzleStatusSolved
                        : item.status === 'timed_out'
                          ? c.puzzleStatusTimedOut
                          : c.puzzleStatusMissed}
                      {item.mistakesCount > 0 ? ` (${item.mistakesCount}✕)` : ''}
                    </span>
                    <span className="editorial-tabular flex shrink-0 items-center gap-1 text-[9px] text-[var(--muted)]">
                      {slow && <EditorialTag tone="warning">{c.puzzleSlowBadge}</EditorialTag>}
                      {inVault && <EditorialTag tone="danger">Vault</EditorialTag>}
                      <span>{c.puzzleItemTimeSec(item.solveTimeMs)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>

            {displayedRemedialIds.length > 0 && onOpenModule && (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase text-[var(--muted)]">
                  {c.puzzleRemedialHeading}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {displayedRemedialIds.map((remId) => (
                    <button
                      key={remId}
                      type="button"
                      data-module-id={remId}
                      onClick={() => onOpenModule(remId, 'lesson')}
                      className="arena-btn--active-warning px-2 py-0.5 text-[10px] font-bold"
                    >
                      {remId.toUpperCase()} →
                    </button>
                  ))}
                </div>
              </div>
            )}

            {localSummary.vaultFlaggedIds.length > 0 && onOpenMistakeVault && (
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

    if (payload.kind === 'outcome') {
      if (payload.status === 'solved') {
        return {
          id: event.id,
          tone: event.tone,
          content: (
            <div
              role="status"
              className="editorial-drill-banner editorial-drill-banner--success font-bold"
            >
              <span>{c.puzzleSolvedBanner(payload.san, payload.matchedAltMove)}</span>
            </div>
          ),
        };
      }
      if (payload.status === 'timed_out') {
        return {
          id: event.id,
          tone: event.tone,
          content: (
            <div
              role="status"
              className="editorial-drill-banner editorial-drill-banner--warning font-bold"
            >
              <span>{c.puzzleTimedOutBanner(payload.expectedUci)}</span>
            </div>
          ),
        };
      }
      return {
        id: event.id,
        tone: event.tone,
        content: (
          <div
            role="status"
            className="editorial-drill-banner editorial-drill-banner--danger font-bold"
          >
            <span>{c.puzzleDiagnosticMissedBanner(payload.san, payload.expectedUci)}</span>
          </div>
        ),
      };
    }

    return {
      id: event.id,
      tone: event.tone,
      content: (
        <div id={ANCHORS.learnArenaPuzzleStatus} className="editorial-drill-card">
          <div className="editorial-drill-pills" aria-label={c.puzzleArenaAria}>
            {sessionState.items.map((item, idx) => {
              const isCurrent = !isCompleted && idx === sessionState.currentIndex;
              let pillClass = 'editorial-drill-pill';
              if (item.status === 'solved') {
                pillClass +=
                  item.mistakesCount === 0
                    ? ' editorial-drill-pill--solved'
                    : ' editorial-drill-pill--warning';
              } else if (item.status === 'failed' || item.status === 'timed_out') {
                pillClass += ' editorial-drill-pill--failed';
              } else if (isCurrent) {
                pillClass += ' editorial-drill-pill--active';
              }
              return (
                <span
                  key={item.exercise.exerciseId}
                  data-puzzle-pill={item.status}
                  className={pillClass}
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

          {activeItem && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="m-0 min-w-0 flex-1 text-[11.5px] font-semibold text-[var(--ink)]">
                  {activeItem.exercise.prompt[lang]}
                </p>
                <EditorialTag tone="muted">
                  {c.turnToMoveLabel(activeItem.exercise.playerColor)}
                </EditorialTag>
              </div>

              {!sessionState.isDiagnosticMix && activeItem.exercise.themeTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {activeItem.exercise.themeTags.map((tag) => (
                    <span
                      key={tag}
                      data-theme-tag={tag}
                      className="editorial-tag editorial-tag--info"
                    >
                      {formatThemeTag(tag, lang)}
                    </span>
                  ))}
                  {vaultPrioritySet.has(activeItem.exercise.exerciseId) && (
                    <EditorialTag tone="warning">{c.puzzleVaultPriorityBadge}</EditorialTag>
                  )}
                </div>
              )}

              {sessionState.isDiagnosticMix && (
                <p className="editorial-drill-banner editorial-drill-banner--danger m-0 font-semibold">
                  {c.puzzleDiagnosticBlindBanner}
                </p>
              )}
            </>
          )}
        </div>
      ),
    };
  });

  void stepBanner;
  void expectedFirstUci;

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
        id={ANCHORS.learnArenaPuzzle}
        aria-label={c.puzzleArenaAria}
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
        <span>
          {sessionState.isDiagnosticMix && moduleTimeLimitSec !== null
            ? c.puzzleGateDiagnosticRequirement(
                mod.exitGate.minAccuracyPct ?? 80,
                Math.round(moduleTimeLimitSec / 60),
              )
            : c.formatGateRule(mod.exitGate)}
        </span>
        <span className="editorial-tabular">
          {c.rubricSummary(
            mod.exitGate.starRubric.oneStarMin,
            mod.exitGate.starRubric.twoStarMin,
            mod.exitGate.starRubric.threeStarMin,
          )}
        </span>
      </div>
      {activeItem && activeItem.moveHistory.length > 0 && !isCompleted && (
        <p className="m-0 mt-1 truncate font-mono text-[10px] text-[var(--ink)]">
          {activeItem.moveHistory.join(' ')}
        </p>
      )}
    </div>
  ) : null;

  return (
    <EditorialArenaShell
      id={ANCHORS.learnArena}
      ariaLabel={c.puzzleArenaAria}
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
                {t.editorial.puzzleHeaderSubtitle(
                  phase.order,
                  sessionState.isDiagnosticMix
                    ? c.diagnosticNoHintsBadge
                    : c.modeLabels[mod.primaryMode],
                )}
              </span>
            </div>
          }
          rightSlot={
            <div className="editorial-topbar-badge-group">
              <span
                id={ANCHORS.learnArenaTimer}
                className="editorial-topbar-badge editorial-tabular"
              >
                {moduleTimeLimitSec !== null
                  ? c.puzzleModuleTimerLabel(moduleClockText)
                  : itemClockText}
              </span>
              <span className="editorial-topbar-badge editorial-tabular">
                {Math.min(sessionState.currentIndex + 1, Math.max(1, totalPuzzles))} /{' '}
                {totalPuzzles}
              </span>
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
