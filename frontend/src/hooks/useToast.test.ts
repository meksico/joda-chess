import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from './useToast';

describe('useToast (REQ-UX-021)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ignores default, info, success, and warning toasts', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.showToast('Default info');
      result.current.showToast('Info message', 'info');
      result.current.showToast('Saved!', 'success');
      result.current.showToast('Warning message', 'warning');
    });

    expect(result.current.toast).toBeNull();
  });

  it('displays error toasts, ignores subsequent non-error calls, and auto-dismisses after 4500ms', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.showToast('Save failed', 'error');
    });
    expect(result.current.toast).toMatchObject({
      message: 'Save failed',
      tone: 'error',
    });

    act(() => {
      vi.advanceTimersByTime(2000);
      result.current.showToast('Switched language', 'info');
      result.current.showToast('Badge unlocked', 'success');
      result.current.showToast('Blunder alert', 'warning');
    });

    // Active error toast must NOT be replaced or cleared by non-error calls.
    expect(result.current.toast).toMatchObject({
      message: 'Save failed',
      tone: 'error',
    });

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(result.current.toast).toBeNull();
  });

  it('dismisses error toasts manually and resets timer when a new error arrives', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.showToast('First error', 'error');
      vi.advanceTimersByTime(3000);
      result.current.showToast('Second error', 'error');
    });
    expect(result.current.toast?.message).toBe('Second error');

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.toast?.message).toBe('Second error');

    act(() => {
      result.current.dismissToast();
    });
    expect(result.current.toast).toBeNull();
  });
});
