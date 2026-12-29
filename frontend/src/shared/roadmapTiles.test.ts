import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PHASE_1_ROADMAP_MODULE_IDS,
  ROADMAP_STAR_BADGE_HEIGHT,
  ROADMAP_STAR_BADGE_WIDTH,
  ROADMAP_TILE_HEIGHT,
  ROADMAP_TILE_WIDTH,
  getPreloadedRoadmapTileCount,
  getRoadmapLockedTileUrl,
  getRoadmapStarBadgeUrl,
  getRoadmapTileUrl,
  hasIllustratedRoadmapPhase,
  preloadRoadmapPhaseTiles,
  resetRoadmapTilePreloadCache,
} from './roadmapTiles';

interface CatalogModuleEntry {
  moduleId: string;
  phaseId: string;
}

describe('roadmapTiles registry (#217, REQ-UX-024)', () => {
  it('exports canonical sprite dimensions and URLs', () => {
    expect(ROADMAP_TILE_WIDTH).toBe(184);
    expect(ROADMAP_TILE_HEIGHT).toBe(144);
    expect(ROADMAP_STAR_BADGE_WIDTH).toBe(148);
    expect(ROADMAP_STAR_BADGE_HEIGHT).toBe(82);

    expect(hasIllustratedRoadmapPhase('phase_1')).toBe(true);
    expect(hasIllustratedRoadmapPhase('phase_2')).toBe(false);
    expect(hasIllustratedRoadmapPhase('unknown')).toBe(false);
    expect(hasIllustratedRoadmapPhase('toString')).toBe(false);

    expect(getRoadmapTileUrl('mg_1_1_1')).toBe('/roadmap-tiles/phase_1/mg_1_1_1.webp');
    expect(getRoadmapTileUrl('mg_1_4_6')).toBe('/roadmap-tiles/phase_1/mg_1_4_6.webp');
    expect(getRoadmapTileUrl('st_2_1_1')).toBeNull();
    expect(getRoadmapLockedTileUrl()).toBe('/roadmap-tiles/shared/locked.webp');

    expect(getRoadmapStarBadgeUrl(1)).toBe('/roadmap-tiles/shared/stars_1.webp');
    expect(getRoadmapStarBadgeUrl(2)).toBe('/roadmap-tiles/shared/stars_2.webp');
    expect(getRoadmapStarBadgeUrl(3)).toBe('/roadmap-tiles/shared/stars_3.webp');
    expect(getRoadmapStarBadgeUrl(0)).toBeNull();
    expect(getRoadmapStarBadgeUrl(-1)).toBeNull();
    expect(getRoadmapStarBadgeUrl(4)).toBeNull();
    expect(getRoadmapStarBadgeUrl(Number.NaN)).toBeNull();
  });

  it('matches all 24 Phase 1 modules in backend catalog order', () => {
    const modulesPath = path.resolve(
      process.cwd(),
      '../backend/src/jodachess/catalog/v1/modules.json',
    );
    const catalog = JSON.parse(fs.readFileSync(modulesPath, 'utf8')) as {
      modules: CatalogModuleEntry[];
    };
    const phase1Ids = catalog.modules
      .filter((entry) => entry.phaseId === 'phase_1')
      .map((entry) => entry.moduleId);

    expect(PHASE_1_ROADMAP_MODULE_IDS).toHaveLength(24);
    expect([...PHASE_1_ROADMAP_MODULE_IDS]).toEqual(phase1Ids);
  });

  it('keeps all 28 RIFF/WEBP roadmap assets present on disk', () => {
    const publicRoot = path.resolve(process.cwd(), 'public');
    const urls = [
      ...PHASE_1_ROADMAP_MODULE_IDS.map((moduleId) => `/roadmap-tiles/phase_1/${moduleId}.webp`),
      getRoadmapLockedTileUrl(),
      '/roadmap-tiles/shared/stars_1.webp',
      '/roadmap-tiles/shared/stars_2.webp',
      '/roadmap-tiles/shared/stars_3.webp',
    ];

    expect(urls).toHaveLength(28);
    for (const url of urls) {
      const filePath = path.join(publicRoot, url.replace(/^\//, ''));
      expect(fs.existsSync(filePath), `Missing WebP asset: ${filePath}`).toBe(true);
      const buf = fs.readFileSync(filePath);
      expect(buf.length, `Empty WebP asset: ${filePath}`).toBeGreaterThan(12);
      expect(buf.subarray(0, 4).toString('ascii'), `Bad RIFF header: ${filePath}`).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii'), `Bad WEBP header: ${filePath}`).toBe('WEBP');
    }
  });
});

describe('preloadRoadmapPhaseTiles (#217, REQ-UX-024)', () => {
  const originalImage = globalThis.Image;

  afterEach(() => {
    resetRoadmapTilePreloadCache();
    globalThis.Image = originalImage;
    vi.restoreAllMocks();
  });

  it('preloads and decodes all 28 Phase 1 assets idempotently', () => {
    const created: Array<{ src: string; decoding: string; decode: ReturnType<typeof vi.fn> }> = [];
    globalThis.Image = class MockImage {
      src = '';
      decoding = '';
      onerror: (() => void) | null = null;
      decode = vi.fn().mockResolvedValue(undefined);
      constructor() {
        created.push(this);
      }
    } as unknown as typeof Image;

    preloadRoadmapPhaseTiles('phase_1');
    expect(created).toHaveLength(28);
    expect(getPreloadedRoadmapTileCount()).toBe(28);
    expect(created.map((img) => img.src)).toEqual([
      ...PHASE_1_ROADMAP_MODULE_IDS.map((moduleId) => `/roadmap-tiles/phase_1/${moduleId}.webp`),
      '/roadmap-tiles/shared/locked.webp',
      '/roadmap-tiles/shared/stars_1.webp',
      '/roadmap-tiles/shared/stars_2.webp',
      '/roadmap-tiles/shared/stars_3.webp',
    ]);
    expect(created.every((img) => img.decoding === 'async')).toBe(true);
    expect(created.every((img) => img.decode.mock.calls.length === 1)).toBe(true);

    preloadRoadmapPhaseTiles('phase_1');
    expect(created).toHaveLength(28);
    expect(getPreloadedRoadmapTileCount()).toBe(28);
  });

  it('ignores non-illustrated phases without creating Image objects', () => {
    let createdCount = 0;
    globalThis.Image = class CountingImage {
      src = '';
      decoding = '';
      onerror: (() => void) | null = null;
      decode = vi.fn().mockResolvedValue(undefined);
      constructor() {
        createdCount += 1;
      }
    } as unknown as typeof Image;

    preloadRoadmapPhaseTiles('phase_2');
    preloadRoadmapPhaseTiles('unknown');
    expect(createdCount).toBe(0);
    expect(getPreloadedRoadmapTileCount()).toBe(0);
  });

  it('evicts failed decodes and allows retry', async () => {
    let failFirst = true;
    let createdCount = 0;
    globalThis.Image = class FlakyDecodeImage {
      src = '';
      decoding = '';
      onerror: (() => void) | null = null;
      decode = vi.fn(() => {
        if (failFirst) {
          return Promise.reject(new Error('decode failed'));
        }
        return Promise.resolve(undefined);
      });
      constructor() {
        createdCount += 1;
      }
    } as unknown as typeof Image;

    preloadRoadmapPhaseTiles('phase_1');
    expect(createdCount).toBe(28);
    await Promise.resolve();
    await Promise.resolve();
    expect(getPreloadedRoadmapTileCount()).toBe(0);

    failFirst = false;
    preloadRoadmapPhaseTiles('phase_1');
    expect(createdCount).toBe(56);
    expect(getPreloadedRoadmapTileCount()).toBe(28);
  });

  it('evicts failed onerror loads and allows retry', () => {
    const created: Array<{
      src: string;
      decoding: string;
      onerror: (() => void) | null;
      decode: ReturnType<typeof vi.fn>;
    }> = [];
    globalThis.Image = class ErrorImage {
      src = '';
      decoding = '';
      onerror: (() => void) | null = null;
      decode = vi.fn().mockResolvedValue(undefined);
      constructor() {
        created.push(this);
      }
    } as unknown as typeof Image;

    preloadRoadmapPhaseTiles('phase_1');
    expect(created).toHaveLength(28);
    expect(getPreloadedRoadmapTileCount()).toBe(28);

    created[0].onerror?.();
    expect(getPreloadedRoadmapTileCount()).toBe(27);

    preloadRoadmapPhaseTiles('phase_1');
    expect(created).toHaveLength(29);
    expect(getPreloadedRoadmapTileCount()).toBe(28);
    expect(created[28].src).toBe('/roadmap-tiles/phase_1/mg_1_1_1.webp');
  });
});
