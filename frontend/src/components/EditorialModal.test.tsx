import { fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { EditorialModal } from './EditorialModal';

describe('EditorialModal (REQ-UX-015)', () => {
  it('portals to document.body by default and supports inline portal={false}', () => {
    const { container, rerender } = render(
      <EditorialModal
        isOpen
        onClose={vi.fn()}
        ariaLabel="Portaled dialog"
        closeAriaLabel="Close portaled dialog"
        title="Portaled Title"
        dialogId="test-portaled-modal"
      >
        <p>Body content</p>
      </EditorialModal>,
    );

    expect(container.querySelector('#test-portaled-modal')).toBeNull();
    const dialog = document.body.querySelector('#test-portaled-modal');
    expect(dialog).not.toBeNull();
    expect(dialog).toHaveClass('arena-modal-card', 'editorial-modal', 'editorial-modal--md');
    expect(dialog).toHaveAttribute('role', 'dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog?.parentElement).toHaveAttribute('data-editorial-modal-backdrop', 'true');
    expect(dialog?.innerHTML).not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);

    rerender(
      <EditorialModal
        isOpen
        portal={false}
        onClose={vi.fn()}
        ariaLabel="Inline dialog"
        closeAriaLabel="Close inline dialog"
        title="Inline Title"
        dialogId="test-inline-modal"
        size="sm"
      >
        <p>Inline content</p>
      </EditorialModal>,
    );

    const inline = container.querySelector('#test-inline-modal');
    expect(inline).not.toBeNull();
    expect(inline).toHaveClass('editorial-modal--sm');
  });

  it('dismisses on backdrop pointerDown without dismissing on interior clicks', () => {
    const onClose = vi.fn();
    render(
      <EditorialModal
        isOpen
        onClose={onClose}
        ariaLabel="Test modal"
        closeAriaLabel="Close modal"
        title="Test"
        backdropId="test-backdrop"
      >
        <button type="button">Inside action</button>
      </EditorialModal>,
    );

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Inside action' }));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.pointerDown(document.getElementById('test-backdrop')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('captures Escape without leaking to bubble listeners and restores focus to triggerRef', () => {
    const bubbleEscape = vi.fn();
    document.addEventListener('keydown', bubbleEscape);

    function Harness() {
      const [open, setOpen] = useState(false);
      const triggerRef = useRef<HTMLButtonElement | null>(null);
      return (
        <div>
          <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
            Open modal
          </button>
          <EditorialModal
            isOpen={open}
            onClose={() => setOpen(false)}
            ariaLabel="Focus modal"
            closeAriaLabel="Close focus modal"
            title="Focus"
            triggerRef={triggerRef}
          >
            <p>Content</p>
          </EditorialModal>
        </div>
      );
    }

    try {
      render(<Harness />);
      const trigger = screen.getByRole('button', { name: 'Open modal' });
      fireEvent.click(trigger);
      expect(screen.getByRole('dialog', { name: 'Focus modal' })).toBeInTheDocument();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Focus modal' })).toBeNull();
      expect(bubbleEscape).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(trigger);
    } finally {
      document.removeEventListener('keydown', bubbleEscape);
    }
  });

  it('blocks close button, backdrop click, and Escape when closeDisabled is true', () => {
    const onClose = vi.fn();
    render(
      <EditorialModal
        isOpen
        onClose={onClose}
        closeDisabled
        ariaLabel="Busy modal"
        closeAriaLabel="Close busy modal"
        title="Saving"
        backdropId="busy-backdrop"
      >
        <p>Please wait</p>
      </EditorialModal>,
    );

    const closeBtn = screen.getByRole('button', { name: 'Close busy modal' });
    expect(closeBtn).toBeDisabled();
    fireEvent.click(closeBtn);
    fireEvent.pointerDown(document.getElementById('busy-backdrop')!);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('dismisses only the topmost stacked modal on each Escape and backdrop click', () => {
    const closeLower = vi.fn();
    const closeUpper = vi.fn();

    const { rerender } = render(
      <>
        <EditorialModal
          isOpen
          onClose={closeLower}
          ariaLabel="Lower modal"
          closeAriaLabel="Close lower"
          title="Lower"
          backdropId="lower-backdrop"
        >
          <p>Lower body</p>
        </EditorialModal>
        <EditorialModal
          isOpen
          onClose={closeUpper}
          ariaLabel="Upper modal"
          closeAriaLabel="Close upper"
          title="Upper"
          backdropId="upper-backdrop"
        >
          <p>Upper body</p>
        </EditorialModal>
      </>,
    );

    fireEvent.pointerDown(document.getElementById('lower-backdrop')!);
    expect(closeLower).not.toHaveBeenCalled();
    expect(closeUpper).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(closeLower).not.toHaveBeenCalled();
    expect(closeUpper).toHaveBeenCalledTimes(2);

    rerender(
      <>
        <EditorialModal
          isOpen
          onClose={closeLower}
          ariaLabel="Lower modal"
          closeAriaLabel="Close lower"
          title="Lower"
          backdropId="lower-backdrop"
        >
          <p>Lower body</p>
        </EditorialModal>
        <EditorialModal
          isOpen={false}
          onClose={closeUpper}
          ariaLabel="Upper modal"
          closeAriaLabel="Close upper"
          title="Upper"
          backdropId="upper-backdrop"
        >
          <p>Upper body</p>
        </EditorialModal>
      </>,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(closeLower).toHaveBeenCalledTimes(1);
  });
});
