import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  clampCardIndex,
  computeCenteredCardOffsets,
  computeKnurlOffsetPx,
  computeScrollProgress,
  computeWheelCardTransform,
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

interface WheelLayoutMetrics {
  readonly hasMetrics: boolean;
  readonly topSpacerPx: number;
  readonly bottomSpacerPx: number;
  readonly focusWindowHeightPx: number | null;
  readonly snapMode: 'mandatory' | 'proximity';
}

const DEFAULT_LAYOUT_METRICS: WheelLayoutMetrics = {
  hasMetrics: false,
  topSpacerPx: 0,
  bottomSpacerPx: 0,
  focusWindowHeightPx: null,
  snapMode: 'proximity',
};

const DRAG_PIXELS_PER_CARD = 20;
const VIEWPORT_DRAG_THRESHOLD_PX = 5;
const KNURL_SHIFT_PER_CARD_PX = 56;
const KNURL_MAJOR_PITCH_PX = 28;
const INTERACTIVE_TARGET_SELECTOR = 'button, a, input, select, textarea, [role="button"]';

function isReducedMotionPreferred(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.reducedMotion === 'true') {
    return true;
  }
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
  const ticksRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevTopIdRef = useRef<string | null>(items[0]?.id ?? null);
  const scrollProgressRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startY: number;
    startProgress: number;
    latestProgress: number;
  } | null>(null);
  const viewportDragRef = useRef<{
    pointerId: number;
    startY: number;
    startScrollTop: number;
    engaged: boolean;
  } | null>(null);
  const programmaticScrollRef = useRef<{
    targetTop: number;
    timerId: number | null;
  } | null>(null);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [isViewportDragging, setIsViewportDragging] = useState<boolean>(false);
  const [layoutMetrics, setLayoutMetrics] = useState<WheelLayoutMetrics>(DEFAULT_LAYOUT_METRICS);

  const itemCount = items.length;
  const maxIndex = Math.max(0, itemCount - 1);
  const topId = items[0]?.id ?? null;

  const getCardOffsets = useCallback((): number[] => {
    const viewport = viewportRef.current;
    if (!viewport || items.length === 0) {
      return [];
    }
    const tops: number[] = [];
    const heights: number[] = [];
    for (let idx = 0; idx < items.length; idx += 1) {
      const el = cardRefs.current.get(items[idx].id);
      tops.push(el ? el.offsetTop : idx);
      heights.push(el ? el.offsetHeight : 0);
    }
    const vpH = viewport.clientHeight;
    const maxScrollTop = Math.max(0, viewport.scrollHeight - vpH);
    return computeCenteredCardOffsets(tops, heights, vpH, maxScrollTop);
  }, [items]);

  const updateWheelVisuals = useCallback(
    (progressOverride?: number) => {
      if (mode !== 'portrait-deck') {
        return;
      }
      const viewport = viewportRef.current;
      const reducedMotion = isReducedMotionPreferred();
      const offsets = getCardOffsets();
      const progress =
        progressOverride !== undefined
          ? progressOverride
          : programmaticScrollRef.current !== null
            ? scrollProgressRef.current
            : viewport && viewport.clientHeight > 0
              ? computeScrollProgress(viewport.scrollTop, offsets)
              : scrollProgressRef.current;
      scrollProgressRef.current = progress;

      if (ticksRef.current) {
        const knurlY = computeKnurlOffsetPx(
          progress,
          KNURL_SHIFT_PER_CARD_PX,
          KNURL_MAJOR_PITCH_PX,
        );
        ticksRef.current.style.transform = `translate3d(0, ${knurlY.toFixed(2)}px, 0)`;
      }

      const vpH = viewport ? viewport.clientHeight : 0;
      const vpCenter = viewport ? viewport.scrollTop + vpH / 2 : 0;

      for (let idx = 0; idx < items.length; idx += 1) {
        const el = cardRefs.current.get(items[idx].id);
        if (!el) {
          continue;
        }
        let delta: number;
        if (vpH > 0) {
          const itemCenter = el.offsetTop + el.offsetHeight / 2;
          const stepPx = Math.max(64, el.offsetHeight + 10);
          delta = (itemCenter - vpCenter) / stepPx;
        } else {
          delta = idx - progress;
        }
        const t = computeWheelCardTransform(delta, reducedMotion);
        if (reducedMotion || (t.rotateXDeg === 0 && t.scale === 1 && t.translateZPx === 0)) {
          el.style.transform = 'none';
        } else {
          el.style.transform = `perspective(680px) translateZ(${t.translateZPx.toFixed(2)}px) rotateX(${t.rotateXDeg.toFixed(2)}deg) scale(${t.scale.toFixed(4)})`;
        }
        el.style.opacity = t.opacity.toFixed(3);
        el.classList.toggle('editorial-msg-deck__card--active', t.isActive);
        el.dataset.deckActive = String(t.isActive);
      }
    },
    [getCardOffsets, items, mode],
  );

  const measureLayout = useCallback(() => {
    if (mode !== 'portrait-deck') {
      return;
    }
    const viewport = viewportRef.current;
    if (!viewport || items.length === 0) {
      setLayoutMetrics((prev) => (prev.hasMetrics ? DEFAULT_LAYOUT_METRICS : prev));
      return;
    }
    const vpH = viewport.clientHeight;
    if (vpH <= 0) {
      setLayoutMetrics((prev) => (prev.hasMetrics ? DEFAULT_LAYOUT_METRICS : prev));
      return;
    }
    const firstEl = cardRefs.current.get(items[0].id);
    const lastEl = cardRefs.current.get(items[items.length - 1].id);
    const activeEl = cardRefs.current.get(items[clampCardIndex(activeIndex, items.length)].id);
    const firstCardH = firstEl ? firstEl.offsetHeight : 0;
    const lastCardH = lastEl ? lastEl.offsetHeight : 0;
    const activeCardH = activeEl ? activeEl.offsetHeight : firstCardH;
    let maxCardH = 0;
    for (let idx = 0; idx < items.length; idx += 1) {
      const h = cardRefs.current.get(items[idx].id)?.offsetHeight ?? 0;
      if (h > maxCardH) {
        maxCardH = h;
      }
    }
    const topSpacerPx = Math.max(4, Math.floor((vpH - firstCardH) / 2));
    const bottomSpacerPx = Math.max(4, Math.floor((vpH - lastCardH) / 2));
    const focusWindowHeightPx = Math.max(44, Math.min(activeCardH + 8, Math.max(44, vpH - 8)));
    const snapMode: 'mandatory' | 'proximity' =
      vpH >= 115 && maxCardH <= vpH ? 'mandatory' : 'proximity';

    setLayoutMetrics((prev) => {
      if (
        prev.hasMetrics &&
        prev.topSpacerPx === topSpacerPx &&
        prev.bottomSpacerPx === bottomSpacerPx &&
        prev.focusWindowHeightPx === focusWindowHeightPx &&
        prev.snapMode === snapMode
      ) {
        return prev;
      }
      return {
        hasMetrics: true,
        topSpacerPx,
        bottomSpacerPx,
        focusWindowHeightPx,
        snapMode,
      };
    });
  }, [activeIndex, items, mode]);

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
      scrollProgressRef.current = clamped;
      setActiveIndex(clamped);
      setScrollProgress(clamped);
      const offsets = getCardOffsets();
      const targetTop = offsets[clamped] ?? 0;
      const resolvedBehavior = behavior ?? (isReducedMotionPreferred() ? 'auto' : 'smooth');
      beginProgrammaticScroll(targetTop, resolvedBehavior);
      scrollViewportToTop(targetTop, resolvedBehavior);
      updateWheelVisuals(clamped);
    },
    [beginProgrammaticScroll, getCardOffsets, itemCount, scrollViewportToTop, updateWheelVisuals],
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
      scrollProgressRef.current = 0;
      setActiveIndex(0);
      setScrollProgress(0);
      return;
    }
    if (prevTopId !== null && topId !== prevTopId) {
      scrollProgressRef.current = 0;
      setActiveIndex(0);
      setScrollProgress(0);
      const resolvedBehavior = isReducedMotionPreferred() ? 'auto' : 'smooth';
      beginProgrammaticScroll(0, resolvedBehavior);
      scrollViewportToTop(0, resolvedBehavior);
      updateWheelVisuals(0);
      return;
    }
    setActiveIndex((prev) => clampCardIndex(prev, itemCount));
    setScrollProgress((prev) => {
      const clamped = Math.min(Math.max(0, itemCount - 1), Math.max(0, prev));
      scrollProgressRef.current = clamped;
      return clamped;
    });
  }, [
    beginProgrammaticScroll,
    clearProgrammaticScroll,
    itemCount,
    mode,
    scrollViewportToTop,
    topId,
    updateWheelVisuals,
  ]);

  // Measure spacers & focus brackets and sync 3D transforms after DOM commits.
  useLayoutEffect(() => {
    if (mode !== 'portrait-deck') {
      return;
    }
    measureLayout();
    updateWheelVisuals();
  }, [activeIndex, items, measureLayout, mode, updateWheelVisuals]);

  // Observe viewport size changes, window resizes, and runtime reduced-motion toggles.
  useEffect(() => {
    if (mode !== 'portrait-deck') {
      return undefined;
    }
    const viewport = viewportRef.current;
    const handleResize = () => {
      measureLayout();
      updateWheelVisuals();
    };
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && viewport) {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(viewport);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleResize);
    }
    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      mutationObserver = new MutationObserver(() => {
        updateWheelVisuals();
      });
      mutationObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-reduced-motion'],
      });
    }
    let motionQuery: MediaQueryList | null = null;
    const handleMotionChange = () => updateWheelVisuals();
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      motionQuery.addEventListener?.('change', handleMotionChange);
    }
    return () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      motionQuery?.removeEventListener?.('change', handleMotionChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleResize);
      }
    };
  }, [measureLayout, mode, updateWheelVisuals]);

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
      const offsets = getCardOffsets();
      const nextProgress = computeScrollProgress(viewport.scrollTop, offsets);
      // Always animate 3D drum cards & knurled ruler smoothly on every scroll frame.
      updateWheelVisuals(nextProgress);

      const pending = programmaticScrollRef.current;
      if (pending !== null) {
        if (Math.abs(viewport.scrollTop - pending.targetTop) > 1.5) {
          return;
        }
        clearProgrammaticScroll();
      }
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
    viewport.scrollTop = lowOffset + (highOffset - lowOffset) * frac;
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
    const currentProgress = scrollProgressRef.current;
    dragStateRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startProgress: currentProgress,
      latestProgress: currentProgress,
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
    scrollProgressRef.current = nextProgress;
    setScrollProgress(nextProgress);
    setActiveIndex(clampCardIndex(nextProgress, itemCount));
    applyProgressToViewport(nextProgress);
    updateWheelVisuals(nextProgress);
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

  const handleViewportPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (itemCount <= 1 || event.pointerType === 'touch') {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(INTERACTIVE_TARGET_SELECTOR)) {
      return;
    }
    viewportDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startScrollTop: event.currentTarget.scrollTop,
      engaged: false,
    };
  };

  const handleViewportPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = viewportDragRef.current;
    if (!state || state.pointerId !== event.pointerId) {
      return;
    }
    const deltaY = event.clientY - state.startY;
    if (!state.engaged) {
      if (Math.abs(deltaY) < VIEWPORT_DRAG_THRESHOLD_PX) {
        return;
      }
      state.engaged = true;
      clearProgrammaticScroll();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setIsViewportDragging(true);
    }
    event.preventDefault();
    const viewport = event.currentTarget;
    viewport.scrollTop = state.startScrollTop - deltaY;
    const offsets = getCardOffsets();
    const nextProgress = computeScrollProgress(viewport.scrollTop, offsets);
    updateWheelVisuals(nextProgress);
    setScrollProgress(nextProgress);
    setActiveIndex(clampCardIndex(nextProgress, itemCount));
  };

  const finishViewportPointerDrag = (event: PointerEvent<HTMLDivElement>) => {
    const state = viewportDragRef.current;
    if (!state || state.pointerId !== event.pointerId) {
      return;
    }
    viewportDragRef.current = null;
    if (!state.engaged) {
      return;
    }
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
    setIsViewportDragging(false);
    const offsets = getCardOffsets();
    const snapped = clampCardIndex(
      computeScrollProgress(event.currentTarget.scrollTop, offsets),
      itemCount,
    );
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
  const showTopFade = itemCount > 1 && (activeIndex > 0 || scrollProgress > 0.05);
  const showBottomFade = itemCount > 1 && (activeIndex < maxIndex || scrollProgress < maxIndex - 0.05);
  const viewportStyle = layoutMetrics.hasMetrics
    ? {
        paddingTop: `${layoutMetrics.topSpacerPx}px`,
        paddingBottom: `${layoutMetrics.bottomSpacerPx}px`,
      }
    : undefined;
  const focusWindowStyle =
    layoutMetrics.focusWindowHeightPx !== null
      ? { height: `${layoutMetrics.focusWindowHeightPx}px` }
      : undefined;
  const viewportClass = `editorial-msg-deck__viewport${
    isScrubbing || isViewportDragging ? ' editorial-msg-deck__viewport--dragging' : ''
  }`;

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
            aria-hidden="true"
            data-visible={String(showTopFade)}
            className="editorial-msg-deck__fade editorial-msg-deck__fade--top"
          />
          <div
            aria-hidden="true"
            data-visible={String(showBottomFade)}
            className="editorial-msg-deck__fade editorial-msg-deck__fade--bottom"
          />
          <div
            aria-hidden="true"
            style={focusWindowStyle}
            className="editorial-msg-deck__focus-window"
          />
          <div
            ref={viewportRef}
            id={feedId}
            aria-live={ariaLive}
            data-snap-mode={layoutMetrics.snapMode}
            data-multi-card={String(itemCount > 1)}
            style={viewportStyle}
            onScroll={handleViewportScroll}
            onWheel={clearProgrammaticScroll}
            onTouchStart={clearProgrammaticScroll}
            onPointerDown={handleViewportPointerDown}
            onPointerMove={handleViewportPointerMove}
            onPointerUp={finishViewportPointerDrag}
            onPointerCancel={finishViewportPointerDrag}
            className={viewportClass}
          >
            {itemCount === 0
              ? emptyFallback ?? null
              : items.map((item, idx) => (
                  <div
                    key={item.id}
                    ref={registerCardRef(item.id)}
                    data-testid={item.testId}
                    data-deck-card-id={item.id}
                    data-deck-tone={item.tone}
                    data-deck-active={String(idx === activeIndex)}
                    aria-label={item.ariaLabel}
                    className={`editorial-msg-deck__card${
                      idx === activeIndex ? ' editorial-msg-deck__card--active' : ''
                    }`}
                  >
                    {item.content}
                  </div>
                ))}
          </div>
        </div>

        <div className="editorial-msg-deck__rail">
          <button
            type="button"
            aria-label={prevAriaLabel}
            disabled={activeIndex <= 0}
            onClick={() => navigateToIndex(activeIndex - 1)}
            className="editorial-msg-deck__nav-btn"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path
                d="M2.5 7.5L6 4L9.5 7.5"
                stroke="currentColor"
                strokeWidth="2.4"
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
            <div ref={ticksRef} aria-hidden="true" className="editorial-msg-deck__ticks" />
            <div aria-hidden="true" className="editorial-msg-deck__needle" />
          </div>

          <div className="editorial-msg-deck__rail-footer">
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
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path
                  d="M2.5 4.5L6 8L9.5 4.5"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
