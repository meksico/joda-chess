import { describe, expect, it } from 'vitest';
import {
  clampCardIndex,
  computeDrumTranslatePx,
  computeScrollProgress,
  DEFAULT_ARENA_FEED_MAX_ITEMS,
  prependFeedEvent,
  scrubDeltaToProgress,
  upsertFeedEventInPlace,
  type ArenaFeedEvent,
} from './arenaMessageFeed';

function makeEvent(id: string, seq: number, text = id): ArenaFeedEvent<{ text: string }> {
  return {
    id,
    kind: 'note',
    tone: 'default',
    seq,
    payload: { text },
  };
}

describe('arenaMessageFeed (#224)', () => {
  it('prepends newest events at index 0, deduplicates by id, and enforces max history', () => {
    const initial = [makeEvent('prompt', 1), makeEvent('old', 0)];
    const withHint = prependFeedEvent(initial, makeEvent('hint-1', 2));
    expect(withHint.map((e) => e.id)).toEqual(['hint-1', 'prompt', 'old']);
    // Does not mutate source array
    expect(initial.map((e) => e.id)).toEqual(['prompt', 'old']);

    const movedToTop = prependFeedEvent(withHint, makeEvent('prompt', 3, 'updated'));
    expect(movedToTop.map((e) => e.id)).toEqual(['prompt', 'hint-1', 'old']);
    expect(movedToTop[0].payload.text).toBe('updated');

    let capped: ArenaFeedEvent<{ text: string }>[] = [];
    for (let i = 1; i <= DEFAULT_ARENA_FEED_MAX_ITEMS + 4; i += 1) {
      capped = prependFeedEvent(capped, makeEvent(`ev-${i}`, i));
    }
    expect(capped).toHaveLength(DEFAULT_ARENA_FEED_MAX_ITEMS);
    expect(capped[0].id).toBe(`ev-${DEFAULT_ARENA_FEED_MAX_ITEMS + 4}`);
    expect(capped[capped.length - 1].id).toBe('ev-5');
    expect(prependFeedEvent(capped, makeEvent('none', 99), 0)).toEqual([]);
  });

  it('upserts existing events in place without reordering and prepends missing ids', () => {
    const initial = [makeEvent('result', 3, 'saving'), makeEvent('hint-1', 2), makeEvent('prompt', 1)];
    const updated = upsertFeedEventInPlace(initial, makeEvent('hint-1', 2, 'edited-hint'));
    expect(updated.map((e) => e.id)).toEqual(['result', 'hint-1', 'prompt']);
    expect(updated[1].payload.text).toBe('edited-hint');
    expect(initial[1].payload.text).toBe('hint-1');

    const prepended = upsertFeedEventInPlace(initial, makeEvent('blunder-1', 4));
    expect(prepended.map((e) => e.id)).toEqual(['blunder-1', 'result', 'hint-1', 'prompt']);
  });

  it('clamps card indices and computes smooth scroll progress across card offsets', () => {
    expect(clampCardIndex(2.4, 5)).toBe(2);
    expect(clampCardIndex(2.6, 5)).toBe(3);
    expect(clampCardIndex(-4, 5)).toBe(0);
    expect(clampCardIndex(99, 5)).toBe(4);
    expect(clampCardIndex(1, 1)).toBe(0);
    expect(clampCardIndex(Number.NaN, 5)).toBe(0);

    expect(computeScrollProgress(0, [])).toBe(0);
    expect(computeScrollProgress(50, [0])).toBe(0);

    const offsets = [0, 80, 180, 260];
    expect(computeScrollProgress(-10, offsets)).toBe(0);
    expect(computeScrollProgress(0, offsets)).toBe(0);
    expect(computeScrollProgress(40, offsets)).toBeCloseTo(0.5);
    expect(computeScrollProgress(80, offsets)).toBe(1);
    expect(computeScrollProgress(130, offsets)).toBeCloseTo(1.5);
    expect(computeScrollProgress(260, offsets)).toBe(3);
    expect(computeScrollProgress(400, offsets)).toBe(3);
    expect(computeScrollProgress(Number.NaN, offsets)).toBe(0);

    // Zero-span adjacent offset stays on start index cleanly
    expect(computeScrollProgress(100, [0, 100, 100, 200])).toBe(1);
  });

  it('centers the active vernier drum tick on the fixed needle hairline at 1/5, 3/5, 5/5, and 1/1', () => {
    const drumH = 56;
    const tickH = 8;
    const center = drumH / 2;

    // For index i, active tick center = translate + (i + 0.5) * tickH === center
    const tFirst = computeDrumTranslatePx(0, 5, tickH, drumH);
    expect(tFirst + 0.5 * tickH).toBe(center);
    expect(tFirst).toBe(24); // ticks extend downward from center at 1/5

    const tMid = computeDrumTranslatePx(2, 5, tickH, drumH);
    expect(tMid + 2.5 * tickH).toBe(center);
    expect(tMid).toBe(8);

    const tLast = computeDrumTranslatePx(4, 5, tickH, drumH);
    expect(tLast + 4.5 * tickH).toBe(center);
    expect(tLast).toBe(-8); // ticks extend upward from center at 5/5

    const tSingle = computeDrumTranslatePx(0, 1, tickH, drumH);
    expect(tSingle + 0.5 * tickH).toBe(center);

    // Clamps out-of-range progress and handles empty list
    expect(computeDrumTranslatePx(9, 5, tickH, drumH)).toBe(tLast);
    expect(computeDrumTranslatePx(-3, 5, tickH, drumH)).toBe(tFirst);
    expect(computeDrumTranslatePx(0, 0, tickH, drumH)).toBe(0);
  });

  it('clamps pointer scrub deltas accurately across valid and edge inputs', () => {
    expect(scrubDeltaToProgress(0, 40, 20, 5)).toBeCloseTo(2);
    expect(scrubDeltaToProgress(2, -30, 20, 5)).toBeCloseTo(0.5);
    expect(scrubDeltaToProgress(3, 100, 20, 5)).toBe(4);
    expect(scrubDeltaToProgress(1, -100, 20, 5)).toBe(0);
    expect(scrubDeltaToProgress(0, 40, 20, 1)).toBe(0);
    expect(scrubDeltaToProgress(0, 40, 0, 5)).toBe(0);
    expect(scrubDeltaToProgress(Number.NaN, 40, 20, 5)).toBe(0);
  });
});
