import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_SETTINGS } from '../domain/gamification';
import type { ApiPort } from '../ports/apiPort';
import type { CurriculumPhasesResponse, GameSummary, UserSession } from '../shared/types';
import { clearHubControllerCache, useHubController } from './useHubController';

const TEST_USER: UserSession = {
  uid: 'u1',
  email: 'player@jodachess.local',
  displayName: 'Eugene Garkavtsev',
  isAdmin: false,
  settings: DEFAULT_USER_SETTINGS,
};

const SAMPLE_PHASES: CurriculumPhasesResponse = {
  schemaVersion: 'v1',
  catalogRevision: 'test',
  etag: 'etag-1',
  phases: [
    {
      phase: {
        phaseId: 'phase_2',
        order: 2,
        pedagogySystem: 'STEPS',
        title: { en: 'Phase 2: Steps Method', uk: 'Етап 2: Метод Кроків' },
        summary: {
          en: 'Master tactical motifs.',
          uk: 'Опануйте тактичні мотиви.',
        },
        targetEloBand: { min: 800, max: 1200 },
        playableInRelease: 'v0.2.0',
        unlockGate: {
          ruleType: 'none',
          requiredModuleId: null,
          minScore100: null,
          minAccuracyPct: null,
          consecutiveClears: null,
          maxHintsAllowed: null,
          timeLimitSec: null,
          cooldownDaysOnPartial: null,
          minExamPoints: null,
          partialMinExamPoints: null,
          resetBlockModuleIds: [],
          starRubric: { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 },
        },
      },
      unlocked: false,
      totalModules: 24,
      playableModules: 24,
      masteredModules: 6,
      earnedStars: 12,
      maxStars: 72,
      modules: [],
    },
    {
      phase: {
        phaseId: 'phase_1',
        order: 1,
        pedagogySystem: 'MINIGAMES',
        title: { en: 'Phase 1: Mini-Games', uk: 'Етап 1: Міні-ігри' },
        summary: {
          en: 'Stripped boards and safe play (v0.4.0)',
          uk: 'Міні-ігри та безпечна гра (v0.4.0)',
        },
        targetEloBand: { min: 0, max: 800 },
        playableInRelease: 'v0.2.0',
        unlockGate: {
          ruleType: 'none',
          requiredModuleId: null,
          minScore100: null,
          minAccuracyPct: null,
          consecutiveClears: null,
          maxHintsAllowed: null,
          timeLimitSec: null,
          cooldownDaysOnPartial: null,
          minExamPoints: null,
          partialMinExamPoints: null,
          resetBlockModuleIds: [],
          starRubric: { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 },
        },
      },
      unlocked: true,
      totalModules: 24,
      playableModules: 24,
      masteredModules: 12,
      earnedStars: 30,
      maxStars: 72,
      modules: [],
    },
  ],
};

const SAMPLE_GAMES: GameSummary[] = [
  {
    gameId: 'g1',
    mode: 'sparring',
    etudeId: null,
    level: 1,
    result: 'win',
    scores5d: { material: 80, tactics: 70, calculation: 60, kingSafety: 90, tempo: 50 },
    highlightMove: '12. Qf7#',
    turningPoint: '10... Ke7',
  },
  {
    gameId: 'g2',
    mode: 'rapid_training',
    etudeId: null,
    level: 4,
    timeControl: '15+10',
    result: 'draw',
    scores5d: { material: 60, tactics: 50, calculation: 40, kingSafety: 70, tempo: 70 },
    highlightMove: '20. Be3',
    turningPoint: '18. d5',
  },
  {
    gameId: 'g3',
    mode: 'sparring',
    etudeId: null,
    level: 2,
    result: 'loss',
    scores5d: { material: 40, tactics: 30, calculation: 50, kingSafety: 50, tempo: 30 },
    highlightMove: '8. Nf3',
    turningPoint: '14. Qh5??',
  },
];

