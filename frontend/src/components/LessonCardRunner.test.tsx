import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import {
  DEFAULT_VISUAL_AIDS,
  type CurriculumModuleDetailResponse,
} from '../shared/types';
import { LessonCardRunner } from './LessonCardRunner';

const RUBRIC = { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 } as const;

const SAMPLE_MODULE_DETAIL: CurriculumModuleDetailResponse = {
  catalogRevision: '2026-12-05.v1',
  phase: {
    phaseId: 'phase_1',
    order: 1,
    pedagogySystem: 'MINIGAMES',
    title: { en: 'Phase 1: Mini-Games', uk: 'Етап 1: Міні-ігри' },
    summary: { en: 'Summary', uk: 'Опис' },
    targetEloBand: { min: 0, max: 800 },
    playableInRelease: 'v0.2.0',
    unlockGate: { ruleType: 'none', starRubric: RUBRIC },
  },
  module: {
    moduleId: 'mg_1_1_1',
    code: 'MG-1.1.1',
    phaseId: 'phase_1',
    tierCode: '1.1',
    order: 1,
    title: { en: 'Pawn Breakthrough', uk: 'Прорив пішаків' },
    objective: {
      en: 'Promote a pawn safely while guarding every advance.',
      uk: 'Проведіть пішака у ферзі, контролюючи безпеку кожного ходу.',
    },
    subTier: 'Intro',
    playableInRelease: 'v0.2.0',
    primaryMode: 'SANDBOX_DRILL',
    isDiagnosticMix: false,
    hintsEnabled: true,
    sessionDrawCount: 1,
    poolSize: 1,
    skillWeights: { material: 0.35, tactics: 0.2, calculation: 0.15, kingSafety: 0.1, tempo: 0.2 },
    exitGate: { ruleType: 'min_score', minScore100: 60, starRubric: RUBRIC },
  },
  progress: {
    uid: 'u1',
    moduleId: 'mg_1_1_1',
    phaseId: 'phase_1',
    status: 'unlocked',
    bestScore100: 0,
    stars: 0,
    currentStreak: 0,
    bestStreak: 0,
    attemptsCount: 0,
    updatedAt: '',
  },
  lessons: [
    {
      lessonId: 'les_mg_1_1_1_a',
      moduleId: 'mg_1_1_1',
      phaseId: 'phase_1',
      order: 1,
      contentType: 'CONCEPT_CARD',
      title: { en: 'Pawn Breakthrough', uk: 'Прорив пішаків' },
      bodyMarkdown: {
        en: '**Goal:** Promote a pawn safely.\n\nWatch every target square.',
        uk: '**Мета:** Проведіть пішака безпечно.\n\nСлідкуйте за кожним полем.',
      },
      boardState: {
        initialFen: '4k3/ppp5/8/8/8/8/PPP5/4K3 w - - 0 1',
        pgnLine: '',
        highlights: ['b2', 'b4'],
        arrows: [{ from: 'b2', to: 'b4', color: 'green' }],
      },
      microCheck: {
        prompt: {
          en: 'Play the key starter move from b2 to b4.',
          uk: 'Зіграйте ключовий навчальний хід із b2 на b4.',
        },
        validUciMoves: ['b2b4'],
        successNote: {
          en: 'Exact move! You are ready to launch the drill.',
          uk: 'Точний хід! Можна переходити до практичної вправи.',
        },
        hintNote: {
          en: 'Follow the green arrow from b2 to b4.',
          uk: 'Слідуйте зеленій стрілці з b2 на b4.',
        },
      },
    },
  ],
  exercises: [],
  mistakeVaultExerciseIds: [],
};

