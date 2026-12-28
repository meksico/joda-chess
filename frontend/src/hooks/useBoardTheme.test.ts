import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_THEME_STORAGE_KEY,
  saveBoardStylePreference,
} from '../shared/boardThemes';
import { useBoardTheme } from './useBoardTheme';

afterEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.boardTheme;
  delete document.documentElement.dataset.boardFrame;
  delete document.documentElement.dataset.boardMood;
  vi.restoreAllMocks();
});

describe('useBoardTheme (#186, REQ-UX-018)', () => {
  it('prefers documentElement.dataset.boardTheme over localStorage and falls back safely', () => {
    window.localStorage.setItem(BOARD_THEME_STORAGE_KEY, 'walnut');
    document.documentElement.dataset.boardTheme = 'berry';

    const { result, unmount } = renderHook(() => useBoardTheme());
    expect(result.current).toBe('berry');
    unmount();

    delete document.documentElement.dataset.boardTheme;
    const fromStorage = renderHook(() => useBoardTheme());
    expect(fromStorage.result.current).toBe('walnut');
    fromStorage.unmount();

    window.localStorage.clear();
    document.documentElement.dataset.boardTheme = 'not-a-real-theme';
    const fallback = renderHook(() => useBoardTheme());
    expect(fallback.result.current).toBe('forest');
    fallback.unmount();
  });

  it('reacts to saveBoardStylePreference, direct dataset mutations, and StorageEvent', async () => {
    const { result } = renderHook(() => useBoardTheme());
    expect(result.current).toBe('forest');

    act(() => {
      saveBoardStylePreference({ theme: 'nordic' });
    });
    expect(result.current).toBe('nordic');

    act(() => {
      document.documentElement.dataset.boardTheme = 'obsidian';
    });
    await waitFor(() => {
      expect(result.current).toBe('obsidian');
    });

    act(() => {
      window.localStorage.setItem(BOARD_THEME_STORAGE_KEY, 'lavender');
      window.dispatchEvent(new StorageEvent('storage', { key: BOARD_THEME_STORAGE_KEY }));
    });
    expect(result.current).toBe('lavender');
  });

  it('disconnects MutationObserver and unsubscribes cleanly on unmount', () => {
    const disconnectSpy = vi.spyOn(MutationObserver.prototype, 'disconnect');
    const { unmount, result } = renderHook(() => useBoardTheme());
    expect(result.current).toBe('forest');

    unmount();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);

    act(() => {
      saveBoardStylePreference({ theme: 'sand' });
      document.documentElement.dataset.boardTheme = 'ochre';
    });
    expect(result.current).toBe('forest');
  });
});
