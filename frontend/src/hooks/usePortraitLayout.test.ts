import { describe, expect, it } from 'vitest';
import { isPortraitLayoutViewport } from './usePortraitLayout';

describe('isPortraitLayoutViewport', () => {
  it('returns true for portrait phones and portrait tablets (<= 1024px)', () => {
    expect(isPortraitLayoutViewport(320, 568)).toBe(true);
    expect(isPortraitLayoutViewport(375, 667)).toBe(true);
    expect(isPortraitLayoutViewport(390, 844)).toBe(true);
    expect(isPortraitLayoutViewport(768, 1024)).toBe(true);
    expect(isPortraitLayoutViewport(1024, 1366)).toBe(true);
  });

  it('returns false for landscape phones, landscape tablets, and desktop', () => {
    expect(isPortraitLayoutViewport(568, 320)).toBe(false);
    expect(isPortraitLayoutViewport(667, 375)).toBe(false);
    expect(isPortraitLayoutViewport(844, 390)).toBe(false);
    expect(isPortraitLayoutViewport(1024, 768)).toBe(false);
    expect(isPortraitLayoutViewport(1280, 800)).toBe(false);
    expect(isPortraitLayoutViewport(1100, 1400)).toBe(false);
  });
});
