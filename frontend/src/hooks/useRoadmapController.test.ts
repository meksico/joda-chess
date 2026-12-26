import { act, fireEvent, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { YUSUPOV_GRAND_GRAD_MODULE_ID } from '../domain/lessonExam';
import { WOODPECKER_WINDOW_SPECS } from '../domain/woodpeckerRunner';
import type { ApiPort } from '../ports/apiPort';
import { COPY } from '../shared/i18n';
import type {
  CurriculumPhasesResponse,
  ModuleWithProgress,
  WoodpeckerCyclesListResponse,
} from '../shared/types';
import { useRoadmapController, type RoadmapViewProps } from './useRoadmapController';

const RUBRIC = { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 } as const;

function makeModule(
  moduleId: string,
  code: string,
  phaseId: 'phase_1' | 'phase_5' | 'phase_6',
  tierCode: string,
  order: number,
  status: 'locked' | 'unlocked' | 'in_progress' | 'mastered',
  stars: number,
): ModuleWithProgress {
  return {
    module: {
      moduleId,
      code,
      phaseId,
      tierCode,
      order,
      title: { en: `Title ${code}`, uk: `Назва ${code}` },
      objective: { en: `Objective ${code}`, uk: `Мета ${code}` },
      subTier: 'Intro',
      playableInRelease: phaseId === 'phase_1' ? 'v0.2.0' : 'v0.4.0',
      primaryMode: phaseId === 'phase_6' ? 'LESSON_EXAM' : 'SANDBOX_DRILL',
      isDiagnosticMix: false,
      hintsEnabled: phaseId !== 'phase_6',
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
      bestScore100: status === 'mastered' ? 90 : 0,
      stars,
      currentStreak: 0,
      bestStreak: 0,
      attemptsCount: status === 'mastered' ? 1 : 0,
      updatedAt: '',
    },
  };
}

const SAMPLE_PHASES: CurriculumPhasesResponse = {
  schemaVersion: 'v1',
  catalogRevision: '2026-12-26.v1',
  etag: '"test"',
  activeReleases: ['v0.2.0', 'v0.3.0', 'v0.4.0'],
  phases: [
    {
      phase: {
        phaseId: 'phase_1',
        order: 1,
        pedagogySystem: 'MINIGAMES',
        title: { en: 'Phase 1', uk: 'Етап 1' },
        summary: { en: 'Basics', uk: 'Основи' },
        targetEloBand: { min: 0, max: 800 },
        playableInRelease: 'v0.2.0',
        unlockGate: { ruleType: 'none', starRubric: RUBRIC },
      },
      unlocked: true,
      totalModules: 2,
      playableModules: 2,
      masteredModules: 1,
      earnedStars: 3,
      maxStars: 6,
      modules: [
        makeModule('mg_1_1_1', 'MG-1.1.1', 'phase_1', '1.1', 1, 'mastered', 3),
        makeModule('mg_1_1_2', 'MG-1.1.2', 'phase_1', '1.1', 2, 'in_progress', 0),
      ],
    },
    {
      phase: {
        phaseId: 'phase_5',
        order: 5,
        pedagogySystem: 'WOODPECKER',
        title: { en: 'Phase 5', uk: 'Етап 5' },
        summary: { en: 'Woodpecker', uk: 'Вудпекер' },
        targetEloBand: { min: 1550, max: 1850 },
        playableInRelease: 'v0.4.0',
        unlockGate: { ruleType: 'none', starRubric: RUBRIC },
      },
      unlocked: true,
      totalModules: 2,
      playableModules: 2,
      masteredModules: 0,
      earnedStars: 0,
      maxStars: 6,
      modules: [
        makeModule('wp_5_1_1', 'WP-5.1.1', 'phase_5', '5.1', 1, 'unlocked', 0),
        makeModule('wp_5_3_2', 'WP-5.3.2', 'phase_5', '5.3', 18, 'unlocked', 0),
      ],
    },
    {
      phase: {
        phaseId: 'phase_6',
        order: 6,
        pedagogySystem: 'YUSUPOV',
        title: { en: 'Phase 6', uk: 'Етап 6' },
        summary: { en: 'Yusupov', uk: 'Юсупов' },
        targetEloBand: { min: 1850, max: 2200 },
        playableInRelease: 'v0.4.0',
        unlockGate: { ruleType: 'none', starRubric: RUBRIC },
      },
      unlocked: true,
      totalModules: 3,
      playableModules: 3,
      masteredModules: 1,
      earnedStars: 3,
      maxStars: 9,
      modules: [
        makeModule('yu_6_1_1', 'YU-6.1.1', 'phase_6', '6.1', 1, 'mastered', 3),
        makeModule('yu_6_2_1', 'YU-6.2.1', 'phase_6', '6.2', 19, 'unlocked', 0),
        makeModule(YUSUPOV_GRAND_GRAD_MODULE_ID, 'YU-6.3.18', 'phase_6', '6.3', 54, 'locked', 0),
      ],
    },
  ],
};

const SAMPLE_WOODPECKER: WoodpeckerCyclesListResponse = {
  cycles: [],
  activeCycleNumber: null,
  latestCompletedCycleNumber: null,
  recommendedNextCycleNumber: 1,
  totalCycles: 7,
  targetWindows: [...WOODPECKER_WINDOW_SPECS],
  bottleneckQueueIds: [],
  cycle1BaselineAvgSec: null,
  bestSpeedCompressionRatio: null,
  singleDaySprintVerified: false,
};

function createMockApi(overrides: Partial<ApiPort> = {}): ApiPort {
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
    getCurriculumPhases: vi.fn().mockResolvedValue(SAMPLE_PHASES),
    getCurriculumModule: vi.fn(),
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(),
    getWoodpeckerCycles: vi.fn().mockResolvedValue(SAMPLE_WOODPECKER),
    ...overrides,
  };
}

