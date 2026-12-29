import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WOODPECKER_WINDOW_SPECS } from '../domain/woodpeckerRunner';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import * as roadmapTiles from '../shared/roadmapTiles';
import type {
  CurriculumPhasesResponse,
  ModuleWithProgress,
  WoodpeckerCyclesListResponse,
} from '../shared/types';
import { RoadmapView } from './RoadmapView';

const RUBRIC = { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 } as const;
const DEV_ID_RE = /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b/;
const STRK_RE = /\bSTRK-\d+\b/;

function makeModule(
  moduleId: string,
  code: string,
  phaseId: 'phase_1' | 'phase_2' | 'phase_3' | 'phase_5',
  tierCode: string,
  order: number,
  status: 'locked' | 'unlocked' | 'in_progress' | 'mastered',
  stars: number,
  playableInRelease: 'v0.2.0' | 'v0.3.0' | 'v0.4.0' = 'v0.2.0',
  isDiagnosticMix = false,
): ModuleWithProgress {
  return {
    module: {
      moduleId,
      code,
      phaseId,
      tierCode,
      order,
      title: { en: `Title ${order}`, uk: `Назва ${order}` },
      objective: { en: `Objective ${order}`, uk: `Мета ${order}` },
      subTier: isDiagnosticMix ? 'Gate' : 'Intro',
      playableInRelease,
      primaryMode: isDiagnosticMix ? 'PUZZLE_DIAGNOSTIC' : 'SANDBOX_DRILL',
      isDiagnosticMix,
      hintsEnabled: !isDiagnosticMix,
      sessionDrawCount: 1,
      poolSize: 1,
      skillWeights: { material: 0.2, tactics: 0.2, calculation: 0.2, kingSafety: 0.2, tempo: 0.2 },
      exitGate: { ruleType: 'min_score', minScore100: 60, starRubric: RUBRIC },
    },
    progress: {
      uid: 'u1',
      moduleId,
      phaseId,
      status,
      bestScore100: stars > 0 ? 92 : 0,
      stars,
      currentStreak: 0,
      bestStreak: 0,
      attemptsCount: stars > 0 ? 2 : 0,
      updatedAt: '',
    },
  };
}

