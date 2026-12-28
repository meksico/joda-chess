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

export interface EditorialThemeTokens {
  bg: string;
  ink: string;
  surface: string;
  muted: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentInk: string;
  boardLight: string;
  boardDark: string;
}

export const EDITORIAL_TOKEN_CSS_VARS = {
  bg: '--bg',
  ink: '--ink',
  surface: '--surface',
  muted: '--muted',
  border: '--border',
  borderStrong: '--border-strong',
  accent: '--accent',
  accentInk: '--accent-ink',
  boardLight: '--board-light',
  boardDark: '--board-dark',
} as const;

export interface BoardThemeMeta {
  id: BoardThemeId;
  label: LocalizedText;
  defaultFrame: BoardFrameMode;
  swatches: BoardThemeSwatches;
  moodBg: string;
  moodSurface: BoardMoodSurface;
  accent: BoardThemeAccent;
  editorial: EditorialThemeTokens;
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
    editorial: {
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
    },
  },
  {
    id: 'forest',
    label: { en: 'Botanical Forest', uk: 'Ботанічний ліс' },
    defaultFrame: 'tray',
    swatches: { light: '#f3f1d8', dark: '#7a985c', frame: '#322d2a', lip: '#1c1b19' },
    moodBg: '#d8e6d9',
    moodSurface: 'light',
    accent: { solid: '#2f6b3f', onSolid: '#ffffff', text: '#1f5130' },
    editorial: {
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
    },
  },
  {
    id: 'nordic',
    label: { en: 'Nordic Slate', uk: 'Скандинавський сланець' },
    defaultFrame: 'tray',
    swatches: { light: '#e7e6cf', dark: '#527a9e', frame: '#2c445c', lip: '#1c2d3e' },
    moodBg: '#d3e3f3',
    moodSurface: 'light',
    accent: { solid: '#255885', onSolid: '#ffffff', text: '#1b4469' },
    editorial: {
      bg: '#F3F7FB',
      ink: '#122334',
      surface: '#E4EEF7',
      muted: '#4A647D',
      border: '#C4D7E8',
      borderStrong: '#255885',
      accent: '#255885',
      accentInk: '#FFFFFF',
      boardLight: '#E7E6CF',
      boardDark: '#527A9E',
    },
  },
  {
    id: 'lavender',
    label: { en: 'Royal Lavender', uk: 'Королівська лаванда' },
    defaultFrame: 'tray',
    swatches: { light: '#e2e1f3', dark: '#947cb5', frame: '#4b1d78', lip: '#280944' },
    moodBg: '#e5e3f1',
    moodSurface: 'light',
    accent: { solid: '#603294', onSolid: '#ffffff', text: '#4c2378' },
    editorial: {
      bg: '#F7F5FC',
      ink: '#231436',
      surface: '#ECE7F7',
      muted: '#614E7A',
      border: '#D4C9EB',
      borderStrong: '#5B2E91',
      accent: '#5B2E91',
      accentInk: '#FFFFFF',
      boardLight: '#E2E1F3',
      boardDark: '#947CB5',
    },
  },
  {
    id: 'walnut',
    label: { en: 'Warm Walnut', uk: 'Теплий горіх' },
    defaultFrame: 'tray',
    swatches: { light: '#f1d9b4', dark: '#b68a64', frame: '#5c4134', lip: '#33211b' },
    moodBg: '#e4e1da',
    moodSurface: 'light',
    accent: { solid: '#7a4b29', onSolid: '#ffffff', text: '#5d361b' },
    editorial: {
      bg: '#FAF6F0',
      ink: '#2B1B12',
      surface: '#EFE7DC',
      muted: '#6E5645',
      border: '#DCD0C0',
      borderStrong: '#6E4122',
      accent: '#6E4122',
      accentInk: '#FFFFFF',
      boardLight: '#F1D9B4',
      boardDark: '#B68A64',
    },
  },
  {
    id: 'monochrome',
    label: { en: 'Monochrome', uk: 'Монохром' },
    defaultFrame: 'tray',
    swatches: { light: '#ececec', dark: '#9c9c9c', frame: '#626262', lip: '#3c3c3c' },
    moodBg: '#f0f0f0',
    moodSurface: 'light',
    accent: { solid: '#27272a', onSolid: '#ffffff', text: '#1f2937' },
    editorial: {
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
    },
  },
  {
    id: 'ochre',
    label: { en: 'Honey Ochre', uk: 'Медова охра' },
    defaultFrame: 'tray',
    swatches: { light: '#f9edba', dark: '#ca9d38', frame: '#7a5c12', lip: '#473100' },
    moodBg: '#f6edd0',
    moodSurface: 'light',
    accent: { solid: '#8a5e08', onSolid: '#ffffff', text: '#6e4a05' },
    editorial: {
      bg: '#FCF9EE',
      ink: '#2E2208',
      surface: '#F4ECD2',
      muted: '#6E5B2B',
      border: '#E3D4A6',
      borderStrong: '#7D5406',
      accent: '#7D5406',
      accentInk: '#FFFFFF',
      boardLight: '#F9EDBA',
      boardDark: '#CA9D38',
    },
  },
  {
    id: 'berry',
    label: { en: 'Rose Berry', uk: 'Рожева ягода' },
    defaultFrame: 'tray',
    swatches: { light: '#fae3ec', dark: '#d57f9c', frame: '#742d4d', lip: '#4a1a30' },
    moodBg: '#f3d9e4',
    moodSurface: 'light',
    accent: { solid: '#962f5a', onSolid: '#ffffff', text: '#7a2147' },
    editorial: {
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
    },
  },
  {
    id: 'obsidian',
    label: { en: 'Obsidian Slate', uk: 'Обсидіановий сланець' },
    defaultFrame: 'tray',
    swatches: { light: '#b4b7bc', dark: '#6a6d73', frame: '#232426', lip: '#101112' },
    moodBg: '#121212',
    moodSurface: 'dark',
    accent: { solid: '#cbd5e1', onSolid: '#0f172a', text: '#e2e8f0' },
    editorial: {
      bg: '#111214',
      ink: '#F1F3F5',
      surface: '#1C1E21',
      muted: '#9BA1A6',
      border: '#2E3136',
      borderStrong: '#DCE1E7',
      accent: '#DCE1E7',
      accentInk: '#111214',
      boardLight: '#B4B7BC',
      boardDark: '#6A6D73',
    },
  },
] as const;

