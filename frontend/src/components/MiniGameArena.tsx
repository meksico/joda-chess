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
  Lang,
  ModuleSpec,
  NewlyUnlockedBadge,
  SandboxExerciseSpec,
  ToastTone,
  UserModuleProgress,
  VisualAidsState,
} from '../shared/types';
import { ChessBoard } from './ChessBoard';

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
  randomizationSeed?: string | number;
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
  randomizationSeed,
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
}: MiniGameArenaProps) {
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

          <div className="flex min-w-0 items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
            <span className="truncate">{mod.code}</span>
            <span className="hidden text-slate-400 sm:inline">·</span>
            <span className="hidden truncate text-slate-300 sm:inline">
              {c.sandboxEngineLabels[exercise.sandboxConfig.engineType]}
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleRestart(false)}
            className="min-h-[28px] shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-700"
          >
            {c.sandboxRestartBtn}
          </button>
        </header>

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

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[10px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-extrabold text-slate-100">{mod.title[lang]}</span>
            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-bold text-slate-300">
              {c.tierLabel(mod.tierCode)}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {requiredConsecutiveClears !== null && (
              <span className="rounded bg-indigo-500/25 px-1.5 py-0.5 font-bold text-indigo-100">
                {c.sandboxStreakBadge(effectiveStreak, requiredConsecutiveClears)}
              </span>
            )}
            <span
              aria-label={c.starsAria(progress.stars)}
              className="font-bold text-amber-400"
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
            id={isEndgameDrill ? ANCHORS.learnArenaEndgame : ANCHORS.learnArenaSandbox}
            aria-label={isEndgameDrill ? c.endgameArenaAria : c.practiceTitle}
            className="flex flex-col gap-2"
          >
            <div
              id={ANCHORS.learnArenaSandboxStatus}
              className="rounded-xl border border-slate-700/80 bg-slate-800/85 p-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="min-w-0 flex-1 text-[11px] font-semibold text-slate-100">
                  {exercise.prompt[lang]}
                </p>
                <span
                  id={ANCHORS.learnArenaTimer}
                  className="shrink-0 rounded-md border border-slate-600 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-200"
                >
                  {c.sandboxTimerLabel(displayClock, timeLimitSec !== null)}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                <span className="rounded bg-slate-900/90 px-1.5 py-0.5 text-slate-200">
                  {c.sandboxMovesBadge(
                    sandboxState.playerMoves,
                    exercise.sandboxConfig.parMoves,
                    exercise.sandboxConfig.maxMovesLimit,
                  )}
                </span>

                {exercise.sandboxConfig.engineType === 'rook_gem_maze' ? (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                    {c.sandboxGemsBadge(sandboxState.collectedGems.length, totalGems)}
                  </span>
                ) : (
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-200">
                    {c.sandboxBotBadge(
                      exercise.sandboxConfig.botLevel,
                      BOT_LEVEL_ELO_LABELS[exercise.sandboxConfig.botLevel],
                    )}
                  </span>
                )}

                {isEndgameDrill && (
                  <span className="rounded bg-slate-700/90 px-1.5 py-0.5 text-slate-100">
                    {c.endgamePlayingSideBadge(sandboxState.playerColor)}
                  </span>
                )}

                {isEndgameDrill && setupWasRandomized && (
                  <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                    {c.endgameRandomizedChip}
                  </span>
                )}

                {isHoldDraw && (
                  <span
                    data-hold-draw-band={sandboxState.withinDrawBand ? 'in' : 'out'}
                    className={`rounded px-1.5 py-0.5 font-mono ${
                      sandboxState.latestPlayerEvalCp === null
                        ? 'bg-amber-500/20 text-amber-100'
                        : sandboxState.latestPlayerEvalCp >= -drawBandCp
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-rose-500/25 text-rose-200'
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
                    <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-indigo-200">
                      {c.endgameWinConvertBadge(exercise.sandboxConfig.winCondition)}
                    </span>
                  )}

                {exercise.sandboxConfig.winCondition === 'zero_hang_win' && (
                  <span
                    className={`rounded px-1.5 py-0.5 ${
                      sandboxState.mistakesCount === 0
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-rose-500/25 text-rose-200'
                    }`}
                  >
                    {c.sandboxHangsBadge(sandboxState.mistakesCount)}
                  </span>
                )}

                {mod.moduleId === 'mg_1_4_6' && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                    {c.sandboxZeroHangTarget(sandboxState.playerMoves, ZERO_HANG_GAUNTLET_MOVES)}
                  </span>
                )}

                {isPlaying && (
                  <span className="rounded bg-slate-700 px-1.5 py-0.5 text-slate-200">
                    {botThinking ? c.sandboxBotThinking : c.sandboxYourTurn}
                  </span>
                )}
              </div>

              {exercise.sandboxConfig.engineType === 'rook_gem_maze' && isPlaying && (
                <p className="mt-1.5 text-[10px] text-slate-300">{c.sandboxMineBlockedNote}</p>
              )}

              {sandboxState.lastMoveBlunder && sandboxState.lastMove && isPlaying && (
                <div
                  role="status"
                  className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-rose-400/70 bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-100"
                >
                  <span>{c.sandboxBlunderWarning(sandboxState.lastMove.san)}</span>
                  <button
                    type="button"
                    onClick={handleRewind}
                    className="shrink-0 rounded border border-rose-300 bg-rose-500/30 px-2 py-0.5 text-[10px] font-extrabold text-rose-50 hover:bg-rose-500/45"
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
                    ? 'border-emerald-400/70 bg-emerald-500/15'
                    : 'border-amber-400/70 bg-amber-500/15'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <h2 className="text-xs font-extrabold text-slate-50">
                    {sandboxState.outcome.status === 'won'
                      ? c.sandboxResultWon
                      : sandboxState.outcome.status === 'draw'
                        ? c.sandboxResultDraw
                        : c.sandboxResultLost}
                  </h2>
                  <span className="rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                    {c.sandboxScoreSummary(displayedScore, displayedStars)}
                  </span>
                </div>

                <p className="mt-1 text-[11px] text-slate-100">
                  {c.sandboxOutcomeReasons[sandboxState.outcome.reason]}
                </p>

                {submitting && (
                  <p className="mt-1 text-[10px] font-semibold text-sky-200">
                    {c.sandboxSavingResult}
                  </p>
                )}

                {sessionResult && (
                  <p className="mt-1 text-[10px] font-semibold text-emerald-200">
                    {sessionResult.gateReason}
                  </p>
                )}

                {lockedPreview && (
                  <p className="mt-1 text-[10px] font-semibold text-amber-200">
                    {c.sandboxLockedPreviewNote}
                  </p>
                )}

                {submitError && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void submitFinishedRun(sandboxState)}
                      className="rounded-md border border-rose-400 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-100 hover:bg-rose-500/35"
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
                      className="min-h-[26px] rounded-lg border border-emerald-400 bg-emerald-500/25 px-2.5 py-1 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/35"
                    >
                      {c.sandboxNextRunBtn(effectiveStreak + 1, requiredConsecutiveClears)}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRestart(false)}
                      className="min-h-[26px] rounded-lg border border-sky-400 bg-sky-500/20 px-2.5 py-1 text-[10px] font-extrabold text-sky-50 hover:bg-sky-500/35"
                    >
                      {c.sandboxPlayAgainBtn}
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
                <p className="mt-1 truncate font-mono text-[10px] text-slate-400">
                  {sandboxState.moveHistory.slice(-10).join(' ')}
                </p>
              )}
            </div>
          </section>
        </div>

        <footer className="compact-coach-footer flex shrink-0 items-center justify-between gap-1.5 border-t border-slate-700/60 bg-slate-800 px-2 py-1">
          <button
            type="button"
            onClick={() => onChangeTab('lesson')}
            className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-600"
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
                  className="min-h-[26px] rounded-md border border-amber-400/60 bg-amber-500/15 px-2 text-[10px] font-bold text-amber-100 hover:bg-amber-500/25"
                >
                  {c.sandboxRewindBtn}
                </button>
              )}
            {isPlaying && mod.hintsEnabled && mod.exitGate.maxHintsAllowed !== 0 && (
              <button
                type="button"
                disabled={botThinking}
                onClick={() => void handleHint()}
                className="min-h-[26px] rounded-md border border-sky-400/60 bg-sky-500/15 px-2 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25 disabled:opacity-40"
              >
                {t.hintBtn}
              </button>
            )}
          </div>
        </footer>
      </aside>
    </main>
  );
}
