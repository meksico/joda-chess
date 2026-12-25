import { useState } from 'react';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { GamificationSummaryResponse } from '../shared/types';
import type { SettingsTab } from './SettingsModal';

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
      className={`flex shrink-0 min-w-0 items-center justify-between gap-2 border-b px-2.5 py-1 text-[10px] leading-snug ${
        isCap ? 'arena-card--danger' : 'arena-card--warning'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <span aria-hidden="true" className="shrink-0 text-xs">
          {isCap ? '🛑' : '⏱️'}
        </span>
        <p className="m-0 min-w-0 truncate">
          <strong className="font-extrabold">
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
            className="arena-btn min-h-[24px] rounded px-1.5 py-0.5 text-[10px] font-bold"
          >
            {g.fatigueAdjustBtn}
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissedLevel(level)}
          aria-label={g.fatigueDismissAria}
          className="arena-btn inline-flex h-6 w-6 items-center justify-center rounded text-[10px] font-bold"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
