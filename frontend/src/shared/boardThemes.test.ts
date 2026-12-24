import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_FRAME_STORAGE_KEY,
  BOARD_THEMES,
  BOARD_THEME_BY_ID,
  BOARD_THEME_IDS,
  BOARD_THEME_STORAGE_KEY,
  DEFAULT_BOARD_FRAME,
  DEFAULT_BOARD_THEME,
  LUXURY_PIECE_CODES,
  applyBoardStyleToDocument,
  getLuxuryPieceSpriteUrl,
  hydrateBoardStylePreference,
  isBoardFrameMode,
  isBoardThemeId,
  readBoardFrame,
  readBoardStylePreference,
  readBoardTheme,
  saveBoardStylePreference,
  subscribeBoardStylePreference,
} from './boardThemes';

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
});
