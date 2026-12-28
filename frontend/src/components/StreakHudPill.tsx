import { useCallback, useRef, useState } from 'react';
import { isTodayQualified } from '../domain/gamification';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { GamificationSummaryResponse } from '../shared/types';
import { EditorialModal } from './EditorialModal';
import { UiIcon } from './UiIcon';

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

  const closePopover = useCallback(() => setOpen(false), []);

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
        <UiIcon name="flame" size="sm" />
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
        <UiIcon name="shield" size="sm" />
        <span>{shields}</span>
      </button>

      <EditorialModal
        isOpen={open}
        onClose={closePopover}
        dialogId={ANCHORS.streakHudPopover}
        title={g.streakPopoverTitle}
        titleIcon={<UiIcon name="flame" size="md" />}
        ariaLabel={g.streakPopoverTitle}
        closeAriaLabel={g.closeStreakPopoverAria}
        triggerRef={triggerRef}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                closePopover();
                onOpenBadges();
              }}
              className="arena-btn--active-warning editorial-modal__footer-btn"
            >
              {g.openBadgesBtn(unlockedCount, totalBadges)}
            </button>
            <button
              type="button"
              onClick={() => {
                closePopover();
                onOpenSettings();
              }}
              className="arena-btn editorial-modal__footer-btn"
            >
              <UiIcon name="settings" size="sm" />
              <span>{g.openSettingsBtn}</span>
            </button>
          </>
        }
      >
        <div className="arena-surface-subtle flex items-center justify-between gap-2 px-2.5 py-2 text-[11px]">
          <span
            className={`border px-2 py-0.5 font-bold ${
              qualifiedToday ? 'arena-card--success' : 'arena-card--info'
            }`}
          >
            {qualifiedToday ? `✓ ${g.todayQualifiedBadge}` : g.todayPendingBadge}
          </span>
          <span className="arena-text-soft truncate editorial-tabular">
            {g.todayMinutesLabel(minutesToday, dailyGoalMin)}
          </span>
        </div>

        <div className="editorial-streak-kpis text-center">
          <div className="arena-surface-card px-2 py-2">
            <div className="arena-text-muted text-[9.5px] font-semibold">
              {g.currentStreakLabel}
            </div>
            <div className="arena-text-warning text-base font-extrabold editorial-tabular">
              {streak}d
            </div>
          </div>
          <div className="arena-surface-card px-2 py-2">
            <div className="arena-text-muted text-[9.5px] font-semibold">
              {g.longestStreakLabel}
            </div>
            <div className="arena-text text-base font-extrabold editorial-tabular">
              {longest}d
            </div>
          </div>
          <div className="arena-surface-card px-2 py-2">
            <div className="arena-text-muted text-[9.5px] font-semibold">{g.shieldsLabel}</div>
            <div className="arena-text-info text-base font-extrabold editorial-tabular">
              {g.shieldsValue(shields, 2)}
            </div>
          </div>
        </div>

        {reboundActive && (
          <div
            role="status"
            className="arena-card--warning border px-2.5 py-2 text-[11px] leading-snug font-semibold"
          >
            {g.reboundWeekBanner(reboundDone, 5, pausedPeak)}
          </div>
        )}

        <div
          id={ANCHORS.streakHudCadence}
          className="arena-surface-subtle flex flex-col gap-1.5 p-2.5"
        >
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="arena-text font-bold">{g.weeklyCadenceTitle}</span>
            <span
              className={`border px-1.5 py-0.5 text-[9.5px] font-bold ${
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
            className="arena-progress-track flex h-2.5 w-full overflow-hidden"
          >
            <span className="bg-sky-500" style={{ width: `${curWidth}%` }} />
            <span className="bg-emerald-500" style={{ width: `${rapWidth}%` }} />
            <span className="bg-amber-500" style={{ width: `${revWidth}%` }} />
          </div>
          <div className="arena-text-soft flex items-center justify-between gap-1 text-[10px] editorial-tabular">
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
          <div className="arena-text-muted flex items-center justify-between text-[10px] editorial-tabular">
            <span>{g.cadenceWeeksLabel(weeklyCadenceStreak)}</span>
            <span>{summary?.timezone ?? 'UTC'}</span>
          </div>
        </div>

        <p className="arena-text-muted m-0 text-[10px] leading-snug">{g.todayRuleHint}</p>
      </EditorialModal>
    </div>
  );
}
