import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ArrowHint, SquareCoord } from '../domain/chessTypes';
import { requiresHybridEndgameRunner } from '../domain/endgameJudge';
import { requiresImbalanceTaggerRunner } from '../domain/imbalanceTagger';
import {
  collectModuleRemedialLinks,
  computeCooldownRemainingSecFromIso,
  formatCooldownCountdown,
  formatModuleCodeFromId,
  getYusupovBookInfo,
  requiresLessonExamArena,
  YUSUPOV_ANNOTATED_GAMES_REQUIRED,
  YUSUPOV_GRAND_GRAD_MODULE_ID,
} from '../domain/lessonExam';
import {
  requiresWoodpeckerArena,
  WOODPECKER_RAPID_AUDIT_MODULE_ID,
  WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
  WOODPECKER_TRANSFER_BOSS_MODULE_ID,
} from '../domain/woodpeckerRunner';
import {
  applyLessonMove,
  buildLessonTacticalSummary,
  getLessonLegalTargets,
  parseLessonFen,
} from '../domain/lessonBoard';
import {
  parseLessonMarkdown,
  type MarkdownInlineRun,
} from '../domain/lessonMarkdown';
import type { ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import { isReleasePlayable } from '../shared/releases';
import type { LearnTab, PhaseId, WoodpeckerCycleNumber } from '../shared/routes';
import {
  isExamExercise,
  isPuzzleExercise,
  isSandboxExercise,
  isWoodpeckerExercise,
  type CurriculumModuleDetailResponse,
  type GamificationSummaryResponse,
  type Lang,
  type LessonBlock,
  type NewlyUnlockedBadge,
  type ToastTone,
  type UserModuleProgress,
  type VisualAidsState,
} from '../shared/types';
import { ChessBoard } from './ChessBoard';
import { FatigueBanner } from './FatigueBanner';
import { HybridPracticeRunner } from './HybridPracticeRunner';
import { ImbalanceTaggerArena } from './ImbalanceTaggerArena';
import { LessonExamArena } from './LessonExamArena';
import { MiniGameArena } from './MiniGameArena';
import { PuzzleArena } from './PuzzleArena';
import { WoodpeckerArena } from './WoodpeckerArena';

export interface LessonCardRunnerProps {
  t: CopyDictionary;
  lang: Lang;
  moduleId: string;
  tab: LearnTab;
  visualAids: VisualAidsState;
  api: ApiPort;
  engine?: ChessEnginePort;
  gamificationSummary?: GamificationSummaryResponse | null;
  onChangeTab: (tab: LearnTab) => void;
  onToggleLang: () => void;
  onBackToRoadmap: (phase?: PhaseId) => void;
  onBackToBoard: () => void;
  onOpenModule?: (moduleId: string, tab?: LearnTab) => void;
  onOpenMistakeVault?: (moduleId?: string) => void;
  onOpenWoodpeckerDashboard?: (cycle?: WoodpeckerCycleNumber) => void;
  onStartMove12Rapid?: () => void;
  onStartTransferRapid?: () => void;
  onOpenSettings?: () => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onMissingModule: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

type MicroCheckStatus = 'idle' | 'retry' | 'solved';

const EMPTY_BOARD_FEN = '8/8/8/8/8/8/8/8 w - - 0 1';

function renderInlineRuns(runs: readonly MarkdownInlineRun[]) {
  return runs.map((run, idx) => {
    const key = `${run.type}-${idx}`;
    if (run.type === 'bold') {
      return (
        <strong key={key} className="font-extrabold text-slate-50">
          {run.text}
        </strong>
      );
    }
    if (run.type === 'italic') {
      return (
        <em key={key} className="italic text-slate-200">
          {run.text}
        </em>
      );
    }
    if (run.type === 'code') {
      return (
        <code
          key={key}
          className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-sky-200"
        >
          {run.text}
        </code>
      );
    }
    return <span key={key}>{run.text}</span>;
  });
}

function LessonMarkdownBody({ markdown }: { markdown: string }) {
  const blocks = useMemo(() => parseLessonMarkdown(markdown), [markdown]);
  return (
    <div className="flex flex-col gap-1.5 text-[11px] leading-relaxed text-slate-200">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4 key={`h-${idx}`} className="text-xs font-extrabold text-slate-50">
              {renderInlineRuns(block.runs)}
            </h4>
          );
        }
        if (block.type === 'list') {
          return (
            <ul key={`ul-${idx}`} className="list-disc space-y-1 pl-4">
              {block.items.map((itemRuns, itemIdx) => (
                <li key={`li-${itemIdx}`}>{renderInlineRuns(itemRuns)}</li>
              ))}
            </ul>
          );
        }
        return <p key={`p-${idx}`}>{renderInlineRuns(block.runs)}</p>;
      })}
    </div>
  );
}

