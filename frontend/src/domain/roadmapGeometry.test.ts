import { describe, expect, it } from 'vitest';
import type { ModuleWithProgress } from '../shared/types';
import {
  buildZigzagEdges,
  buildZigzagLayout,
  computeHorizonTransform,
  computeInitialScrollTop,
  computePlaneHeight,
  formatEditorialPhaseTitle,
  getReducedMotionHorizonTransform,
  resolveNextModuleId,
  ZIGZAG_BASE_PLANE_PADDING_PX,
  ZIGZAG_COLUMNS,
  ZIGZAG_HORIZON_MAX_SCALE,
  ZIGZAG_HORIZON_MIN_SCALE,
  ZIGZAG_ILLUSTRATED_ROW_STEP_PX,
  ZIGZAG_ROW_STEP_PX,
} from './roadmapGeometry';

function makeProgressModule(
  moduleId: string,
  status: ModuleWithProgress['progress']['status'],
): ModuleWithProgress {
  return {
    module: {
      moduleId,
      code: moduleId.toUpperCase(),
      phaseId: 'phase_1',
      tierCode: '1.1',
      order: 1,
      title: { en: moduleId, uk: moduleId },
      objective: { en: 'obj', uk: 'obj' },
      subTier: 'Intro',
      playableInRelease: 'v0.2.0',
      primaryMode: 'SANDBOX_DRILL',
      isDiagnosticMix: false,
      hintsEnabled: true,
      sessionDrawCount: 1,
      poolSize: 1,
      skillWeights: { material: 0.2, tactics: 0.2, calculation: 0.2, kingSafety: 0.2, tempo: 0.2 },
      exitGate: {
        ruleType: 'min_score',
        minScore100: 60,
        starRubric: { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 },
      },
    },
    progress: {
      uid: 'u1',
      moduleId,
      phaseId: 'phase_1',
      status,
      bestScore100: 0,
      stars: 0,
      currentStreak: 0,
      bestStreak: 0,
      attemptsCount: 0,
      updatedAt: '',
    },
  };
}