function buildMockApi(overrides: Partial<ApiPort> = {}): ApiPort {
  return {
    getCurriculumPhases: vi.fn().mockResolvedValue(SAMPLE_PHASES),
    listGames: vi.fn().mockResolvedValue([]),
    ...overrides,
  } as unknown as ApiPort;
}

describe('useHubController (#137)', () => {
  it('fetches phases and games in parallel and stays empty-state safe before first game', async () => {
    const api = buildMockApi();
    const { result } = renderHook(() =>
      useHubController({ api, lang: 'en', user: TEST_USER, gamificationSummary: null }),
    );

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(api.getCurriculumPhases).toHaveBeenCalledTimes(1);
    expect(api.listGames).toHaveBeenCalledTimes(1);
    expect(result.current.loadError).toBe(false);
    expect(result.current.stats).toEqual({
      totalGames: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      scores5d: { material: 0, tactics: 0, calculation: 0, kingSafety: 0, tempo: 0 },
      overallSkillIndex: 0,
      hasRatedGames: false,
    });
    expect(Number.isNaN(result.current.stats.overallSkillIndex)).toBe(false);

    // Sorted by phase.order and stripped of redundant prefixes/version tags
    expect(result.current.epics.map((e) => e.phaseId)).toEqual(['phase_1', 'phase_2']);
    expect(result.current.epics[0]).toMatchObject({
      phaseId: 'phase_1',
      order: 1,
      eloLabel: '0–800',
      title: 'Mini-Games',
      summary: 'Stripped boards and safe play',
      masteredModules: 12,
      totalModules: 24,
      progressPct: 50,
      unlocked: true,
    });
  });

  it('computes W/D/L and 5D averages from games and uses Ukrainian normalization', async () => {
    const api = buildMockApi({
      listGames: vi.fn().mockResolvedValue(SAMPLE_GAMES),
    });
    const { result } = renderHook(() =>
      useHubController({ api, lang: 'uk', user: TEST_USER, gamificationSummary: null }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.stats.totalGames).toBe(3);
    expect(result.current.stats.wins).toBe(1);
    expect(result.current.stats.draws).toBe(1);
    expect(result.current.stats.losses).toBe(1);
    expect(result.current.stats.hasRatedGames).toBe(true);
    expect(result.current.stats.scores5d).toEqual({
      material: 60,
      tactics: 50,
      calculation: 50,
      kingSafety: 70,
      tempo: 50,
    });
    expect(result.current.stats.overallSkillIndex).toBe(56);
    expect(result.current.epics[0].title).toBe('Міні-ігри');
    expect(result.current.epics[0].summary).toBe('Міні-ігри та безпечна гра');
  });

  it('falls back to user.latestScores5d when games list is empty or fails', async () => {
    const api = buildMockApi({
      listGames: vi.fn().mockRejectedValue(new Error('Network down')),
    });
    const { result } = renderHook(() =>
      useHubController({
        api,
        lang: 'en',
        user: {
          ...TEST_USER,
          latestScores5d: { material: 70, tactics: 60, calculation: 50, kingSafety: 80, tempo: 40 },
        },
        gamificationSummary: null,
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.loadError).toBe(false);
    expect(result.current.stats.totalGames).toBe(0);
    expect(result.current.stats.hasRatedGames).toBe(false);
    expect(result.current.stats.overallSkillIndex).toBe(60);
  });

  it('sets loadError when phases fail, recovers on reload(), and toggles Radar modal', async () => {
    const getCurriculumPhases = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(SAMPLE_PHASES);
    const api = buildMockApi({ getCurriculumPhases });

    const { result } = renderHook(() =>
      useHubController({ api, lang: 'en', user: TEST_USER, gamificationSummary: null }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBe(true);
    expect(result.current.epics).toEqual([]);

    act(() => result.current.openRadarModal());
    expect(result.current.radarModalOpen).toBe(true);
    act(() => result.current.closeRadarModal());
    expect(result.current.radarModalOpen).toBe(false);

    act(() => result.current.reload());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBe(false);
    expect(result.current.epics).toHaveLength(2);
  });

  it('serves cached epics immediately on remount while revalidating in background (#190)', async () => {
    let resolveRevalidate!: (value: CurriculumPhasesResponse) => void;
    const revalidationPromise = new Promise<CurriculumPhasesResponse>((resolve) => {
      resolveRevalidate = resolve;
    });
    const updatedPhases: CurriculumPhasesResponse = {
      ...SAMPLE_PHASES,
      phases: SAMPLE_PHASES.phases.map((item) =>
        item.phase.phaseId === 'phase_1' ? { ...item, masteredModules: 18 } : item,
      ),
    };
    const getCurriculumPhases = vi
      .fn()
      .mockResolvedValueOnce(SAMPLE_PHASES)
      .mockReturnValueOnce(revalidationPromise);
    const listGames = vi
      .fn()
      .mockResolvedValueOnce(SAMPLE_GAMES)
      .mockResolvedValueOnce(SAMPLE_GAMES);
    const api = buildMockApi({ getCurriculumPhases, listGames });

    const first = renderHook(() =>
      useHubController({ api, lang: 'en', user: TEST_USER, gamificationSummary: null }),
    );
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.epics[0].masteredModules).toBe(12);
    first.unmount();

    const second = renderHook(() =>
      useHubController({ api, lang: 'en', user: TEST_USER, gamificationSummary: null }),
    );
    expect(second.result.current.loading).toBe(false);
    expect(second.result.current.loadError).toBe(false);
    expect(second.result.current.epics[0].masteredModules).toBe(12);
    expect(second.result.current.stats.totalGames).toBe(3);

    act(() => resolveRevalidate(updatedPhases));
    await waitFor(() => expect(second.result.current.epics[0].masteredModules).toBe(18));
    expect(getCurriculumPhases).toHaveBeenCalledTimes(2);
  });

  it('isolates cached snapshots per user uid and clears cache explicitly (#190)', async () => {
    const getCurriculumPhases = vi
      .fn()
      .mockResolvedValueOnce(SAMPLE_PHASES)
      .mockResolvedValueOnce(SAMPLE_PHASES)
      .mockResolvedValueOnce(SAMPLE_PHASES);
    const api = buildMockApi({ getCurriculumPhases });

    const first = renderHook(
      ({ user }: { user: UserSession }) =>
        useHubController({ api, lang: 'en', user, gamificationSummary: null }),
      { initialProps: { user: TEST_USER } },
    );
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.epics).toHaveLength(2);

    const otherUser: UserSession = { ...TEST_USER, uid: 'u2' };
    first.rerender({ user: otherUser });
    expect(first.result.current.loading).toBe(true);
    expect(first.result.current.epics).toEqual([]);
    await waitFor(() => expect(first.result.current.loading).toBe(false));

    clearHubControllerCache(api);
    first.unmount();

    const afterClear = renderHook(() =>
      useHubController({ api, lang: 'en', user: TEST_USER, gamificationSummary: null }),
    );
    expect(afterClear.result.current.loading).toBe(true);
    await waitFor(() => expect(afterClear.result.current.loading).toBe(false));
  });

  it('preserves cached epics when background revalidation fails transiently (#190)', async () => {
    const getCurriculumPhases = vi
      .fn()
      .mockResolvedValueOnce(SAMPLE_PHASES)
      .mockRejectedValueOnce(new Error('temporary outage'));
    const api = buildMockApi({ getCurriculumPhases });

    const first = renderHook(() =>
      useHubController({ api, lang: 'en', user: TEST_USER, gamificationSummary: null }),
    );
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    first.unmount();

    const second = renderHook(() =>
      useHubController({ api, lang: 'en', user: TEST_USER, gamificationSummary: null }),
    );
    expect(second.result.current.loading).toBe(false);
    expect(second.result.current.epics).toHaveLength(2);

    await waitFor(() => expect(getCurriculumPhases).toHaveBeenCalledTimes(2));
    expect(second.result.current.loadError).toBe(false);
    expect(second.result.current.epics).toHaveLength(2);
  });
});