export function getEditorialThemeTokens(themeId: BoardThemeId): EditorialThemeTokens {
  return BOARD_THEME_BY_ID[themeId].editorial;
}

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

export const EPIC_TILE_PHASE_ORDERS = [1, 2, 3, 4, 5, 6] as const;
export type EpicTilePhaseOrder = (typeof EPIC_TILE_PHASE_ORDERS)[number];

export const EPIC_TILE_WIDTH = 472;
export const EPIC_TILE_HEIGHT = 422;

export function getEpicTileUrl(theme: BoardThemeId, phaseOrder: number): string {
  const clamped = Number.isFinite(phaseOrder)
    ? Math.min(6, Math.max(1, Math.round(phaseOrder)))
    : 1;
  return `/epic-tiles/${theme}/phase_${clamped}.webp`;
}

const MAX_CACHED_EPIC_TILE_THEMES = 3;
const preloadedEpicTileThemes = new Set<BoardThemeId>();
const decodedEpicTileImages = new Map<string, HTMLImageElement>();

export function preloadEpicTileSprites(theme: BoardThemeId): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return;
  }
  if (preloadedEpicTileThemes.has(theme)) {
    preloadedEpicTileThemes.delete(theme);
    preloadedEpicTileThemes.add(theme);
    return;
  }
  while (preloadedEpicTileThemes.size >= MAX_CACHED_EPIC_TILE_THEMES) {
    const oldest = preloadedEpicTileThemes.values().next().value;
    if (!oldest) {
      break;
    }
    preloadedEpicTileThemes.delete(oldest);
    for (const phaseOrder of EPIC_TILE_PHASE_ORDERS) {
      decodedEpicTileImages.delete(getEpicTileUrl(oldest, phaseOrder));
    }
  }
  preloadedEpicTileThemes.add(theme);
  for (const phaseOrder of EPIC_TILE_PHASE_ORDERS) {
    const url = getEpicTileUrl(theme, phaseOrder);
    if (decodedEpicTileImages.has(url)) {
      continue;
    }
    const img = new Image();
    img.decoding = 'async';
    const evictOnFailure = (): void => {
      if (decodedEpicTileImages.get(url) === img) {
        decodedEpicTileImages.delete(url);
        preloadedEpicTileThemes.delete(theme);
      }
    };
    img.onerror = evictOnFailure;
    img.src = url;
    decodedEpicTileImages.set(url, img);
    if (typeof img.decode === 'function') {
      void img.decode().catch(evictOnFailure);
    }
  }
}

export function getPreloadedEpicTileCount(): number {
  return decodedEpicTileImages.size;
}

export function resetEpicTilePreloadCache(): void {
  preloadedEpicTileThemes.clear();
  decodedEpicTileImages.clear();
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