describe('roadmapGeometry (#138)', () => {
  it('computes dynamic plane height for 0, 1, 18 (Phase 6), and 24 (Phases 1-5) modules', () => {
    expect(computePlaneHeight(0)).toBe(ZIGZAG_BASE_PLANE_PADDING_PX);
    expect(computePlaneHeight(1)).toBe(ZIGZAG_BASE_PLANE_PADDING_PX);
    expect(computePlaneHeight(18)).toBe(340 + 17 * 62);
    expect(computePlaneHeight(24)).toBe(340 + 23 * 62);
  });

  it('builds bottom-to-top [50, 24, 50, 76] zigzag nodes with 62px vertical step and safe fillers', () => {
    const empty = buildZigzagLayout(0);
    expect(empty.nodes).toEqual([]);
    expect(empty.fillers).toEqual([]);

    const single = buildZigzagLayout(1);
    expect(single.nodes).toHaveLength(1);
    expect(single.nodes[0]).toMatchObject({ index: 0, lessonNumber: 1, xPct: 50, yPx: 160 });
    expect(single.fillers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ xPct: 24, yPx: 222 }),
        expect.objectContaining({ xPct: 76, yPx: 222 }),
        expect.objectContaining({ xPct: 24, yPx: 98 }),
        expect.objectContaining({ xPct: 76, yPx: 98 }),
      ]),
    );

    const layout24 = buildZigzagLayout(24);
    expect(layout24.planeHeightPx).toBe(1766);
    expect(layout24.nodes).toHaveLength(24);
    expect(layout24.nodes[0].lessonNumber).toBe(1);
    expect(layout24.nodes[23].lessonNumber).toBe(24);

    for (let i = 0; i < layout24.nodes.length; i += 1) {
      expect(layout24.nodes[i].xPct).toBe(ZIGZAG_COLUMNS[i % 4]);
      if (i > 0) {
        expect(layout24.nodes[i - 1].yPx - layout24.nodes[i].yPx).toBe(ZIGZAG_ROW_STEP_PX);
      }
    }

    for (const filler of layout24.fillers) {
      expect(filler.xPct).toBeGreaterThanOrEqual(24);
      expect(filler.xPct).toBeLessThanOrEqual(76);
      expect(filler.yPx).toBeGreaterThanOrEqual(98);
      expect(filler.yPx).toBeLessThanOrEqual(layout24.planeHeightPx - 118);
    }

    // Opposite-side fillers exist for 24% and 76% columns
    expect(layout24.fillers.some((f) => f.xPct === 76 && f.yPx === layout24.nodes[1].yPx)).toBe(true);
    expect(layout24.fillers.some((f) => f.xPct === 24 && f.yPx === layout24.nodes[3].yPx)).toBe(true);

    const layout18 = buildZigzagLayout(18);
    expect(layout18.planeHeightPx).toBe(1394);
    expect(layout18.nodes[17].xPct).toBe(ZIGZAG_COLUMNS[17 % 4]); // 24 -> top filler at 50
    expect(layout18.fillers.some((f) => f.xPct === 50 && f.yPx === layout18.nodes[17].yPx - 62)).toBe(
      true,
    );
  });

  it('computes horizon scaling, inward pull toward 50%, opacity fade, and clamps out-of-range relY', () => {
    const horizonLeft = computeHorizonTransform(0, 24);
    expect(horizonLeft.scale).toBeCloseTo(ZIGZAG_HORIZON_MIN_SCALE, 4);
    expect(horizonLeft.xPct).toBeGreaterThan(24);
    expect(horizonLeft.xPct).toBeLessThan(50);
    expect(horizonLeft.opacity).toBeCloseTo(0.42, 4);

    const horizonRight = computeHorizonTransform(0, 76);
    expect(horizonRight.xPct).toBeLessThan(76);
    expect(horizonRight.xPct).toBeGreaterThan(50);

    const mid = computeHorizonTransform(0.5, 24);
    expect(mid.scale).toBeCloseTo((ZIGZAG_HORIZON_MIN_SCALE + ZIGZAG_HORIZON_MAX_SCALE) / 2, 4);
    expect(mid.opacity).toBeGreaterThan(0.9);
    expect(mid.opacity).toBeLessThan(1);

    const foreground = computeHorizonTransform(1, 24);
    expect(foreground.scale).toBeCloseTo(ZIGZAG_HORIZON_MAX_SCALE, 4);
    expect(foreground.xPct).toBe(24);
    expect(foreground.opacity).toBe(1);

    expect(computeHorizonTransform(-2, 24)).toEqual(horizonLeft);
    expect(computeHorizonTransform(3, 24)).toEqual(foreground);

    expect(getReducedMotionHorizonTransform(76)).toEqual({ scale: 1, xPct: 76, opacity: 1 });
  });

  it('frames NEXT tile lower-center and clamps scrollTop bounds', () => {
    expect(computeInitialScrollTop(1200, 600, 1766)).toBe(Math.round(1200 - 600 * 0.64));
    expect(computeInitialScrollTop(100, 600, 1766)).toBe(0);
    expect(computeInitialScrollTop(1750, 600, 1766)).toBe(1166);
    expect(computeInitialScrollTop(500, 900, 600)).toBe(0);
  });

  it('resolves NEXT module with in_progress priority over unlocked', () => {
    expect(
      resolveNextModuleId([
        makeProgressModule('m1', 'mastered'),
        makeProgressModule('m2', 'unlocked'),
        makeProgressModule('m3', 'in_progress'),
      ]),
    ).toBe('m3');

    expect(
      resolveNextModuleId([
        makeProgressModule('m1', 'mastered'),
        makeProgressModule('m2', 'unlocked'),
      ]),
    ).toBe('m2');

    expect(resolveNextModuleId([makeProgressModule('m1', 'mastered')])).toBeNull();
  });

  it('formats EN/UK editorial phase headers cleanly', () => {
    expect(formatEditorialPhaseTitle(1, 'Phase 1: Mini-Games', 'en')).toBe('PHASE 1 · Mini-Games');
    expect(formatEditorialPhaseTitle(5, 'Етап 5: Метод Вудпекера', 'uk')).toBe(
      'ЕТАП 5 · Метод Вудпекера',
    );
  });

  it('supports illustrated layout options (104px step, custom padding, no fillers) (#218)', () => {
    expect(ZIGZAG_ILLUSTRATED_ROW_STEP_PX).toBe(104);
    expect(computePlaneHeight(24, { rowStepPx: ZIGZAG_ILLUSTRATED_ROW_STEP_PX })).toBe(2732);
    expect(computePlaneHeight(1, { topPaddingPx: 120, bottomPaddingPx: 140 })).toBe(260);
    expect(computePlaneHeight(3, { rowStepPx: 80, topPaddingPx: 100, bottomPaddingPx: 120 })).toBe(
      380,
    );

    const illustrated24 = buildZigzagLayout(24, {
      rowStepPx: ZIGZAG_ILLUSTRATED_ROW_STEP_PX,
      includeFillers: false,
    });
    expect(illustrated24.planeHeightPx).toBe(2732);
    expect(illustrated24.fillers).toEqual([]);
    expect(illustrated24.nodes).toHaveLength(24);
    for (let i = 1; i < illustrated24.nodes.length; i += 1) {
      expect(illustrated24.nodes[i - 1].yPx - illustrated24.nodes[i].yPx).toBe(104);
    }

    const padded = buildZigzagLayout(2, {
      rowStepPx: 90,
      topPaddingPx: 100,
      bottomPaddingPx: 110,
      includeFillers: false,
    });
    expect(padded.planeHeightPx).toBe(300);
    expect(padded.nodes[0].yPx).toBe(190);
    expect(padded.nodes[1].yPx).toBe(100);
    expect(padded.fillers).toEqual([]);
  });

  it('builds active/locked sequential zigzag edges accurately across progress states (#218)', () => {
    expect(buildZigzagEdges([], [], null)).toEqual([]);
    const single = buildZigzagLayout(1, { includeFillers: false });
    expect(buildZigzagEdges(single.nodes, [makeProgressModule('m1', 'mastered')], null)).toEqual([]);

    const layout5 = buildZigzagLayout(5, {
      rowStepPx: ZIGZAG_ILLUSTRATED_ROW_STEP_PX,
      includeFillers: false,
    });

    // Fresh start: only node 0 is unlocked/NEXT, rest locked -> all edges locked.
    const freshEdges = buildZigzagEdges(
      layout5.nodes,
      [
        makeProgressModule('m1', 'unlocked'),
        makeProgressModule('m2', 'locked'),
        makeProgressModule('m3', 'locked'),
        makeProgressModule('m4', 'locked'),
        makeProgressModule('m5', 'locked'),
      ],
      'm1',
    );
    expect(freshEdges.map((e) => e.state)).toEqual(['locked', 'locked', 'locked', 'locked']);

    // Mixed: mastered -> mastered -> NEXT -> locked -> locked.
    const mixedEdges = buildZigzagEdges(
      layout5.nodes,
      [
        makeProgressModule('m1', 'mastered'),
        makeProgressModule('m2', 'mastered'),
        makeProgressModule('m3', 'locked'),
        makeProgressModule('m4', 'locked'),
        makeProgressModule('m5', 'locked'),
      ],
      'm3',
    );
    expect(mixedEdges).toEqual([
      { id: 'edge-0-1', fromIndex: 0, toIndex: 1, state: 'active' },
      { id: 'edge-1-2', fromIndex: 1, toIndex: 2, state: 'active' },
      { id: 'edge-2-3', fromIndex: 2, toIndex: 3, state: 'locked' },
      { id: 'edge-3-4', fromIndex: 3, toIndex: 4, state: 'locked' },
    ]);

    // All mastered -> all active.
    const allMastered = buildZigzagEdges(
      layout5.nodes,
      ['m1', 'm2', 'm3', 'm4', 'm5'].map((id) => makeProgressModule(id, 'mastered')),
      null,
    );
    expect(allMastered.every((e) => e.state === 'active')).toBe(true);

    // Non-contiguous locked gap isolates edges touching locked node.
    const gapped = buildZigzagEdges(
      layout5.nodes,
      [
        makeProgressModule('m1', 'mastered'),
        makeProgressModule('m2', 'unlocked'),
        makeProgressModule('m3', 'locked'),
        makeProgressModule('m4', 'unlocked'),
        makeProgressModule('m5', 'mastered'),
      ],
      null,
    );
    expect(gapped.map((e) => e.state)).toEqual(['active', 'locked', 'locked', 'active']);
  });
});
