import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_FRAME_STORAGE_KEY,
  BOARD_THEMES,
  BOARD_THEME_BY_ID,
  BOARD_THEME_IDS,
  BOARD_THEME_STORAGE_KEY,
  DEFAULT_BOARD_FRAME,
  DEFAULT_BOARD_THEME,
  EDITORIAL_TOKEN_CSS_VARS,
  EPIC_TILE_HEIGHT,
  EPIC_TILE_PHASE_ORDERS,
  EPIC_TILE_WIDTH,
  LUXURY_PIECE_CODES,
  applyBoardStyleToDocument,
  getEditorialThemeTokens,
  getEpicTileUrl,
  getLuxuryPieceSpriteUrl,
  getPreloadedEpicTileCount,
  hydrateBoardStylePreference,
  isBoardFrameMode,
  isBoardThemeId,
  preloadEpicTileSprites,
  readBoardFrame,
  readBoardStylePreference,
  readBoardTheme,
  resetEpicTilePreloadCache,
  saveBoardStylePreference,
  subscribeBoardStylePreference,
  type EditorialThemeTokens,
} from './boardThemes';

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const channels = [0, 2, 4].map((offset) => Number.parseInt(clean.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function wcagContrast(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

afterEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.boardTheme;
  delete document.documentElement.dataset.boardFrame;
  delete document.documentElement.dataset.boardMood;
});

describe('boardThemes (#92)', () => {
  it('defines all 9 handoff themes with swatches and forest/tray defaults', () => {
    expect(BOARD_THEME_IDS).toEqual([
      'sand',
      'forest',
      'nordic',
      'lavender',
      'walnut',
      'monochrome',
      'ochre',
      'berry',
      'obsidian',
    ]);
    expect(DEFAULT_BOARD_THEME).toBe('forest');
    expect(DEFAULT_BOARD_FRAME).toBe('tray');
    expect(BOARD_THEMES).toHaveLength(9);

    for (const id of BOARD_THEME_IDS) {
      const meta = BOARD_THEME_BY_ID[id];
      expect(meta.id).toBe(id);
      expect(meta.label.en.length).toBeGreaterThan(0);
      expect(meta.label.uk.length).toBeGreaterThan(0);
      expect(meta.swatches.light).toMatch(/^#[0-9a-f]{6}$/i);
      expect(meta.swatches.dark).toMatch(/^#[0-9a-f]{6}$/i);
      expect(meta.swatches.frame).toMatch(/^#[0-9a-f]{6}$/i);
      expect(meta.swatches.lip).toMatch(/^#[0-9a-f]{6}$/i);
      expect(meta.moodBg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(['light', 'dark']).toContain(meta.moodSurface);
      expect(meta.accent.solid).toMatch(/^#[0-9a-f]{6}$/i);
      expect(meta.accent.onSolid).toMatch(/^#[0-9a-f]{6}$/i);
      expect(meta.accent.text).toMatch(/^#[0-9a-f]{6}$/i);
    }

    const darkThemes = BOARD_THEMES.filter((item) => item.moodSurface === 'dark').map(
      (item) => item.id,
    );
    const lightThemes = BOARD_THEMES.filter((item) => item.moodSurface === 'light').map(
      (item) => item.id,
    );
    expect(darkThemes).toEqual(['sand', 'obsidian']);
    expect(lightThemes).toHaveLength(7);
    expect(BOARD_THEME_BY_ID.forest.moodBg).toBe('#d8e6d9');
    expect(BOARD_THEME_BY_ID.nordic.moodBg).toBe('#d3e3f3');
    expect(BOARD_THEME_BY_ID.sand.moodBg).toBe('#42776f');
    expect(BOARD_THEME_BY_ID.obsidian.moodBg).toBe('#121212');

    expect(BOARD_THEME_BY_ID.sand.defaultFrame).toBe('slab');
    expect(BOARD_THEME_BY_ID.forest.defaultFrame).toBe('tray');
  });

  it('validates theme IDs and frame modes and falls back safely on invalid localStorage values', () => {
    expect(isBoardThemeId('nordic')).toBe(true);
    expect(isBoardThemeId('unknown')).toBe(false);
    expect(isBoardThemeId(null)).toBe(false);

    expect(isBoardFrameMode('tray')).toBe(true);
    expect(isBoardFrameMode('slab')).toBe(true);
    expect(isBoardFrameMode('bezel')).toBe(false);

    expect(readBoardStylePreference()).toEqual({ theme: 'forest', frame: 'tray' });

    window.localStorage.setItem(BOARD_THEME_STORAGE_KEY, 'not-a-theme');
    window.localStorage.setItem(BOARD_FRAME_STORAGE_KEY, 'not-a-frame');
    expect(readBoardTheme()).toBe('forest');
    expect(readBoardFrame()).toBe('tray');
  });

  it('persists preferences, updates document dataset, and notifies subscribers until unsubscribed', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeBoardStylePreference(listener);

    const saved = saveBoardStylePreference({ theme: 'nordic', frame: 'slab' });
    expect(saved).toEqual({ theme: 'nordic', frame: 'slab' });
    expect(readBoardStylePreference()).toEqual({ theme: 'nordic', frame: 'slab' });
    expect(document.documentElement.dataset.boardTheme).toBe('nordic');
    expect(document.documentElement.dataset.boardFrame).toBe('slab');
    expect(document.documentElement.dataset.boardMood).toBe('light');
    expect(listener).toHaveBeenCalledWith({ theme: 'nordic', frame: 'slab' });

    const partial = saveBoardStylePreference({ theme: 'obsidian' });
    expect(partial).toEqual({ theme: 'obsidian', frame: 'slab' });
    expect(document.documentElement.dataset.boardMood).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(2);

    applyBoardStyleToDocument({ theme: 'sand', frame: 'slab' });
    expect(document.documentElement.dataset.boardTheme).toBe('sand');
    expect(document.documentElement.dataset.boardMood).toBe('dark');

    unsubscribe();
    saveBoardStylePreference({ theme: 'sand', frame: 'tray' });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('hydrates stored theme, frame, and moodSurface onto documentElement (#100)', () => {
    window.localStorage.setItem(BOARD_THEME_STORAGE_KEY, 'berry');
    window.localStorage.setItem(BOARD_FRAME_STORAGE_KEY, 'slab');

    const hydrated = hydrateBoardStylePreference();
    expect(hydrated).toEqual({ theme: 'berry', frame: 'slab' });
    expect(document.documentElement.dataset.boardTheme).toBe('berry');
    expect(document.documentElement.dataset.boardFrame).toBe('slab');
    expect(document.documentElement.dataset.boardMood).toBe('light');

    const listener = vi.fn();
    const unsubscribe = subscribeBoardStylePreference(listener);
    window.localStorage.setItem(BOARD_THEME_STORAGE_KEY, 'obsidian');
    window.dispatchEvent(new StorageEvent('storage', { key: BOARD_THEME_STORAGE_KEY }));
    expect(document.documentElement.dataset.boardTheme).toBe('obsidian');
    expect(document.documentElement.dataset.boardMood).toBe('dark');
    expect(listener).toHaveBeenCalledWith({ theme: 'obsidian', frame: 'slab' });
    unsubscribe();
  });

  it('maps all 12 chess color/type pairs to approved luxury satin WebP paths', () => {
    const generated: string[] = [];
    for (const color of ['w', 'b'] as const) {
      for (const type of ['k', 'q', 'r', 'b', 'n', 'p'] as const) {
        generated.push(getLuxuryPieceSpriteUrl(color, type));
      }
    }
    expect(generated).toEqual(LUXURY_PIECE_CODES.map((code) => `/pieces/luxury-satin/${code}.webp`));
  });

  it('defines all 10 editorial tokens across 9 themes with exact handoff v2 values and WCAG AA contrast (#136)', () => {
    expect(getEditorialThemeTokens('monochrome')).toEqual({
      bg: '#FFFFFF',
      ink: '#111111',
      surface: '#F7F7F7',
      muted: '#6E6E6E',
      border: '#E5E5E5',
      borderStrong: '#111111',
      accent: '#111111',
      accentInk: '#FFFFFF',
      boardLight: '#FFFFFF',
      boardDark: '#D6D6D6',
    });
    expect(getEditorialThemeTokens('forest')).toEqual({
      bg: '#F4F8F4',
      ink: '#172A1A',
      surface: '#E5EFE6',
      muted: '#526B56',
      border: '#C9DBC9',
      borderStrong: '#2E5E35',
      accent: '#2E5E35',
      accentInk: '#FFFFFF',
      boardLight: '#EEF3DF',
      boardDark: '#7C9B66',
    });
    expect(getEditorialThemeTokens('sand')).toEqual({
      bg: '#152A27',
      ink: '#F4F1EA',
      surface: '#1F3A36',
      muted: '#9EB3AE',
      border: '#2D4D48',
      borderStrong: '#E8C56E',
      accent: '#E8C56E',
      accentInk: '#152A27',
      boardLight: '#EFE2C6',
      boardDark: '#B88B58',
    });
    expect(getEditorialThemeTokens('berry')).toEqual({
      bg: '#FCF4F7',
      ink: '#2D1420',
      surface: '#F4E3E9',
      muted: '#7A5465',
      border: '#E5C6D2',
      borderStrong: '#8B294E',
      accent: '#8B294E',
      accentInk: '#FFFFFF',
      boardLight: '#F9E6EC',
      boardDark: '#C27A94',
    });

    const tokenKeys = Object.keys(EDITORIAL_TOKEN_CSS_VARS) as (keyof EditorialThemeTokens)[];
    expect(tokenKeys).toHaveLength(10);

    const requiredPairs: readonly [keyof EditorialThemeTokens, keyof EditorialThemeTokens][] = [
      ['ink', 'bg'],
      ['ink', 'surface'],
      ['muted', 'bg'],
      ['muted', 'surface'],
      ['accentInk', 'accent'],
      ['accent', 'bg'],
      ['accent', 'surface'],
    ];

    for (const id of BOARD_THEME_IDS) {
      const tokens = getEditorialThemeTokens(id);
      for (const key of tokenKeys) {
        expect(tokens[key], `${id}.${key}`).toMatch(/^#[0-9a-f]{6}$/i);
      }
      for (const [fg, bg] of requiredPairs) {
        expect(
          wcagContrast(tokens[fg], tokens[bg]),
          `${id} ${fg}/${bg} WCAG AA contrast`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('syncs all 9 editorial token blocks in index.css and preserves .cboard-stage radius carve-out (#136)', () => {
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    expect(css).toContain(':not(.cboard-stage):not(.cboard-stage *)');
    expect(css).toContain('border-radius: 0px !important;');

    const entries = Object.entries(EDITORIAL_TOKEN_CSS_VARS) as [
      keyof EditorialThemeTokens,
      string,
    ][];

    for (const id of BOARD_THEME_IDS) {
      const blockMatch = css.match(new RegExp(`\\[data-board-theme="${id}"\\]\\s*\\{([^}]*)\\}`));
      expect(blockMatch, `Missing CSS block for ${id}`).not.toBeNull();
      const body = blockMatch![1];
      const tokens = getEditorialThemeTokens(id);
      for (const [key, cssVar] of entries) {
        const varMatch = body.match(new RegExp(`${cssVar}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
        expect(varMatch, `Missing ${cssVar} in [data-board-theme="${id}"]`).not.toBeNull();
        expect(varMatch![1].toUpperCase(), `${id} ${cssVar}`).toBe(tokens[key].toUpperCase());
      }
    }
  });

  it('defines all 10 --clash-* tokens across all 9 themes with WCAG AA badge contrast (#176)', () => {
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');
    const requiredClashVars = [
      '--clash-wedge-mid',
      '--clash-wedge-light',
      '--clash-piece-white-fill',
      '--clash-piece-white-stroke',
      '--clash-piece-black-fill',
      '--clash-piece-black-highlight',
      '--clash-bang-core',
      '--clash-bang-outer',
      '--clash-badge-bg',
      '--clash-badge-border',
    ] as const;

    for (const id of BOARD_THEME_IDS) {
      const blockMatch = css.match(new RegExp(`\\[data-board-theme="${id}"\\]\\s*\\{([^}]*)\\}`));
      expect(blockMatch, `Missing CSS block for ${id}`).not.toBeNull();
      const body = blockMatch![1];
      const tokens = getEditorialThemeTokens(id);
      let badgeBg = '';
      for (const cssVar of requiredClashVars) {
        const varMatch = body.match(new RegExp(`${cssVar}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
        expect(varMatch, `Missing ${cssVar} in [data-board-theme="${id}"]`).not.toBeNull();
        if (cssVar === '--clash-badge-bg') {
          badgeBg = varMatch![1];
        }
      }
      expect(
        wcagContrast(tokens.accentInk, badgeBg),
        `${id} clash badge accentInk/${badgeBg} WCAG AA contrast`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('maps and validates all 54 transparent epic crest WebP assets and WCAG AAA ribbon tokens (#186, REQ-UX-018)', () => {
    expect(EPIC_TILE_PHASE_ORDERS).toEqual([1, 2, 3, 4, 5, 6]);
    expect(EPIC_TILE_WIDTH).toBe(472);
    expect(EPIC_TILE_HEIGHT).toBe(422);

    for (const theme of BOARD_THEME_IDS) {
      for (const phaseOrder of EPIC_TILE_PHASE_ORDERS) {
        const url = getEpicTileUrl(theme, phaseOrder);
        expect(url).toBe(`/epic-tiles/${theme}/phase_${phaseOrder}.webp`);
        const filePath = path.resolve(process.cwd(), 'public', url.slice(1));
        expect(fs.existsSync(filePath), `Missing epic crest asset: ${filePath}`).toBe(true);
        const bytes = fs.readFileSync(filePath);
        expect(bytes.length, `Empty epic crest asset: ${filePath}`).toBeGreaterThan(12);
        expect(bytes.subarray(0, 4).toString('ascii'), `RIFF header: ${filePath}`).toBe('RIFF');
        expect(bytes.subarray(8, 12).toString('ascii'), `WEBP header: ${filePath}`).toBe('WEBP');
      }
      expect(getEpicTileUrl(theme, 0)).toBe(`/epic-tiles/${theme}/phase_1.webp`);
      expect(getEpicTileUrl(theme, -2)).toBe(`/epic-tiles/${theme}/phase_1.webp`);
      expect(getEpicTileUrl(theme, 7)).toBe(`/epic-tiles/${theme}/phase_6.webp`);
      expect(getEpicTileUrl(theme, 99)).toBe(`/epic-tiles/${theme}/phase_6.webp`);
      expect(getEpicTileUrl(theme, Number.NaN)).toBe(`/epic-tiles/${theme}/phase_1.webp`);
    }

    const expectedRibbonTokens: Record<
      (typeof BOARD_THEME_IDS)[number],
      { bg: string; ink: string; fold: string }
    > = {
      sand: { bg: '#2B4B45', ink: '#F4F1EA', fold: '#9B7A2C' },
      forest: { bg: '#B7CEBC', ink: '#172A1A', fold: '#1D4223' },
      nordic: { bg: '#BDD4E7', ink: '#122334', fold: '#173B5B' },
      lavender: { bg: '#D0C3E8', ink: '#231436', fold: '#3C1B63' },
      walnut: { bg: '#D8C7B4', ink: '#2B1B12', fold: '#4B2B15' },
      monochrome: { bg: '#D6D6D6', ink: '#111111', fold: '#000000' },
      ochre: { bg: '#DFCE98', ink: '#2E2208', fold: '#543803' },
      berry: { bg: '#E0BECB', ink: '#2D1420', fold: '#5F1934' },
      obsidian: { bg: '#2E3238', ink: '#F1F3F5', fold: '#9BA3AE' },
    };

    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    const rootMatch = css.match(/:root\s*\{([^}]*)\}/);
    expect(rootMatch, 'Missing :root CSS block').not.toBeNull();
    const rootBody = rootMatch![1];
    expect(rootBody.match(/--epic-ribbon-elo-bg:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1].toUpperCase()).toBe(
      expectedRibbonTokens.forest.bg,
    );
    expect(rootBody.match(/--epic-ribbon-elo-ink:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1].toUpperCase()).toBe(
      expectedRibbonTokens.forest.ink,
    );
    expect(rootBody.match(/--epic-ribbon-fold:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1].toUpperCase()).toBe(
      expectedRibbonTokens.forest.fold,
    );

    for (const id of BOARD_THEME_IDS) {
      const blockMatch = css.match(new RegExp(`\\[data-board-theme="${id}"\\]\\s*\\{([^}]*)\\}`));
      expect(blockMatch, `Missing CSS block for ${id}`).not.toBeNull();
      const body = blockMatch![1];
      const expected = expectedRibbonTokens[id];
      const eloBg = body.match(/--epic-ribbon-elo-bg:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1] ?? '';
      const eloInk = body.match(/--epic-ribbon-elo-ink:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1] ?? '';
      const fold = body.match(/--epic-ribbon-fold:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1] ?? '';
      expect(eloBg.toUpperCase(), `${id} --epic-ribbon-elo-bg`).toBe(expected.bg);
      expect(eloInk.toUpperCase(), `${id} --epic-ribbon-elo-ink`).toBe(expected.ink);
      expect(fold.toUpperCase(), `${id} --epic-ribbon-fold`).toBe(expected.fold);
      expect(
        wcagContrast(eloInk, eloBg),
        `${id} epic ribbon eloInk/${eloBg} WCAG AAA contrast`,
      ).toBeGreaterThanOrEqual(7.0);
    }
  });

  it('defines subtle 9-theme --roadmap-topo-ink tokens within decorative contrast bounds (#193, REQ-UX-019)', () => {
    const expectedTopoInk: Record<(typeof BOARD_THEME_IDS)[number], string> = {
      sand: '#33504A',
      forest: '#BDD0BF',
      nordic: '#B7CCE0',
      lavender: '#CAC0E2',
      walnut: '#D3C5B4',
      monochrome: '#CFCFCF',
      ochre: '#D9CB9B',
      berry: '#DBBCC8',
      obsidian: '#363A41',
    };

    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    const rootMatch = css.match(/:root\s*\{([^}]*)\}/);
    expect(rootMatch, 'Missing :root CSS block').not.toBeNull();
    expect(
      rootMatch![1].match(/--roadmap-topo-ink:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1].toUpperCase(),
    ).toBe(expectedTopoInk.forest);

    for (const id of BOARD_THEME_IDS) {
      const blockMatch = css.match(new RegExp(`\\[data-board-theme="${id}"\\]\\s*\\{([^}]*)\\}`));
      expect(blockMatch, `Missing CSS block for ${id}`).not.toBeNull();
      const topoInk =
        blockMatch![1].match(/--roadmap-topo-ink:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1] ?? '';
      expect(topoInk.toUpperCase(), `${id} --roadmap-topo-ink`).toBe(expectedTopoInk[id]);
      const ratio = wcagContrast(topoInk, getEditorialThemeTokens(id).bg);
      expect(ratio, `${id} topo ink decorative contrast min`).toBeGreaterThanOrEqual(1.4);
      expect(ratio, `${id} topo ink decorative contrast max`).toBeLessThanOrEqual(2.0);
    }
  });
});

describe('preloadEpicTileSprites (#190, REQ-UX-018)', () => {
  const originalImage = globalThis.Image;

  afterEach(() => {
    resetEpicTilePreloadCache();
    globalThis.Image = originalImage;
    vi.restoreAllMocks();
  });

  it('preloads and decodes all 6 URLs for the active theme idempotently', () => {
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

    preloadEpicTileSprites('forest');
    expect(created).toHaveLength(6);
    expect(getPreloadedEpicTileCount()).toBe(6);
    expect(created.map((img) => img.src)).toEqual(
      EPIC_TILE_PHASE_ORDERS.map((order) => `/epic-tiles/forest/phase_${order}.webp`),
    );
    expect(created.every((img) => img.decoding === 'async')).toBe(true);
    expect(created.every((img) => img.decode.mock.calls.length === 1)).toBe(true);

    preloadEpicTileSprites('forest');
    expect(created).toHaveLength(6);
    expect(getPreloadedEpicTileCount()).toBe(6);
  });

  it('caps decoded cache to 3 themes using LRU eviction', () => {
    globalThis.Image = class MockImage {
      src = '';
      decoding = '';
      onerror: (() => void) | null = null;
      decode = vi.fn().mockResolvedValue(undefined);
    } as unknown as typeof Image;

    preloadEpicTileSprites('forest');
    preloadEpicTileSprites('sand');
    preloadEpicTileSprites('obsidian');
    expect(getPreloadedEpicTileCount()).toBe(18);

    // Touch forest so sand becomes least-recently used
    preloadEpicTileSprites('forest');
    preloadEpicTileSprites('nordic');
    expect(getPreloadedEpicTileCount()).toBe(18);

    // Re-loading forest should stay cached (0 new images created)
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

    preloadEpicTileSprites('forest');
    expect(createdCount).toBe(0);
    preloadEpicTileSprites('sand');
    expect(createdCount).toBe(6);
    expect(getPreloadedEpicTileCount()).toBe(18);
  });

  it('evicts failed decodes and allows retry', async () => {
    let failFirst = true;
    let createdCount = 0;
    globalThis.Image = class FlakyImage {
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

    preloadEpicTileSprites('berry');
    expect(createdCount).toBe(6);
    await Promise.resolve();
    await Promise.resolve();
    expect(getPreloadedEpicTileCount()).toBe(0);

    failFirst = false;
    preloadEpicTileSprites('berry');
    expect(createdCount).toBe(12);
    expect(getPreloadedEpicTileCount()).toBe(6);
  });
});
