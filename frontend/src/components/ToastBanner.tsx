import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { ToastMessage } from '../shared/types';

interface ToastBannerProps {
  toast: ToastMessage | null;
  t: CopyDictionary;
  onDismiss: () => void;
}

const TONE_CLASSES: Record<ToastMessage['tone'], string> = {
  info: 'arena-toast--info',
  success: 'arena-toast--success',
  warning: 'arena-toast--warning',
  error: 'arena-toast--error',
};

export function ToastBanner({ toast, t, onDismiss }: ToastBannerProps) {
  if (!toast) {
    return null;
  }

  return (
    <div
      id={ANCHORS.toastBanner}
      role="status"
      aria-live="polite"
      className={`arena-toast fixed bottom-2.5 left-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${TONE_CLASSES[toast.tone]}`}
    >
      <span className="truncate">{toast.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t.dismissNotification}
        className="arena-topbar-pill inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
      >
        ✕
      </button>
    </div>
  );
}
