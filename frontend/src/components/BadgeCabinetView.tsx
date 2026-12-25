import { useEffect, useMemo } from 'react';
import {
  computeBadgeProgressPct,
  filterAchievements,
  formatBadgeMetric,
  getBadgeIconGlyph,
  getLocalizedRestDaySummary,
} from '../domain/gamification';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import { isReleasePlayable } from '../shared/releases';
import {
  BADGE_FAMILY_FILTERS,
  BADGE_RANK_FILTERS,
  type BadgeFamilyFilter,
  type BadgeRankFilter,
} from '../shared/routes';
import type {
  AchievementTierRank,
  GamificationSummaryResponse,
  Lang,
} from '../shared/types';
import { FatigueBanner } from './FatigueBanner';
import { AppPageTopBar } from './LearnArenaChrome';
import type { SettingsTab } from './SettingsModal';

export interface BadgeCabinetViewProps {
  t: CopyDictionary;
  lang: Lang;
  family: BadgeFamilyFilter;
  rank: BadgeRankFilter;
  summary: GamificationSummaryResponse | null;
  loading?: boolean;
  loadError?: boolean;
  settingsOpen?: boolean;
  onChangeFilters: (next: { family: BadgeFamilyFilter; rank: BadgeRankFilter }) => void;
  onRefresh: () => void;
  onOpenDiary?: () => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  onToggleLang: () => void;
  onBackToBoard: () => void;
}

const RANK_BADGE_CLASSES: Record<AchievementTierRank, string> = {
  BRONZE: 'arena-rank--bronze',
  SILVER: 'arena-rank--silver',
  GOLD: 'arena-rank--gold',
  MASTER: 'arena-rank--master',
};

