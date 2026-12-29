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

export interface WheelCardTransform {
  readonly rotateXDeg: number;
  readonly scale: number;
  readonly opacity: number;
  readonly translateZPx: number;
  readonly isActive: boolean;
}

export function computeWheelCardTransform(
  normalizedDelta: number,
  reducedMotion: boolean = false,
): WheelCardTransform {
  const delta = Number.isFinite(normalizedDelta) ? normalizedDelta : 0;
  const absDelta = Math.abs(delta);
  const isActive = absDelta < 0.35;
  if (reducedMotion) {
    return {
      rotateXDeg: 0,
      scale: 1,
      opacity: isActive ? 1 : Math.max(0.55, 1 - absDelta * 0.3),
      translateZPx: 0,
      isActive,
    };
  }
  const rawRotateX = -delta * 26;
  const rotateXDeg = rawRotateX === 0 ? 0 : Math.max(-36, Math.min(36, rawRotateX));
  const scale = Math.max(0.86, 1 - absDelta * 0.09);
  const opacity = Math.max(0.26, 1 - absDelta * 0.48);
  const translateZPx = absDelta === 0 ? 0 : -Math.min(48, absDelta * 26);
  return {
    rotateXDeg,
    scale,
    opacity,
    translateZPx,
    isActive,
  };
}

export function computeKnurlOffsetPx(
  progress: number,
  shiftPerCardPx: number = 56,
  majorPitchPx: number = 28,
): number {
  if (
    !Number.isFinite(progress) ||
    !Number.isFinite(shiftPerCardPx) ||
    !Number.isFinite(majorPitchPx) ||
    majorPitchPx <= 0
  ) {
    return 0;
  }
  const raw = Math.max(0, progress) * shiftPerCardPx;
  const wrapped = raw % majorPitchPx;
  return wrapped === 0 ? 0 : -wrapped;
}

export function computeCenteredCardOffsets(
  cardTops: readonly number[],
  cardHeights: readonly number[],
  viewportHeight: number,
  maxScrollTop: number,
): number[] {
  if (cardTops.length === 0) {
    return [];
  }
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    const baseTop = cardTops[0];
    return cardTops.map((top) => Math.max(0, top - baseTop));
  }
  const safeMax = Number.isFinite(maxScrollTop) ? Math.max(0, maxScrollTop) : Number.POSITIVE_INFINITY;
  return cardTops.map((top, idx) => {
    const h = Math.max(0, cardHeights[idx] ?? 0);
    const target = top + h / 2 - viewportHeight / 2;
    return Math.min(safeMax, Math.max(0, target));
  });
}
