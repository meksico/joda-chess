import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { ToastMessage } from '../shared/types';

interface ToastBannerProps {
  toast: ToastMessage | null;
  t: CopyDictionary;
  onDismiss: () => void;
}

const TONE_CLASSES: Record<ToastMessage['tone'], string> = {
  info: 'editorial-toast--info',
  success: 'editorial-toast--success',
  warning: 'editorial-toast--warning',
  error: 'editorial-toast--error',
};

export function ToastBanner({ toast, t, onDismiss }: ToastBannerProps) {
  if (!toast || toast.tone !== 'error') {
    return null;
  }

  return (
    <div
      id={ANCHORS.toastBanner}
      role="status"
      aria-live="polite"
      className={`arena-toast editorial-toast ${TONE_CLASSES[toast.tone]}`}
    >
      <span className="min-w-0 flex-1 truncate">{toast.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t.dismissNotification}
        className="editorial-toast__close"
      >
        ✕
      </button>
    </div>
  );
}
