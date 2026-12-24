import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  MOVE12_CHECKIN_DURATION_SEC,
  MOVE12_MAX_IMBALANCES,
  toggleMove12Imbalance,
  type Move12CheckInCapture,
  type Move12TriggerMove,
} from '../domain/move12CheckIn';
import { SILMAN_IMBALANCE_KEYS, type SilmanImbalanceKey } from '../domain/selfReview';
import { useDismissibleOverlay } from '../hooks/useDismissibleOverlay';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';

export type Move12DismissReason = 'dismissed' | 'timeout';

export interface Move12CheckInModalProps {
  t: CopyDictionary;
  isOpen: boolean;
  triggerMove: Move12TriggerMove;
  currentMove: number;
  currentFen: string;
  initialCapture?: Move12CheckInCapture | null;
  durationSec?: number;
  onSubmit: (capture: Move12CheckInCapture) => void;
  onDismiss: (reason: Move12DismissReason) => void;
}

const SWIPE_DISMISS_THRESHOLD_PX = 72;
const SWIPE_FAST_VELOCITY_PX_PER_MS = 0.55;

export function Move12CheckInModal({
  t,
  isOpen,
  triggerMove,
  currentMove,
  currentFen,
  initialCapture = null,
  durationSec = MOVE12_CHECKIN_DURATION_SEC,
  onSubmit,
  onDismiss,
}: Move12CheckInModalProps) {
  const [selectedImbalances, setSelectedImbalances] = useState<SilmanImbalanceKey[]>(
    initialCapture?.imbalances ?? [],
  );
  const [plan, setPlan] = useState<string>(initialCapture?.plan ?? '');
  const [secondsLeft, setSecondsLeft] = useState<number>(durationSec);
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const swipeHandleRef = useRef<HTMLDivElement | null>(null);
  const selectedRef = useRef<SilmanImbalanceKey[]>(selectedImbalances);
  const planRef = useRef<string>(plan);
  const secondsLeftRef = useRef<number>(secondsLeft);
  const settledRef = useRef<boolean>(false);

  selectedRef.current = selectedImbalances;
  planRef.current = plan;
  secondsLeftRef.current = secondsLeft;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    settledRef.current = false;
    setSelectedImbalances(initialCapture?.imbalances ?? []);
    setPlan(initialCapture?.plan ?? '');
    setSecondsLeft(durationSec);
    setDragOffsetY(0);
    setIsDragging(false);
  }, [durationSec, initialCapture, isOpen]);

  const handleDismiss = useCallback(
    (reason: Move12DismissReason) => {
      if (settledRef.current) {
        return;
      }
      settledRef.current = true;
      onDismiss(reason);
    },
    [onDismiss],
  );

  const commitSubmission = useCallback(
    (imbalances: readonly SilmanImbalanceKey[], rawPlan: string, remainingSec: number) => {
      if (settledRef.current) {
        return;
      }
      settledRef.current = true;
      const elapsedSec = Math.max(0, Math.min(durationSec, durationSec - remainingSec));
      onSubmit({
        imbalances: Array.from(new Set(imbalances)).slice(0, MOVE12_MAX_IMBALANCES),
        plan: rawPlan.trim(),
        triggerMove,
        capturedAtMove: Math.max(1, currentMove),
        capturedFen: currentFen,
        capturedAtIso: new Date().toISOString(),
        elapsedSec,
      });
    },
    [currentFen, currentMove, durationSec, onSubmit, triggerMove],
  );

  // RULE-OVERLAY-DISMISS: close on click outside container or Escape key
  useDismissibleOverlay({
    isOpen,
    onClose: () => handleDismiss('dismissed'),
    containerRef: dialogRef,
  });

  // Live 60s check-in countdown (auto-submits selected tags or dismisses cleanly at 0s)
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const timerId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId);
          if (selectedRef.current.length > 0) {
            commitSubmission(selectedRef.current, planRef.current, 0);
          } else {
            handleDismiss('timeout');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      window.clearInterval(timerId);
    };
  }, [commitSubmission, handleDismiss, isOpen]);

  // RULE-BOTTOM-SHEET-SWIPE: real-time pointer/touch drag dismissal on top grab handle + header
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const handleEl = swipeHandleRef.current;
    if (!handleEl) {
      return undefined;
    }

    let startY: number | null = null;
    let startTime = 0;
    let lastDeltaY = 0;

    const beginDrag = (clientY: number, target: EventTarget | null) => {
      if (target instanceof HTMLElement && target.closest('button, input, textarea, select, a')) {
        return;
      }
      startY = clientY;
      startTime = Date.now();
      lastDeltaY = 0;
      setIsDragging(true);
    };

    const moveDrag = (clientY: number) => {
      if (startY === null) {
        return;
      }
      const deltaY = Math.max(0, clientY - startY);
      lastDeltaY = deltaY;
      setDragOffsetY(deltaY);
    };

    const endDrag = () => {
      if (startY === null) {
        return;
      }
      const elapsedMs = Math.max(1, Date.now() - startTime);
      const velocity = lastDeltaY / elapsedMs;
      startY = null;
      setIsDragging(false);
      if (
        lastDeltaY >= SWIPE_DISMISS_THRESHOLD_PX ||
        (lastDeltaY >= 32 && velocity >= SWIPE_FAST_VELOCITY_PX_PER_MS)
      ) {
        setDragOffsetY(0);
        handleDismiss('dismissed');
      } else {
        setDragOffsetY(0);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') {
        return;
      }
      beginDrag(event.clientY, event.target);
    };
    const onPointerMove = (event: PointerEvent) => {
      moveDrag(event.clientY);
    };
    const onPointerUp = () => {
      endDrag();
    };
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length > 0) {
        beginDrag(event.touches[0].clientY, event.target);
      }
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 0) {
        moveDrag(event.touches[0].clientY);
      }
    };
    const onTouchEnd = () => {
      endDrag();
    };

    handleEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    handleEl.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);

    return () => {
      handleEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      handleEl.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [handleDismiss, isOpen]);

  if (!isOpen) {
    return null;
  }

  const m = t.move12;
  const lowTime = secondsLeft <= 15;
  const canSubmit = selectedImbalances.length >= 1;

  const handleToggleImbalance = (key: SilmanImbalanceKey) => {
    setSelectedImbalances((prev) => toggleMove12Imbalance(prev, key, MOVE12_MAX_IMBALANCES));
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }
    commitSubmission(selectedImbalances, plan, secondsLeftRef.current);
  };

  return (
    <div className="arena-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-2">
      <div
        ref={dialogRef}
        id={ANCHORS.move12CheckinModal}
        role="dialog"
        aria-modal="true"
        aria-label={m.modalAria}
        data-trigger-move={String(triggerMove)}
        data-current-move={String(currentMove)}
        data-seconds-left={String(secondsLeft)}
        style={{
          transform: dragOffsetY > 0 ? `translate3d(0, ${dragOffsetY}px, 0)` : undefined,
          transition: isDragging ? 'none' : 'transform 160ms ease-out',
        }}
        className="arena-modal-card flex max-h-[calc(100dvh-0.75rem)] w-full max-w-lg flex-col gap-2 overflow-y-auto rounded-2xl p-2.5 sm:p-3"
      >
        {/* Top grab-handle & header region (supports touch/pointer swipe-down dismissal) */}
        <div
          ref={swipeHandleRef}
          data-testid="move12-swipe-header"
          className="arena-divider flex flex-col gap-1 border-b pb-1.5"
        >
          <div className="arena-drag-handle mx-auto h-1 w-10 rounded-full" aria-hidden="true" />
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span aria-hidden="true">🧭</span>
              <h2 className="arena-text-warning m-0 truncate text-xs font-extrabold sm:text-sm">
                {m.modalTitle}
              </h2>
              <span className="arena-panel-badge rounded px-1.5 py-0.5 text-[10px] font-bold">
                {m.moveBadge(currentMove)}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <span
                role="timer"
                data-testid="move12-countdown"
                aria-label={m.countdownAria(secondsLeft)}
                className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
                  lowTime ? 'arena-card--danger' : 'arena-card--warning'
                }`}
              >
                ⏱ {m.countdownLabel(secondsLeft)}
              </span>
              <button
                type="button"
                onClick={() => handleDismiss('dismissed')}
                aria-label={m.closeAria}
                className="arena-btn inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
              >
                ✕
              </button>
            </div>
          </div>
          <p className="arena-panel-accent m-0 text-[10px] font-semibold">{m.clockPausedNotice}</p>
        </div>

        <form onSubmit={handleFormSubmit} className="flex min-w-0 flex-col gap-2">
          {/* Step 1: Top 2 Silman Imbalances */}
          <div className="flex min-w-0 flex-col gap-1">
            <span className="arena-text-soft text-[11px] font-bold">
              {m.imbalancesPrompt(selectedImbalances.length, MOVE12_MAX_IMBALANCES)}
            </span>
            <div
              role="group"
              aria-label={m.imbalancesGroupAria}
              className="flex flex-wrap gap-1"
            >
              {SILMAN_IMBALANCE_KEYS.map((key) => {
                const selected = selectedImbalances.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    data-move12-imbalance={key}
                    onClick={() => handleToggleImbalance(key)}
                    className={`min-h-[28px] rounded-lg px-2 py-0.5 text-[10px] font-bold transition-colors ${
                      selected ? 'arena-chip--selected' : 'arena-chip'
                    }`}
                  >
                    {t.selfReview.imbalanceLabels[key]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Concrete Strategic Plan */}
          <div className="flex min-w-0 flex-col gap-1">
            <label
              htmlFor={ANCHORS.move12CheckinPlan}
              className="arena-text-soft text-[11px] font-bold"
            >
              {m.planLabel}
            </label>
            <textarea
              id={ANCHORS.move12CheckinPlan}
              rows={2}
              maxLength={280}
              value={plan}
              onChange={(event) => setPlan(event.target.value)}
              placeholder={m.planPlaceholder}
              className="arena-input w-full min-w-0 resize-none rounded-lg px-2.5 py-1.5 text-xs"
            />
          </div>

          {/* Footer Actions */}
          <div className="arena-divider flex flex-wrap items-center justify-end gap-1.5 border-t pt-1.5">
            <button
              type="button"
              onClick={() => handleDismiss('dismissed')}
              className="arena-btn min-h-[32px] rounded-lg px-3 text-[11px] font-bold"
            >
              {m.skipBtn}
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="arena-btn--primary min-h-[32px] rounded-lg px-3 text-[11px] font-extrabold disabled:opacity-50"
            >
              {m.submitBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
