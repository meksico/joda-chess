import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_VISUAL_AIDS } from './types';
import {
  readVisualAidsPreference,
  saveVisualAidsPreference,
  subscribeVisualAidsPreference,
  VISUAL_AIDS_STORAGE_KEY,
} from './visualAidsStorage';

describe('visualAidsStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns default visual aids when storage is empty', () => {
    expect(readVisualAidsPreference()).toEqual(DEFAULT_VISUAL_AIDS);
  });

  it('persists partial updates and hydrates cleanly across reads', () => {
    const updated = saveVisualAidsPreference({ sound: false, halos: false });
    expect(updated).toEqual({
      ...DEFAULT_VISUAL_AIDS,
      sound: false,
      halos: false,
    });
    expect(readVisualAidsPreference()).toEqual(updated);

    const next = saveVisualAidsPreference({ arrows: false });
    expect(next).toEqual({
      ...DEFAULT_VISUAL_AIDS,
      sound: false,
      halos: false,
      arrows: false,
    });
    expect(readVisualAidsPreference()).toEqual(next);
  });

  it('falls back safely on corrupt JSON or invalid field types', () => {
    window.localStorage.setItem(VISUAL_AIDS_STORAGE_KEY, '{broken json');
    expect(readVisualAidsPreference()).toEqual(DEFAULT_VISUAL_AIDS);

    window.localStorage.setItem(
      VISUAL_AIDS_STORAGE_KEY,
      JSON.stringify({ values: 'yes', halos: false, arrows: 123, ad: false, sound: null }),
    );
    expect(readVisualAidsPreference()).toEqual({
      values: DEFAULT_VISUAL_AIDS.values,
      halos: false,
      arrows: DEFAULT_VISUAL_AIDS.arrows,
      ad: false,
      sound: DEFAULT_VISUAL_AIDS.sound,
    });
  });

  it('notifies subscribers on local save and cross-tab storage events', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeVisualAidsPreference(listener);

    saveVisualAidsPreference({ ad: false });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith({
      ...DEFAULT_VISUAL_AIDS,
      ad: false,
    });

    window.localStorage.setItem(
      VISUAL_AIDS_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_VISUAL_AIDS, sound: false }),
    );
    window.dispatchEvent(
      new StorageEvent('storage', { key: VISUAL_AIDS_STORAGE_KEY }),
    );
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith({
      ...DEFAULT_VISUAL_AIDS,
      sound: false,
    });

    unsubscribe();
    saveVisualAidsPreference({ values: false });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
