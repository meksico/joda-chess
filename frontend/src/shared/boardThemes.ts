import type { LocalizedText } from './types';

export const BOARD_THEME_IDS = [
  'sand',
  'forest',
  'nordic',
  'lavender',
  'walnut',
  'monochrome',
  'ochre',
  'berry',
  'obsidian',
] as const;

export type BoardThemeId = (typeof BOARD_THEME_IDS)[number];

export const BOARD_FRAME_MODES = ['tray', 'slab'] as const;
export type BoardFrameMode = (typeof BOARD_FRAME_MODES)[number];
export type BoardMoodSurface = 'light' | 'dark';

export const DEFAULT_BOARD_THEME: BoardThemeId = 'forest';
export const DEFAULT_BOARD_FRAME: BoardFrameMode = 'tray';

export const BOARD_THEME_STORAGE_KEY = 'jodachess.boardTheme';
export const BOARD_FRAME_STORAGE_KEY = 'jodachess.boardFrame';
export const BOARD_STYLE_CHANGE_EVENT = 'jodachess:board-style-change';

export interface BoardThemeSwatches {
  light: string;
  dark: string;
  frame: string;
  lip: string;
}

export interface BoardThemeAccent {
  solid: string;
  onSolid: string;
  text: string;
}

export interface BoardThemeMeta {
  id: BoardThemeId;
  label: LocalizedText;
  defaultFrame: BoardFrameMode;
  swatches: BoardThemeSwatches;
  moodBg: string;
  moodSurface: BoardMoodSurface;
  accent: BoardThemeAccent;
}

export interface BoardStylePreference {
  theme: BoardThemeId;
  frame: BoardFrameMode;
}

export const BOARD_THEMES: readonly BoardThemeMeta[] = [
  {
    id: 'sand',
    label: { en: 'Classic Sand', uk: 'Класичний пісок' },
    defaultFrame: 'slab',
    swatches: { light: '#f7e6b6', dark: '#d0b67e', frame: '#5b4f39', lip: '#9c895e' },
    moodBg: '#42776f',
    moodSurface: 'dark',
    accent: { solid: '#e3c26b', onSolid: '#18140b', text: '#f7e6b6' },
  },
  {
    id: 'forest',
    label: { en: 'Botanical Forest', uk: 'Ботанічний ліс' },
    defaultFrame: 'tray',
    swatches: { light: '#f3f1d8', dark: '#7a985c', frame: '#322d2a', lip: '#1c1b19' },
    moodBg: '#d8e6d9',
    moodSurface: 'light',
    accent: { solid: '#2f6b3f', onSolid: '#ffffff', text: '#1f5130' },
  },
  {
    id: 'nordic',
    label: { en: 'Nordic Slate', uk: 'Скандинавський сланець' },
    defaultFrame: 'tray',
    swatches: { light: '#e7e6cf', dark: '#527a9e', frame: '#2c445c', lip: '#1c2d3e' },
    moodBg: '#d3e3f3',
    moodSurface: 'light',
    accent: { solid: '#255885', onSolid: '#ffffff', text: '#1b4469' },
  },
  {
    id: 'lavender',
    label: { en: 'Royal Lavender', uk: 'Королівська лаванда' },
    defaultFrame: 'tray',
    swatches: { light: '#e2e1f3', dark: '#947cb5', frame: '#4b1d78', lip: '#280944' },
    moodBg: '#e5e3f1',
    moodSurface: 'light',
    accent: { solid: '#603294', onSolid: '#ffffff', text: '#4c2378' },
  },
  {
    id: 'walnut',
    label: { en: 'Warm Walnut', uk: 'Теплий горіх' },
    defaultFrame: 'tray',
    swatches: { light: '#f1d9b4', dark: '#b68a64', frame: '#5c4134', lip: '#33211b' },
    moodBg: '#e4e1da',
    moodSurface: 'light',
    accent: { solid: '#7a4b29', onSolid: '#ffffff', text: '#5d361b' },
  },
  {
    id: 'monochrome',
    label: { en: 'Monochrome', uk: 'Монохром' },
    defaultFrame: 'tray',
    swatches: { light: '#ececec', dark: '#9c9c9c', frame: '#626262', lip: '#3c3c3c' },
    moodBg: '#f0f0f0',
    moodSurface: 'light',
    accent: { solid: '#27272a', onSolid: '#ffffff', text: '#1f2937' },
  },
  {
    id: 'ochre',
    label: { en: 'Honey Ochre', uk: 'Медова охра' },
    defaultFrame: 'tray',
    swatches: { light: '#f9edba', dark: '#ca9d38', frame: '#7a5c12', lip: '#473100' },
    moodBg: '#f6edd0',
    moodSurface: 'light',
    accent: { solid: '#8a5e08', onSolid: '#ffffff', text: '#6e4a05' },
  },
  {
    id: 'berry',
    label: { en: 'Rose Berry', uk: 'Рожева ягода' },
    defaultFrame: 'tray',
    swatches: { light: '#fae3ec', dark: '#d57f9c', frame: '#742d4d', lip: '#4a1a30' },
    moodBg: '#f3d9e4',
    moodSurface: 'light',
    accent: { solid: '#962f5a', onSolid: '#ffffff', text: '#7a2147' },
  },
  {
    id: 'obsidian',
    label: { en: 'Obsidian Slate', uk: 'Обсидіановий сланець' },
    defaultFrame: 'tray',
    swatches: { light: '#b4b7bc', dark: '#6a6d73', frame: '#232426', lip: '#101112' },
    moodBg: '#121212',
    moodSurface: 'dark',
    accent: { solid: '#cbd5e1', onSolid: '#0f172a', text: '#e2e8f0' },
  },
] as const;

