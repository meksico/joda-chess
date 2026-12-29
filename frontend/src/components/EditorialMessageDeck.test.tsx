import { fireEvent, render, screen } from '@testing-library/react';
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
});
