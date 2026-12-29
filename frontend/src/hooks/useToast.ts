import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastMessage, ToastTone } from '../shared/types';

const AUTO_DISMISS_MS = 4500;

export function useToast(): {
  toast: ToastMessage | null;
  showToast: (message: string, tone?: ToastTone) => void;
  dismissToast: () => void;
} {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timerRef = useRef<number | null>(null);
  const nextIdRef = useRef<number>(1);

  const clearExistingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearExistingTimer();
    setToast(null);
  }, [clearExistingTimer]);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      // REQ-UX-021: Display error toasts only; non-error calls must not clear active errors.
      if (tone !== 'error') {
        return;
      }
      clearExistingTimer();
      const id = nextIdRef.current++;
      setToast({ id, message, tone });
      timerRef.current = window.setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
      }, AUTO_DISMISS_MS);
    },
    [clearExistingTimer],
  );

  useEffect(() => clearExistingTimer, [clearExistingTimer]);

  return { toast, showToast, dismissToast };
}
