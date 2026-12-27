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
} from '../domain/endgameJudge';
import {
  applyMiniGameMove,
  applyTimeoutLoss,
  buildMiniGameTacticalSummary,
  computeLocalSandboxScore,
  computeMiniGameHint,
  createMiniGameState,
  getMiniGameLegalTargets,
  isStandardFideVariant,
  pickVariantBotMove,
  ZERO_HANG_GAUNTLET_MOVES,
  type MiniGameState,
} from '../domain/miniGameEngine';
import { createStockfishEngine } from '../engine/stockfishWorker';
import { CurriculumGateLockedError, type ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { LearnTab, PhaseId } from '../shared/routes';
import type {
  CurriculumPhaseSpec,
  CurriculumSessionCreateRequest,
  CurriculumSessionResponse,
  GamificationSummaryResponse,
  Lang,
  ModuleSpec,
  NewlyUnlockedBadge,
  SandboxExerciseSpec,
  ToastTone,
  UserModuleProgress,
  VisualAidsState,
} from '../shared/types';
import { usePortraitLayout } from '../hooks/usePortraitLayout';
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
import { EditorialArenaActionBar, EditorialArenaShell } from './EditorialArenaShell';
import { EditorialSegmentedToggle, EditorialTag } from './EditorialPrimitives';
import { FatigueBanner } from './FatigueBanner';
import type { SettingsTab } from './SettingsModal';

export interface MiniGameArenaProps {
  t: CopyDictionary;
  lang: Lang;
  phase: CurriculumPhaseSpec;
  module: ModuleSpec;
  progress: UserModuleProgress;
  exercise: SandboxExerciseSpec;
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

function buildSessionId(moduleId: string, runNumber: number): string {
  const nonce = Math.random().toString(36).slice(2, 8);
  return `sess-${moduleId.replace(/[^a-zA-Z0-9_-]/g, '')}-${runNumber}-${nonce}`;
}

export function MiniGameArena({
  t,
  lang,
  phase,
  module: mod,
  progress,
  exercise,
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
  onOpenSettings,
  onProgressUpdated,
  onBadgesUnlocked,
  onRefreshGamification,
  onNotify,
}: MiniGameArenaProps) {
  void _onBackToBoard;
  const [runCounter, setRunCounter] = useState<number>(1);
  const initialPrepared = useMemo(
    () =>
      applyEndgameRandomizationToExercise(
        exercise,
        randomizationSeed ?? `${exercise.exerciseId}:run-1`,
      ),
    [exercise, randomizationSeed],
  );
  const [activeSetup, setActiveSetup] = useState(initialPrepared.setup);
  const [sandboxState, setSandboxState] = useState<MiniGameState>(() =>
    createMiniGameState(initialPrepared.exercise),
  );
  const [undoStack, setUndoStack] = useState<MiniGameState[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<SquareCoord | null>(null);
  const [hintArrows, setHintArrows] = useState<ArrowHint[]>([]);
  const [botThinking, setBotThinking] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sessionResult, setSessionResult] = useState<CurriculumSessionResponse | null>(null);
  const [lockedPreview, setLockedPreview] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<boolean>(false);

  const startedAtMsRef = useRef<number>(Date.now());
  const activeRunSessionIdRef = useRef<string>(buildSessionId(mod.moduleId, 1));
  const submittedSessionIdRef = useRef<string | null>(null);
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

  const timeLimitSec = mod.exitGate.timeLimitSec ?? null;
  const isPlaying = sandboxState.outcome.status === 'playing';
  const requiredConsecutiveClears =
    mod.exitGate.ruleType === 'consecutive_clears'
      ? (mod.exitGate.consecutiveClears ?? 3)
      : null;

  // Reset sandbox cleanly whenever the exercise changes
  useEffect(() => {
    botTurnSeqRef.current += 1;
    startedAtMsRef.current = Date.now();
    activeRunSessionIdRef.current = buildSessionId(mod.moduleId, 1);
    submittedSessionIdRef.current = null;
    setActiveSetup(initialPrepared.setup);
    setSandboxState(createMiniGameState(initialPrepared.exercise));
    setUndoStack([]);
    setSelectedSquare(null);
    setHintArrows([]);
    setBotThinking(false);
    setElapsedSec(0);
    setRunCounter(1);
    setSubmitting(false);
    setSessionResult(null);
    setLockedPreview(false);
    setSubmitError(false);
  }, [initialPrepared, mod.moduleId]);

  // Terminate lazily owned Stockfish worker & audio context on unmount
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

  // Live timer (counts up, or enforces countdown when timeLimitSec is configured)
  useEffect(() => {
    if (!isPlaying) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      const nextElapsed = Math.floor((Date.now() - startedAtMsRef.current) / 1000);
      setElapsedSec(nextElapsed);
      if (timeLimitSec !== null && nextElapsed >= timeLimitSec) {
        setSandboxState((prev) => applyTimeoutLoss(prev));
        onNotifyRef.current(tRef.current.toasts.sandboxTimeExpired, 'warning');
      }
    }, 500);
    return () => {
      window.clearInterval(timer);
    };
  }, [isPlaying, timeLimitSec]);

  const submitFinishedRun = useCallback(
    async (finishedState: MiniGameState) => {
      const sessionId = activeRunSessionIdRef.current;
      const solveTimeMs = Math.max(250, Date.now() - startedAtMsRef.current);
      const durationSec = Math.max(1, Math.round(solveTimeMs / 1000));
      const payload: CurriculumSessionCreateRequest = {
        sessionId,
        moduleId: mod.moduleId,
        durationSec,
        hintsUsed: finishedState.hintsUsed,
        completedLesson: true,
        attempts: [
          {
            exerciseId: exercise.exerciseId,
            solved: finishedState.outcome.status === 'won',
            mistakesCount: finishedState.mistakesCount,
            hintsUsed: finishedState.hintsUsed,
            solveTimeMs,
            timedOut: finishedState.outcome.reason === 'time_expired',
            blundered: finishedState.blundered,
            movesPlayed: finishedState.playerMoves,
            parMoves: exercise.sandboxConfig.parMoves ?? null,
          },
        ],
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
            tRef.current.toasts.sandboxSessionSaved(res.score100, res.stars),
            res.passedGate || finishedState.outcome.status === 'won' ? 'success' : 'warning',
          );
        }
      } catch (err: unknown) {
        if (err instanceof CurriculumGateLockedError) {
          setLockedPreview(true);
          onNotifyRef.current(tRef.current.toasts.sandboxSessionLockedPreview, 'warning');
        } else {
          setSubmitError(true);
          onNotifyRef.current(tRef.current.toasts.sandboxSessionError, 'error');
        }
      } finally {
        setSubmitting(false);
      }
    },
    [api, exercise.exerciseId, exercise.sandboxConfig.parMoves, mod.moduleId],
  );

  // Auto-submit completed run once per run sessionId
  useEffect(() => {
    if (sandboxState.outcome.status === 'playing') {
      return;
    }
    if (submittedSessionIdRef.current === activeRunSessionIdRef.current) {
      return;
    }
    submittedSessionIdRef.current = activeRunSessionIdRef.current;
    playSound(sandboxState.outcome.status === 'won' ? 'win' : 'blunder');
    void submitFinishedRun(sandboxState);
  }, [playSound, sandboxState, submitFinishedRun]);

  // Execute opponent reply automatically whenever turn switches away from playerColor
  useEffect(() => {
    if (
      sandboxState.outcome.status !== 'playing' ||
      sandboxState.turn === sandboxState.playerColor ||
      sandboxState.config.engineType === 'rook_gem_maze'
    ) {
      return undefined;
    }

    const seq = botTurnSeqRef.current + 1;
    botTurnSeqRef.current = seq;
    setBotThinking(true);

    const runOpponentTurn = async () => {
      try {
        if (isStandardFideVariant(sandboxState.config.engineType)) {
          const sfEngine = getOrCreateEngine();
          if (sfEngine) {
            try {
              const selection = await selectCalibratedEngineMove(
                sfEngine,
                sandboxState.fen,
                sandboxState.config.botLevel,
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
                  sandboxState.playerColor,
                );
                const afterBot = applyMiniGameMove(sandboxState, fromSq, toSq, promo, {
                  playerEvalCp,
                });
                if (afterBot) {
                  playSound(afterBot.lastMove?.san.includes('x') ? 'capture' : 'move');
                  setSandboxState(afterBot);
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

        const decision = pickVariantBotMove(sandboxState);
        if (!decision) {
          return;
        }
        const fallbackEvalCp =
          sandboxState.config.winCondition === 'hold_draw'
            ? estimateEndgameMaterialEvalCp(sandboxState.fen, sandboxState.playerColor)
            : undefined;
        const afterBot = applyMiniGameMove(
          sandboxState,
          decision.move.from,
          decision.move.to,
          decision.move.promotion,
          fallbackEvalCp !== undefined ? { playerEvalCp: fallbackEvalCp } : undefined,
        );
        if (afterBot && botTurnSeqRef.current === seq) {
          playSound(decision.move.captured ? 'capture' : 'move');
          setSandboxState({
            ...afterBot,
            scriptIndex: decision.nextScriptIndex,
          });
        }
      } finally {
        if (botTurnSeqRef.current === seq) {
          setBotThinking(false);
        }
      }
    };

    const delayMs = isStandardFideVariant(sandboxState.config.engineType) ? 40 : 120;
    const timer = window.setTimeout(() => {
      void runOpponentTurn();
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [sandboxState, getOrCreateEngine, playSound]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !isPlaying || botThinking || sandboxState.turn !== sandboxState.playerColor) {
      return [];
    }
    return getMiniGameLegalTargets(sandboxState, selectedSquare);
  }, [selectedSquare, isPlaying, botThinking, sandboxState]);

  const legalTargetSet = useMemo(() => new Set(legalTargets), [legalTargets]);

  const tacticalSummary = useMemo(
    () => buildMiniGameTacticalSummary(sandboxState, hintArrows),
    [sandboxState, hintArrows],
  );

  const boardArrows = useMemo(() => {
    const combined: ArrowHint[] = [...hintArrows];
    if (
      sandboxState.lastMove &&
      hintArrows.length === 0 &&
      sandboxState.turn === sandboxState.playerColor &&
      sandboxState.config.engineType !== 'rook_gem_maze'
    ) {
      combined.push({
        from: sandboxState.lastMove.from,
        to: sandboxState.lastMove.to,
        color: 'amber',
      });
    }
    return combined;
  }, [hintArrows, sandboxState]);

  const handleRestart = useCallback(
    (silent = false) => {
      const nextRun = runCounter + 1;
      const nextPrepared = applyEndgameRandomizationToExercise(
        exercise,
        randomizationSeed !== undefined
          ? `${String(randomizationSeed)}:run-${nextRun}`
          : `${exercise.exerciseId}:run-${nextRun}`,
      );
      botTurnSeqRef.current += 1;
      startedAtMsRef.current = Date.now();
      activeRunSessionIdRef.current = buildSessionId(mod.moduleId, nextRun);
      submittedSessionIdRef.current = null;
      setRunCounter(nextRun);
      setActiveSetup(nextPrepared.setup);
      setSandboxState(createMiniGameState(nextPrepared.exercise));
      setUndoStack([]);
      setSelectedSquare(null);
      setHintArrows([]);
      setBotThinking(false);
      setElapsedSec(0);
      setSubmitting(false);
      setSessionResult(null);
      setLockedPreview(false);
      setSubmitError(false);
      if (!silent) {
        onNotify(t.toasts.sandboxRestarted, 'info');
      }
    },
    [exercise, mod.moduleId, onNotify, randomizationSeed, runCounter, t.toasts.sandboxRestarted],
  );

  const handleTapSquare = (square: SquareCoord) => {
    if (!isPlaying || botThinking || sandboxState.turn !== sandboxState.playerColor) {
      setSelectedSquare((prev) => (prev === square ? null : square));
      return;
    }

    if (selectedSquare && legalTargetSet.has(square)) {
      const prevGemsLeft = sandboxState.remainingGems.length;
      const targetHadEnemy =
        sandboxState.pieces[square] !== null &&
        sandboxState.pieces[square]?.color !== sandboxState.playerColor;
      const nextState = applyMiniGameMove(sandboxState, selectedSquare, square);
      if (nextState) {
        setUndoStack((prev) => [...prev, sandboxState]);
        setSandboxState(nextState);
        setSelectedSquare(null);
        setHintArrows([]);

        if (nextState.lastMoveBlunder) {
          playSound('blunder');
        } else if (targetHadEnemy || nextState.remainingGems.length < prevGemsLeft) {
          playSound('capture');
        } else {
          playSound('move');
        }

        if (nextState.lastMoveBlunder && nextState.lastMove) {
          onNotify(t.toasts.sandboxHangDetected(nextState.lastMove.san), 'warning');
        } else if (
          nextState.config.engineType === 'rook_gem_maze' &&
          nextState.remainingGems.length < prevGemsLeft &&
          nextState.outcome.status === 'playing'
        ) {
          const totalGems = nextState.collectedGems.length + nextState.remainingGems.length;
          onNotify(
            t.toasts.sandboxGemCollected(nextState.collectedGems.length, totalGems),
            'info',
          );
        }
        return;
      }
    }

    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    setSelectedSquare(square);
  };

  const handleRewind = () => {
    if (undoStack.length === 0 || !isPlaying) {
      onNotify(t.toasts.rewindUnavailable, 'info');
      return;
    }
    botTurnSeqRef.current += 1;
    setBotThinking(false);
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setSandboxState(previous);
    setSelectedSquare(null);
    setHintArrows([]);
    onNotify(t.toasts.rewindSuccess(sandboxState.lastMove?.san ?? null), 'info');
  };

  const handleHint = async () => {
    if (!mod.hintsEnabled || !isPlaying || botThinking || sandboxState.turn !== sandboxState.playerColor) {
      return;
    }
    let hintMove = null as { from: SquareCoord; to: SquareCoord; san: string; uci: string } | null;

    if (isStandardFideVariant(sandboxState.config.engineType)) {
      const sfEngine = getOrCreateEngine();
      if (sfEngine) {
        try {
          const selection = await selectCalibratedEngineMove(
            sfEngine,
            sandboxState.fen,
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
      const computed = computeMiniGameHint(sandboxState);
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

    setHintArrows([{ from: hintMove.from, to: hintMove.to, color: 'green' }]);
    setSandboxState((prev) => ({ ...prev, hintsUsed: prev.hintsUsed + 1 }));
    onNotify(t.toasts.engineHint(hintMove.san, hintMove.uci), 'info');
  };

  const isPortrait = usePortraitLayout();
  const c = t.curriculum;
  const totalGems = exercise.sandboxConfig.gemSquares.length;
  const displayClock =
    timeLimitSec !== null
      ? formatClock(Math.max(0, timeLimitSec - elapsedSec))
      : formatClock(elapsedSec);
  const localScore = computeLocalSandboxScore(sandboxState);
  const localStars =
    localScore >= mod.exitGate.starRubric.threeStarMin
      ? 3
      : localScore >= mod.exitGate.starRubric.twoStarMin
        ? 2
        : localScore >= mod.exitGate.starRubric.oneStarMin
          ? 1
          : 0;
  const displayedScore = sessionResult ? sessionResult.score100 : localScore;
  const displayedStars = sessionResult ? sessionResult.stars : localStars;
  const effectiveStreak = sessionResult
    ? sessionResult.progress.currentStreak
    : progress.currentStreak;
  const nextUnlockedModuleId = sessionResult?.unlockedModuleIds[0] ?? null;
  const isEndgameDrill =
    exercise.phaseId === 'phase_3' || exercise.sandboxConfig.winCondition === 'hold_draw';
  const isHoldDraw = exercise.sandboxConfig.winCondition === 'hold_draw';
  const drawBandCp = exercise.sandboxConfig.drawEvalBandCp ?? DEFAULT_DRAW_EVAL_BAND_CP;
  const drawSurviveTarget =
    exercise.sandboxConfig.drawSurviveMoves ?? DEFAULT_DRAW_SURVIVE_MOVES;
  const drawBandPawns = (drawBandCp / 100).toFixed(2);
  const setupWasRandomized =
    activeSetup.mirrored || activeSetup.fileShift !== 0 || activeSetup.colorInverted;
  const boardVisibleFiles =
    isStandardFideVariant(sandboxState.config.engineType) && sandboxState.playerColor === 'b'
      ? [...FILES].reverse()
      : sandboxState.bounds.activeFiles;
  const boardVisibleRanks =
    isStandardFideVariant(sandboxState.config.engineType) && sandboxState.playerColor === 'b'
      ? [...RANKS].reverse()
      : sandboxState.bounds.activeRanks;

  const showPlayingHint =
    isPlaying && mod.hintsEnabled && mod.exitGate.maxHintsAllowed !== 0;
  const showPlayingRewind =
    isPlaying &&
    undoStack.length > 0 &&
    !mod.isDiagnosticMix &&
    mod.exitGate.maxHintsAllowed !== 0;
  const needsNextRun =
    requiredConsecutiveClears !== null &&
    sandboxState.outcome.status === 'won' &&
    effectiveStreak < requiredConsecutiveClears;
  const hasNextModule = Boolean(nextUnlockedModuleId && onOpenModule);
  const actionColumns = isPlaying
    ? 2 + (showPlayingHint ? 1 : 0) + (showPlayingRewind ? 1 : 0)
    : needsNextRun
      ? 2
      : hasNextModule
        ? 3
        : 2;

  const topbarBadgeText =
    exercise.sandboxConfig.engineType === 'rook_gem_maze'
      ? c.sandboxGemsBadge(sandboxState.collectedGems.length, totalGems)
      : requiredConsecutiveClears !== null
        ? c.sandboxStreakBadge(effectiveStreak, requiredConsecutiveClears)
        : c.sandboxTimerLabel(displayClock, timeLimitSec !== null);

  const starText = `${'★'.repeat(progress.stars)}${'☆'.repeat(Math.max(0, 3 - progress.stars))}`;

  const boardNode = (
    <ChessBoard
      t={t}
      tacticalSummary={tacticalSummary}
      selectedSquare={selectedSquare}
      legalTargets={legalTargets}
      lastMove={sandboxState.lastMove}
      pendingBlunder={null}
      arrows={boardArrows}
      visualAids={visualAids}
      onTapSquare={handleTapSquare}
      onClearSelection={() => setSelectedSquare(null)}
      boardId={ANCHORS.learnArenaBoard}
      arrowsId={ANCHORS.learnArenaArrows}
      ariaLabel={isEndgameDrill ? c.endgameBoardAria : c.sandboxBoardAria}
      visibleFiles={boardVisibleFiles}
      visibleRanks={boardVisibleRanks}
      gemSquares={sandboxState.remainingGems}
      mineSquares={sandboxState.mineSquares}
    />
  );

  const statusBarNode = (
    <div className="editorial-play-status-bar">
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          aria-hidden="true"
          className={`editorial-turn-swatch${
            sandboxState.turn === 'b' ? ' editorial-turn-swatch--black' : ''
          }`}
        />
        <span className="truncate font-semibold">
          {isPlaying
            ? botThinking
              ? c.sandboxBotThinking
              : c.turnToMoveLabel(sandboxState.turn)
            : c.sandboxScoreSummary(displayedScore, displayedStars)}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="editorial-play-stat editorial-tabular">
          {t.editorial.drillMovesCompact(sandboxState.playerMoves)}
        </span>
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
      {isPlaying ? (
        <>
          {showPlayingHint && (
            <button
              type="button"
              disabled={botThinking}
              onClick={() => void handleHint()}
              className="editorial-play-action-btn"
            >
              {t.hintBtn}
            </button>
          )}
          {showPlayingRewind && (
            <button
              type="button"
              onClick={handleRewind}
              className="editorial-play-action-btn"
            >
              {c.sandboxRewindBtn}
            </button>
          )}
          <button
            type="button"
            aria-label={c.sandboxRestartBtn}
            onClick={() => handleRestart(false)}
            className="editorial-play-action-btn"
          >
            {t.editorial.playResetBtn}
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('lesson')}
            className="editorial-play-action-btn arena-btn--primary"
          >
            {t.editorial.lessonBackToLessonCta}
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
          {needsNextRun ? (
            <button
              type="button"
              onClick={() => handleRestart(true)}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {c.sandboxNextRunBtn(effectiveStreak + 1, requiredConsecutiveClears)}
            </button>
          ) : hasNextModule && nextUnlockedModuleId && onOpenModule ? (
            <>
              <button
                type="button"
                onClick={() => handleRestart(false)}
                className="editorial-play-action-btn"
              >
                {c.sandboxPlayAgainBtn}
              </button>
              <button
                type="button"
                onClick={() => onOpenModule(nextUnlockedModuleId, 'lesson')}
                className="editorial-play-action-btn arena-btn--primary"
              >
                {c.sandboxNextModuleBtn}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleRestart(false)}
              className="editorial-play-action-btn arena-btn--primary"
            >
              {c.sandboxPlayAgainBtn}
            </button>
          )}
        </>
      )}
    </EditorialArenaActionBar>
  );

  const panelBodyNode = (
    <>
      <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

      <div
        id={ANCHORS.learnArenaPractice}
        role="tabpanel"
        aria-label={c.learnTabPractice}
        data-module-id={mod.moduleId}
        data-module-code={mod.code}
        className="flex min-w-0 flex-col gap-2"
      >
        <section
          id={isEndgameDrill ? ANCHORS.learnArenaEndgame : ANCHORS.learnArenaSandbox}
          aria-label={isEndgameDrill ? c.endgameArenaAria : c.practiceTitle}
          className="flex flex-col gap-2"
        >
          <div id={ANCHORS.learnArenaSandboxStatus} className="editorial-drill-card">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p className="m-0 min-w-0 flex-1 text-[11.5px] font-semibold text-[var(--ink)]">
                {exercise.prompt[lang]}
              </p>
              <EditorialTag
                id={ANCHORS.learnArenaTimer}
                tone="muted"
                className="editorial-tabular"
              >
                {c.sandboxTimerLabel(displayClock, timeLimitSec !== null)}
              </EditorialTag>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <EditorialTag tone="muted" className="editorial-tabular">
                {c.sandboxMovesBadge(
                  sandboxState.playerMoves,
                  exercise.sandboxConfig.parMoves,
                  exercise.sandboxConfig.maxMovesLimit,
                )}
              </EditorialTag>

              {exercise.sandboxConfig.engineType === 'rook_gem_maze' ? (
                <EditorialTag tone="success" className="editorial-tabular">
                  {c.sandboxGemsBadge(sandboxState.collectedGems.length, totalGems)}
                </EditorialTag>
              ) : (
                <EditorialTag tone="info" className="editorial-tabular">
                  {c.sandboxBotBadge(
                    exercise.sandboxConfig.botLevel,
                    BOT_LEVEL_ELO_LABELS[exercise.sandboxConfig.botLevel],
                  )}
                </EditorialTag>
              )}

              {isEndgameDrill && (
                <EditorialTag tone="muted">
                  {c.endgamePlayingSideBadge(sandboxState.playerColor)}
                </EditorialTag>
              )}

              {isEndgameDrill && setupWasRandomized && (
                <EditorialTag tone="info">{c.endgameRandomizedChip}</EditorialTag>
              )}

              {isHoldDraw && (
                <span
                  data-hold-draw-band={sandboxState.withinDrawBand ? 'in' : 'out'}
                  className={`editorial-tag editorial-tabular ${
                    sandboxState.latestPlayerEvalCp === null
                      ? 'editorial-tag--warning'
                      : sandboxState.latestPlayerEvalCp >= -drawBandCp
                        ? 'editorial-tag--success'
                        : 'editorial-tag--danger'
                  }`}
                >
                  {c.endgameDrawHoldBadge(
                    sandboxState.playerMoves,
                    drawSurviveTarget,
                    formatEvalPawns(sandboxState.latestPlayerEvalCp),
                    drawBandPawns,
                  )}
                </span>
              )}

              {isEndgameDrill &&
                !isHoldDraw &&
                (exercise.sandboxConfig.winCondition === 'promotion' ||
                  exercise.sandboxConfig.winCondition === 'checkmate') && (
                  <EditorialTag tone="info">
                    {c.endgameWinConvertBadge(exercise.sandboxConfig.winCondition)}
                  </EditorialTag>
                )}

              {exercise.sandboxConfig.winCondition === 'zero_hang_win' && (
                <EditorialTag
                  tone={sandboxState.mistakesCount === 0 ? 'success' : 'danger'}
                  className="editorial-tabular"
                >
                  {c.sandboxHangsBadge(sandboxState.mistakesCount)}
                </EditorialTag>
              )}

              {mod.moduleId === 'mg_1_4_6' && (
                <EditorialTag tone="warning" className="editorial-tabular">
                  {c.sandboxZeroHangTarget(sandboxState.playerMoves, ZERO_HANG_GAUNTLET_MOVES)}
                </EditorialTag>
              )}

              {isPlaying && (
                <EditorialTag tone="muted">
                  {botThinking ? c.sandboxBotThinking : c.sandboxYourTurn}
                </EditorialTag>
              )}
            </div>

            {exercise.sandboxConfig.engineType === 'rook_gem_maze' && isPlaying && (
              <p className="m-0 text-[10.5px] text-[var(--muted)]">{c.sandboxMineBlockedNote}</p>
            )}

            {sandboxState.lastMoveBlunder && sandboxState.lastMove && isPlaying && (
              <div
                role="status"
                className="editorial-drill-banner editorial-drill-banner--danger flex-row flex-wrap items-center justify-between gap-2 font-bold"
              >
                <span>{c.sandboxBlunderWarning(sandboxState.lastMove.san)}</span>
                <button
                  type="button"
                  onClick={handleRewind}
                  className="arena-btn--danger shrink-0 px-2 py-0.5 text-[10px] font-extrabold uppercase"
                >
                  {c.sandboxRewindBtn}
                </button>
              </div>
            )}
          </div>

          {!isPlaying && (
            <section
              id={ANCHORS.learnArenaResult}
              aria-label={
                sandboxState.outcome.status === 'won'
                  ? c.sandboxResultWon
                  : sandboxState.outcome.status === 'draw'
                    ? c.sandboxResultDraw
                    : c.sandboxResultLost
              }
              className={`editorial-drill-result${
                sandboxState.outcome.status === 'won'
                  ? ' editorial-drill-result--success'
                  : ' editorial-drill-result--warning'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h2 className="editorial-display m-0 text-[18px]">
                  {sandboxState.outcome.status === 'won'
                    ? c.sandboxResultWon
                    : sandboxState.outcome.status === 'draw'
                      ? c.sandboxResultDraw
                      : c.sandboxResultLost}
                </h2>
                <EditorialTag tone="accent" className="editorial-tabular">
                  {c.sandboxScoreSummary(displayedScore, displayedStars)}
                </EditorialTag>
              </div>

              <p className="m-0 text-[11px] font-medium text-[var(--ink)]">
                {c.sandboxOutcomeReasons[sandboxState.outcome.reason]}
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

              {lockedPreview && (
                <p className="m-0 text-[10px] font-semibold text-[var(--panel-warning-text)]">
                  {c.sandboxLockedPreviewNote}
                </p>
              )}

              {submitError && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void submitFinishedRun(sandboxState)}
                    className="arena-btn--danger px-2 py-0.5 text-[10px] font-bold uppercase"
                  >
                    {c.roadmapRetryBtn}
                  </button>
                </div>
              )}
            </section>
          )}

          {!isPortrait && (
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
              {sandboxState.moveHistory.length > 0 && (
                <p className="m-0 mt-1 truncate font-mono text-[10px] text-[var(--ink)]">
                  {sandboxState.moveHistory.slice(-10).join(' ')}
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );

  return (
    <EditorialArenaShell
      id={ANCHORS.learnArena}
      ariaLabel={c.learnArenaAria}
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
                {t.editorial.sandboxHeaderSubtitle(
                  c.learnTabPractice,
                  c.sandboxEngineLabels[exercise.sandboxConfig.engineType],
                )}
              </span>
            </div>
          }
          rightSlot={
            <span className="editorial-topbar-badge editorial-tabular">{topbarBadgeText}</span>
          }
        />
      }
      portraitTopSlot={
        <div
          className={`editorial-drill-strip${!isPlaying ? ' editorial-drill-strip--result' : ''}`}
        >
          {panelBodyNode}
        </div>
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
          <div className="editorial-drill-side-body">{panelBodyNode}</div>
          {actionBarNode}
        </aside>
      }
    />
  );
}
