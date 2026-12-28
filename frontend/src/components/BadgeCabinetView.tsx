import { useEffect, useMemo } from 'react';
import {
  computeBadgeProgressPct,
  filterAchievements,
  formatBadgeMetric,
  formatEditorialBadgeDescription,
  getBadgeIconName,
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
import { AppTopBar, useAppChrome } from './AppTopBar';
import { EditorialBottomNav, type EditorialBottomNavTab } from './EditorialBottomNav';
import { EditorialPageShell } from './EditorialPageShell';
import { EditorialFilterRow, EditorialKpiStrip, EditorialTag } from './EditorialPrimitives';
import { FatigueBanner } from './FatigueBanner';
import type { SettingsTab } from './SettingsModal';
import { UiIcon } from './UiIcon';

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
  onOpenDiary: _onOpenDiary,
  onOpenSettings,
  onToggleLang,
  onBackToBoard,
}: BadgeCabinetViewProps) {
  void _onOpenDiary;
  const chrome = useAppChrome();

  useEffect(() => {
    if (settingsOpen) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return;
      }
      if (
        document.getElementById(ANCHORS.accountMenuPopover) ||
        document.getElementById(ANCHORS.streakHudPopover) ||
        document.getElementById(ANCHORS.settingsModal)
      ) {
        return;
      }
      onBackToBoard();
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

  const handleSelectNavTab = (tab: EditorialBottomNavTab) => {
    if (tab === 'hub') {
      chrome?.onNavigate({ name: 'hub' });
    } else if (tab === 'roadmap') {
      chrome?.onNavigate({ name: 'roadmap', phase: 'phase_1' });
    } else if (chrome) {
      chrome.onNavigate(chrome.lastPlayRoute);
    } else {
      onBackToBoard();
    }
  };

  return (
    <EditorialPageShell
      id={ANCHORS.badgeCabinet}
      ariaLabel={g.badgeCabinetAria}
      bodyClassName="editorial-badges-scroll"
      topBar={
        <AppTopBar
          variant="editorial-hub"
          t={t}
          lang={lang}
          gamificationSummary={summary}
          onToggleLang={onToggleLang}
          onOpenSettings={onOpenSettings}
        />
      }
      subHeader={<FatigueBanner t={t} summary={summary} onOpenSettings={onOpenSettings} />}
      bottomBar={<EditorialBottomNav activeTab={null} t={t} onSelectTab={handleSelectNavTab} />}
    >
      <section aria-labelledby="badge-cabinet-heading" className="editorial-page-header">
        <h1 id="badge-cabinet-heading" className="editorial-display editorial-page-heading">
          {t.editorial.badgeCabinetHeading}
        </h1>
        <p className="editorial-page-subtitle editorial-tabular">
          {summary
            ? `${g.badgeCabinetSubtitle(summary.unlockedCount, summary.totalBadges)} · ${t.editorial.badgeCabinetSubKicker}`
            : t.editorial.badgeCabinetSubKicker}
        </p>
      </section>

      {summary && (
        <section
          id={ANCHORS.badgeCabinetSummary}
          aria-label={g.badgeCabinetSummaryAria}
          className="editorial-badges-summary"
        >
          <EditorialKpiStrip
            compact
            columns={3}
            items={[
              {
                key: 'streak',
                label: g.currentStreakLabel,
                value: `${summary.streak.currentDailyStreak}d`,
              },
              {
                key: 'shields',
                label: g.shieldsLabel,
                value: g.shieldsValue(summary.streak.streakShieldsAvailable, 2),
              },
              {
                key: 'cadence',
                label: '50/30/20',
                value: ratio
                  ? `${Math.round(ratio.curriculumPct)}/${Math.round(ratio.rapidPct)}/${Math.round(ratio.reviewPct)}%`
                  : '—',
              },
            ]}
          />

          <div className="editorial-badges-meta-row">
            <span className="editorial-tabular">
              {g.longestStreakLabel} {summary.streak.longestDailyStreak}d ·{' '}
              {g.summaryActiveDaysLabel}: {summary.streak.totalActiveDays} ·{' '}
              {g.summaryRestDaysLabel}: {restDaysLabel} ({summary.timezone})
            </span>
            {ratio && (
              <span
                className={
                  ratio.balanced
                    ? 'editorial-badges-cadence editorial-badges-cadence--balanced'
                    : 'editorial-badges-cadence'
                }
              >
                {ratio.balanced
                  ? g.cadenceBalancedBadge
                  : ratio.phase1GraceActive
                    ? g.cadencePhase1GraceBadge
                    : g.cadenceBuildingBadge}
              </span>
            )}
          </div>

          {summary.streak.reboundWeekActive && (
            <div className="editorial-badges-rebound arena-card--warning">
              {g.reboundWeekBanner(
                summary.streak.reboundQualifiedDays,
                5,
                summary.streak.pausedPeakStreak,
              )}
            </div>
          )}
        </section>
      )}

      <section
        id={ANCHORS.badgeCabinetFilters}
        aria-label={g.badgeCabinetFiltersAria}
        className="editorial-badges-filters"
      >
        <EditorialFilterRow
          ariaLabel={g.badgeFamilyFilterAria}
          value={family}
          onChange={(next) => onChangeFilters({ family: next, rank })}
          options={BADGE_FAMILY_FILTERS.map((item) => ({
            value: item,
            label: g.badgeFamilyLabels[item],
          }))}
        />

        <EditorialFilterRow
          ariaLabel={g.badgeRankFilterAria}
          value={rank}
          onChange={(next) => onChangeFilters({ family, rank: next })}
          options={BADGE_RANK_FILTERS.map((item) => ({
            value: item,
            label: g.badgeRankLabels[item],
          }))}
        />

        <div className="editorial-badges-count-row">
          <span className="editorial-tabular">
            {g.badgeMatchesCount(filteredBadges.length, allBadges.length)}
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => onChangeFilters({ family: 'ALL', rank: 'ALL' })}
              className="arena-btn editorial-reset-btn"
            >
              {g.badgeResetFiltersBtn}
            </button>
          )}
        </div>
      </section>

      <section id={ANCHORS.badgeCabinetGrid} aria-label={g.badgeCabinetTitle}>
        {loading && !summary ? (
          <div role="status" aria-busy="true" className="editorial-page-state">
            {g.badgeCabinetLoading}
          </div>
        ) : loadError && !summary ? (
          <div className="editorial-page-state">
            <p className="m-0 text-xs font-semibold arena-text-danger">{g.badgeCabinetLoadError}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="arena-btn--primary editorial-state-cta"
            >
              {g.badgeCabinetRetryBtn}
            </button>
          </div>
        ) : filteredBadges.length === 0 ? (
          <div className="editorial-page-state">
            <p className="m-0 text-xs font-semibold">{g.badgeEmptyTitle}</p>
            <button
              type="button"
              onClick={() => onChangeFilters({ family: 'ALL', rank: 'ALL' })}
              className="arena-btn--primary editorial-state-cta"
            >
              {g.badgeResetFiltersBtn}
            </button>
          </div>
        ) : (
          <div className="editorial-badges-grid">
            {filteredBadges.map((badge) => {
              const pct = computeBadgeProgressPct(badge);
              const title = badge.title[lang] || badge.title.en;
              const desc = formatEditorialBadgeDescription(badge, lang);
              const unlockedDate = badge.unlockedAt ? badge.unlockedAt.slice(0, 10) : null;
              return (
                <article
                  key={badge.badgeId}
                  data-badge-id={badge.badgeId}
                  data-badge-family={badge.family}
                  data-badge-rank={badge.tierRank}
                  data-unlocked={badge.unlocked ? 'true' : 'false'}
                  className={`editorial-badge-card${
                    badge.unlocked ? ' editorial-badge-card--unlocked' : ''
                  }`}
                >
                  <div className="editorial-badge-card__top">
                    <span className="editorial-badge-icon-box">
                      <UiIcon name={getBadgeIconName(badge.iconKey)} size="lg" />
                    </span>
                    <span className={`editorial-badge-rank ${RANK_BADGE_CLASSES[badge.tierRank]}`}>
                      {g.badgeRankShortLabels[badge.tierRank]}
                    </span>
                  </div>

                  <div className="editorial-badge-card__body">
                    <h2 className="editorial-display editorial-badge-card__title">{title}</h2>
                    <span className="editorial-badge-card__family">
                      {g.badgeFamilyShortLabels[badge.family]}
                    </span>
                    <p className="editorial-badge-card__desc">{desc}</p>
                  </div>

                  <div className="editorial-badge-card__footer">
                    <div className="editorial-badge-card__progress-row">
                      <div
                        role="progressbar"
                        aria-label={title}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                        className="editorial-badge-progress-track"
                      >
                        <div
                          className={`editorial-badge-progress-fill${
                            badge.unlocked ? ' editorial-badge-progress-fill--unlocked' : ''
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="editorial-tabular editorial-badge-card__metric">
                        {g.badgeProgressLabel(
                          formatBadgeMetric(badge.progressValue),
                          formatBadgeMetric(badge.targetThreshold),
                        )}
                      </span>
                    </div>

                    <div className="editorial-badge-card__status-row">
                      <span
                        className={
                          badge.unlocked
                            ? 'editorial-badge-status editorial-badge-status--unlocked'
                            : 'editorial-badge-status'
                        }
                      >
                        {badge.unlocked
                          ? `✓ ${g.badgeUnlockedLabel}${unlockedDate ? ` · ${unlockedDate}` : ''}`
                          : g.badgeLockedLabel}
                      </span>
                      {!isReleasePlayable(badge.playableInRelease) && (
                        <EditorialTag tone="muted">
                          {g.badgeComingInRelease(badge.playableInRelease)}
                        </EditorialTag>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </EditorialPageShell>
  );
}