export function BadgeCabinetView({
  t,
  lang,
  family,
  rank,
  summary,
  loading = false,
  loadError = false,
  settingsOpen = false,
  onChangeFilters,
  onRefresh,
  onOpenDiary,
  onOpenSettings,
  onToggleLang,
  onBackToBoard,
}: BadgeCabinetViewProps) {
  useEffect(() => {
    if (settingsOpen) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onBackToBoard();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onBackToBoard, settingsOpen]);

  const g = t.gamification;
  const allBadges = useMemo(() => summary?.achievements ?? [], [summary]);
  const filteredBadges = useMemo(
    () => filterAchievements(allBadges, family, rank),
    [allBadges, family, rank],
  );

  const hasActiveFilter = family !== 'ALL' || rank !== 'ALL';
  const ratio = summary?.streak.weeklyLoopRatio;
  const restDaysLabel = summary
    ? getLocalizedRestDaySummary(summary.restDays, g.weekdayShortNames)
    : '—';

  return (
    <main
      id={ANCHORS.badgeCabinet}
      aria-label={g.badgeCabinetAria}
      className="arena-shell"
    >
      <AppPageTopBar
        leftSlot={
          <>
            <span aria-hidden="true" className="shrink-0 text-sm">
              🏅
            </span>
            <h1 className="m-0 truncate text-xs font-extrabold text-[var(--topbar-text)] sm:text-sm">
              {g.badgeCabinetTitle}
            </h1>
            {summary && (
              <span className="arena-topbar-pill--warning hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-block">
                {g.badgeCabinetSubtitle(summary.unlockedCount, summary.totalBadges)}
              </span>
            )}
          </>
        }
        rightSlot={
          onOpenDiary ? (
            <button
              type="button"
              onClick={onOpenDiary}
              className="arena-topbar-pill--accent min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-2 text-[10px] font-bold"
            >
              {t.diary.navDiary}
            </button>
          ) : undefined
        }
        lang={lang}
        switchLangAria={t.switchLangAria}
        onToggleLang={onToggleLang}
        settingsAria={g.openSettingsBtn}
        onOpenSettings={() => onOpenSettings('board')}
        backBoardLabel={t.backBoard}
        onBackToBoard={onBackToBoard}
      />

      <FatigueBanner t={t} summary={summary} onOpenSettings={onOpenSettings} />

      <div className="arena-page-stage flex">
        <div className="arena-hub-panel flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {summary && (
            <section
              id={ANCHORS.badgeCabinetSummary}
              aria-label={g.badgeCabinetSummaryAria}
              className="arena-panel-header flex shrink-0 flex-wrap items-center gap-1.5 px-2.5 py-1.5 text-[10px]"
            >
              <span className="arena-card--warning inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold">
                <span aria-hidden="true">🔥</span>
                {g.currentStreakLabel}: {summary.streak.currentDailyStreak}d ({g.longestStreakLabel}{' '}
                {summary.streak.longestDailyStreak}d)
              </span>
              <span className="arena-card--info inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold">
                <span aria-hidden="true">🛡️</span>
                {g.shieldsLabel}: {g.shieldsValue(summary.streak.streakShieldsAvailable, 2)}
              </span>
              {ratio && (
                <span className="arena-panel-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold">
                  <span>50/30/20:</span>
                  <span>
                    {Math.round(ratio.curriculumPct)}/{Math.round(ratio.rapidPct)}/
                    {Math.round(ratio.reviewPct)}%
                  </span>
                  <span
                    className={
                      ratio.balanced
                        ? 'arena-text-success font-bold'
                        : ratio.phase1GraceActive
                          ? 'arena-text-purple font-bold'
                          : 'arena-text-muted'
                    }
                  >
                    (
                    {ratio.balanced
                      ? g.cadenceBalancedBadge
                      : ratio.phase1GraceActive
                        ? g.cadencePhase1GraceBadge
                        : g.cadenceBuildingBadge}
                    )
                  </span>
                </span>
              )}
              <span className="arena-panel-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold">
                {g.summaryActiveDaysLabel}: {summary.streak.totalActiveDays} · {g.summaryRestDaysLabel}:{' '}
                {restDaysLabel} ({summary.timezone})
              </span>
              {summary.streak.reboundWeekActive && (
                <span className="arena-card--warning inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold">
                  {g.reboundWeekBanner(
                    summary.streak.reboundQualifiedDays,
                    5,
                    summary.streak.pausedPeakStreak,
                  )}
                </span>
              )}
            </section>
          )}

          <section
            id={ANCHORS.badgeCabinetFilters}
            aria-label={g.badgeCabinetFiltersAria}
            className="arena-divider flex shrink-0 flex-col gap-1.5 border-b px-2.5 py-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div
                role="group"
                aria-label={g.badgeFamilyFilterAria}
                className="flex flex-wrap items-center gap-1"
              >
                {BADGE_FAMILY_FILTERS.map((item) => {
                  const active = family === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeFilters({ family: item, rank })}
                      className={`min-h-[26px] rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
                        active ? 'arena-chip--selected' : 'arena-chip'
                      }`}
                    >
                      {g.badgeFamilyLabels[item]}
                    </button>
                  );
                })}
              </div>

              <div
                role="group"
                aria-label={g.badgeRankFilterAria}
                className="flex flex-wrap items-center gap-1"
              >
                {BADGE_RANK_FILTERS.map((item) => {
                  const active = rank === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeFilters({ family, rank: item })}
                      className={`min-h-[26px] rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
                        active ? 'arena-chip--selected' : 'arena-chip'
                      }`}
                    >
                      {g.badgeRankLabels[item]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="arena-text-muted flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <span>{g.badgeMatchesCount(filteredBadges.length, allBadges.length)}</span>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => onChangeFilters({ family: 'ALL', rank: 'ALL' })}
                  className="arena-btn rounded px-2 py-0.5 text-[10px] font-bold"
                >
                  {g.badgeResetFiltersBtn}
                </button>
              )}
            </div>
          </section>

          <section
            id={ANCHORS.badgeCabinetGrid}
            aria-label={g.badgeCabinetTitle}
            className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2"
          >
            {loading && !summary ? (
              <div
                role="status"
                aria-busy="true"
                className="arena-text-soft flex h-full items-center justify-center text-xs font-semibold"
              >
                {g.badgeCabinetLoading}
              </div>
            ) : loadError && !summary ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <p className="arena-text-danger m-0 text-xs font-semibold">
                  {g.badgeCabinetLoadError}
                </p>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="arena-btn--primary min-h-[32px] rounded-lg px-3 text-xs font-bold"
                >
                  {g.badgeCabinetRetryBtn}
                </button>
              </div>
            ) : filteredBadges.length === 0 ? (
              <div className="arena-surface-subtle flex flex-col items-center justify-center gap-2 p-4 text-center">
                <p className="arena-text-soft m-0 text-xs font-semibold">{g.badgeEmptyTitle}</p>
                <button
                  type="button"
                  onClick={() => onChangeFilters({ family: 'ALL', rank: 'ALL' })}
                  className="arena-btn--accent min-h-[30px] rounded-lg px-3 text-xs font-bold"
                >
                  {g.badgeResetFiltersBtn}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredBadges.map((badge) => {
                  const pct = computeBadgeProgressPct(badge);
                  const title = badge.title[lang] || badge.title.en;
                  const desc = badge.description[lang] || badge.description.en;
                  const unlockedDate = badge.unlockedAt ? badge.unlockedAt.slice(0, 10) : null;
                  return (
                    <article
                      key={badge.badgeId}
                      data-badge-id={badge.badgeId}
                      data-badge-family={badge.family}
                      data-badge-rank={badge.tierRank}
                      data-unlocked={badge.unlocked ? 'true' : 'false'}
                      className={`flex min-w-0 flex-col justify-between gap-1.5 rounded-xl border p-2.5 transition-colors ${
                        badge.unlocked ? 'arena-card--success' : 'arena-surface-card'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-sm ${
                              badge.unlocked
                                ? 'arena-card--success'
                                : 'arena-panel-badge opacity-80'
                            }`}
                          >
                            {getBadgeIconGlyph(badge.iconKey)}
                          </span>
                          <div className="min-w-0">
                            <h2 className="arena-text m-0 truncate text-xs font-extrabold">
                              {title}
                            </h2>
                            <div className="arena-text-muted text-[9px] font-semibold">
                              {badge.badgeId} · {g.badgeFamilyShortLabels[badge.family]}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${RANK_BADGE_CLASSES[badge.tierRank]}`}
                        >
                          {g.badgeRankShortLabels[badge.tierRank]}
                        </span>
                      </div>

                      <p className="arena-text-soft m-0 text-[11px] leading-snug">{desc}</p>

                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span
                            className={
                              badge.unlocked
                                ? 'arena-text-success font-bold'
                                : 'arena-text-muted font-semibold'
                            }
                          >
                            {badge.unlocked
                              ? `✓ ${g.badgeUnlockedLabel}${unlockedDate ? ` · ${unlockedDate}` : ''}`
                              : g.badgeLockedLabel}
                          </span>
                          <span className="arena-text-soft font-mono text-[10px]">
                            {g.badgeProgressLabel(
                              formatBadgeMetric(badge.progressValue),
                              formatBadgeMetric(badge.targetThreshold),
                            )}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={title}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={pct}
                          className="arena-progress-track h-1.5 w-full overflow-hidden rounded-full"
                        >
                          <div
                            className={`h-full transition-[width] duration-200 ${
                              badge.unlocked
                                ? 'arena-progress-fill--success'
                                : 'arena-progress-fill'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {!isReleasePlayable(badge.playableInRelease) && (
                          <span className="arena-card--purple self-start rounded border px-1.5 py-0.5 text-[9px] font-semibold">
                            {g.badgeComingInRelease(badge.playableInRelease)}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
