export type ArenaMessageTone = 'default' | 'info' | 'success' | 'warning' | 'danger' | 'accent';

export interface ArenaFeedEvent<T = unknown> {
  readonly id: string;
  readonly kind: string;
  readonly tone: ArenaMessageTone;
  readonly seq: number;
  readonly payload: T;
}

export const DEFAULT_ARENA_FEED_MAX_ITEMS = 24;

export function prependFeedEvent<T>(
  events: readonly ArenaFeedEvent<T>[],
  next: ArenaFeedEvent<T>,
  maxItems: number = DEFAULT_ARENA_FEED_MAX_ITEMS,
): ArenaFeedEvent<T>[] {
  const limit = Math.max(0, Math.floor(maxItems));
  if (limit === 0) {
    return [];
  }
  const deduped = events.filter((event) => event.id !== next.id);
  return [next, ...deduped].slice(0, limit);
}

export function upsertFeedEventInPlace<T>(
  events: readonly ArenaFeedEvent<T>[],
  event: ArenaFeedEvent<T>,
  maxItems: number = DEFAULT_ARENA_FEED_MAX_ITEMS,
): ArenaFeedEvent<T>[] {
  const existingIdx = events.findIndex((item) => item.id === event.id);
  if (existingIdx === -1) {
    return prependFeedEvent(events, event, maxItems);
  }
  const updated = events.slice();
  updated[existingIdx] = event;
  return updated;
}

export function clampCardIndex(index: number, count: number): number {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount <= 1 || !Number.isFinite(index)) {
    return 0;
  }
  return Math.min(safeCount - 1, Math.max(0, Math.round(index)));
}

export function computeScrollProgress(
  scrollTop: number,
  cardOffsets: readonly number[],
): number {
  const count = cardOffsets.length;
  if (count <= 1 || !Number.isFinite(scrollTop)) {
    return 0;
  }
  const firstOffset = cardOffsets[0];
  if (scrollTop <= firstOffset) {
    return 0;
  }
  const lastIndex = count - 1;
  const lastOffset = cardOffsets[lastIndex];
  if (scrollTop >= lastOffset) {
    return lastIndex;
  }
  for (let i = 0; i < lastIndex; i += 1) {
    const start = cardOffsets[i];
    const end = cardOffsets[i + 1];
    if (scrollTop >= start && scrollTop <= end) {
      const span = end - start;
      if (span <= 0) {
        return i;
      }
      const fraction = (scrollTop - start) / span;
      return Math.min(lastIndex, Math.max(0, i + fraction));
    }
  }
  return 0;
}

export function computeDrumTranslatePx(
  progress: number,
  itemCount: number,
  tickHeightPx: number,
  drumHeightPx: number,
): number {
  const safeCount = Math.max(0, Math.floor(itemCount));
  if (safeCount === 0) {
    return 0;
  }
  const maxProgress = Math.max(0, safeCount - 1);
  const clamped = Number.isFinite(progress)
    ? Math.min(maxProgress, Math.max(0, progress))
    : 0;
  return drumHeightPx / 2 - (clamped + 0.5) * tickHeightPx;
}

export function scrubDeltaToProgress(
  startProgress: number,
  deltaY: number,
  dragPixelsPerCard: number,
  count: number,
): number {
  const safeCount = Math.max(0, Math.floor(count));
  if (
    safeCount <= 1 ||
    !Number.isFinite(startProgress) ||
    !Number.isFinite(deltaY) ||
    !Number.isFinite(dragPixelsPerCard) ||
    dragPixelsPerCard <= 0
  ) {
    return 0;
  }
  const raw = startProgress + deltaY / dragPixelsPerCard;
  return Math.min(safeCount - 1, Math.max(0, raw));
}