export const BOARD_THEME_BY_ID: Record<BoardThemeId, BoardThemeMeta> = {
  sand: BOARD_THEMES[0],
  forest: BOARD_THEMES[1],
  nordic: BOARD_THEMES[2],
  lavender: BOARD_THEMES[3],
  walnut: BOARD_THEMES[4],
  monochrome: BOARD_THEMES[5],
  ochre: BOARD_THEMES[6],
  berry: BOARD_THEMES[7],
  obsidian: BOARD_THEMES[8],
};

export const LUXURY_PIECE_CODES = [
  'wK',
  'wQ',
  'wR',
  'wB',
  'wN',
  'wP',
  'bK',
  'bQ',
  'bR',
  'bB',
  'bN',
  'bP',
] as const;

export type LuxuryPieceCode = (typeof LUXURY_PIECE_CODES)[number];

const BOARD_THEME_ID_SET: ReadonlySet<string> = new Set(BOARD_THEME_IDS);
const BOARD_FRAME_MODE_SET: ReadonlySet<string> = new Set(BOARD_FRAME_MODES);

let luxurySpritesPreloaded = false;

export function isBoardThemeId(value: unknown): value is BoardThemeId {
  return typeof value === 'string' && BOARD_THEME_ID_SET.has(value);
}

export function isBoardFrameMode(value: unknown): value is BoardFrameMode {
  return typeof value === 'string' && BOARD_FRAME_MODE_SET.has(value);
}

function safeReadStorage(key: string): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or restricted-context failures.
  }
}

export function readBoardTheme(): BoardThemeId {
  const stored = safeReadStorage(BOARD_THEME_STORAGE_KEY);
  return isBoardThemeId(stored) ? stored : DEFAULT_BOARD_THEME;
}

export function readBoardFrame(): BoardFrameMode {
  const stored = safeReadStorage(BOARD_FRAME_STORAGE_KEY);
  return isBoardFrameMode(stored) ? stored : DEFAULT_BOARD_FRAME;
}

export function readBoardStylePreference(): BoardStylePreference {
  return {
    theme: readBoardTheme(),
    frame: readBoardFrame(),
  };
}

export function applyBoardStyleToDocument(pref: BoardStylePreference): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.dataset.boardTheme = pref.theme;
  document.documentElement.dataset.boardFrame = pref.frame;
  document.documentElement.dataset.boardMood = BOARD_THEME_BY_ID[pref.theme].moodSurface;
}

export function hydrateBoardStylePreference(): BoardStylePreference {
  const pref = readBoardStylePreference();
  applyBoardStyleToDocument(pref);
  return pref;
}

export function saveBoardStylePreference(
  patch: Partial<BoardStylePreference>,
): BoardStylePreference {
  const current = readBoardStylePreference();
  const next: BoardStylePreference = {
    theme: isBoardThemeId(patch.theme) ? patch.theme : current.theme,
    frame: isBoardFrameMode(patch.frame) ? patch.frame : current.frame,
  };

  safeWriteStorage(BOARD_THEME_STORAGE_KEY, next.theme);
  safeWriteStorage(BOARD_FRAME_STORAGE_KEY, next.frame);
  applyBoardStyleToDocument(next);

  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent<BoardStylePreference>(BOARD_STYLE_CHANGE_EVENT, {
        detail: next,
      }),
    );
  }

  return next;
}

export function subscribeBoardStylePreference(
  listener: (pref: BoardStylePreference) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleStyleEvent = (event: Event) => {
    const customEvent = event as CustomEvent<BoardStylePreference | undefined>;
    const detail = customEvent.detail;
    if (detail && isBoardThemeId(detail.theme) && isBoardFrameMode(detail.frame)) {
      listener(detail);
      return;
    }
    listener(readBoardStylePreference());
  };

  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === BOARD_THEME_STORAGE_KEY ||
      event.key === BOARD_FRAME_STORAGE_KEY
    ) {
      listener(hydrateBoardStylePreference());
    }
  };

  window.addEventListener(BOARD_STYLE_CHANGE_EVENT, handleStyleEvent);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(BOARD_STYLE_CHANGE_EVENT, handleStyleEvent);
    window.removeEventListener('storage', handleStorage);
  };
}

export function getLuxuryPieceSpriteUrl(
  color: 'w' | 'b',
  type: 'k' | 'q' | 'r' | 'b' | 'n' | 'p',
): string {
  return `/pieces/luxury-satin/${color}${type.toUpperCase()}.webp`;
}

export function preloadLuxuryPieceSprites(): void {
  if (luxurySpritesPreloaded || typeof window === 'undefined' || typeof Image === 'undefined') {
    return;
  }
  luxurySpritesPreloaded = true;
  for (const code of LUXURY_PIECE_CODES) {
    const img = new Image();
    img.decoding = 'async';
    img.src = `/pieces/luxury-satin/${code}.webp`;
  }
}
