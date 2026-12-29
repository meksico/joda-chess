import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { prependFeedEvent, type ArenaFeedEvent } from '../domain/arenaMessageFeed';
import type { ArrowHint, SquareCoord } from '../domain/chessTypes';
import { requiresHybridEndgameRunner } from '../domain/endgameJudge';
import { requiresImbalanceTaggerRunner } from '../domain/imbalanceTagger';
import {
  collectModuleRemedialLinks,
  computeCooldownRemainingSecFromIso,
  formatCooldownCountdown,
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
import { usePortraitLayout } from '../hooks/usePortraitLayout';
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
import { AppTopBar } from './AppTopBar';
import { ChessBoard } from './ChessBoard';
import { EditorialArenaActionBar, EditorialArenaShell } from './EditorialArenaShell';
import { EditorialMessageDeck, type ArenaDeckCard } from './EditorialMessageDeck';
import { EditorialSegmentedToggle, EditorialTag } from './EditorialPrimitives';
import { FatigueBanner } from './FatigueBanner';
import { HybridPracticeRunner } from './HybridPracticeRunner';
import { ImbalanceTaggerArena } from './ImbalanceTaggerArena';
import { LessonExamArena } from './LessonExamArena';
import type { SettingsTab } from './SettingsModal';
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
  onBackToRoadmap: (phase?: PhaseId, cycle?: WoodpeckerCycleNumber) => void;
  onBackToBoard: () => void;
  onOpenModule?: (moduleId: string, tab?: LearnTab) => void;
  onOpenMistakeVault?: (moduleId?: string) => void;
  onStartMove12Rapid?: () => void;
  onStartTransferRapid?: () => void;
  onOpenSettings?: (tab?: SettingsTab) => void;
  onBadgesUnlocked?: (badges: readonly NewlyUnlockedBadge[]) => void;
  onRefreshGamification?: () => void;
  onMissingModule: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

type MicroCheckStatus = 'idle' | 'retry' | 'solved';

type LessonFeedPayload =
  | { kind: 'micro_solved'; text: string }
  | { kind: 'micro_retry'; wrongSan: string | null; hintText: string }
  | { kind: 'micro_hint'; hintText: string };

const EMPTY_BOARD_FEN = '8/8/8/8/8/8/8/8 w - - 0 1';

function renderInlineRuns(runs: readonly MarkdownInlineRun[]) {
  return runs.map((run, idx) => {
    const key = `${run.type}-${idx}`;
    if (run.type === 'bold') {
      return (
        <strong key={key} className="font-extrabold text-[var(--ink)]">
          {run.text}
        </strong>
      );
    }
    if (run.type === 'italic') {
      return (
        <em key={key} className="italic text-[var(--muted)]">
          {run.text}
        </em>
      );
    }
    if (run.type === 'code') {
      return (
        <code
          key={key}
          className="border border-[var(--border)] bg-[var(--bg)] px-1 py-0.5 font-mono text-[10px] text-[var(--ink)]"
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
    <div className="flex flex-col gap-1.5 text-[12px] leading-[1.35] text-[var(--muted)]">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4 key={`h-${idx}`} className="m-0 text-xs font-extrabold text-[var(--ink)]">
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
  const [lessonFeedEvents, setLessonFeedEvents] = useState<ArenaFeedEvent<LessonFeedPayload>[]>(
    [],
  );
  const feedSeqRef = useRef<number>(0);
  const isPortrait = usePortraitLayout();
  const onMissingModuleRef = useRef(onMissingModule);
  onMissingModuleRef.current = onMissingModule;

  const pushLessonEvent = useCallback((event: Omit<ArenaFeedEvent<LessonFeedPayload>, 'seq'>) => {
    const nextSeq = feedSeqRef.current + 1;
    feedSeqRef.current = nextSeq;
    setLessonFeedEvents((prev) => prependFeedEvent(prev, { ...event, seq: nextSeq }));
  }, []);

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
    feedSeqRef.current = 0;
    setLessonFeedEvents([]);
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
  }, [activeLesson, resetLessonBoardState, tab]);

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
          pushLessonEvent({
            id: `micro-solved-${feedSeqRef.current + 1}`,
            kind: 'micro_solved',
            tone: 'success',
            payload: {
              kind: 'micro_solved',
              text: activeLesson.microCheck.successNote[lang],
            },
          });
        } else {
          setSelectedSquare(null);
          setMicroStatus('retry');
          setLastWrongSan(outcome.san);
          setHintRevealed(true);
          pushLessonEvent({
            id: `micro-retry-${feedSeqRef.current + 1}`,
            kind: 'micro_retry',
            tone: 'warning',
            payload: {
              kind: 'micro_retry',
              wrongSan: outcome.san,
              hintText: activeLesson.microCheck.hintNote[lang],
            },
          });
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
  };

  const handleMicroCheckHint = () => {
    if (!activeLesson?.microCheck || microStatus === 'solved') {
      return;
    }
    setHintRevealed(true);
    pushLessonEvent({
      id: `micro-hint-${feedSeqRef.current + 1}`,
      kind: 'micro_hint',
      tone: 'info',
      payload: {
        kind: 'micro_hint',
        hintText: activeLesson.microCheck.hintNote[lang],
      },
    });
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
            onBack={() => onBackToRoadmap('phase_1')}
            backAriaLabel={c.learnBackRoadmap}
            showMenuButton={true}
            title={c.learnLoading}
          />
        }
        board={
          <div className="editorial-lesson-card text-xs font-semibold text-[var(--muted)]">
            {c.learnLoading}
          </div>
        }
        desktopSidePanel={
          <aside className="editorial-arena-side-panel">
            <div className="editorial-lesson-side-body">
              <div className="editorial-lesson-card text-xs font-semibold text-[var(--muted)]">
                {c.learnLoading}
              </div>
            </div>
          </aside>
        }
      />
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
        gamificationSummary={gamificationSummary}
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
        gamificationSummary={gamificationSummary}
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
        gamificationSummary={gamificationSummary}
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

  const headerTabLabel = tab === 'lesson' ? c.learnTabLesson : c.learnTabPractice;
  const microCheck = activeLesson?.microCheck ?? null;
  const microBoxCls = `editorial-lesson-micro-box${
    microStatus === 'solved'
      ? ' editorial-lesson-micro-box--solved'
      : microStatus === 'retry'
        ? ' editorial-lesson-micro-box--retry'
        : ''
  }`;
  const microBoxGlyph = microStatus === 'solved' ? '✓' : microStatus === 'retry' ? '!' : '';
  const statusStarsLabel = `${'★'.repeat(progress.stars)}${'☆'.repeat(
    Math.max(0, 3 - progress.stars),
  )}`;
  const statusPillLabel = !isReleasePlayable(mod.playableInRelease)
    ? c.comingInRelease(mod.playableInRelease)
    : t.editorial.roadmapStatusLabels[progress.status];

  const actionBarNode = (
    <EditorialArenaActionBar columns={3}>
      <button
        type="button"
        disabled={tab !== 'lesson' || !microCheck || microStatus === 'solved'}
        onClick={handleMicroCheckHint}
        className="editorial-play-action-btn"
      >
        {t.hintBtn}
      </button>
      <button
        type="button"
        aria-label={c.learnResetBoard}
        onClick={handleResetBoard}
        className="editorial-play-action-btn"
      >
        {t.editorial.playResetBtn}
      </button>
      <button
        type="button"
        onClick={() => onChangeTab(tab === 'lesson' ? 'practice' : 'lesson')}
        className="editorial-play-action-btn arena-btn--primary"
      >
        {tab === 'lesson'
          ? microStatus === 'solved'
            ? c.microCheckContinuePracticeBtn
            : t.editorial.lessonStartPracticeCta
          : t.editorial.lessonBackToLessonCta}
      </button>
    </EditorialArenaActionBar>
  );

  const boardNode = (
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
  );

  const statusBarNode = (
    <div className="editorial-play-status-bar">
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          aria-hidden="true"
          className={`editorial-turn-swatch${
            parsedBoard.turn === 'b' ? ' editorial-turn-swatch--black' : ''
          }`}
        />
        <span className="truncate font-semibold">{c.turnToMoveLabel(parsedBoard.turn)}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span
          aria-label={c.starsAria(progress.stars)}
          className="editorial-tabular text-[11px] font-bold text-[var(--ink)]"
        >
          {statusStarsLabel}
        </span>
        <EditorialTag tone={progress.status === 'mastered' ? 'accent' : 'muted'}>
          {statusPillLabel}
        </EditorialTag>
      </div>
    </div>
  );

  const deckCards: ArenaDeckCard[] = [];

  for (const event of lessonFeedEvents) {
    const payload = event.payload;
    if (payload.kind === 'micro_solved') {
      deckCards.push({
        id: event.id,
        tone: event.tone,
        content: (
          <div role="status" className="editorial-lesson-banner editorial-lesson-banner--success">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[var(--ink)]">{payload.text}</span>
              <EditorialTag tone="accent">{c.microCheckSolvedBadge}</EditorialTag>
            </div>
          </div>
        ),
      });
    } else if (payload.kind === 'micro_retry') {
      deckCards.push({
        id: event.id,
        tone: event.tone,
        content: (
          <div role="status" className="editorial-lesson-banner editorial-lesson-banner--warning">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold text-[var(--ink)]">
                {payload.wrongSan ? c.microCheckWrongMove(payload.wrongSan) : c.microCheckRetryBadge}
              </span>
              <EditorialTag tone="warning">{c.microCheckRetryBadge}</EditorialTag>
            </div>
            <p className="m-0 text-[10.5px] text-[var(--muted)]">{payload.hintText}</p>
          </div>
        ),
      });
    } else {
      deckCards.push({
        id: event.id,
        tone: event.tone,
        content: (
          <div role="status" className="editorial-drill-banner editorial-drill-banner--info">
            <p className="m-0 text-[11px] font-semibold text-[var(--ink)]">{payload.hintText}</p>
          </div>
        ),
      });
    }
  }

  if (tab === 'lesson') {
    if (!activeLesson) {
      deckCards.push({
        id: 'lesson-locked',
        tone: 'warning',
        content: (
          <div className="editorial-lesson-banner editorial-lesson-banner--warning">
            <h2 className="editorial-lesson-card__title m-0">
              {c.learnNoLessonsReleaseTitle(mod.playableInRelease)}
            </h2>
            <p className="m-0 text-[11px] text-[var(--muted)]">
              {c.learnNoLessonsReleaseDesc(mod.playableInRelease)}
            </p>
            <button
              type="button"
              onClick={() => onBackToRoadmap(phase.phaseId)}
              className="arena-btn self-start px-2.5 py-1 text-[11px] font-bold uppercase"
            >
              {c.learnBackRoadmap}
            </button>
          </div>
        ),
      });
    } else {
      if (
        mod.phaseId === 'phase_6' &&
        progress.status === 'cooldown' &&
        computeCooldownRemainingSecFromIso(progress.cooldownUntil) > 0
      ) {
        deckCards.push({
          id: 'lesson-cooldown',
          tone: 'warning',
          content: (
            <section
              id={ANCHORS.examCooldownBanner}
              aria-label={t.exam.cooldownBannerAria}
              className="editorial-lesson-banner editorial-lesson-banner--warning"
            >
              <div className="font-extrabold text-[var(--ink)]">
                {t.exam.lessonCooldownTitle(
                  formatCooldownCountdown(
                    computeCooldownRemainingSecFromIso(progress.cooldownUntil),
                    lang,
                  ),
                )}
              </div>
              <p className="m-0 text-[10px] text-[var(--muted)]">{t.exam.lessonCooldownDesc}</p>
              {onOpenModule && (
                <div className="flex flex-wrap items-center gap-1">
                  {collectModuleRemedialLinks(examExercises, mod)
                    .slice(0, 5)
                    .map((remId, idx) => (
                      <button
                        key={remId}
                        type="button"
                        data-module-id={remId}
                        onClick={() => onOpenModule(remId, 'lesson')}
                        className="arena-btn min-h-[24px] px-2 py-0.5 text-[10px] font-bold"
                      >
                        {t.editorial.lessonRemedialBtn(idx + 1)}
                      </button>
                    ))}
                </div>
              )}
            </section>
          ),
        });
      }

      deckCards.push({
        id: 'lesson-concept',
        tone: 'default',
        content: (
          <div className="editorial-lesson-card">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="editorial-lesson-card__kicker editorial-tabular">
                {totalLessons > 1
                  ? t.editorial.lessonConceptStepper(lessonIndex + 1, totalLessons)
                  : c.lessonTypeLabels[activeLesson.contentType]}
              </span>

              <div className="flex shrink-0 items-center gap-1">
                {totalLessons > 1 && (
                  <div className="flex shrink-0 items-center gap-1 text-[10px] font-bold">
                    <button
                      type="button"
                      disabled={lessonIndex === 0}
                      onClick={() => setLessonIndex((idx) => Math.max(0, idx - 1))}
                      className="arena-btn px-1.5 py-0.5 disabled:opacity-40"
                    >
                      {c.lessonPrevBtn}
                    </button>
                    <button
                      type="button"
                      disabled={lessonIndex >= totalLessons - 1}
                      onClick={() =>
                        setLessonIndex((idx) => Math.min(totalLessons - 1, idx + 1))
                      }
                      className="arena-btn px-1.5 py-0.5 disabled:opacity-40"
                    >
                      {c.lessonNextBtn}
                    </button>
                  </div>
                )}
                <EditorialTag tone="muted">{c.tierLabel(mod.tierCode)}</EditorialTag>
              </div>
            </div>

            <h2 className="editorial-lesson-card__title m-0">{activeLesson.title[lang]}</h2>

            <LessonMarkdownBody markdown={activeLesson.bodyMarkdown[lang]} />

            {mod.phaseId === 'phase_6' && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <EditorialTag tone="muted">
                  {t.exam.bookTierBadge(
                    getYusupovBookInfo(mod).bookNumber,
                    t.exam.colorTierLabels[getYusupovBookInfo(mod).colorTier],
                  )}
                </EditorialTag>
                <EditorialTag tone="danger">{t.exam.zeroHintsBadge}</EditorialTag>
              </div>
            )}
          </div>
        ),
      });

      if (microCheck) {
        deckCards.push({
          id: 'lesson-microcheck',
          tone: microStatus === 'solved' ? 'success' : microStatus === 'retry' ? 'warning' : 'accent',
          content: (
            <section
              id={ANCHORS.learnArenaMicrocheck}
              aria-label={c.microCheckTitle}
              className={`editorial-lesson-banner${
                microStatus === 'solved'
                  ? ' editorial-lesson-banner--success'
                  : microStatus === 'retry'
                    ? ' editorial-lesson-banner--warning'
                    : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span aria-hidden="true" className={microBoxCls}>
                    {microBoxGlyph}
                  </span>
                  <h3 className="m-0 text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink)]">
                    {c.microCheckTitle}
                  </h3>
                </div>
                {microStatus === 'solved' ? (
                  <EditorialTag tone="accent">{c.microCheckSolvedBadge}</EditorialTag>
                ) : microStatus === 'retry' ? (
                  <EditorialTag tone="warning">{c.microCheckRetryBadge}</EditorialTag>
                ) : null}
              </div>

              <p className="m-0 text-[11.5px] font-semibold text-[var(--ink)]">
                {microCheck.prompt[lang]}
              </p>

              {microStatus === 'solved' && (
                <div className="flex flex-col gap-1.5">
                  <p className="m-0 text-[11px] font-bold text-[var(--ink)]">
                    {microCheck.successNote[lang]}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleResetBoard}
                      className="arena-btn min-h-[26px] px-2.5 py-1 text-[10px] font-bold"
                    >
                      {c.microCheckTryAgainBtn}
                    </button>
                  </div>
                </div>
              )}

              {microStatus === 'retry' && (
                <div className="flex flex-col gap-1">
                  {lastWrongSan && (
                    <p className="m-0 text-[10.5px] font-bold text-[var(--ink)]">
                      {c.microCheckWrongMove(lastWrongSan)}
                    </p>
                  )}
                  <p className="m-0 text-[11px] text-[var(--muted)]">{microCheck.hintNote[lang]}</p>
                </div>
              )}

              {microStatus === 'idle' && hintRevealed && (
                <p className="m-0 border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--ink)]">
                  {microCheck.hintNote[lang]}
                </p>
              )}

              {microStatus !== 'solved' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleMicroCheckHint}
                    className="arena-btn min-h-[24px] px-2 py-0.5 text-[10px] font-bold"
                  >
                    {c.microCheckHintBtn}
                  </button>
                </div>
              )}
            </section>
          ),
        });
      }

      if (mod.moduleId === 'im_4_4_5' && onStartMove12Rapid) {
        deckCards.push({
          id: 'lesson-im445-launcher',
          tone: 'warning',
          content: (
            <section
              data-testid="im445-rapid-launcher"
              aria-label={t.move12.modalAria}
              className="editorial-lesson-banner editorial-lesson-banner--warning"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold text-[var(--ink)]">
                    {t.editorial.lessonMove12Title}
                  </div>
                  <div className="editorial-tabular mt-0.5 text-[10px] font-semibold text-[var(--muted)]">
                    {t.editorial.lessonMove12Progress(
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
                  className="arena-btn min-h-[30px] shrink-0 px-2.5 py-1 text-[11px] font-extrabold"
                >
                  {t.move12.launchRapidCtaBtn}
                </button>
              </div>
            </section>
          ),
        });
      }

      if (mod.moduleId === WOODPECKER_RAPID_AUDIT_MODULE_ID && onStartTransferRapid) {
        deckCards.push({
          id: 'lesson-wp545-launcher',
          tone: 'info',
          content: (
            <section
              data-testid="wp545-rapid-audit-launcher"
              aria-label={t.woodpecker.transfer545BannerTitle}
              className="editorial-lesson-banner"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold text-[var(--ink)]">
                    {t.editorial.lessonWpAuditTitle}
                  </div>
                  <div className="editorial-tabular mt-0.5 text-[10px] font-semibold text-[var(--muted)]">
                    {t.editorial.lessonWpAuditProgress(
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
                  className="arena-btn min-h-[30px] shrink-0 px-2.5 py-1 text-[11px] font-extrabold"
                >
                  {t.woodpecker.transfer545LaunchRapidBtn}
                </button>
              </div>
            </section>
          ),
        });
      }

      if (mod.moduleId === WOODPECKER_TRANSFER_BOSS_MODULE_ID) {
        deckCards.push({
          id: 'lesson-wp546-notice',
          tone: 'success',
          content: (
            <section
              data-testid="wp546-lesson-gate-notice"
              aria-label={t.woodpecker.transfer546Title}
              className="editorial-lesson-banner editorial-lesson-banner--success"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 min-w-0 flex-1 text-[10px] font-semibold text-[var(--ink)]">
                  {t.editorial.lessonWpBossNote}
                </p>
                <button
                  type="button"
                  onClick={() => onBackToRoadmap('phase_5', 6)}
                  className="arena-btn min-h-[28px] shrink-0 px-2.5 py-1 text-[10px] font-extrabold"
                >
                  {t.woodpecker.transfer546VerifyCycleBtn}
                </button>
              </div>
            </section>
          ),
        });
      }

      if (mod.moduleId === YUSUPOV_GRAND_GRAD_MODULE_ID) {
        deckCards.push({
          id: 'lesson-yu6318-card',
          tone: 'success',
          content: (
            <section
              data-testid="yu6318-grand-grad-card"
              aria-label={t.editorial.lessonGrandGradTitle}
              className="editorial-lesson-banner editorial-lesson-banner--success"
            >
              <div className="font-extrabold text-[var(--ink)]">
                {t.editorial.lessonGrandGradTitle}
              </div>
              <p className="m-0 text-[10px] font-semibold text-[var(--muted)]">
                {t.editorial.lessonGrandGradDesc(
                  gamificationSummary?.streak.validSelfReviewsCount ?? 0,
                  YUSUPOV_ANNOTATED_GAMES_REQUIRED,
                )}
              </p>
            </section>
          ),
        });
      }
    }
  } else {
    deckCards.push({
      id: 'practice-overview',
      tone: 'default',
      content: (
        <div className="editorial-lesson-card">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h2 className="editorial-lesson-card__title m-0">{c.practiceTitle}</h2>
            <div className="flex flex-wrap items-center gap-1">
              <EditorialTag tone="muted">{c.modeLabels[mod.primaryMode]}</EditorialTag>
              {mod.isDiagnosticMix && (
                <EditorialTag tone="danger">{c.diagnosticNoHintsBadge}</EditorialTag>
              )}
            </div>
          </div>

          <p className="m-0 text-[12px] text-[var(--muted)]">{mod.objective[lang]}</p>

          <dl className="m-0 grid grid-cols-1 gap-1 border-t border-[var(--border)] pt-2 text-[10.5px] text-[var(--muted)]">
            <div>
              <dd className="m-0">
                {c.practicePoolSummary(exercises.length || mod.sessionDrawCount, mod.poolSize)}
              </dd>
            </div>
            <div>
              <dd className="m-0">{c.formatGateRule(mod.exitGate)}</dd>
            </div>
            <div>
              <dd className="m-0">
                {c.rubricSummary(
                  mod.exitGate.starRubric.oneStarMin,
                  mod.exitGate.starRubric.twoStarMin,
                  mod.exitGate.starRubric.threeStarMin,
                )}
              </dd>
            </div>
            <div>
              <dd className="m-0">
                {c.practiceMistakeVaultSummary(mistakeVaultExerciseIds.length)}
              </dd>
            </div>
          </dl>

          <p className="m-0 border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-[10.5px] text-[var(--ink)]">
            {c.practiceRunnerRoadmapNote}
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeTab('lesson')}
              className="arena-btn min-h-[28px] px-2.5 py-1 text-[10px] font-bold"
            >
              {c.practiceReviewLessonBtn}
            </button>
            <button
              type="button"
              onClick={onBackToBoard}
              className="arena-btn min-h-[28px] px-2.5 py-1 text-[10px] font-bold"
            >
              {c.practiceOpenSparringBtn}
            </button>
          </div>
        </div>
      ),
    });
  }

  const activeTabPanelAttrs = {
    id: tab === 'lesson' ? ANCHORS.learnArenaLesson : ANCHORS.learnArenaPractice,
    role: 'tabpanel' as const,
    'aria-label': tab === 'lesson' ? c.learnTabLesson : c.learnTabPractice,
    ...(tab === 'lesson'
      ? { 'data-module-id': mod.moduleId, 'data-module-code': mod.code }
      : {}),
  };

  const deckNode = (
    <div
      {...activeTabPanelAttrs}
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
    </div>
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
                {t.editorial.lessonHeaderSubtitle(headerTabLabel, phase.order)}
              </span>
            </div>
          }
          rightSlot={
            <EditorialSegmentedToggle
              className="editorial-topbar-segmented"
              roleMode="tablist"
              ariaLabel={c.learnTabsAria}
              value={tab}
              onChange={onChangeTab}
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
          }
        />
      }
      portraitTopSlot={deckNode}
      board={boardNode}
      statusBar={statusBarNode}
      portraitActionBar={actionBarNode}
      desktopSidePanel={
        <aside className="editorial-arena-side-panel">
          <div className="editorial-lesson-side-body">{deckNode}</div>
          {actionBarNode}
        </aside>
      }
    />
  );
}