const SAMPLE_PHASES: CurriculumPhasesResponse = {
  schemaVersion: 'v1',
  catalogRevision: '2026-12-06.v1',
  etag: '"v1-test"',
  activeReleases: ['v0.2.0', 'v0.3.0'],
  phases: [
    {
      phase: {
        phaseId: 'phase_1',
        order: 1,
        pedagogySystem: 'MINIGAMES',
        title: { en: 'Phase 1: Mini-Games', uk: 'Етап 1: Міні-ігри' },
        summary: { en: 'Master piece basics.', uk: 'Опануйте основи фігур.' },
        targetEloBand: { min: 0, max: 800 },
        playableInRelease: 'v0.2.0',
        unlockGate: { ruleType: 'none', starRubric: RUBRIC },
      },
      unlocked: true,
      totalModules: 4,
      playableModules: 4,
      masteredModules: 1,
      earnedStars: 3,
      maxStars: 12,
      modules: [
        makeModule('mg_1_1_1', 'MG-1.1.1', 'phase_1', '1.1', 1, 'mastered', 3),
        makeModule('mg_1_2_1', 'MG-1.2.1', 'phase_1', '1.2', 2, 'unlocked', 0),
        makeModule('mg_1_3_1', 'MG-1.3.1', 'phase_1', '1.3', 3, 'locked', 0),
        makeModule('mg_1_4_6', 'MG-1.4.6', 'phase_1', '1.4', 4, 'locked', 0),
      ],
    },
    {
      phase: {
        phaseId: 'phase_2',
        order: 2,
        pedagogySystem: 'STEPS',
        title: { en: 'Phase 2: Steps Method', uk: 'Етап 2: Метод Кроків' },
        summary: { en: 'Tactical vision drills.', uk: 'Тренування тактичного бачення.' },
        targetEloBand: { min: 800, max: 1200 },
        playableInRelease: 'v0.2.0',
        unlockGate: {
          ruleType: 'consecutive_clears',
          requiredModuleId: 'mg_1_4_6',
          consecutiveClears: 3,
          starRubric: RUBRIC,
        },
      },
      unlocked: false,
      totalModules: 1,
      playableModules: 1,
      masteredModules: 0,
      earnedStars: 0,
      maxStars: 3,
      modules: [
        makeModule('st_2_4_6', 'ST-2.4.6', 'phase_2', '2.4', 24, 'locked', 0, 'v0.2.0', true),
      ],
    },
    {
      phase: {
        phaseId: 'phase_3',
        order: 3,
        pedagogySystem: 'ENDGAMES',
        title: { en: 'Phase 3: Endgames', uk: 'Етап 3: Ендшпілі' },
        summary: { en: 'Endgame conversion.', uk: 'Реалізація ендшпілів.' },
        targetEloBand: { min: 1150, max: 1350 },
        playableInRelease: 'v0.3.0',
        unlockGate: { ruleType: 'diagnostic_accuracy', minAccuracyPct: 80, starRubric: RUBRIC },
      },
      unlocked: false,
      totalModules: 1,
      playableModules: 1,
      masteredModules: 0,
      earnedStars: 0,
      maxStars: 3,
      modules: [
        makeModule('eg_3_1_1', 'EG-3.1.1', 'phase_3', '3.1', 1, 'locked', 0, 'v0.3.0'),
      ],
    },
    {
      phase: {
        phaseId: 'phase_4',
        order: 4,
        pedagogySystem: 'IMBALANCES',
        title: { en: 'Phase 4: Imbalances', uk: 'Етап 4: Дисбаланси' },
        summary: { en: 'Imbalances.', uk: 'Дисбаланси.' },
        targetEloBand: { min: 1300, max: 1550 },
        playableInRelease: 'v0.3.0',
        unlockGate: { ruleType: 'diagnostic_accuracy', minAccuracyPct: 80, starRubric: RUBRIC },
      },
      unlocked: false,
      totalModules: 0,
      playableModules: 0,
      masteredModules: 0,
      earnedStars: 0,
      maxStars: 0,
      modules: [],
    },
    {
      phase: {
        phaseId: 'phase_5',
        order: 5,
        pedagogySystem: 'WOODPECKER',
        title: { en: 'Phase 5: Woodpecker', uk: 'Етап 5: Вудпекер' },
        summary: { en: 'Woodpecker.', uk: 'Вудпекер.' },
        targetEloBand: { min: 1500, max: 1750 },
        playableInRelease: 'v0.4.0',
        unlockGate: { ruleType: 'diagnostic_accuracy', minAccuracyPct: 80, starRubric: RUBRIC },
      },
      unlocked: false,
      totalModules: 1,
      playableModules: 0,
      masteredModules: 0,
      earnedStars: 0,
      maxStars: 0,
      modules: [
        makeModule('wp_5_1_1', 'WP-5.1.1', 'phase_5', '5.1', 1, 'locked', 0, 'v0.4.0'),
      ],
    },
    {
      phase: {
        phaseId: 'phase_6',
        order: 6,
        pedagogySystem: 'YUSUPOV',
        title: { en: 'Phase 6: Mastery Exams', uk: 'Етап 6: Іспити' },
        summary: { en: 'Exams.', uk: 'Іспити.' },
        targetEloBand: { min: 1700, max: 2200 },
        playableInRelease: 'v0.4.0',
        unlockGate: { ruleType: 'woodpecker_sprint', minAccuracyPct: 85, starRubric: RUBRIC },
      },
      unlocked: false,
      totalModules: 0,
      playableModules: 0,
      masteredModules: 0,
      earnedStars: 0,
      maxStars: 0,
      modules: [],
    },
  ],
};

