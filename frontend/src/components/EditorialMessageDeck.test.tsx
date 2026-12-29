import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EditorialMessageDeck, type ArenaDeckCard } from './EditorialMessageDeck';

function makeCards(ids: readonly string[]): ArenaDeckCard[] {
  return ids.map((id, idx) => ({
    id,
    tone: idx === 0 ? 'accent' : idx % 2 === 0 ? 'info' : 'default',
    testId: `card-${id}`,
    content: <p>{`Card ${id}`}</p>,
  }));
}

function renderDeck(
  items: readonly ArenaDeckCard[],
  mode: 'portrait-deck' | 'desktop-feed' = 'portrait-deck',
) {
  return render(
    <EditorialMessageDeck
      items={items}
      mode={mode}
      deckId="test-deck"
      ariaLabel="Arena messages"
      prevAriaLabel="Newer message"
      nextAriaLabel="Older message"
      scrubberAriaLabel="Scroll arena messages"
      counterAriaLabel={(cur, total) => `Message ${cur} of ${total}`}
      topSlot={<div data-testid="deck-top">Docked KPI</div>}
      emptyFallback={<p>Empty</p>}
    />,
  );
}

describe('EditorialMessageDeck (#224)', () => {
  it('renders newest-first in desktop-feed without scrubber rail', () => {
    renderDeck(makeCards(['newest', 'middle', 'oldest']), 'desktop-feed');

    const root = document.getElementById('test-deck')!;
    expect(root).toHaveAttribute('data-deck-mode', 'desktop-feed');
    expect(screen.getByTestId('deck-top')).toBeInTheDocument();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.queryByTestId('msg-deck-counter')).toBeNull();

    const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-deck-card-id]'));
    expect(cards.map((el) => el.dataset.deckCardId)).toEqual(['newest', 'middle', 'oldest']);
  });

  it('supports ^/v navigation, boundary disabling, and 1/N counter updates in portrait-deck', () => {
    renderDeck(makeCards(['c3', 'c2', 'c1']), 'portrait-deck');

    const prevBtn = screen.getByRole('button', { name: 'Newer message' });
    const nextBtn = screen.getByRole('button', { name: 'Older message' });
    const counter = screen.getByTestId('msg-deck-counter');

    expect(counter).toHaveTextContent('1/3');
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    fireEvent.click(nextBtn);
    expect(counter).toHaveTextContent('2/3');
    expect(prevBtn).toBeEnabled();
    expect(nextBtn).toBeEnabled();

    fireEvent.click(nextBtn);
    expect(counter).toHaveTextContent('3/3');
    expect(nextBtn).toBeDisabled();

    fireEvent.click(prevBtn);
    expect(counter).toHaveTextContent('2/3');
  });

  it('disables both nav buttons on single card (1/1) while reserving the rail', () => {
    renderDeck(makeCards(['only']), 'portrait-deck');

    expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/1');
    expect(screen.getByRole('button', { name: 'Newer message' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Older message' })).toBeDisabled();
    const slider = screen.getByRole('slider', { name: 'Scroll arena messages' });
    expect(slider).toHaveAttribute('aria-valuemin', '1');
    expect(slider).toHaveAttribute('aria-valuemax', '1');
    expect(slider).toHaveAttribute('aria-valuenow', '1');
  });

  it('supports keyboard slider navigation (ArrowDown, ArrowUp, End, Home)', () => {
    renderDeck(makeCards(['c4', 'c3', 'c2', 'c1']), 'portrait-deck');
    const slider = screen.getByRole('slider', { name: 'Scroll arena messages' });
    const counter = screen.getByTestId('msg-deck-counter');

    expect(slider).toHaveAttribute('aria-orientation', 'vertical');
    expect(slider).toHaveAttribute('aria-valuemax', '4');

    fireEvent.keyDown(slider, { key: 'ArrowDown' });
    expect(counter).toHaveTextContent('2/4');
    expect(slider).toHaveAttribute('aria-valuenow', '2');

    fireEvent.keyDown(slider, { key: 'End' });
    expect(counter).toHaveTextContent('4/4');
    expect(slider).toHaveAttribute('aria-valuenow', '4');

    fireEvent.keyDown(slider, { key: 'ArrowUp' });
    expect(counter).toHaveTextContent('3/4');

    fireEvent.keyDown(slider, { key: 'Home' });
    expect(counter).toHaveTextContent('1/4');
  });

  it('supports pointer drag scrubbing and snaps to nearest card on release', () => {
    const origPointerEvent = (globalThis as { PointerEvent?: typeof PointerEvent }).PointerEvent;
    class MockPointerEvent extends MouseEvent {
      readonly pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
      }
    }
    if (!origPointerEvent) {
      Object.defineProperty(globalThis, 'PointerEvent', {
        value: MockPointerEvent,
        configurable: true,
      });
    }

    try {
      renderDeck(makeCards(['c5', 'c4', 'c3', 'c2', 'c1']), 'portrait-deck');
      const slider = screen.getByRole('slider', { name: 'Scroll arena messages' });
      const counter = screen.getByTestId('msg-deck-counter');

      fireEvent.pointerDown(slider, { pointerId: 1, clientY: 100 });
      expect(slider).toHaveAttribute('data-scrubbing', 'true');

      // DRAG_PIXELS_PER_CARD = 20 -> deltaY = 48 => progress = 2.4 -> nearest index 2 (3/5)
      fireEvent.pointerMove(slider, { pointerId: 1, clientY: 148 });
      expect(counter).toHaveTextContent('3/5');

      fireEvent.pointerUp(slider, { pointerId: 1, clientY: 148 });
      expect(slider).toHaveAttribute('data-scrubbing', 'false');
      expect(counter).toHaveTextContent('3/5');
      expect(slider).toHaveAttribute('aria-valuenow', '3');
    } finally {
      if (!origPointerEvent) {
        Object.defineProperty(globalThis, 'PointerEvent', {
          value: undefined,
          configurable: true,
        });
      }
    }
  });

  it('auto-scrolls to 1/N on new prepend and preserves scroll index on in-place update', () => {
    const initial = makeCards(['c2', 'c1']);
    const { rerender } = renderDeck(initial, 'portrait-deck');
    const viewport = document.querySelector<HTMLElement>('.editorial-msg-deck__viewport')!;
    const counter = screen.getByTestId('msg-deck-counter');

    fireEvent.click(screen.getByRole('button', { name: 'Older message' }));
    expect(counter).toHaveTextContent('2/2');
    viewport.scrollTop = 72;

    // In-place update (top id unchanged: 'c2') preserves scrollTop and index 2/2
    const updatedInPlace: ArenaDeckCard[] = [
      { id: 'c2', tone: 'accent', testId: 'card-c2', content: <p>Updated c2</p> },
      initial[1],
    ];
    rerender(
      <EditorialMessageDeck
        items={updatedInPlace}
        mode="portrait-deck"
        deckId="test-deck"
        ariaLabel="Arena messages"
        prevAriaLabel="Newer message"
        nextAriaLabel="Older message"
        scrubberAriaLabel="Scroll arena messages"
      />,
    );
    expect(counter).toHaveTextContent('2/2');
    expect(viewport.scrollTop).toBe(72);
    expect(screen.getByText('Updated c2')).toBeInTheDocument();

    // New prepend (top id changes to 'c3') resets to 1/3 and scrolls viewport to top
    rerender(
      <EditorialMessageDeck
        items={makeCards(['c3', 'c2', 'c1'])}
        mode="portrait-deck"
        deckId="test-deck"
        ariaLabel="Arena messages"
        prevAriaLabel="Newer message"
        nextAriaLabel="Older message"
        scrubberAriaLabel="Scroll arena messages"
      />,
    );
    expect(counter).toHaveTextContent('1/3');
    expect(viewport.scrollTop).toBe(0);
  });

  it('applies feedId and ariaLive strictly to the scrollable card list in both modes (#225)', () => {
    const { unmount } = render(
      <EditorialMessageDeck
        items={makeCards(['a', 'b'])}
        mode="portrait-deck"
        feedId="custom-feed"
        ariaLive="polite"
        ariaLabel="Arena messages"
        prevAriaLabel="Newer message"
        nextAriaLabel="Older message"
        scrubberAriaLabel="Scroll arena messages"
        topSlot={<span>Header</span>}
      />,
    );
    const portraitFeed = document.getElementById('custom-feed')!;
    expect(portraitFeed).toHaveClass('editorial-msg-deck__viewport');
    expect(portraitFeed).toHaveAttribute('aria-live', 'polite');
    expect(portraitFeed.textContent).not.toContain('Header');
    unmount();

    render(
      <EditorialMessageDeck
        items={makeCards(['a', 'b'])}
        mode="desktop-feed"
        feedId="custom-feed"
        ariaLive="polite"
        ariaLabel="Arena messages"
        prevAriaLabel="Newer message"
        nextAriaLabel="Older message"
        scrubberAriaLabel="Scroll arena messages"
        topSlot={<span>Header</span>}
      />,
    );
    const desktopFeed = document.getElementById('custom-feed')!;
    expect(desktopFeed).toHaveClass('editorial-msg-deck__desktop-list');
    expect(desktopFeed).toHaveAttribute('aria-live', 'polite');
    expect(desktopFeed.textContent).not.toContain('Header');
  });

  it('ignores intermediate scroll ticks during programmatic smooth nav so buttons stay enabled', () => {
    const origRaf = window.requestAnimationFrame;
    const origCancelRaf = window.cancelAnimationFrame;
    let nextRafId = 1;
    const rafQueue = new Map<number, FrameRequestCallback>();
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      const id = nextRafId;
      nextRafId += 1;
      rafQueue.set(id, cb);
      return id;
    };
    window.cancelAnimationFrame = (id: number) => {
      rafQueue.delete(id);
    };
    const flushRaf = () => {
      const pending = Array.from(rafQueue.entries());
      rafQueue.clear();
      act(() => {
        for (const [, cb] of pending) {
          cb(0);
        }
      });
    };
    try {
      renderDeck(makeCards(['c2', 'c1']), 'portrait-deck');
      const viewport = document.querySelector<HTMLElement>('.editorial-msg-deck__viewport')!;
      const cards = Array.from(
        document.querySelectorAll<HTMLElement>('.editorial-msg-deck__card'),
      );
      Object.defineProperty(cards[0], 'offsetTop', { value: 4, configurable: true });
      Object.defineProperty(cards[1], 'offsetTop', { value: 59, configurable: true });
      viewport.scrollTo = () => {
        /* simulate async smooth scroll */
      };

      const prevBtn = screen.getByRole('button', { name: 'Newer message' });
      const nextBtn = screen.getByRole('button', { name: 'Older message' });
      const counter = screen.getByTestId('msg-deck-counter');

      fireEvent.click(nextBtn);
      expect(counter).toHaveTextContent('2/2');
      expect(prevBtn).toBeEnabled();

      // Intermediate scroll frame still near card 0 must not revert activeIndex or disable prevBtn
      viewport.scrollTop = 3;
      fireEvent.scroll(viewport);
      flushRaf();
      expect(counter).toHaveTextContent('2/2');
      expect(prevBtn).toBeEnabled();

      // Rapid click on Newer message transitions cleanly to 1/2
      fireEvent.click(prevBtn);
      expect(counter).toHaveTextContent('1/2');
      expect(nextBtn).toBeEnabled();

      // Manual wheel cancels programmatic lock and syncs immediately from scrollTop
      viewport.scrollTop = 55;
      fireEvent.wheel(viewport);
      fireEvent.scroll(viewport);
      flushRaf();
      expect(counter).toHaveTextContent('2/2');
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancelRaf;
    }
  });

  it('renders focus brackets, knurled ticks, active/3D transforms, and flattens under reduced motion', () => {
    renderDeck(makeCards(['c3', 'c2', 'c1']), 'portrait-deck');
    const root = document.getElementById('test-deck')!;
    expect(root.querySelector('.editorial-msg-deck__focus-window')).toBeInTheDocument();
    expect(root.querySelector('.editorial-msg-deck__ticks')).toBeInTheDocument();
    expect(root.querySelector('.editorial-msg-deck__rail-footer')).toBeInTheDocument();

    const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-deck-card-id]'));
    expect(cards[0]).toHaveAttribute('data-deck-active', 'true');
    expect(cards[0].style.transform).toBe('none');
    expect(cards[1]).toHaveAttribute('data-deck-active', 'false');
    expect(cards[1].style.transform).toContain('perspective(680px)');
    expect(cards[1].style.transform).toContain('rotateX(-26.00deg)');

    // Toggling runtime reduced motion flattens 3D transforms immediately
    act(() => {
      document.documentElement.dataset.reducedMotion = 'true';
    });
    return Promise.resolve().then(() => {
      expect(cards[1].style.transform).toBe('none');
      delete document.documentElement.dataset.reducedMotion;
    });
  });

  it('supports viewport mouse grab-drag scrubbing without hijacking card button clicks', () => {
    const origPointerEvent = (globalThis as { PointerEvent?: typeof PointerEvent }).PointerEvent;
    class MockPointerEvent extends MouseEvent {
      readonly pointerId: number;
      readonly pointerType: string;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
        this.pointerType = init.pointerType ?? 'mouse';
      }
    }
    if (!origPointerEvent) {
      Object.defineProperty(globalThis, 'PointerEvent', {
        value: MockPointerEvent,
        configurable: true,
      });
    }

    try {
      let buttonClicks = 0;
      renderDeck(
        [
          {
            id: 'c2',
            tone: 'accent',
            testId: 'card-c2',
            content: (
              <button
                type="button"
                onClick={() => {
                  buttonClicks += 1;
                }}
              >
                Action
              </button>
            ),
          },
          { id: 'c1', tone: 'default', testId: 'card-c1', content: <p>Older</p> },
        ],
        'portrait-deck',
      );
      const viewport = document.querySelector<HTMLElement>('.editorial-msg-deck__viewport')!;
      const cards = Array.from(
        document.querySelectorAll<HTMLElement>('.editorial-msg-deck__card'),
      );
      Object.defineProperty(cards[0], 'offsetTop', { value: 0, configurable: true });
      Object.defineProperty(cards[1], 'offsetTop', { value: 100, configurable: true });
      const counter = screen.getByTestId('msg-deck-counter');

      // Dragging starting on an inner button does not enter dragging state or break click
      const innerBtn = screen.getByRole('button', { name: 'Action' });
      fireEvent.pointerDown(innerBtn, { pointerId: 2, pointerType: 'mouse', clientY: 120 });
      fireEvent.pointerMove(viewport, { pointerId: 2, pointerType: 'mouse', clientY: 40 });
      expect(viewport).not.toHaveClass('editorial-msg-deck__viewport--dragging');
      fireEvent.pointerUp(innerBtn, { pointerId: 2, pointerType: 'mouse', clientY: 40 });
      fireEvent.click(innerBtn);
      expect(buttonClicks).toBe(1);
      expect(counter).toHaveTextContent('1/2');

      // Dragging on empty card space scrubs scrollTop and snaps to 2/2 on release
      fireEvent.pointerDown(viewport, { pointerId: 3, pointerType: 'mouse', clientY: 180 });
      fireEvent.pointerMove(viewport, { pointerId: 3, pointerType: 'mouse', clientY: 80 });
      expect(viewport).toHaveClass('editorial-msg-deck__viewport--dragging');
      expect(viewport.scrollTop).toBe(100);
      expect(counter).toHaveTextContent('2/2');

      fireEvent.pointerUp(viewport, { pointerId: 3, pointerType: 'mouse', clientY: 80 });
      expect(viewport).not.toHaveClass('editorial-msg-deck__viewport--dragging');
      expect(counter).toHaveTextContent('2/2');
    } finally {
      if (!origPointerEvent) {
        Object.defineProperty(globalThis, 'PointerEvent', {
          value: undefined,
          configurable: true,
        });
      }
    }
  });
});
