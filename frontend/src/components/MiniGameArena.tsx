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
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
import { FatigueBanner } from './FatigueBanner';
import { LearnArenaPanelTabs } from './LearnArenaChrome';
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

  return (
    <main
      id={ANCHORS.learnArena}
      aria-label={c.learnArenaAria}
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
              <span className="truncate text-emerald-200">{mod.code}</span>
              <span className="hidden text-white/40 sm:inline">·</span>
              <span className="hidden truncate text-slate-200 sm:inline">
                {c.sandboxEngineLabels[exercise.sandboxConfig.engineType]}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleRestart(false)}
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
                <span className="arena-panel-badge shrink-0 rounded px-1.5 py-0.5 font-bold">
                  {c.tierLabel(mod.tierCode)}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {requiredConsecutiveClears !== null && (
                  <span className="arena-card--purple rounded border px-1.5 py-0.5 font-bold">
                    {c.sandboxStreakBadge(effectiveStreak, requiredConsecutiveClears)}
                  </span>
                )}
                <span
                  aria-label={c.starsAria(progress.stars)}
                  className="arena-text-star font-bold"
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
                id={isEndgameDrill ? ANCHORS.learnArenaEndgame : ANCHORS.learnArenaSandbox}
                aria-label={isEndgameDrill ? c.endgameArenaAria : c.practiceTitle}
                className="flex flex-col gap-2"
              >
                <div
                  id={ANCHORS.learnArenaSandboxStatus}
                  className="arena-surface-card p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="min-w-0 flex-1 text-[11px] font-semibold arena-text">
                      {exercise.prompt[lang]}
                    </p>
                    <span
                      id={ANCHORS.learnArenaTimer}
                      className="arena-code-pill shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold"
                    >
                      {c.sandboxTimerLabel(displayClock, timeLimitSec !== null)}
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                    <span className="arena-panel-badge rounded px-1.5 py-0.5">
                      {c.sandboxMovesBadge(
                        sandboxState.playerMoves,
                        exercise.sandboxConfig.parMoves,
                        exercise.sandboxConfig.maxMovesLimit,
                      )}
                    </span>

                    {exercise.sandboxConfig.engineType === 'rook_gem_maze' ? (
                      <span className="arena-card--success rounded border px-1.5 py-0.5">
                        {c.sandboxGemsBadge(sandboxState.collectedGems.length, totalGems)}
                      </span>
                    ) : (
                      <span className="arena-card--info rounded border px-1.5 py-0.5">
                        {c.sandboxBotBadge(
                          exercise.sandboxConfig.botLevel,
                          BOT_LEVEL_ELO_LABELS[exercise.sandboxConfig.botLevel],
                        )}
                      </span>
                    )}

                    {isEndgameDrill && (
                      <span className="arena-panel-badge rounded px-1.5 py-0.5">
                        {c.endgamePlayingSideBadge(sandboxState.playerColor)}
                      </span>
                    )}

                    {isEndgameDrill && setupWasRandomized && (
                      <span className="arena-card--purple rounded border px-1.5 py-0.5">
                        {c.endgameRandomizedChip}
                      </span>
                    )}

                    {isHoldDraw && (
                      <span
                        data-hold-draw-band={sandboxState.withinDrawBand ? 'in' : 'out'}
                        className={`rounded border px-1.5 py-0.5 font-mono ${
                          sandboxState.latestPlayerEvalCp === null
                            ? 'arena-card--warning'
                            : sandboxState.latestPlayerEvalCp >= -drawBandCp
                              ? 'arena-card--success'
                              : 'arena-card--danger'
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
                        <span className="arena-card--purple rounded border px-1.5 py-0.5">
                          {c.endgameWinConvertBadge(exercise.sandboxConfig.winCondition)}
                        </span>
                      )}

                    {exercise.sandboxConfig.winCondition === 'zero_hang_win' && (
                      <span
                        className={`rounded border px-1.5 py-0.5 ${
                          sandboxState.mistakesCount === 0
                            ? 'arena-card--success'
                            : 'arena-card--danger'
                        }`}
                      >
                        {c.sandboxHangsBadge(sandboxState.mistakesCount)}
                      </span>
                    )}

                    {mod.moduleId === 'mg_1_4_6' && (
                      <span className="arena-card--warning rounded border px-1.5 py-0.5">
                        {c.sandboxZeroHangTarget(sandboxState.playerMoves, ZERO_HANG_GAUNTLET_MOVES)}
                      </span>
                    )}

                    {isPlaying && (
                      <span className="arena-panel-badge rounded px-1.5 py-0.5">
                        {botThinking ? c.sandboxBotThinking : c.sandboxYourTurn}
                      </span>
                    )}
                  </div>

                  {exercise.sandboxConfig.engineType === 'rook_gem_maze' && isPlaying && (
                    <p className="mt-1.5 text-[10px] arena-text-muted">{c.sandboxMineBlockedNote}</p>
                  )}

                  {sandboxState.lastMoveBlunder && sandboxState.lastMove && isPlaying && (
                    <div
                      role="status"
                      className="arena-card--danger mt-1.5 flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[10px] font-bold"
                    >
                      <span>{c.sandboxBlunderWarning(sandboxState.lastMove.san)}</span>
                      <button
                        type="button"
                        onClick={handleRewind}
                        className="arena-btn--danger shrink-0 rounded px-2 py-0.5 text-[10px] font-extrabold"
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
                    className={`rounded-xl border p-2.5 ${
                      sandboxState.outcome.status === 'won'
                        ? 'arena-card--success'
                        : 'arena-card--warning'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <h2 className="text-xs font-extrabold">
                        {sandboxState.outcome.status === 'won'
                          ? c.sandboxResultWon
                          : sandboxState.outcome.status === 'draw'
                            ? c.sandboxResultDraw
                            : c.sandboxResultLost}
                      </h2>
                      <span className="arena-panel-badge arena-text-star rounded-full px-2 py-0.5 text-[10px] font-extrabold">
                        {c.sandboxScoreSummary(displayedScore, displayedStars)}
                      </span>
                    </div>

                    <p className="mt-1 text-[11px] arena-text">
                      {c.sandboxOutcomeReasons[sandboxState.outcome.reason]}
                    </p>

                    {submitting && (
                      <p className="mt-1 text-[10px] font-semibold arena-text-info">
                        {c.sandboxSavingResult}
                      </p>
                    )}

                    {sessionResult && (
                      <p className="mt-1 text-[10px] font-semibold arena-text-success">
                        {sessionResult.gateReason}
                      </p>
                    )}

                    {lockedPreview && (
                      <p className="mt-1 text-[10px] font-semibold arena-text-warning">
                        {c.sandboxLockedPreviewNote}
                      </p>
                    )}

                    {submitError && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void submitFinishedRun(sandboxState)}
                          className="arena-btn--danger rounded-md px-2 py-0.5 text-[10px] font-bold"
                        >
                          {c.roadmapRetryBtn}
                        </button>
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {requiredConsecutiveClears !== null &&
                      sandboxState.outcome.status === 'won' &&
                      effectiveStreak < requiredConsecutiveClears ? (
                        <button
                          type="button"
                          onClick={() => handleRestart(true)}
                          className="arena-btn--primary min-h-[26px] rounded-lg px-2.5 py-1 text-[10px] font-extrabold"
                        >
                          {c.sandboxNextRunBtn(effectiveStreak + 1, requiredConsecutiveClears)}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestart(false)}
                          className="arena-btn--info min-h-[26px] rounded-lg px-2.5 py-1 text-[10px] font-extrabold"
                        >
                          {c.sandboxPlayAgainBtn}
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
                    <span>{c.formatGateRule(mod.exitGate)}</span>
                    <span>
                      {c.rubricSummary(
                        mod.exitGate.starRubric.oneStarMin,
                        mod.exitGate.starRubric.twoStarMin,
                        mod.exitGate.starRubric.threeStarMin,
                      )}
                    </span>
                  </div>
                  {sandboxState.moveHistory.length > 0 && (
                    <p className="mt-1 truncate font-mono text-[10px] arena-text-soft">
                      {sandboxState.moveHistory.slice(-10).join(' ')}
                    </p>
                  )}
                </div>
              </section>
            </div>

            <footer className="arena-panel-footer compact-coach-footer flex shrink-0 items-center justify-between gap-1.5 px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => onChangeTab('lesson')}
                className="arena-btn min-h-[26px] rounded-md px-2 text-[10px] font-bold"
              >
                {`← ${c.learnTabLesson}`}
              </button>

              <div className="flex shrink-0 items-center gap-1">
                {isPlaying &&
                  undoStack.length > 0 &&
                  !mod.isDiagnosticMix &&
                  mod.exitGate.maxHintsAllowed !== 0 && (
                    <button
                      type="button"
                      onClick={handleRewind}
                      className="arena-btn--active-warning min-h-[26px] rounded-md px-2 text-[10px] font-bold"
                    >
                      {c.sandboxRewindBtn}
                    </button>
                  )}
                {isPlaying && mod.hintsEnabled && mod.exitGate.maxHintsAllowed !== 0 && (
                  <button
                    type="button"
                    disabled={botThinking}
                    onClick={() => void handleHint()}
                    className="arena-btn--info min-h-[26px] rounded-md px-2 text-[10px] font-bold disabled:opacity-40"
                  >
                    {t.hintBtn}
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