function createMockApi(overrides?: Partial<ApiPort>): ApiPort {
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
    getCurriculumPhases: vi.fn(async () => SAMPLE_PHASES),
    getCurriculumModule: vi.fn(async () => null),
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(),
    ...overrides,
  };
}

describe('RoadmapView editorial 3D zigzag (#138)', () => {
  it('renders editorial shell, 3D zigzag tiles, zero visible dev IDs, phase switcher Escape guard, and PLAY LESSON CTA', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const onSelectPhase = vi.fn();
    const onOpenModule = vi.fn();
    const onBackToBoard = vi.fn();

    render(
      <RoadmapView
        t={COPY.en}
        lang="en"
        selectedPhase="phase_1"
        api={api}
        onSelectPhase={onSelectPhase}
        onOpenModule={onOpenModule}
        onToggleLang={vi.fn()}
        onBackToBoard={onBackToBoard}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.roadmapZigzagViewport)).not.toBeNull();
    });

    const root = document.getElementById(ANCHORS.roadmapDrawer)!;
    expect(root).toHaveClass('arena-shell', 'editorial-shell');
    expect(root.querySelector('header')).toHaveAttribute('data-topbar-variant', 'editorial-roadmap');
    expect(document.getElementById(ANCHORS.editorialBottomNav)).not.toBeNull();
    expect(screen.getByTestId('roadmap-progress-pill')).toHaveTextContent('1 / 4');
    expect(screen.getByTestId('roadmap-next-badge')).toHaveTextContent('NEXT');

    // Anti-CRM invariant: zero visible dev IDs on primary DOM text, while data attrs remain
    expect(root.textContent ?? '').not.toMatch(DEV_ID_RE);
    expect(root.textContent ?? '').not.toMatch(STRK_RE);
    const tile2 = document.querySelector('[data-module-id="mg_1_2_1"]')!;
    expect(tile2).toHaveAttribute('data-module-code', 'MG-1.2.1');
    expect(tile2).toHaveAttribute('data-status', 'unlocked');

    const moduleCard = document.getElementById(ANCHORS.roadmapDrawerModuleCard)!;
    expect(moduleCard).toHaveAttribute('data-module-id', 'mg_1_2_1');
    expect(moduleCard).toHaveAttribute('data-module-code', 'MG-1.2.1');

    // Primary CTA launches lesson
    const playBtn = screen.getByRole('button', { name: 'PLAY LESSON →' });
    expect(playBtn).toHaveClass('arena-btn--primary');
    await user.click(playBtn);
    expect(onOpenModule).toHaveBeenCalledWith('mg_1_2_1', 'lesson');

    // Open Phase Switcher popover; first Escape closes popover WITHOUT triggering onBackToBoard
    await user.click(screen.getByTestId('roadmap-phase-switcher-btn'));
    const popover = document.getElementById(ANCHORS.roadmapDrawerPhaseList)!;
    expect(popover).toBeInTheDocument();
    expect(popover.querySelectorAll('button[aria-pressed]')).toHaveLength(6);
    expect(popover.textContent ?? '').toMatch(/Coming in v0\.4\.0/i);

    await user.keyboard('{Escape}');
    expect(document.getElementById(ANCHORS.roadmapDrawerPhaseList)).toBeNull();
    expect(onBackToBoard).not.toHaveBeenCalled();

    // Selecting Phase 3 notifies parent route
    await user.click(screen.getByTestId('roadmap-phase-switcher-btn'));
    await user.click(screen.getByRole('button', { name: /Phase 3: Endgames/i }));
    expect(onSelectPhase).toHaveBeenCalledWith('phase_3');

    // Second Escape (no overlay open) exits back to board
    await user.keyboard('{Escape}');
    expect(onBackToBoard).toHaveBeenCalledTimes(1);
  });

  it('renders Ukrainian (UK) copy and disabled Coming in v0.4.0 CTA on Phase 5', async () => {
    const api = createMockApi();
    render(
      <RoadmapView
        t={COPY.uk}
        lang="uk"
        selectedPhase="phase_5"
        api={api}
        onSelectPhase={vi.fn()}
        onOpenModule={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /ЕТАП 5 · Вудпекер/i })).toBeInTheDocument();
    });

    const disabledBtn = screen.getByRole('button', { name: /Скоро у v0\.4\.0/i });
    expect(disabledBtn).toBeDisabled();
  });

  it('supports configurable activeReleases prop to gate v0.3.0 when only v0.2.0 is active', async () => {
    const api = createMockApi();
    render(
      <RoadmapView
        t={COPY.en}
        lang="en"
        selectedPhase="phase_3"
        api={api}
        activeReleases={['v0.2.0']}
        onSelectPhase={vi.fn()}
        onOpenModule={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /PHASE 3 · Endgames/i })).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /Coming in v0\.3\.0/i })).toBeDisabled();
  });

  it('renders Phase 5 Woodpecker slim C1..C7 strip, progressive disclosure drawer, KPIs, bottlenecks & Cycle 1 batches without dev IDs', async () => {
    const user = userEvent.setup();
    const onSelectPhase = vi.fn();
    const onOpenModule = vi.fn();

    const wpCycles: WoodpeckerCyclesListResponse = {
      cycles: [
        {
          id: 'u1__c1',
          uid: 'u1',
          cycleNumber: 1,
          status: 'completed',
          deckSize: 700,
          completedCount: 700,
          correctCount: 560,
          accuracyPct: 80,
          targetWindowHours: 672,
          activeElapsedSec: 14000,
          batchCheckpointsCount: 28,
          bottleneckIds: ['wp_ex_1'],
          startedAt: '2026-12-01T10:00:00Z',
          completedAt: '2026-12-05T10:00:00Z',
          updatedAt: '2026-12-05T10:00:00Z',
          processedBatchIds: ['b1'],
          missedExerciseIds: ['wp_ex_1', 'wp_ex_2'],
          exerciseTimingsMs: { wp_ex_1: 19000, wp_ex_2: 16500, wp_ex_3: 5000 },
          blindGuessCount: 0,
          avgSolveTimeSec: 20,
          speedCompressionRatio: 1,
        },
        {
          id: 'u1__c6',
          uid: 'u1',
          cycleNumber: 6,
          status: 'in_progress',
          deckSize: 700,
          completedCount: 150,
          correctCount: 132,
          accuracyPct: 88,
          targetWindowHours: 24,
          activeElapsedSec: 900,
          batchCheckpointsCount: 6,
          bottleneckIds: [],
          startedAt: '2026-12-08T08:00:00Z',
          updatedAt: '2026-12-08T09:00:00Z',
          windowRemainingSec: 7200,
          processedBatchIds: ['c6-b1'],
          missedExerciseIds: [],
          exerciseTimingsMs: {},
          blindGuessCount: 0,
          avgSolveTimeSec: 6,
          speedCompressionRatio: 3.33,
        },
      ],
      activeCycleNumber: 6,
      latestCompletedCycleNumber: 1,
      recommendedNextCycleNumber: 6,
      totalCycles: 7,
      targetWindows: [...WOODPECKER_WINDOW_SPECS],
      bottleneckQueueIds: ['wp_ex_1', 'wp_ex_2'],
      cycle1BaselineAvgSec: 20,
      bestSpeedCompressionRatio: 3.33,
      singleDaySprintVerified: false,
    };

    const phase5Sample: CurriculumPhasesResponse = {
      ...SAMPLE_PHASES,
      activeReleases: ['v0.2.0', 'v0.3.0', 'v0.4.0'],
      phases: SAMPLE_PHASES.phases.map((item) =>
        item.phase.phaseId !== 'phase_5'
          ? item
          : {
              ...item,
              unlocked: true,
              totalModules: 5,
              playableModules: 5,
              masteredModules: 1,
              earnedStars: 3,
              maxStars: 15,
              modules: [
                makeModule('wp_5_1_3', 'WP-5.1.3', 'phase_5', '5.1', 3, 'mastered', 3, 'v0.4.0'),
                makeModule('wp_5_2_2', 'WP-5.2.2', 'phase_5', '5.2', 8, 'unlocked', 0, 'v0.4.0'),
                makeModule('wp_5_3_2', 'WP-5.3.2', 'phase_5', '5.3', 14, 'in_progress', 0, 'v0.4.0'),
                makeModule('wp_5_3_3', 'WP-5.3.3', 'phase_5', '5.3', 15, 'locked', 0, 'v0.4.0'),
                makeModule('wp_5_4_6', 'WP-5.4.6', 'phase_5', '5.4', 24, 'locked', 0, 'v0.4.0'),
              ],
            },
      ),
    };

    const api = createMockApi({
      getCurriculumPhases: vi.fn(async () => phase5Sample),
      getWoodpeckerCycles: vi.fn(async () => wpCycles),
    });

    const { rerender } = render(
      <RoadmapView
        t={COPY.en}
        lang="en"
        selectedPhase="phase_5"
        selectedCycle={6}
        api={api}
        activeReleases={['v0.2.0', 'v0.3.0', 'v0.4.0']}
        onSelectPhase={onSelectPhase}
        onOpenModule={onOpenModule}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.roadmapDrawerWoodpeckerCycles)).not.toBeNull();
    });

    // Open progressive disclosure drawer
    await user.click(screen.getByTestId('woodpecker-drawer-toggle'));
    const drawer = document.getElementById(ANCHORS.roadmapWoodpeckerDrawer)!;
    expect(drawer).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('bottleneck-522-count')).toHaveTextContent(': 2');
    });

    expect(screen.getByTestId('woodpecker-strk06-badge')).toHaveTextContent(/Daily Cap Exempt/i);
    expect(screen.getByTestId('woodpecker-transfer-gate-badge')).toHaveTextContent(
      /Requires Cycle 6\/7/i,
    );
    expect(screen.getByTestId('bottleneck-533-count')).toHaveTextContent(': 2');
    expect(screen.getByText(/C6 · 150\/700/i)).toBeInTheDocument();
    expect(screen.getByText(/3\.33×/)).toBeInTheDocument();

    // Anti-CRM invariant inside open Woodpecker drawer
    expect(drawer.textContent ?? '').not.toMatch(DEV_ID_RE);
    expect(drawer.textContent ?? '').not.toMatch(STRK_RE);

    // Click C1 bar inside open modal -> notifies router with ('phase_5', 1) and shows Batch buttons when selectedCycle=1
    await user.click(drawer.querySelector('[data-compression-bar="1"]')!);
    expect(onSelectPhase).toHaveBeenCalledWith('phase_5', 1);

    rerender(
      <RoadmapView
        t={COPY.en}
        lang="en"
        selectedPhase="phase_5"
        selectedCycle={1}
        api={api}
        activeReleases={['v0.2.0', 'v0.3.0', 'v0.4.0']}
        onSelectPhase={onSelectPhase}
        onOpenModule={onOpenModule}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    expect(drawer.querySelector('[data-module-code="WP-5.1.3"]')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Slow & Missed Re-Drill/i }));
    expect(onOpenModule).toHaveBeenCalledWith('wp_5_2_2', 'practice');
  });

  it('renders Phase 6 Orange / Blue / Green book tabs and Graduation drawer without dev IDs', async () => {
    const user = userEvent.setup();
    const futureCooldown = new Date(Date.now() + 21 * 86400 * 1000).toISOString();
    const phase6Sample: CurriculumPhasesResponse = {
      ...SAMPLE_PHASES,
      activeReleases: ['v0.2.0', 'v0.3.0', 'v0.4.0'],
      phases: SAMPLE_PHASES.phases.map((item) =>
        item.phase.phaseId !== 'phase_6'
          ? item
          : {
              ...item,
              unlocked: true,
              totalModules: 3,
              playableModules: 3,
              masteredModules: 1,
              earnedStars: 3,
              maxStars: 9,
              modules: [
                {
                  module: {
                    moduleId: 'yu_6_1_1',
                    code: 'YU-6.1.1',
                    phaseId: 'phase_6',
                    tierCode: '6.1',
                    order: 1,
                    title: { en: 'Mating Motifs', uk: 'Матові мотиви' },
                    objective: { en: 'Score >=17/24.', uk: 'Наберіть >=17/24.' },
                    subTier: 'Orange',
                    playableInRelease: 'v0.4.0',
                    primaryMode: 'LESSON_EXAM',
                    isDiagnosticMix: true,
                    hintsEnabled: false,
                    sessionDrawCount: 12,
                    poolSize: 12,
                    skillWeights: { material: 0.2, tactics: 0.3, calculation: 0.2, kingSafety: 0.15, tempo: 0.15 },
                    exitGate: { ruleType: 'exam_points', minExamPoints: 17, starRubric: { oneStarMin: 54, twoStarMin: 71, threeStarMin: 88 } },
                  },
                  progress: {
                    uid: 'u',
                    moduleId: 'yu_6_1_1',
                    phaseId: 'phase_6',
                    status: 'mastered',
                    bestScore100: 92,
                    stars: 3,
                    currentStreak: 1,
                    bestStreak: 1,
                    attemptsCount: 1,
                    updatedAt: '',
                  },
                },
                {
                  module: {
                    moduleId: 'yu_6_2_6',
                    code: 'YU-6.2.6',
                    phaseId: 'phase_6',
                    tierCode: '6.2',
                    order: 24,
                    title: { en: 'Book 4 Synthesis', uk: 'Синтез Книги 4' },
                    objective: { en: 'Score >=17/24.', uk: 'Наберіть >=17/24.' },
                    subTier: 'Blue',
                    playableInRelease: 'v0.4.0',
                    primaryMode: 'LESSON_EXAM',
                    isDiagnosticMix: true,
                    hintsEnabled: false,
                    sessionDrawCount: 24,
                    poolSize: 24,
                    skillWeights: { material: 0.2, tactics: 0.3, calculation: 0.2, kingSafety: 0.15, tempo: 0.15 },
                    exitGate: { ruleType: 'exam_points', minExamPoints: 17, starRubric: { oneStarMin: 54, twoStarMin: 71, threeStarMin: 88 } },
                  },
                  progress: {
                    uid: 'u',
                    moduleId: 'yu_6_2_6',
                    phaseId: 'phase_6',
                    status: 'cooldown',
                    cooldownUntil: futureCooldown,
                    bestScore100: 63,
                    stars: 1,
                    currentStreak: 0,
                    bestStreak: 0,
                    attemptsCount: 1,
                    updatedAt: '',
                  },
                },
                {
                  module: {
                    moduleId: 'yu_6_3_18',
                    code: 'YU-6.3.18',
                    phaseId: 'phase_6',
                    tierCode: '6.3',
                    order: 54,
                    title: { en: 'Grand Graduation Exam', uk: 'Великий випускний іспит' },
                    objective: { en: 'Score >=18/24.', uk: 'Наберіть >=18/24.' },
                    subTier: 'Green',
                    playableInRelease: 'v0.4.0',
                    primaryMode: 'LESSON_EXAM',
                    isDiagnosticMix: true,
                    hintsEnabled: false,
                    sessionDrawCount: 24,
                    poolSize: 24,
                    skillWeights: { material: 0.2, tactics: 0.3, calculation: 0.2, kingSafety: 0.15, tempo: 0.15 },
                    exitGate: { ruleType: 'exam_points', minExamPoints: 18, starRubric: { oneStarMin: 58, twoStarMin: 75, threeStarMin: 88 } },
                  },
                  progress: {
                    uid: 'u',
                    moduleId: 'yu_6_3_18',
                    phaseId: 'phase_6',
                    status: 'unlocked',
                    bestScore100: 0,
                    stars: 0,
                    currentStreak: 0,
                    bestStreak: 0,
                    attemptsCount: 0,
                    updatedAt: '',
                  },
                },
              ],
            },
      ),
    };
    const api = createMockApi({ getCurriculumPhases: vi.fn(async () => phase6Sample) });

    render(
      <RoadmapView
        t={COPY.en}
        lang="en"
        selectedPhase="phase_6"
        api={api}
        activeReleases={['v0.2.0', 'v0.3.0', 'v0.4.0']}
        onSelectPhase={vi.fn()}
        onOpenModule={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('phase6-color-tier-strip')).toBeInTheDocument();
    });

    // Switch to Blue -> shows cooldown chip on focused module card
    await user.click(document.querySelector('[data-color-tier-filter="Blue"]')!);
    expect(document.querySelector('[data-module-code="YU-6.2.6"]')).toBeInTheDocument();
    expect(document.querySelector('[data-module-code="YU-6.1.1"]')).toBeNull();
    expect(screen.getByText(/Cooldown 20d|Cooldown 21d/i)).toBeInTheDocument();

    // Open Graduation drawer -> shows 3 color-tier groups and zero dev IDs
    await user.click(screen.getByTestId('yusupov-graduation-toggle'));
    const gradDrawer = document.getElementById(ANCHORS.roadmapGraduationDrawer)!;
    expect(gradDrawer).toBeInTheDocument();
    expect(screen.getByTestId('phase6-graduation-indicator')).toBeInTheDocument();
    expect(gradDrawer.querySelector('[data-color-tier-group="Orange"]')).not.toBeNull();
    expect(gradDrawer.querySelector('[data-color-tier-group="Blue"]')).not.toBeNull();
    expect(gradDrawer.querySelector('[data-color-tier-group="Green"]')).not.toBeNull();
    expect(gradDrawer.textContent ?? '').not.toMatch(DEV_ID_RE);
  });

  it('does not fetch woodpecker cycles when viewing Phase 1 (#115 Always-Free)', async () => {
    const user = userEvent.setup();
    const preloadSpy = vi.spyOn(roadmapTiles, 'preloadRoadmapPhaseTiles');
    const getWoodpeckerCycles = vi.fn();
    const onBackToBoard = vi.fn();
    const api = createMockApi({ getWoodpeckerCycles });
    render(
      <RoadmapView
        t={COPY.en}
        lang="en"
        selectedPhase="phase_1"
        api={api}
        activeReleases={['v0.2.0', 'v0.3.0', 'v0.4.0']}
        onSelectPhase={vi.fn()}
        onOpenModule={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={onBackToBoard}
      />,
    );
    await waitFor(() => {
      expect(document.getElementById(ANCHORS.roadmapZigzagViewport)).not.toBeNull();
    });
    expect(preloadSpy).toHaveBeenCalledWith('phase_1');
    preloadSpy.mockRestore();
    expect(getWoodpeckerCycles).not.toHaveBeenCalled();

    // Gate Info opens as backdrop modal and Escape closes ONLY the modal (not onBackToBoard)
    await user.click(screen.getByTestId('roadmap-gate-info-btn'));
    const infoModal = screen.getByTestId('roadmap-gate-info-modal');
    expect(infoModal).toHaveAttribute('role', 'dialog');
    expect(infoModal).toHaveAttribute('aria-modal', 'true');
    expect(infoModal.parentElement).toHaveAttribute('data-editorial-modal-backdrop', 'true');
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('roadmap-gate-info-modal')).toBeNull();
    expect(onBackToBoard).not.toHaveBeenCalled();
  });
});