function buildHintArrowFromUci(uci: string | undefined): ArrowHint | null {
  if (!uci || uci.length < 4) {
    return null;
  }
  return {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    color: 'green',
  };
}

export function LessonCardRunner({
  t,
  lang,
  moduleId,
  tab,
  visualAids,
  api,
  engine,
  gamificationSummary = null,
  onChangeTab,
  onToggleLang,
  onBackToRoadmap,
  onBackToBoard,
  onOpenModule,
  onOpenMistakeVault,
  onOpenWoodpeckerDashboard,
  onStartMove12Rapid,
  onStartTransferRapid,
  onOpenSettings,
  onBadgesUnlocked,
  onRefreshGamification,
  onMissingModule,
  onNotify,
}: LessonCardRunnerProps) {
  const [detail, setDetail] = useState<CurriculumModuleDetailResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [lessonIndex, setLessonIndex] = useState<number>(0);
  const [boardFen, setBoardFen] = useState<string>(EMPTY_BOARD_FEN);
  const [selectedSquare, setSelectedSquare] = useState<SquareCoord | null>(null);
  const [lastMove, setLastMove] = useState<{ from: SquareCoord; to: SquareCoord } | null>(null);
  const [microStatus, setMicroStatus] = useState<MicroCheckStatus>('idle');
  const [lastWrongSan, setLastWrongSan] = useState<string | null>(null);
  const [hintRevealed, setHintRevealed] = useState<boolean>(false);
  const onMissingModuleRef = useRef(onMissingModule);
  onMissingModuleRef.current = onMissingModule;

  const activeLesson: LessonBlock | null = useMemo(() => {
    if (!detail || detail.lessons.length === 0) {
      return null;
    }
    return detail.lessons[Math.min(lessonIndex, detail.lessons.length - 1)] ?? null;
  }, [detail, lessonIndex]);

  const resetLessonBoardState = useCallback((lesson: LessonBlock | null) => {
    setBoardFen(lesson?.boardState.initialFen ?? EMPTY_BOARD_FEN);
    setSelectedSquare(null);
    setLastMove(null);
    setMicroStatus('idle');
    setLastWrongSan(null);
    setHintRevealed(false);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLessonIndex(0);
    void api
      .getCurriculumModule(moduleId)
      .then((loaded) => {
        if (!active) {
          return;
        }
        if (loaded === null) {
          onMissingModuleRef.current();
          return;
        }
        setDetail(loaded);
        resetLessonBoardState(loaded.lessons[0] ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        onMissingModuleRef.current();
      });

    return () => {
      active = false;
    };
  }, [api, moduleId, resetLessonBoardState]);

  useEffect(() => {
    if (activeLesson) {
      resetLessonBoardState(activeLesson);
    }
  }, [activeLesson, resetLessonBoardState]);

  const parsedBoard = useMemo(() => parseLessonFen(boardFen), [boardFen]);

  const legalTargets = useMemo(
    () => (selectedSquare ? getLessonLegalTargets(boardFen, selectedSquare) : []),
    [boardFen, selectedSquare],
  );
  const legalTargetSet = useMemo(() => new Set(legalTargets), [legalTargets]);

  const activeArrows: ArrowHint[] = useMemo(() => {
    const baseArrows: ArrowHint[] = [...(activeLesson?.boardState.arrows ?? [])];
    if (
      (hintRevealed || microStatus === 'retry') &&
      activeLesson?.microCheck &&
      activeLesson.microCheck.validUciMoves.length > 0
    ) {
      const hintArrow = buildHintArrowFromUci(activeLesson.microCheck.validUciMoves[0]);
      if (
        hintArrow &&
        !baseArrows.some((item) => item.from === hintArrow.from && item.to === hintArrow.to)
      ) {
        baseArrows.push(hintArrow);
      }
    }
    return baseArrows;
  }, [activeLesson, hintRevealed, microStatus]);

  const lessonTacticalSummary = useMemo(
    () => buildLessonTacticalSummary(boardFen, parsedBoard, activeArrows),
    [boardFen, parsedBoard, activeArrows],
  );

  const lessonVisualAids = useMemo(
    () => ({ ...visualAids, halos: false, ad: false }),
    [visualAids],
  );

  const handleTapSquare = (square: SquareCoord) => {
    if (!activeLesson) {
      return;
    }
    if (microStatus === 'solved' && activeLesson.microCheck) {
      return;
    }

    const tappedPiece = parsedBoard.pieces[square];

    if (selectedSquare && legalTargetSet.has(square)) {
      const validMoves = activeLesson.microCheck?.validUciMoves ?? [];
      const outcome = applyLessonMove(boardFen, selectedSquare, square, validMoves);
      if (!outcome) {
        setSelectedSquare(null);
        return;
      }

      if (activeLesson.microCheck) {
        if (outcome.matchedValidMove) {
          setBoardFen(outcome.nextFen);
          setLastMove({ from: selectedSquare, to: square });
          setSelectedSquare(null);
          setMicroStatus('solved');
          setLastWrongSan(null);
          onNotify(t.toasts.lessonMicroCheckSolved(outcome.san), 'success');
        } else {
          setSelectedSquare(null);
          setMicroStatus('retry');
          setLastWrongSan(outcome.san);
          setHintRevealed(true);
          onNotify(t.toasts.lessonMicroCheckRetry(outcome.san), 'warning');
        }
        return;
      }

      setBoardFen(outcome.nextFen);
      setLastMove({ from: selectedSquare, to: square });
      setSelectedSquare(null);
      return;
    }

    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    if (tappedPiece && tappedPiece.color === parsedBoard.turn) {
      setSelectedSquare(square);
      return;
    }

    setSelectedSquare(null);
  };

  const handleResetBoard = () => {
    resetLessonBoardState(activeLesson);
    onNotify(t.toasts.lessonBoardReset, 'info');
  };

  const useLessonExamRunner = useMemo(
    () =>
      tab === 'practice' &&
      detail !== null &&
      requiresLessonExamArena(detail.module, detail.exercises),
    [detail, tab],
  );

  const examExercises = useMemo(
    () =>
      detail !== null ? detail.exercises.filter(isExamExercise) : [],
    [detail],
  );

  const useImbalanceRunner = useMemo(
    () =>
      tab === 'practice' &&
      detail !== null &&
      !useLessonExamRunner &&
      requiresImbalanceTaggerRunner(detail.exercises),
    [detail, tab, useLessonExamRunner],
  );

  const useWoodpeckerRunner = useMemo(
    () =>
      tab === 'practice' &&
      detail !== null &&
      !useLessonExamRunner &&
      !useImbalanceRunner &&
      requiresWoodpeckerArena(detail.module, detail.exercises),
    [detail, tab, useImbalanceRunner, useLessonExamRunner],
  );

  const woodpeckerExercises = useMemo(
    () =>
      useWoodpeckerRunner && detail !== null
        ? detail.exercises.filter(isWoodpeckerExercise)
        : [],
    [detail, useWoodpeckerRunner],
  );

  const useHybridRunner = useMemo(
    () =>
      tab === 'practice' &&
      detail !== null &&
      !useImbalanceRunner &&
      !useWoodpeckerRunner &&
      requiresHybridEndgameRunner(detail.exercises),
    [detail, tab, useImbalanceRunner, useWoodpeckerRunner],
  );

  const activePuzzleExercises = useMemo(
    () =>
      tab === 'practice' &&
      detail !== null &&
      !useImbalanceRunner &&
      !useWoodpeckerRunner &&
      !useHybridRunner &&
      detail.exercises.length > 0 &&
      detail.exercises.every(isPuzzleExercise)
        ? detail.exercises.filter(isPuzzleExercise)
        : [],
    [detail, tab, useHybridRunner, useImbalanceRunner, useWoodpeckerRunner],
  );

  const c = t.curriculum;

  if (loading || !detail) {
    return (
      <main
        id={ANCHORS.learnArena}
        aria-label={c.learnArenaAria}
        className="flex h-[100dvh] w-full items-center justify-center bg-slate-950 p-4 text-xs font-semibold text-slate-300"
      >
        {c.learnLoading}
      </main>
    );
  }

  const { module: mod, phase, progress, lessons, exercises, mistakeVaultExerciseIds } = detail;
  const totalLessons = lessons.length;
  const activeSandboxExercise =
    tab === 'practice' && !useImbalanceRunner && !useHybridRunner
      ? exercises.find(isSandboxExercise) ?? null
      : null;

  const handleProgressUpdated = (nextProgress: UserModuleProgress) => {
    setDetail((prev) => (prev ? { ...prev, progress: nextProgress } : prev));
  };

  if (useLessonExamRunner && examExercises.length > 0) {
    return (
      <LessonExamArena
        t={t}
        lang={lang}
        phase={phase}
        module={mod}
        progress={progress}
        exercises={examExercises}
        visualAids={visualAids}
        api={api}
        gamificationSummary={gamificationSummary}
        onChangeTab={onChangeTab}
        onToggleLang={onToggleLang}
        onBackToRoadmap={onBackToRoadmap}
        onBackToBoard={onBackToBoard}
        onOpenModule={onOpenModule}
        onOpenSettings={onOpenSettings}
        onProgressUpdated={handleProgressUpdated}
        onBadgesUnlocked={onBadgesUnlocked}
        onRefreshGamification={onRefreshGamification}
        onNotify={onNotify}
      />
    );
  }

  if (useImbalanceRunner) {
    return (
      <ImbalanceTaggerArena
        t={t}
        lang={lang}
        phase={phase}
        module={mod}
        progress={progress}
        exercises={exercises}
        mistakeVaultExerciseIds={mistakeVaultExerciseIds}
        visualAids={visualAids}
        api={api}
        engine={engine}
        onChangeTab={onChangeTab}
        onToggleLang={onToggleLang}
        onBackToRoadmap={onBackToRoadmap}
        onBackToBoard={onBackToBoard}
        onOpenModule={onOpenModule}
        onOpenMistakeVault={onOpenMistakeVault}
        onOpenSettings={onOpenSettings}
        onProgressUpdated={handleProgressUpdated}
        onBadgesUnlocked={onBadgesUnlocked}
        onRefreshGamification={onRefreshGamification}
        onNotify={onNotify}
      />
    );
  }

  if (useWoodpeckerRunner) {
    return (
      <WoodpeckerArena
        t={t}
        lang={lang}
        phase={phase}
        module={mod}
        progress={progress}
        exercises={woodpeckerExercises}
        visualAids={visualAids}
        api={api}
        gamificationSummary={gamificationSummary}
        onChangeTab={onChangeTab}
        onToggleLang={onToggleLang}
        onBackToRoadmap={onBackToRoadmap}
        onBackToBoard={onBackToBoard}
        onOpenWoodpeckerDashboard={onOpenWoodpeckerDashboard}
        onStartTransferRapid={onStartTransferRapid}
        onOpenModule={onOpenModule}
        onOpenSettings={onOpenSettings}
        onProgressUpdated={handleProgressUpdated}
        onBadgesUnlocked={onBadgesUnlocked}
        onRefreshGamification={onRefreshGamification}
        onNotify={onNotify}
      />
    );
  }

  if (useHybridRunner) {
    return (
      <HybridPracticeRunner
        t={t}
        lang={lang}
        phase={phase}
        module={mod}
        progress={progress}
        exercises={exercises}
        mistakeVaultExerciseIds={mistakeVaultExerciseIds}
        visualAids={visualAids}
        api={api}
        engine={engine}
        onChangeTab={onChangeTab}
        onToggleLang={onToggleLang}
        onBackToRoadmap={onBackToRoadmap}
        onBackToBoard={onBackToBoard}
        onOpenModule={onOpenModule}
        onOpenMistakeVault={onOpenMistakeVault}
        onOpenWoodpeckerDashboard={onOpenWoodpeckerDashboard}
        onOpenSettings={onOpenSettings}
        onProgressUpdated={handleProgressUpdated}
        onBadgesUnlocked={onBadgesUnlocked}
        onRefreshGamification={onRefreshGamification}
        onNotify={onNotify}
      />
    );
  }

  if (activeSandboxExercise) {
    return (
      <MiniGameArena
        t={t}
        lang={lang}
        phase={phase}
        module={mod}
        progress={progress}
        exercise={activeSandboxExercise}
        visualAids={visualAids}
        api={api}
        engine={engine}
        onChangeTab={onChangeTab}
        onToggleLang={onToggleLang}
        onBackToRoadmap={onBackToRoadmap}
        onBackToBoard={onBackToBoard}
        onOpenModule={onOpenModule}
        onOpenSettings={onOpenSettings}
        onProgressUpdated={handleProgressUpdated}
        onBadgesUnlocked={onBadgesUnlocked}
        onRefreshGamification={onRefreshGamification}
        onNotify={onNotify}
      />
    );
  }

  if (activePuzzleExercises.length > 0) {
    return (
      <PuzzleArena
        t={t}
        lang={lang}
        phase={phase}
        module={mod}
        progress={progress}
        exercises={activePuzzleExercises}
        mistakeVaultExerciseIds={mistakeVaultExerciseIds}
        visualAids={visualAids}
        api={api}
        onChangeTab={onChangeTab}
        onToggleLang={onToggleLang}
        onBackToRoadmap={onBackToRoadmap}
        onBackToBoard={onBackToBoard}
        onOpenModule={onOpenModule}
        onOpenMistakeVault={onOpenMistakeVault}
        onOpenSettings={onOpenSettings}
        onProgressUpdated={handleProgressUpdated}
        onBadgesUnlocked={onBadgesUnlocked}
        onRefreshGamification={onRefreshGamification}
        onNotify={onNotify}
      />
    );
  }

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

          <div className="flex min-w-0 items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-sky-200">
            <span className="truncate">{mod.code}</span>
            <span className="hidden text-slate-400 sm:inline">·</span>
            <span className="hidden truncate text-slate-300 sm:inline">
              {c.turnToMoveLabel(parsedBoard.turn)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleResetBoard}
            className="min-h-[28px] shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-700"
          >
            {c.learnResetBoard}
          </button>
        </header>

        <ChessBoard
          t={t}
          tacticalSummary={lessonTacticalSummary}
          selectedSquare={selectedSquare}
          legalTargets={legalTargets}
          lastMove={lastMove}
          pendingBlunder={null}
          arrows={activeArrows}
          visualAids={lessonVisualAids}
          onTapSquare={handleTapSquare}
          onClearSelection={() => setSelectedSquare(null)}
          boardId={ANCHORS.learnArenaBoard}
          arrowsId={ANCHORS.learnArenaArrows}
          ariaLabel={c.learnBoardAria}
          lessonHighlightSquares={activeLesson?.boardState.highlights ?? []}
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
              aria-selected={tab === 'lesson'}
              aria-controls={ANCHORS.learnArenaLesson}
              onClick={() => onChangeTab('lesson')}
              className={`min-h-[26px] rounded-md border px-2 text-[10px] font-bold ${
                tab === 'lesson'
                  ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                  : 'border-slate-600 bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              {c.learnTabLesson}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'practice'}
              aria-controls={ANCHORS.learnArenaPractice}
              onClick={() => onChangeTab('practice')}
              className={`min-h-[26px] rounded-md border px-2 text-[10px] font-bold ${
                tab === 'practice'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-slate-600 bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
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

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-sky-500/25 bg-sky-500/10 px-2 py-1 text-[10px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-extrabold text-slate-100">{mod.title[lang]}</span>
            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-bold text-slate-300">
              {c.tierLabel(mod.tierCode)}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              aria-label={c.starsAria(progress.stars)}
              className="font-bold text-amber-400"
            >
              {'★'.repeat(progress.stars)}
              {'☆'.repeat(Math.max(0, 3 - progress.stars))}
            </span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-bold text-slate-200">
              {!isReleasePlayable(mod.playableInRelease)
                ? c.comingInRelease(mod.playableInRelease)
                : c.statusLabels[progress.status]}
            </span>
          </div>
        </div>

        <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

        {tab === 'lesson' ? (
          <div
            id={ANCHORS.learnArenaLesson}
            role="tabpanel"
            aria-label={c.learnTabLesson}
            className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2"
          >
            {!activeLesson ? (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3">
                <h2 className="text-xs font-extrabold text-amber-200">
                  {c.learnNoLessonsReleaseTitle(mod.playableInRelease)}
                </h2>
                <p className="mt-1 text-[11px] text-amber-100/90">
                  {c.learnNoLessonsReleaseDesc(mod.playableInRelease)}
                </p>
                <button
                  type="button"
                  onClick={() => onBackToRoadmap(phase.phaseId)}
                  className="mt-2 rounded-lg border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/30"
                >
                  {c.learnBackRoadmap}
                </button>
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-700/80 bg-slate-800/80 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-sky-200">
                        {c.lessonTypeLabels[activeLesson.contentType]}
                      </span>
                      <h2 className="truncate text-xs font-extrabold text-slate-50">
                        {activeLesson.title[lang]}
                      </h2>
                    </div>

                    {totalLessons > 1 && (
                      <div className="flex shrink-0 items-center gap-1 text-[10px] font-bold">
                        <button
                          type="button"
                          disabled={lessonIndex === 0}
                          onClick={() => setLessonIndex((idx) => Math.max(0, idx - 1))}
                          className="rounded border border-slate-600 bg-slate-700 px-1.5 py-0.5 text-slate-100 disabled:opacity-40"
                        >
                          {c.lessonPrevBtn}
                        </button>
                        <span className="text-slate-300">
                          {c.lessonStepperLabel(lessonIndex + 1, totalLessons)}
                        </span>
                        <button
                          type="button"
                          disabled={lessonIndex >= totalLessons - 1}
                          onClick={() =>
                            setLessonIndex((idx) => Math.min(totalLessons - 1, idx + 1))
                          }
                          className="rounded border border-slate-600 bg-slate-700 px-1.5 py-0.5 text-slate-100 disabled:opacity-40"
                        >
                          {c.lessonNextBtn}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-2">
                    <LessonMarkdownBody markdown={activeLesson.bodyMarkdown[lang]} />
                  </div>
                </div>

                {mod.moduleId === 'im_4_4_5' && onStartMove12Rapid && (
                  <section
                    data-testid="im445-rapid-launcher"
                    aria-label={t.move12.modalAria}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/60 bg-amber-500/10 p-2.5 text-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-amber-200">
                        🧭 {t.move12.modalTitle}
                      </div>
                      <div className="mt-0.5 text-[10px] font-semibold text-slate-200">
                        {t.move12.progressCounter(
                          Math.min(
                            10,
                            Math.floor(
                              gamificationSummary?.achievements.find(
                                (item) => item.badgeId === 'ACH-PH-04',
                              )?.progressValue ?? 0,
                            ),
                          ),
                          10,
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onStartMove12Rapid}
                      className="min-h-[30px] shrink-0 rounded-lg border border-amber-400 bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300"
                    >
                      {t.move12.launchRapidCtaBtn}
                    </button>
                  </section>
                )}

                {mod.moduleId === WOODPECKER_RAPID_AUDIT_MODULE_ID && onStartTransferRapid && (
                  <section
                    data-testid="wp545-rapid-audit-launcher"
                    aria-label={t.woodpecker.transfer545BannerTitle}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/60 bg-sky-500/10 p-2.5 text-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-sky-200">
                        ⏱ {t.woodpecker.transfer545BannerTitle}
                      </div>
                      <div className="mt-0.5 text-[10px] font-semibold text-slate-200 tabular-nums">
                        {t.woodpecker.transfer545ProgressLine(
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
                    <button
                      type="button"
                      onClick={onStartTransferRapid}
                      className="min-h-[30px] shrink-0 rounded-lg border border-sky-400 bg-sky-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-sky-300"
                    >
                      {t.woodpecker.transfer545LaunchRapidBtn}
                    </button>
                  </section>
                )}

                {mod.moduleId === WOODPECKER_TRANSFER_BOSS_MODULE_ID && (
                  <section
                    data-testid="wp546-lesson-gate-notice"
                    aria-label={t.woodpecker.transfer546Title}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/10 p-2.5 text-[11px]"
                  >
                    <p className="min-w-0 flex-1 text-[10px] font-semibold text-emerald-100">
                      🎓 {t.woodpecker.transferBossLessonGateNote}
                    </p>
                    {onOpenWoodpeckerDashboard && (
                      <button
                        type="button"
                        onClick={() => onOpenWoodpeckerDashboard(6)}
                        className="min-h-[28px] shrink-0 rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-extrabold text-emerald-100 hover:bg-emerald-500/30"
                      >
                        {t.woodpecker.transfer546VerifyCycleBtn}
                      </button>
                    )}
                  </section>
                )}

                {mod.phaseId === 'phase_6' &&
                  progress.status === 'cooldown' &&
                  computeCooldownRemainingSecFromIso(progress.cooldownUntil) > 0 && (
                    <section
                      id={ANCHORS.examCooldownBanner}
                      aria-label={t.exam.cooldownBannerAria}
                      className="flex flex-col gap-1.5 rounded-xl border border-amber-400/70 bg-amber-500/15 p-2.5 text-[11px]"
                    >
                      <div className="font-extrabold text-amber-100">
                        ⏳{' '}
                        {t.exam.lessonCooldownTitle(
                          formatCooldownCountdown(
                            computeCooldownRemainingSecFromIso(progress.cooldownUntil),
                            lang,
                          ),
                        )}
                      </div>
                      <p className="text-[10px] text-amber-100/90">{t.exam.lessonCooldownDesc}</p>
                      {onOpenModule && (
                        <div className="flex flex-wrap items-center gap-1">
                          {collectModuleRemedialLinks(examExercises, mod)
                            .slice(0, 5)
                            .map((remId) => (
                              <button
                                key={remId}
                                type="button"
                                onClick={() => onOpenModule(remId, 'lesson')}
                                className="min-h-[24px] rounded border border-sky-400/60 bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30"
                              >
                                {t.exam.breakdownRemedialBtn(formatModuleCodeFromId(remId))}
                              </button>
                            ))}
                        </div>
                      )}
                    </section>
                  )}

                {mod.moduleId === YUSUPOV_GRAND_GRAD_MODULE_ID && (
                  <section
                    data-testid="yu6318-grand-grad-card"
                    aria-label={t.exam.lessonGrandGradTitle}
                    className="flex flex-col gap-1 rounded-xl border border-emerald-400/60 bg-emerald-500/10 p-2.5 text-[11px]"
                  >
                    <div className="font-extrabold text-emerald-100">
                      🎓 {t.exam.lessonGrandGradTitle}
                    </div>
                    <p className="text-[10px] font-semibold text-slate-200">
                      {t.exam.lessonGrandGradDesc(
                        gamificationSummary?.streak.validSelfReviewsCount ?? 0,
                        YUSUPOV_ANNOTATED_GAMES_REQUIRED,
                      )}
                    </p>
                  </section>
                )}

                {mod.phaseId === 'phase_6' && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-extrabold text-slate-200">
                      {t.exam.bookTierBadge(
                        getYusupovBookInfo(mod).bookNumber,
                        t.exam.colorTierLabels[getYusupovBookInfo(mod).colorTier],
                      )}
                    </span>
                    <span className="rounded border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 font-bold text-rose-200">
                      {t.exam.zeroHintsBadge}
                    </span>
                  </div>
                )}

                {activeLesson.microCheck && (
                  <section
                    id={ANCHORS.learnArenaMicrocheck}
                    aria-label={c.microCheckTitle}
                    className={`rounded-xl border p-2.5 ${
                      microStatus === 'solved'
                        ? 'border-emerald-400/70 bg-emerald-500/15'
                        : microStatus === 'retry'
                          ? 'border-amber-400/70 bg-amber-500/15'
                          : 'border-sky-400/50 bg-slate-800/90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11px] font-extrabold text-slate-100">
                        {c.microCheckTitle}
                      </h3>
                      {microStatus === 'solved' ? (
                        <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-extrabold text-emerald-950">
                          {c.microCheckSolvedBadge}
                        </span>
                      ) : microStatus === 'retry' ? (
                        <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-extrabold text-slate-950">
                          {c.microCheckRetryBadge}
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-1 text-[11px] font-semibold text-slate-100">
                      {activeLesson.microCheck.prompt[lang]}
                    </p>

                    {microStatus === 'solved' && (
                      <div className="mt-2 flex flex-col gap-1.5">
                        <p className="text-[11px] font-bold text-emerald-200">
                          {activeLesson.microCheck.successNote[lang]}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onChangeTab('practice')}
                            className="min-h-[26px] rounded-lg border border-emerald-400 bg-emerald-500/25 px-2.5 py-1 text-[10px] font-extrabold text-emerald-50 hover:bg-emerald-500/35"
                          >
                            {c.microCheckContinuePracticeBtn}
                          </button>
                          <button
                            type="button"
                            onClick={handleResetBoard}
                            className="min-h-[26px] rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                          >
                            {c.microCheckTryAgainBtn}
                          </button>
                        </div>
                      </div>
                    )}

                    {microStatus === 'retry' && (
                      <div className="mt-1.5 flex flex-col gap-1">
                        {lastWrongSan && (
                          <p className="text-[10px] font-bold text-amber-200">
                            {c.microCheckWrongMove(lastWrongSan)}
                          </p>
                        )}
                        <p className="text-[11px] text-amber-100">
                          {activeLesson.microCheck.hintNote[lang]}
                        </p>
                      </div>
                    )}

                    {microStatus === 'idle' && hintRevealed && (
                      <p className="mt-1.5 rounded-lg border border-sky-400/40 bg-sky-500/10 px-2 py-1 text-[11px] text-sky-100">
                        {activeLesson.microCheck.hintNote[lang]}
                      </p>
                    )}

                    {microStatus !== 'solved' && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHintRevealed(true)}
                          className="min-h-[24px] rounded-md border border-sky-400/60 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25"
                        >
                          {c.microCheckHintBtn}
                        </button>
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        ) : (
          <div
            id={ANCHORS.learnArenaPractice}
            role="tabpanel"
            aria-label={c.learnTabPractice}
            className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2"
          >
            <div className="rounded-xl border border-slate-700/80 bg-slate-800/80 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h2 className="text-xs font-extrabold text-slate-50">{c.practiceTitle}</h2>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold text-indigo-200">
                    {c.modeLabels[mod.primaryMode]}
                  </span>
                  {mod.isDiagnosticMix && (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-200">
                      {c.diagnosticNoHintsBadge}
                    </span>
                  )}
                </div>
              </div>

              <p className="mt-1.5 text-[11px] text-slate-200">{mod.objective[lang]}</p>

              <dl className="mt-2 grid grid-cols-1 gap-1 text-[10px] text-slate-300">
                <div>
                  <dd>{c.practicePoolSummary(exercises.length || mod.sessionDrawCount, mod.poolSize)}</dd>
                </div>
                <div>
                  <dd>{c.formatGateRule(mod.exitGate)}</dd>
                </div>
                <div>
                  <dd>
                    {c.rubricSummary(
                      mod.exitGate.starRubric.oneStarMin,
                      mod.exitGate.starRubric.twoStarMin,
                      mod.exitGate.starRubric.threeStarMin,
                    )}
                  </dd>
                </div>
                <div>
                  <dd>{c.practiceMistakeVaultSummary(mistakeVaultExerciseIds.length)}</dd>
                </div>
              </dl>

              <p className="mt-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1.5 text-[10px] text-sky-100">
                {c.practiceRunnerRoadmapNote}
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeTab('lesson')}
                  className="min-h-[26px] rounded-lg border border-sky-400/60 bg-sky-500/15 px-2.5 py-1 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25"
                >
                  {c.practiceReviewLessonBtn}
                </button>
                <button
                  type="button"
                  onClick={onBackToBoard}
                  className="min-h-[26px] rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-100 hover:bg-emerald-500/25"
                >
                  {c.practiceOpenSparringBtn}
                </button>
              </div>
            </div>
          </div>
        )}

        <footer className="compact-coach-footer flex shrink-0 items-center justify-between gap-1.5 border-t border-slate-700/60 bg-slate-800 px-2 py-1">
          <button
            type="button"
            onClick={() => onBackToRoadmap(phase.phaseId)}
            className="min-h-[26px] rounded-md border border-slate-600 bg-slate-700 px-2 text-[10px] font-bold text-slate-100 hover:bg-slate-600"
          >
            {c.learnBackRoadmap}
          </button>
          <div className="flex shrink-0 items-center gap-1">
            {tab === 'lesson' && activeLesson?.microCheck && microStatus !== 'solved' && (
              <button
                type="button"
                onClick={() => setHintRevealed(true)}
                className="min-h-[26px] rounded-md border border-sky-400/60 bg-sky-500/15 px-2 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25"
              >
                {t.hintBtn}
              </button>
            )}
            <button
              type="button"
              onClick={() => onChangeTab(tab === 'lesson' ? 'practice' : 'lesson')}
              className="min-h-[26px] rounded-md border border-emerald-400/60 bg-emerald-500/20 px-2.5 text-[10px] font-bold text-emerald-100 hover:bg-emerald-500/30"
            >
              {tab === 'lesson' ? `${c.learnTabPractice} →` : `← ${c.learnTabLesson}`}
            </button>
          </div>
        </footer>
      </aside>
    </main>
  );
}
