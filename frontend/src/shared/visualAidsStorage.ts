import { DEFAULT_VISUAL_AIDS, type VisualAidsState } from './types';

export const VISUAL_AIDS_STORAGE_KEY = 'jodachess.visualAids';
export const VISUAL_AIDS_CHANGE_EVENT = 'jodachess:visual-aids-change';

const VISUAL_AIDS_KEYS: readonly (keyof VisualAidsState)[] = [
  'values',
  'halos',
  'arrows',
  'ad',
  'sound',
] as const;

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

function sanitizeVisualAids(raw: unknown): VisualAidsState {
  if (typeof raw !== 'object' || raw === null) {
    return { ...DEFAULT_VISUAL_AIDS };
  }
  const candidate = raw as Record<string, unknown>;
  const next: VisualAidsState = { ...DEFAULT_VISUAL_AIDS };
  for (const key of VISUAL_AIDS_KEYS) {
    if (typeof candidate[key] === 'boolean') {
      next[key] = candidate[key];
    }
  }
  return next;
}

export function readVisualAidsPreference(): VisualAidsState {
  const stored = safeReadStorage(VISUAL_AIDS_STORAGE_KEY);
  if (!stored) {
    return { ...DEFAULT_VISUAL_AIDS };
  }
  try {
    return sanitizeVisualAids(JSON.parse(stored));
  } catch {
    return { ...DEFAULT_VISUAL_AIDS };
  }
}

export function saveVisualAidsPreference(patch: Partial<VisualAidsState>): VisualAidsState {
  const current = readVisualAidsPreference();
  const next: VisualAidsState = {
    values: typeof patch.values === 'boolean' ? patch.values : current.values,
    halos: typeof patch.halos === 'boolean' ? patch.halos : current.halos,
    arrows: typeof patch.arrows === 'boolean' ? patch.arrows : current.arrows,
    ad: typeof patch.ad === 'boolean' ? patch.ad : current.ad,
    sound: typeof patch.sound === 'boolean' ? patch.sound : current.sound,
  };

  safeWriteStorage(VISUAL_AIDS_STORAGE_KEY, JSON.stringify(next));

  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent<VisualAidsState>(VISUAL_AIDS_CHANGE_EVENT, {
        detail: next,
      }),
    );
  }

  return next;
}

export function subscribeVisualAidsPreference(
  listener: (state: VisualAidsState) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleChangeEvent = (event: Event) => {
    const customEvent = event as CustomEvent<VisualAidsState | undefined>;
    if (customEvent.detail) {
      listener(sanitizeVisualAids(customEvent.detail));
      return;
    }
    listener(readVisualAidsPreference());
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === VISUAL_AIDS_STORAGE_KEY) {
      listener(readVisualAidsPreference());
    }
  };

  window.addEventListener(VISUAL_AIDS_CHANGE_EVENT, handleChangeEvent);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(VISUAL_AIDS_CHANGE_EVENT, handleChangeEvent);
    window.removeEventListener('storage', handleStorage);
  };
}