const KINGLESS_MODULE_DETAIL: CurriculumModuleDetailResponse = {
  ...SAMPLE_MODULE_DETAIL,
  module: {
    ...SAMPLE_MODULE_DETAIL.module,
    moduleId: 'mg_1_1_2',
    code: 'MG-1.1.2',
    title: { en: '8v8 Kingless Pawn Race', uk: 'Пішакові перегони 8 на 8' },
  },
  lessons: [
    {
      lessonId: 'les_mg_1_1_2_a',
      moduleId: 'mg_1_1_2',
      phaseId: 'phase_1',
      order: 1,
      contentType: 'CONCEPT_CARD',
      title: { en: '8v8 Kingless Pawn Race', uk: 'Пішакові перегони 8 на 8' },
      bodyMarkdown: {
        en: '**Goal:** Race pawns with no kings.',
        uk: '**Мета:** Проведіть пішака без королів.',
      },
      boardState: {
        initialFen: '8/pppppppp/8/8/8/8/PPPPPPPP/8 w - - 0 1',
        pgnLine: '',
        highlights: ['e2', 'e4'],
        arrows: [{ from: 'e2', to: 'e4', color: 'green' }],
      },
      microCheck: {
        prompt: { en: 'Push e2 to e4.', uk: 'Зіграйте e2 на e4.' },
        validUciMoves: ['e2e4'],
        successNote: { en: 'Great pawn push!', uk: 'Чудовий хід пішаком!' },
        hintNote: { en: 'Move e2 to e4.', uk: 'Походіть із e2 на e4.' },
      },
    },
  ],
};

function createMockApi(detail: CurriculumModuleDetailResponse | null): ApiPort {
  return {
    getMe: vi.fn(),
    patchMe: vi.fn(),
    getGamificationSummary: vi.fn(),
    saveGame: vi.fn(),
    getGame: vi.fn(),
    getAdminFeedback: vi.fn(),
    requestCoachComment: vi.fn(),
    submitFeedbackReaction: vi.fn(),
    submitFeedbackPulse: vi.fn(),
    getCurriculumPhases: vi.fn(),
    getCurriculumModule: vi.fn(async () => detail),
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(),
  };
}

