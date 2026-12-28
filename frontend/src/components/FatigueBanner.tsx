import { useState } from 'react';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { GamificationSummaryResponse } from '../shared/types';
import type { SettingsTab } from './SettingsModal';
import { UiIcon } from './UiIcon';

export interface FatigueBannerProps {
  t: CopyDictionary;
  summary: GamificationSummaryResponse | null;
  onOpenSettings?: (tab?: SettingsTab) => void;
}

export function FatigueBanner({ t, summary, onOpenSettings }: FatigueBannerProps) {
  const [dismissedLevel, setDismissedLevel] = useState<'none' | 'warning' | 'cap'>('none');

  if (!summary) {
    return null;
  }

  const level: 'none' | 'warning' | 'cap' = summary.streak.fatigueCapReachedToday
    ? 'cap'
    : summary.streak.fatigueWarningActive
      ? 'warning'
      : 'none';

  if (level === 'none' || dismissedLevel === level) {
    return null;
  }

  const g = t.gamification;
  const minutes = summary.streak.dailyActiveMinutesToday;
  const cap = summary.fatigueCapMin;
  const isCap = level === 'cap';

  return (
    <div
      id={ANCHORS.fatigueBanner}
      role="status"
      aria-live="polite"
      data-fatigue-level={level}
      className={`editorial-fatigue-banner ${
        isCap
          ? 'editorial-fatigue-banner--cap arena-card--danger'
          : 'editorial-fatigue-banner--warning arena-card--warning'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <UiIcon name={isCap ? 'octagon-exclamation' : 'stopwatch'} size="sm" />
        <p className="editorial-tabular m-0 min-w-0 truncate">
          <strong className="editorial-display editorial-fatigue-banner__title">
            {isCap ? g.fatigueCapTitle : g.fatigueWarningTitle}:
          </strong>{' '}
          {isCap ? g.fatigueCapBody(minutes, cap) : g.fatigueWarningBody(minutes, cap)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {onOpenSettings && (
          <button
            type="button"
            onClick={() => onOpenSettings('schedule')}
            className="editorial-fatigue-banner__btn"
          >
            {g.fatigueAdjustBtn}
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissedLevel(level)}
          aria-label={g.fatigueDismissAria}
          className="editorial-fatigue-banner__close"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
