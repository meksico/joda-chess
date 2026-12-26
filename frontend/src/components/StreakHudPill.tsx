import { useCallback, useRef, useState } from 'react';
import { isTodayQualified } from '../domain/gamification';
import { useDismissibleOverlay } from '../hooks/useDismissibleOverlay';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { GamificationSummaryResponse } from '../shared/types';

export interface StreakHudPillProps {
  t: CopyDictionary;
  summary: GamificationSummaryResponse | null;
  onOpenBadges: () => void;
  onOpenSettings: () => void;
  variant?: 'default' | 'editorial';
}

export function StreakHudPill({
  t,
  summary,
  onOpenBadges,
  onOpenSettings,
  variant = 'default',
}: StreakHudPillProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const closePopover = useCallback(() => setOpen(false), []);

  useDismissibleOverlay({
    isOpen: open,
    onClose: closePopover,
    containerRef: popoverRef,
    triggerRef,
  });

  const g = t.gamification;
  const streak = summary?.streak.currentDailyStreak ?? 0;
  const longest = summary?.streak.longestDailyStreak ?? 0;
  const shields = summary?.streak.streakShieldsAvailable ?? 0;
  const qualifiedToday = isTodayQualified(summary);
  const reboundActive = summary?.streak.reboundWeekActive ?? false;
  const reboundDone = summary?.streak.reboundQualifiedDays ?? 0;
  const pausedPeak = summary?.streak.pausedPeakStreak ?? 0;
  const minutesToday = summary?.streak.dailyActiveMinutesToday ?? 0;
  const dailyGoalMin = summary?.dailyGoalMin ?? 20;
  const ratio = summary?.streak.weeklyLoopRatio ?? {
    curriculumPct: 0,
    rapidPct: 0,
    reviewPct: 0,
    balanced: false,
    phase1GraceActive: true,
    totalActiveMinutes7d: 0,
  };
  const weeklyCadenceStreak = summary?.streak.weeklyCadenceStreak ?? 0;
  const unlockedCount = summary?.unlockedCount ?? 0;
  const totalBadges = summary?.totalBadges ?? 32;
  const fatigueCapReached = summary?.streak.fatigueCapReachedToday ?? false;
  const fatigueWarning = summary?.streak.fatigueWarningActive ?? false;

  const isEditorial = variant === 'editorial';
  const pillAccentClass = fatigueCapReached
    ? 'arena-topbar-pill--danger'
    : fatigueWarning
      ? 'arena-topbar-pill--warning'
      : qualifiedToday
        ? 'arena-topbar-pill--success'
        : 'arena-topbar-pill';
  const editorialModifier = fatigueCapReached
    ? 'editorial-streak-pill--danger'
    : fatigueWarning
      ? 'editorial-streak-pill--warning'
      : qualifiedToday
        ? 'editorial-streak-pill--qualified'
        : '';

  const curWidth = Math.max(0, Math.min(100, Math.round(ratio.curriculumPct)));
  const rapWidth = Math.max(0, Math.min(100 - curWidth, Math.round(ratio.rapidPct)));
  const revWidth = Math.max(0, Math.min(100 - curWidth - rapWidth, Math.round(ratio.reviewPct)));

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        id={ANCHORS.streakHudPill}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={ANCHORS.streakHudPopover}
        aria-label={g.streakPillAria(streak, shields)}
        data-qualified={qualifiedToday ? 'true' : 'false'}
        data-variant={isEditorial ? 'editorial' : undefined}
        className={
          isEditorial
            ? `editorial-streak-pill ${editorialModifier}`.trim()
            : `inline-flex min-h-[26px] md:min-h-[30px] shrink-0 items-center gap-1 rounded-full px-1.5 sm:px-2 text-[10px] font-bold transition-colors ${pillAccentClass}`
        }
      >
        <span aria-hidden="true">🔥</span>
        <span>{streak}</span>
        {isEditorial ? (
          <span aria-hidden="true" className="editorial-streak-pill__divider">
            |
          </span>
        ) : (
          <span aria-hidden="true" className="text-white/45">
            ·
          </span>
        )}
        <span aria-hidden="true">🛡️</span>
        <span>{shields}</span>
      </button>

      {open && (
        <div
          ref={popoverRef}
          id={ANCHORS.streakHudPopover}
          role="dialog"
          aria-label={g.streakPopoverTitle}
          className={
            isEditorial
              ? 'arena-popover-card editorial-popover fixed top-[56px] right-2 z-40 flex w-[min(18rem,calc(100vw-1rem))] max-h-[calc(100dvh-4rem)] flex-col gap-2 overflow-y-auto p-2.5'
              : 'arena-popover-card fixed top-10 md:top-12 right-2 z-40 flex w-[min(18rem,calc(100vw-1rem))] max-h-[calc(100dvh-3rem)] flex-col gap-2 overflow-y-auto rounded-xl p-2.5'
          }
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span aria-hidden="true">🔥</span>
              <span className="arena-text truncate text-xs font-extrabold">
                {g.streakPopoverTitle}
              </span>
            </div>
            <button
              type="button"
              onClick={closePopover}
              aria-label={g.closeStreakPopoverAria}
              className="arena-btn rounded-md px-2 py-0.5 text-[10px] font-bold"
            >
              ✕
            </button>
          </div>

          <div className="arena-surface-subtle flex items-center justify-between gap-1.5 rounded-lg px-2 py-1 text-[10px]">
            <span
              className={`rounded-full border px-1.5 py-0.5 font-bold ${
                qualifiedToday ? 'arena-card--success' : 'arena-card--info'
              }`}
            >
              {qualifiedToday ? `✓ ${g.todayQualifiedBadge}` : g.todayPendingBadge}
            </span>
            <span className="arena-text-soft truncate">
              {g.todayMinutesLabel(minutesToday, dailyGoalMin)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="arena-surface-card rounded-lg px-1.5 py-1">
              <div className="arena-text-muted text-[9px] font-semibold">
                {g.currentStreakLabel}
              </div>
              <div className="arena-text-warning text-sm font-extrabold">{streak}d</div>
            </div>
            <div className="arena-surface-card rounded-lg px-1.5 py-1">
              <div className="arena-text-muted text-[9px] font-semibold">
                {g.longestStreakLabel}
              </div>
              <div className="arena-text text-sm font-extrabold">{longest}d</div>
            </div>
            <div className="arena-surface-card rounded-lg px-1.5 py-1">
              <div className="arena-text-muted text-[9px] font-semibold">{g.shieldsLabel}</div>
              <div className="arena-text-info text-sm font-extrabold">
                {g.shieldsValue(shields, 2)}
              </div>
            </div>
          </div>

          {reboundActive && (
            <div
              role="status"
              className="arena-card--warning rounded-lg border px-2 py-1 text-[10px] leading-snug font-semibold"
            >
              {g.reboundWeekBanner(reboundDone, 5, pausedPeak)}
            </div>
          )}

          <div
            id={ANCHORS.streakHudCadence}
            className="arena-surface-subtle flex flex-col gap-1 rounded-lg p-2"
          >
            <div className="flex items-center justify-between gap-1 text-[10px]">
              <span className="arena-text font-bold">{g.weeklyCadenceTitle}</span>
              <span
                className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${
                  ratio.balanced
                    ? 'arena-card--success'
                    : ratio.phase1GraceActive
                      ? 'arena-card--purple'
                      : 'arena-panel-badge'
                }`}
              >
                {ratio.balanced
                  ? g.cadenceBalancedBadge
                  : ratio.phase1GraceActive
                    ? g.cadencePhase1GraceBadge
                    : g.cadenceBuildingBadge}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="arena-progress-track flex h-2 w-full overflow-hidden rounded-full"
            >
              <span className="bg-sky-500" style={{ width: `${curWidth}%` }} />
              <span className="bg-emerald-500" style={{ width: `${rapWidth}%` }} />
              <span className="bg-amber-500" style={{ width: `${revWidth}%` }} />
            </div>
            <div className="arena-text-soft flex items-center justify-between gap-1 text-[9px]">
              <span>
                {g.cadenceSegments.curriculum} {Math.round(ratio.curriculumPct)}%
              </span>
              <span>
                {g.cadenceSegments.rapid} {Math.round(ratio.rapidPct)}%
              </span>
              <span>
                {g.cadenceSegments.review} {Math.round(ratio.reviewPct)}%
              </span>
            </div>
            <div className="arena-text-muted flex items-center justify-between text-[9px]">
              <span>{g.cadenceWeeksLabel(weeklyCadenceStreak)}</span>
              <span>{summary?.timezone ?? 'UTC'}</span>
            </div>
          </div>

          <p className="arena-text-muted m-0 text-[9px] leading-snug">{g.todayRuleHint}</p>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                closePopover();
                onOpenBadges();
              }}
              className="arena-btn--active-warning min-h-[30px] rounded-lg px-2 py-1 text-[10px] font-bold"
            >
              {g.openBadgesBtn(unlockedCount, totalBadges)}
            </button>
            <button
              type="button"
              onClick={() => {
                closePopover();
                onOpenSettings();
              }}
              className="arena-btn min-h-[30px] rounded-lg px-2 py-1 text-[10px] font-bold"
            >
              ⚙️ {g.openSettingsBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