describe('LessonCardRunner (#38)', () => {
  const initialInnerWidth = window.innerWidth;
  const initialInnerHeight = window.innerHeight;

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: initialInnerWidth,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: initialInnerHeight,
    });
  });

  it('renders Markdown, board highlights/arrows, retries wrong micro-check move, and solves on valid move', async () => {
    const user = userEvent.setup();
    const api = createMockApi(SAMPLE_MODULE_DETAIL);
    const onNotify = vi.fn();
    const onChangeTab = vi.fn();
    const onOpenSettings = vi.fn();

    render(
      <LessonCardRunner
        t={COPY.en}
        lang="en"
        moduleId="mg_1_1_1"
        tab="lesson"
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={onChangeTab}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenSettings={onOpenSettings}
        onMissingModule={vi.fn()}
        onNotify={onNotify}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaBoard)).not.toBeNull();
    });

    const root = document.getElementById(ANCHORS.learnArena)!;
    expect(root).toHaveAttribute('data-editorial-shell', 'arena');
    expect(root.querySelector('header')).toHaveAttribute('data-topbar-variant', 'editorial-game');
    expect(root.textContent ?? '').not.toMatch(/\bMG-1\.1\.1\b/);
    expect(screen.getByRole('tablist', { name: COPY.en.curriculum.learnTabsAria })).toBeInTheDocument();
    expect(root.querySelectorAll('.editorial-play-action-bar .editorial-play-action-btn')).toHaveLength(3);
    expect(screen.getByRole('button', { name: COPY.en.editorial.lessonStartPracticeCta })).toBeInTheDocument();

    const board = document.getElementById(ANCHORS.learnArenaBoard)!;
    expect(board).toHaveAttribute('data-board-theme', 'forest');
    expect(board).toHaveAttribute('data-board-frame', 'tray');
    expect(board.querySelectorAll('img.piece-img')).toHaveLength(8);
    expect(board.textContent ?? '').not.toMatch(/[♔♕♖♗♘♙♚♛♜♝♞♟]/);

    await user.click(screen.getByRole('button', { name: 'Account Menu' }));
    await user.click(screen.getByRole('button', { name: /Settings/i }));
    expect(onOpenSettings).toHaveBeenCalledWith('board');

    // Bold markdown rendered properly
    expect(screen.getByText('Goal:').tagName).toBe('STRONG');
    // Highlights and SVG arrow rendered
    expect(screen.getByRole('button', { name: 'b2' })).toHaveAttribute(
      'data-lesson-highlight',
      'true',
    );
    expect(document.getElementById(ANCHORS.learnArenaArrows)).not.toBeNull();

    // Play wrong move (a2 -> a3)
    await user.click(screen.getByRole('button', { name: 'a2' }));
    await user.click(screen.getByRole('button', { name: 'a3' }));
    expect(screen.getAllByText(/Follow the green arrow from b2 to b4/i).length).toBeGreaterThanOrEqual(1);
    expect(onNotify).not.toHaveBeenCalled();

    // Play correct micro-check move (b2 -> b4)
    await user.click(screen.getByRole('button', { name: 'b2' }));
    await user.click(screen.getByRole('button', { name: 'b4' }));
    expect(screen.getAllByText(/Exact move! You are ready to launch the drill/i).length).toBeGreaterThanOrEqual(1);
    expect(onNotify).not.toHaveBeenCalled();

    // Continue to practice tab
    await user.click(screen.getByRole('button', { name: COPY.en.curriculum.microCheckContinuePracticeBtn }));
    expect(onChangeTab).toHaveBeenCalledWith('practice');
  });

  it('renders collapsible concept card in portrait, toggles cleanly, and auto-collapses on solve (#169)', async () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 390,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: 680,
    });

    const user = userEvent.setup();
    const api = createMockApi(SAMPLE_MODULE_DETAIL);
    const onChangeTab = vi.fn();

    render(
      <LessonCardRunner
        t={COPY.en}
        lang="en"
        moduleId="mg_1_1_1"
        tab="lesson"
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={onChangeTab}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onMissingModule={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaBoard)).not.toBeNull();
    });

    expect(screen.queryByTestId('lesson-concept-toggle')).toBeNull();
    expect(document.querySelector('.editorial-lesson-micro-strip')).toBeNull();
    const deck = document.querySelector<HTMLElement>('[data-deck-mode="portrait-deck"]');
    expect(deck).not.toBeNull();
    expect(document.getElementById(ANCHORS.learnArenaLesson)).not.toBeNull();
    expect(screen.getByText('Goal:').tagName).toBe('STRONG');
    expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/2');

    // Solve micro-check -> prepends solved card at 1/3 and shows compact Practice CTA
    await user.click(screen.getByRole('button', { name: 'b2' }));
    await user.click(screen.getByRole('button', { name: 'b4' }));
    await waitFor(() => {
      expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/3');
    });
    const cards = Array.from(deck!.querySelectorAll<HTMLElement>('[data-deck-card-id]')).map(
      (el) => el.dataset.deckCardId,
    );
    expect(cards[0]).toMatch(/^micro-solved-/);
    expect(screen.getByRole('button', { name: COPY.en.curriculum.microCheckContinuePracticeBtn })).toHaveTextContent(
      'Practice →',
    );
    await user.click(screen.getByRole('button', { name: COPY.en.curriculum.microCheckContinuePracticeBtn }));
    expect(onChangeTab).toHaveBeenCalledWith('practice');
  });

  it('supports kingless Phase 1 FEN micro-checks in Ukrainian (UK)', async () => {
    const user = userEvent.setup();
    const api = createMockApi(KINGLESS_MODULE_DETAIL);

    render(
      <LessonCardRunner
        t={COPY.uk}
        lang="uk"
        moduleId="mg_1_1_2"
        tab="lesson"
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onMissingModule={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Зіграйте e2 на e4/i)).toBeInTheDocument();
    });

    const board = document.getElementById(ANCHORS.learnArenaBoard)!;
    expect(board).toHaveAttribute('data-board-theme', 'forest');
    expect(board).toHaveAttribute('data-board-frame', 'tray');
    expect(board.querySelectorAll('img.piece-img')).toHaveLength(16);
    expect(board.textContent ?? '').not.toMatch(/[♔♕♖♗♘♙♚♛♜♝♞♟]/);

    await user.click(screen.getByRole('button', { name: 'e2' }));
    await user.click(screen.getByRole('button', { name: 'e4' }));

    expect(screen.getAllByText(/Чудовий хід пішаком!/i).length).toBeGreaterThanOrEqual(1);
  });

  it('invokes onMissingModule when API returns null (404)', async () => {
    const api = createMockApi(null);
    const onMissingModule = vi.fn();

    render(
      <LessonCardRunner
        t={COPY.en}
        lang="en"
        moduleId="unknown_mod"
        tab="lesson"
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onMissingModule={onMissingModule}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(onMissingModule).toHaveBeenCalledTimes(1);
    });
  });
});
