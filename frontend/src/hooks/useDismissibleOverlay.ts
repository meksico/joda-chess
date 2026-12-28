import { useEffect, type RefObject } from 'react';

interface UseDismissibleOverlayParams {
  isOpen: boolean;
  onClose: () => void;
  containerRef: RefObject<HTMLElement | null>;
  triggerRef?: RefObject<HTMLElement | null>;
  captureEscape?: boolean;
  topmostOnly?: boolean;
}

function isTopmostEditorialModal(container: HTMLElement | null): boolean {
  const modals = document.querySelectorAll<HTMLElement>('[data-editorial-modal="true"]');
  if (modals.length === 0 || !container) {
    return true;
  }
  const topModal = modals[modals.length - 1];
  return topModal === container || container.contains(topModal);
}

/**
 * Dismisses popovers, dialogs, and menus on outside pointer click or Escape key (RULE-OVERLAY-DISMISS).
 */
export function useDismissibleOverlay({
  isOpen,
  onClose,
  containerRef,
  triggerRef,
  captureEscape = false,
  topmostOnly = false,
}: UseDismissibleOverlayParams): void {
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (topmostOnly && !isTopmostEditorialModal(containerRef.current)) {
        return;
      }
      const target = event.target as Node | null;
      if (!target) {
        return;
      }
      if (containerRef.current?.contains(target)) {
        return;
      }
      if (triggerRef?.current?.contains(target)) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (topmostOnly && !isTopmostEditorialModal(containerRef.current)) {
        return;
      }
      event.preventDefault();
      if (captureEscape) {
        event.stopPropagation();
      }
      onClose();
      triggerRef?.current?.focus();
    };

    const useCapture = Boolean(captureEscape);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, useCapture);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, useCapture);
    };
  }, [isOpen, onClose, containerRef, triggerRef, captureEscape, topmostOnly]);
}
