import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  clampCardIndex,
  computeDrumTranslatePx,
  computeScrollProgress,
  scrubDeltaToProgress,
  type ArenaMessageTone,
} from '../domain/arenaMessageFeed';

export interface ArenaDeckCard {
  readonly id: string;
  readonly tone: ArenaMessageTone;
  readonly content: ReactNode;
  readonly testId?: string;
  readonly ariaLabel?: string;
}

export interface EditorialMessageDeckProps {
  items: readonly ArenaDeckCard[];
  mode: 'portrait-deck' | 'desktop-feed';
  deckId?: string;
  feedId?: string;
  ariaLive?: 'polite' | 'off';
  ariaLabel: string;
  prevAriaLabel: string;
  nextAriaLabel: string;
  scrubberAriaLabel: string;
  counterAriaLabel?: (current: number, total: number) => string;
  topSlot?: ReactNode;
  emptyFallback?: ReactNode;
  className?: string;
}

const TICK_HEIGHT_PX = 8;
const DRAG_PIXELS_PER_CARD = 20;

function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function EditorialMessageDeck({
  items,
  mode,
  deckId,
  feedId,
  ariaLive,
  ariaLabel,
  prevAriaLabel,
  nextAriaLabel,
  scrubberAriaLabel,
  counterAriaLabel,
  topSlot,
  emptyFallback,
  className,
}: EditorialMessageDeckProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevTopIdRef = useRef<string | null>(items[0]?.id ?? null);
  const rafIdRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startY: number;
    startProgress: number;
    latestProgress: number;
  } | null>(null);
  const programmaticScrollRef = useRef<{
    targetTop: number;
    timerId: number | null;
  } | null>(null);

  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);

  const itemCount = items.length;
  const maxIndex = Math.max(0, itemCount - 1);
  const topId = items[0]?.id ?? null;

  const getCardOffsets = useCallback((): number[] => {
    const viewport = viewportRef.current;
    if (!viewport || items.length === 0) {
      return [];
    }
    const baseTop = items[0] ? (cardRefs.current.get(items[0].id)?.offsetTop ?? 0) : 0;
    return items.map((item, idx) => {
      const el = cardRefs.current.get(item.id);
      if (!el) {
        return idx;
      }
      return Math.max(0, el.offsetTop - baseTop);
    });
  }, [items]);

  const scrollViewportToTop = useCallback((top: number, behavior: ScrollBehavior) => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    if (typeof viewport.scrollTo === 'function') {
      viewport.scrollTo({ top, behavior });
    } else {
      viewport.scrollTop = top;
    }
  }, []);

  const clearProgrammaticScroll = useCallback(() => {
    const active = programmaticScrollRef.current;
    if (!active) {
      return;
    }
    if (active.timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(active.timerId);
    }
    programmaticScrollRef.current = null;
  }, []);

  const beginProgrammaticScroll = useCallback(
    (targetTop: number, behavior: ScrollBehavior) => {
      clearProgrammaticScroll();
      if (behavior !== 'smooth' || typeof window === 'undefined') {
        return;
      }
      const timerId = window.setTimeout(() => {
        programmaticScrollRef.current = null;
      }, 500);
      programmaticScrollRef.current = { targetTop, timerId };
    },
    [clearProgrammaticScroll],
  );

  const navigateToIndex = useCallback(
    (targetIdx: number, behavior?: ScrollBehavior) => {
      const clamped = clampCardIndex(targetIdx, itemCount);
      setActiveIndex(clamped);
      setScrollProgress(clamped);
      const offsets = getCardOffsets();
      const targetTop = offsets[clamped] ?? 0;
      const resolvedBehavior = behavior ?? (isReducedMotionPreferred() ? 'auto' : 'smooth');
      beginProgrammaticScroll(targetTop, resolvedBehavior);
      scrollViewportToTop(targetTop, resolvedBehavior);
    },
    [beginProgrammaticScroll, getCardOffsets, itemCount, scrollViewportToTop],
  );

  // Auto-scroll to 1/N when a brand-new card prepends; preserve scroll on in-place updates.
  useEffect(() => {
    if (mode !== 'portrait-deck') {
      prevTopIdRef.current = topId;
      return;
    }
    const prevTopId = prevTopIdRef.current;
    prevTopIdRef.current = topId;
    if (itemCount === 0) {
      clearProgrammaticScroll();
      setActiveIndex(0);
      setScrollProgress(0);
      return;
    }
    if (prevTopId !== null && topId !== prevTopId) {
      setActiveIndex(0);
      setScrollProgress(0);
      const resolvedBehavior = isReducedMotionPreferred() ? 'auto' : 'smooth';
      beginProgrammaticScroll(0, resolvedBehavior);
      scrollViewportToTop(0, resolvedBehavior);
      return;
    }
    setActiveIndex((prev) => clampCardIndex(prev, itemCount));
    setScrollProgress((prev) => Math.min(Math.max(0, itemCount - 1), Math.max(0, prev)));
  }, [beginProgrammaticScroll, clearProgrammaticScroll, itemCount, mode, scrollViewportToTop, topId]);

  useEffect(() => {
    return () => {
      clearProgrammaticScroll();
      if (rafIdRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [clearProgrammaticScroll]);

  const handleViewportScroll = () => {
    if (dragStateRef.current !== null) {
      return;
    }
    const syncFromScroll = () => {
      rafIdRef.current = null;
      const viewport = viewportRef.current;
      if (!viewport || dragStateRef.current !== null) {
        return;
      }
      const pending = programmaticScrollRef.current;
      if (pending !== null) {
        if (Math.abs(viewport.scrollTop - pending.targetTop) > 1.5) {
          return;
        }
        clearProgrammaticScroll();
      }
      const offsets = getCardOffsets();
      const nextProgress = computeScrollProgress(viewport.scrollTop, offsets);
      setScrollProgress(nextProgress);
      setActiveIndex(clampCardIndex(nextProgress, itemCount));
    };
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      syncFromScroll();
      return;
    }
    if (rafIdRef.current !== null) {
      return;
    }
    rafIdRef.current = window.requestAnimationFrame(syncFromScroll);
  };

  const applyProgressToViewport = (progress: number) => {
    const viewport = viewportRef.current;
    if (!viewport || itemCount <= 1) {
      return;
    }
    const offsets = getCardOffsets();
    const lowIdx = Math.floor(progress);
    const highIdx = Math.min(itemCount - 1, lowIdx + 1);
    const frac = progress - lowIdx;
    const lowOffset = offsets[lowIdx] ?? 0;
    const highOffset = offsets[highIdx] ?? lowOffset;
    const nextTop = lowOffset + (highOffset - lowOffset) * frac;
    viewport.scrollTop = nextTop;
  };

  const handleDrumKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (itemCount === 0) {
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      event.preventDefault();
      navigateToIndex(activeIndex - 1);
    } else if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      event.preventDefault();
      navigateToIndex(activeIndex + 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      navigateToIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      navigateToIndex(maxIndex);
    }
  };

  const handleDrumPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (itemCount <= 1) {
      return;
    }
    event.preventDefault();
    clearProgrammaticScroll();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startProgress: scrollProgress,
      latestProgress: scrollProgress,
    };
    setIsScrubbing(true);
  };

  const handleDrumPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) {
      return;
    }
    const nextProgress = scrubDeltaToProgress(
      state.startProgress,
      event.clientY - state.startY,
      DRAG_PIXELS_PER_CARD,
      itemCount,
    );
    state.latestProgress = nextProgress;
    setScrollProgress(nextProgress);
    setActiveIndex(clampCardIndex(nextProgress, itemCount));
    applyProgressToViewport(nextProgress);
  };

  const finishDrumPointerDrag = (event: PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) {
      return;
    }
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
    const snapped = clampCardIndex(state.latestProgress, itemCount);
    dragStateRef.current = null;
    setIsScrubbing(false);
    navigateToIndex(snapped);
  };

  const registerCardRef = (id: string) => (el: HTMLDivElement | null) => {
    if (el) {
      cardRefs.current.set(id, el);
    } else {
      cardRefs.current.delete(id);
    }
  };

  const rootClass = `editorial-msg-deck ${
    mode === 'portrait-deck' ? 'editorial-msg-deck--portrait' : 'editorial-msg-deck--desktop'
  }${className ? ` ${className}` : ''}`;

  if (mode === 'desktop-feed') {
    return (
      <div
        id={deckId}
        role="region"
        aria-label={ariaLabel}
        data-deck-mode="desktop-feed"
        className={rootClass}
      >
        {topSlot !== undefined && topSlot !== null && (
          <div className="editorial-msg-deck__top-slot">{topSlot}</div>
        )}
        <div id={feedId} aria-live={ariaLive} className="editorial-msg-deck__desktop-list">
          {itemCount === 0
            ? emptyFallback ?? null
            : items.map((item) => (
                <div
                  key={item.id}
                  data-testid={item.testId}
                  data-deck-card-id={item.id}
                  data-deck-tone={item.tone}
                  aria-label={item.ariaLabel}
                  className="editorial-msg-deck__card editorial-msg-deck__card--desktop"
                >
                  {item.content}
                </div>
              ))}
        </div>
      </div>
    );
  }

  const displayCurrent = itemCount > 0 ? activeIndex + 1 : 0;
  const displayMax = Math.max(1, itemCount);
  const counterText = itemCount > 0 ? `${displayCurrent}/${itemCount}` : '0/0';
  const counterLabel = counterAriaLabel
    ? counterAriaLabel(displayCurrent, itemCount)
    : counterText;
  const drumTranslateY = computeDrumTranslatePx(
    scrollProgress,
    Math.max(1, itemCount),
    TICK_HEIGHT_PX,
    0,
  );
  const showTopFade = itemCount > 1 && scrollProgress > 0.05;
  const showBottomFade = itemCount > 1 && scrollProgress < itemCount - 1.05;
  const tickItems: readonly { id: string; tone: ArenaMessageTone }[] =
    itemCount > 0 ? items : [{ id: 'empty', tone: 'default' }];

  return (
    <div
      id={deckId}
      role="region"
      aria-label={ariaLabel}
      data-deck-mode="portrait-deck"
      className={rootClass}
    >
      {topSlot !== undefined && topSlot !== null && (
        <div className="editorial-msg-deck__top-slot">{topSlot}</div>
      )}
      <div className="editorial-msg-deck__body">
        <div className="editorial-msg-deck__pane">
          <div
            ref={viewportRef}
            id={feedId}
            aria-live={ariaLive}
            onScroll={handleViewportScroll}
            onWheel={clearProgrammaticScroll}
            onTouchStart={clearProgrammaticScroll}
            className="editorial-msg-deck__viewport"
          >
            {itemCount === 0
              ? emptyFallback ?? null
              : items.map((item) => (
                  <div
                    key={item.id}
                    ref={registerCardRef(item.id)}
                    data-testid={item.testId}
                    data-deck-card-id={item.id}
                    data-deck-tone={item.tone}
                    aria-label={item.ariaLabel}
                    className="editorial-msg-deck__card"
                  >
                    {item.content}
                  </div>
                ))}
          </div>
          <div
            aria-hidden="true"
            data-visible={String(showTopFade)}
            className="editorial-msg-deck__fade editorial-msg-deck__fade--top"
          />
          <div
            aria-hidden="true"
            data-visible={String(showBottomFade)}
            className="editorial-msg-deck__fade editorial-msg-deck__fade--bottom"
          />
        </div>

        <div className="editorial-msg-deck__rail">
          <button
            type="button"
            aria-label={prevAriaLabel}
            disabled={activeIndex <= 0}
            onClick={() => navigateToIndex(activeIndex - 1)}
            className="editorial-msg-deck__nav-btn"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2.5 7.5L6 4L9.5 7.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="square"
                strokeLinejoin="miter"
              />
            </svg>
          </button>

          <div
            role="slider"
            tabIndex={0}
            aria-label={scrubberAriaLabel}
            aria-orientation="vertical"
            aria-valuemin={1}
            aria-valuemax={displayMax}
            aria-valuenow={itemCount > 0 ? displayCurrent : 1}
            aria-valuetext={counterLabel}
            data-scrubbing={String(isScrubbing)}
            onKeyDown={handleDrumKeyDown}
            onPointerDown={handleDrumPointerDown}
            onPointerMove={handleDrumPointerMove}
            onPointerUp={finishDrumPointerDrag}
            onPointerCancel={finishDrumPointerDrag}
            className="editorial-msg-deck__drum"
          >
            <div
              style={{ transform: `translate3d(0, ${drumTranslateY}px, 0)` }}
              className={`editorial-msg-deck__ticks${
                isScrubbing ? ' editorial-msg-deck__ticks--scrubbing' : ''
              }`}
            >
              {tickItems.map((tick, idx) => (
                <div key={tick.id} className="editorial-msg-deck__tick-row">
                  <span
                    className={`editorial-msg-deck__tick editorial-msg-deck__tick--${tick.tone}${
                      idx === activeIndex ? ' editorial-msg-deck__tick--active' : ''
                    }`}
                  />
                </div>
              ))}
            </div>
            <div aria-hidden="true" className="editorial-msg-deck__drum-shade" />
            <div aria-hidden="true" className="editorial-msg-deck__needle" />
          </div>

          <span
            data-testid="msg-deck-counter"
            aria-label={counterLabel}
            className="editorial-msg-deck__counter editorial-tabular"
          >
            {counterText}
          </span>

          <button
            type="button"
            aria-label={nextAriaLabel}
            disabled={activeIndex >= maxIndex}
            onClick={() => navigateToIndex(activeIndex + 1)}
            className="editorial-msg-deck__nav-btn"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2.5 4.5L6 8L9.5 4.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="square"
                strokeLinejoin="miter"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