function makeProps(overrides: Partial<RoadmapViewProps> = {}): RoadmapViewProps {
  return {
    t: COPY.en,
    lang: 'en',
    selectedPhase: 'phase_1',
    api: createMockApi(),
    onSelectPhase: vi.fn(),
    onOpenModule: vi.fn(),
    onToggleLang: vi.fn(),
    onBackToBoard: vi.fn(),
    ...overrides,
  };
}

describe('useRoadmapController (#135, REQ-MLP-001)', () => {
  it('loads phases on mount, selects in_progress module, and skips Woodpecker fetch on phase_1', async () => {
    const api = createMockApi();
    const { result } = renderHook(() => useRoadmapController(makeProps({ api })));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.overallStats).toEqual({
      mastered: 2,
      playable: 7,
      earnedStars: 6,
      maxStars: 21,
    });
    expect(result.current.inspectedModule?.module.moduleId).toBe('mg_1_1_2');
    expect(api.getWoodpeckerCycles).not.toHaveBeenCalled();
  });

  it('loads Woodpecker cycles on phase_5 and flags sprint-exempt cycles 6 and 7', async () => {
    const api = createMockApi();
    const { result } = renderHook(() =>
      useRoadmapController(makeProps({ api, selectedPhase: 'phase_5', selectedCycle: 6 })),
    );

    await waitFor(() => {
      expect(api.getWoodpeckerCycles).toHaveBeenCalledTimes(1);
    });

    expect(result.current.isPhase5Playable).toBe(true);
    expect(result.current.activeCycleNum).toBe(6);
    expect(result.current.isSprintExemptCycle).toBe(true);
    expect(result.current.inspectedModule?.module.moduleId).toBe('wp_5_3_2');
  });

  it('groups phase_6 modules by color tier, filters selection, and computes graduation stats', async () => {
    const api = createMockApi();
    const { result } = renderHook(() =>
      useRoadmapController(makeProps({ api, selectedPhase: 'phase_6' })),
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.isPhase6).toBe(true);
    expect(result.current.phase6ColorTierGroups.length).toBeGreaterThanOrEqual(3);
    expect(result.current.phase6GraduationStats?.masteredModules).toBe(1);
    expect(result.current.phase6GraduationStats?.grandExamPassed).toBe(false);

    act(() => {
      result.current.setSelectedColorTier('Orange');
    });
    expect(result.current.visiblePhase6ColorTierGroups).toHaveLength(1);
    expect(result.current.visiblePhase6ColorTierGroups[0].colorTier).toBe('Orange');
  });

  it('handles Escape dismissal (respecting settingsOpen) and recovers from initial load error', async () => {
    const onBackToBoard = vi.fn();
    const getCurriculumPhases = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(SAMPLE_PHASES);
    const api = createMockApi({ getCurriculumPhases });

    const { result, rerender } = renderHook(
      ({ settingsOpen }: { settingsOpen: boolean }) =>
        useRoadmapController(makeProps({ api, onBackToBoard, settingsOpen })),
      { initialProps: { settingsOpen: true } },
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.loadError).toBe(true);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onBackToBoard).not.toHaveBeenCalled();

    rerender({ settingsOpen: false });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onBackToBoard).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.loadPhases();
    });
    expect(result.current.loadError).toBe(false);
    expect(result.current.data).not.toBeNull();
  });
});
