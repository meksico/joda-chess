import { useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useDismissibleOverlay } from '../hooks/useDismissibleOverlay';

export type EditorialModalSize = 'sm' | 'md' | 'lg';

export interface EditorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  ariaLabel: string;
  closeAriaLabel: string;
  closeDisabled?: boolean;
  title?: ReactNode;
  titleIcon?: ReactNode;
  titleMeta?: ReactNode;
  headerExtra?: ReactNode;
  customHeader?: ReactNode;
  subHeader?: ReactNode;
  footer?: ReactNode;
  backdropId?: string;
  dialogId?: string;
  dialogTestId?: string;
  dialogRole?: 'dialog' | 'alertdialog';
  dialogClassName?: string;
  backdropClassName?: string;
  bodyClassName?: string;
  dialogStyle?: CSSProperties;
  dataAttrs?: Readonly<Record<string, string | undefined>>;
  size?: EditorialModalSize;
  portal?: boolean;
  wrapBody?: boolean;
  triggerRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/**
 * Shared 0px-radius centered modal with dimmed backdrop, capture-phase Escape,
 * topmost stack guarding, and finger-friendly 44px close button (REQ-UX-015).
 */
export function EditorialModal({
  isOpen,
  onClose,
  ariaLabel,
  closeAriaLabel,
  closeDisabled = false,
  title,
  titleIcon,
  titleMeta,
  headerExtra,
  customHeader,
  subHeader,
  footer,
  backdropId,
  dialogId,
  dialogTestId,
  dialogRole = 'dialog',
  dialogClassName,
  backdropClassName,
  bodyClassName,
  dialogStyle,
  dataAttrs,
  size = 'md',
  portal = true,
  wrapBody = true,
  triggerRef,
  children,
}: EditorialModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useDismissibleOverlay({
    isOpen,
    onClose: () => {
      if (!closeDisabled) {
        onClose();
      }
    },
    containerRef: dialogRef,
    triggerRef,
    captureEscape: true,
    topmostOnly: true,
  });

  if (!isOpen) {
    return null;
  }

  const resolvedDataAttrs: Record<string, string> = {};
  if (dataAttrs) {
    for (const [key, value] of Object.entries(dataAttrs)) {
      if (value !== undefined) {
        resolvedDataAttrs[key] = value;
      }
    }
  }

  const backdropCls = `arena-modal-backdrop editorial-modal-backdrop${
    backdropClassName ? ` ${backdropClassName}` : ''
  }`;
  const dialogCls = `arena-modal-card editorial-modal editorial-modal--${size}${
    dialogClassName ? ` ${dialogClassName}` : ''
  }`;
  const bodyCls = `editorial-modal__body${bodyClassName ? ` ${bodyClassName}` : ''}`;

  const modalNode = (
    <div id={backdropId} data-editorial-modal-backdrop="true" className={backdropCls}>
      <div
        ref={dialogRef}
        id={dialogId}
        data-testid={dialogTestId}
        data-editorial-modal="true"
        role={dialogRole}
        aria-modal="true"
        aria-label={ariaLabel}
        style={dialogStyle}
        {...resolvedDataAttrs}
        className={dialogCls}
      >
        {customHeader !== undefined ? (
          customHeader
        ) : (
          <div className="editorial-modal__head">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {titleIcon !== undefined && (
                <span aria-hidden="true" className="inline-flex shrink-0 items-center text-sm">
                  {titleIcon}
                </span>
              )}
              {title !== undefined && (
                <h2 className="editorial-display editorial-modal__title">{title}</h2>
              )}
              {titleMeta}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {headerExtra}
              <button
                type="button"
                disabled={closeDisabled}
                onClick={onClose}
                aria-label={closeAriaLabel}
                className="editorial-modal__close disabled:opacity-60"
              >
                ✕
              </button>
            </div>
          </div>
        )}
        {subHeader}
        {wrapBody ? <div className={bodyCls}>{children}</div> : children}
        {footer !== undefined && <div className="editorial-modal__footer">{footer}</div>}
      </div>
    </div>
  );

  if (portal && typeof document !== 'undefined') {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
}
