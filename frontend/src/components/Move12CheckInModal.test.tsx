import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import { Move12CheckInModal } from './Move12CheckInModal';

describe('Move12CheckInModal (IM-4.4.5, REQ-IMB-003)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('caps imbalance selection at top 2, submits imbalances + plan, and exposes BEM landmark', () => {
    const onSubmit = vi.fn();
    const onDismiss = vi.fn();

    render(
      <Move12CheckInModal
        t={COPY.en}
        isOpen
        triggerMove={12}
        currentMove={12}
        currentFen="8/8/8/8/8/8/8/8 w - - 0 1"
        onSubmit={onSubmit}
        onDismiss={onDismiss}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: COPY.en.move12.modalAria });
    expect(dialog.id).toBe(ANCHORS.move12CheckinModal);
    expect(screen.getByTestId('move12-countdown')).toHaveTextContent('60s');

    const submitBtn = screen.getByRole('button', { name: COPY.en.move12.submitBtn });
    expect(submitBtn).toBeDisabled();

    // Select 3 imbalances -> slides oldest out so only last 2 remain active
    fireEvent.click(screen.getByRole('button', { name: COPY.en.selfReview.imbalanceLabels.minor_pieces }));
    fireEvent.click(screen.getByRole('button', { name: COPY.en.selfReview.imbalanceLabels.pawn_structure }));
    fireEvent.click(screen.getByRole('button', { name: COPY.en.selfReview.imbalanceLabels.space }));

    expect(
      screen.getByRole('button', { name: COPY.en.selfReview.imbalanceLabels.minor_pieces }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.getByRole('button', { name: COPY.en.selfReview.imbalanceLabels.pawn_structure }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: COPY.en.selfReview.imbalanceLabels.space }),
    ).toHaveAttribute('aria-pressed', 'true');

    const planInput = screen.getByLabelText(COPY.en.move12.planLabel);
    expect(planInput.id).toBe(ANCHORS.move12CheckinPlan);
    fireEvent.change(planInput, { target: { value: 'Push e5 and target f7.' } });

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('move12-countdown')).toHaveTextContent('55s');

    fireEvent.click(submitBtn);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      imbalances: ['pawn_structure', 'space'],
      plan: 'Push e5 and target f7.',
      triggerMove: 12,
      capturedAtMove: 12,
      elapsedSec: 5,
    });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('dismisses cleanly on Escape key and on backdrop click-outside (RULE-OVERLAY-DISMISS)', () => {
    const onSubmit = vi.fn();
    const onDismiss = vi.fn();

    const { rerender } = render(
      <Move12CheckInModal
        t={COPY.en}
        isOpen
        triggerMove={10}
        currentMove={10}
        currentFen="8/8/8/8/8/8/8/8 w - - 0 1"
        onSubmit={onSubmit}
        onDismiss={onDismiss}
      />,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledWith('dismissed');

    onDismiss.mockClear();
    rerender(
      <Move12CheckInModal
        t={COPY.en}
        isOpen={false}
        triggerMove={10}
        currentMove={10}
        currentFen="8/8/8/8/8/8/8/8 w - - 0 1"
        onSubmit={onSubmit}
        onDismiss={onDismiss}
      />,
    );
    rerender(
      <Move12CheckInModal
        t={COPY.en}
        isOpen
        triggerMove={10}
        currentMove={10}
        currentFen="8/8/8/8/8/8/8/8 w - - 0 1"
        onSubmit={onSubmit}
        onDismiss={onDismiss}
      />,
    );

    fireEvent.pointerDown(document.body);
    expect(onDismiss).toHaveBeenCalledWith('dismissed');
  });

  it('auto-dismisses on 60s timeout when empty and auto-submits if imbalances were tagged', () => {
    const onSubmit = vi.fn();
    const onDismiss = vi.fn();

    const { unmount } = render(
      <Move12CheckInModal
        t={COPY.uk}
        isOpen
        triggerMove={12}
        currentMove={12}
        currentFen="8/8/8/8/8/8/8/8 w - - 0 1"
        durationSec={3}
        onSubmit={onSubmit}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByRole('dialog', { name: COPY.uk.move12.modalAria })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onDismiss).toHaveBeenCalledWith('timeout');
    expect(onSubmit).not.toHaveBeenCalled();

    unmount();
    onSubmit.mockClear();
    onDismiss.mockClear();

    render(
      <Move12CheckInModal
        t={COPY.en}
        isOpen
        triggerMove={12}
        currentMove={12}
        currentFen="8/8/8/8/8/8/8/8 w - - 0 1"
        durationSec={2}
        onSubmit={onSubmit}
        onDismiss={onDismiss}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: COPY.en.selfReview.imbalanceLabels.initiative }));
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].imbalances).toEqual(['initiative']);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('supports swipe-down gesture tracking and threshold dismissal (RULE-BOTTOM-SHEET-SWIPE)', () => {
    const onSubmit = vi.fn();
    const onDismiss = vi.fn();

    render(
      <Move12CheckInModal
        t={COPY.en}
        isOpen
        triggerMove={12}
        currentMove={12}
        currentFen="8/8/8/8/8/8/8/8 w - - 0 1"
        onSubmit={onSubmit}
        onDismiss={onDismiss}
      />,
    );

    const handle = screen.getByTestId('move12-swipe-header');
    const dialog = screen.getByRole('dialog');

    fireEvent.touchStart(handle, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(window, { touches: [{ clientY: 140 }] });
    expect(dialog.style.transform).toBe('translate3d(0, 40px, 0)');

    // Slow release below threshold snaps back without closing
    act(() => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.touchEnd(window);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(dialog.style.transform).toBe('');

    // Drag past threshold dismisses cleanly
    fireEvent.touchStart(handle, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(window, { touches: [{ clientY: 200 }] });
    fireEvent.touchEnd(window);
    expect(onDismiss).toHaveBeenCalledWith('dismissed');
  });

  it('enforces editorial 0px modal chrome, display title, tabular timer, and chips (#158)', () => {
    render(
      <Move12CheckInModal
        t={COPY.en}
        isOpen
        triggerMove={12}
        currentMove={12}
        currentFen="8/8/8/8/8/8/8/8 w - - 0 1"
        onSubmit={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('editorial-modal', 'editorial-move12-modal');
    expect(dialog.querySelector('h2')).toHaveClass('editorial-display');
    expect(screen.getByTestId('move12-countdown')).toHaveClass('editorial-tabular');
    expect(dialog.querySelector('.editorial-imbalance-chip')).not.toBeNull();
    expect(dialog.innerHTML).not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);
  });
});
