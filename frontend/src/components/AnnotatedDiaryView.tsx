import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  isPersistedSelfReviewQualified,
  PRESET_TURNING_POINT_KEYS,
  SILMAN_IMBALANCE_KEYS,
  type PresetTurningPointKey,
  type SilmanImbalanceKey,
} from '../domain/selfReview';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import { DIARY_MODE_FILTERS, type DiaryModeFilter, type ScorecardTab } from '../shared/routes';
import type {
  AnnotatedDiaryResponse,
  GameResult,
  GameSummary,
  GamificationSummaryResponse,
  Lang,
} from '../shared/types';
import { AppTopBar, useAppChrome } from './AppTopBar';
import { EditorialBottomNav, type EditorialBottomNavTab } from './EditorialBottomNav';
import { EditorialPageShell } from './EditorialPageShell';
import { EditorialFilterRow, EditorialKpiStrip, EditorialTag } from './EditorialPrimitives';
import { FatigueBanner } from './FatigueBanner';
import type { SettingsTab } from './SettingsModal';

export interface AnnotatedDiaryViewProps {
  t: CopyDictionary;
  lang: Lang;
  mode: DiaryModeFilter;
  imbalance?: SilmanImbalanceKey;
  qualifiedOnly?: boolean;
  api: ApiPort;
  gamificationSummary?: GamificationSummaryResponse | null;
  settingsOpen?: boolean;
  onChangeFilters: (next: {
    mode: DiaryModeFilter;
    imbalance?: SilmanImbalanceKey;
    qualifiedOnly?: boolean;
  }) => void;
  onOpenScorecard: (gameId: string, tab?: ScorecardTab) => void;
  onStartRapidMove12: () => void;
  onOpenBadges: () => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  onToggleLang: () => void;
  onBackToBoard: () => void;
}

const DIARY_PAGE_LIMIT = 10;
const NOTES_PREVIEW_CHARS = 180;

const RESULT_BADGE_CLASSES: Record<GameResult, string> = {
  win: 'arena-card--success',
  draw: 'arena-card--warning',
  loss: 'arena-card--danger',
};

function isSilmanImbalanceKey(value: string): value is SilmanImbalanceKey {
  return (SILMAN_IMBALANCE_KEYS as readonly string[]).includes(value);
}

function isPresetTurningPointKey(value: string): value is PresetTurningPointKey {
  return (PRESET_TURNING_POINT_KEYS as readonly string[]).includes(value);
}

function formatSavedDate(raw?: string): string {
  if (!raw) {
    return '—';
  }
  return raw.slice(0, 10);
}

function computeGameOverall5d(scores: GameSummary['scores5d']): number {
  return Math.round(
    (scores.material +
      scores.tactics +
      scores.calculation +
      scores.kingSafety +
      scores.tempo) /
      5,
  );
}

export function AnnotatedDiaryView({
  t,
  lang,
  mode,
  imbalance,
  qualifiedOnly = false,
  api,
  gamificationSummary = null,
  settingsOpen = false,
  onChangeFilters,
  onOpenScorecard,
  onStartRapidMove12,
  onOpenBadges: _onOpenBadges,
  onOpenSettings,
  onToggleLang,
  onBackToBoard,
}: AnnotatedDiaryViewProps) {
  void _onOpenBadges;
  void lang;
  const chrome = useAppChrome();
  const imbalanceSelectId = useId();
  const [diaryData, setDiaryData] = useState<AnnotatedDiaryResponse | null>(null);
  const [items, setItems] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [expandedNotesById, setExpandedNotesById] = useState<Record<string, boolean>>({});
  const [reloadTick, setReloadTick] = useState<number>(0);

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

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);

    const loader = api.getAnnotatedDiary
      ? api.getAnnotatedDiary({
          limit: DIARY_PAGE_LIMIT,
          mode,
          imbalance: imbalance ?? null,
          qualifiedOnly,
        })
      : Promise.resolve<AnnotatedDiaryResponse>({
          items: [],
          total: 0,
          qualifiedCount: 0,
          move12Count: 0,
          limit: DIARY_PAGE_LIMIT,
          nextCursor: null,
          hasMore: false,
        });

    void loader
      .then((res) => {
        if (!active) {
          return;
        }
        setDiaryData(res);
        setItems(res.items);
      })
      .catch(() => {
        if (active) {
          setLoadError(true);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [api, imbalance, mode, qualifiedOnly, reloadTick]);

  const handleLoadMore = useCallback(async () => {
    if (!api.getAnnotatedDiary || !diaryData?.nextCursor || loadingMore) {
      return;
    }
    setLoadingMore(true);
    try {
      const nextPage = await api.getAnnotatedDiary({
        limit: DIARY_PAGE_LIMIT,
        cursor: diaryData.nextCursor,
        mode,
        imbalance: imbalance ?? null,
        qualifiedOnly,
      });
      setDiaryData(nextPage);
      setItems((prev) => {
        const seen = new Set(prev.map((g) => g.gameId));
        const merged = [...prev];
        for (const item of nextPage.items) {
          if (!seen.has(item.gameId)) {
            merged.push(item);
          }
        }
        return merged;
      });
    } catch {
      setLoadError(true);
    } finally {
      setLoadingMore(false);
    }
  }, [api, diaryData?.nextCursor, imbalance, loadingMore, mode, qualifiedOnly]);

  const d = t.diary;
  const srCopy = t.selfReview;
  const hasActiveFilter = mode !== 'all' || Boolean(imbalance) || qualifiedOnly;
  const totalMatches = diaryData?.total ?? items.length;
  const qualifiedCount = diaryData?.qualifiedCount ?? 0;
  const move12Count = diaryData?.move12Count ?? 0;

  const avg5d = useMemo(() => {
    if (items.length === 0) {
      return '—';
    }
    const sum = items.reduce((acc, game) => acc + computeGameOverall5d(game.scores5d), 0);
    return String(Math.round(sum / items.length));
  }, [items]);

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
      id={ANCHORS.annotatedDiary}
      ariaLabel={d.viewAria}
      bodyClassName="editorial-diary-scroll"
      topBar={
        <AppTopBar
          variant="editorial-roadmap"
          t={t}
          lang={lang}
          gamificationSummary={gamificationSummary}
          onToggleLang={onToggleLang}
          onOpenSettings={onOpenSettings}
          onBack={() => (chrome ? chrome.onNavigate({ name: 'hub' }) : onBackToBoard())}
          backAriaLabel={t.editorial.backToHubAria}
          showMenuButton={true}
          leftSlot={
            <div className="flex min-w-0 flex-col justify-center">
              <h1 className="editorial-header-title m-0">{d.title}</h1>
              <span className="editorial-header-subtitle">{t.editorial.diarySubtitle}</span>
            </div>
          }
          rightSlot={
            <button
              type="button"
              onClick={onStartRapidMove12}
              aria-label={d.startRapidCta}
              className="editorial-topbar-cta arena-btn--primary"
            >
              {t.editorial.diaryNewRapidCta}
            </button>
          }
        />
      }
      subHeader={
        <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
      }
      bottomBar={<EditorialBottomNav activeTab={null} t={t} onSelectTab={handleSelectNavTab} />}
    >
      <section
        id={ANCHORS.annotatedDiarySummary}
        aria-label={d.summaryAria}
        className="editorial-diary-summary"
      >
        <EditorialKpiStrip
          columns={3}
          items={[
            { key: 'total', label: d.kpiTotalLabel, value: totalMatches },
            { key: 'qualified', label: d.kpiQualifiedLabel, value: qualifiedCount },
            { key: 'avg5d', label: t.editorial.diaryKpiAvg5d, value: avg5d },
          ]}
        />
        <div className="editorial-diary-goal-bar">
          <span className="editorial-tabular">{d.kpiQualifiedProgress(qualifiedCount, 10)}</span>
          <span aria-hidden="true">·</span>
          <span className="editorial-tabular">{d.kpiMove12Progress(move12Count, 10)}</span>
        </div>
      </section>

      <section
        id={ANCHORS.annotatedDiaryFilters}
        aria-label={d.filtersAria}
        className="editorial-diary-filters"
      >
        <EditorialFilterRow
          ariaLabel={d.modeFilterAria}
          value={mode}
          onChange={(next) =>
            onChangeFilters({
              mode: next,
              imbalance,
              qualifiedOnly,
            })
          }
          options={DIARY_MODE_FILTERS.map((item) => ({
            value: item,
            label: d.modeLabels[item],
          }))}
        />

        <div className="editorial-diary-filters__secondary">
          <button
            type="button"
            aria-pressed={qualifiedOnly}
            onClick={() =>
              onChangeFilters({
                mode,
                imbalance,
                qualifiedOnly: !qualifiedOnly,
              })
            }
            className={`editorial-filter-chip${qualifiedOnly ? ' editorial-filter-chip--active' : ''}`}
          >
            {d.qualifiedOnlyBtn}
          </button>

          <div className="editorial-diary-select-wrap">
            <label htmlFor={imbalanceSelectId} className="editorial-diary-select-label">
              {d.imbalanceFilterLabel}
            </label>
            <select
              id={imbalanceSelectId}
              value={imbalance ?? ''}
              onChange={(event) => {
                const raw = event.target.value;
                onChangeFilters({
                  mode,
                  imbalance: isSilmanImbalanceKey(raw) ? raw : undefined,
                  qualifiedOnly,
                });
              }}
              className="arena-input editorial-diary-select"
            >
              <option value="">{d.imbalanceAllOption}</option>
              {SILMAN_IMBALANCE_KEYS.map((key) => (
                <option key={key} value={key}>
                  {srCopy.imbalanceLabels[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="editorial-badges-count-row">
          <span className="editorial-tabular">{d.matchesCount(items.length, totalMatches)}</span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => onChangeFilters({ mode: 'all' })}
              className="arena-btn editorial-reset-btn"
            >
              {d.resetFiltersBtn}
            </button>
          )}
        </div>
      </section>

      <section id={ANCHORS.annotatedDiaryList} aria-label={d.listAria}>
        {loading ? (
          <div role="status" aria-busy="true" className="editorial-page-state">
            {d.loading}
          </div>
        ) : loadError && items.length === 0 ? (
          <div className="editorial-page-state">
            <p className="m-0 text-xs font-semibold arena-text-danger">{d.loadError}</p>
            <button
              type="button"
              onClick={() => setReloadTick((prev) => prev + 1)}
              className="arena-btn--primary editorial-state-cta"
            >
              {d.retryBtn}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="editorial-page-state">
            <p className="m-0 text-xs font-extrabold">
              {hasActiveFilter ? d.emptyFilteredTitle : d.emptyTitle}
            </p>
            {!hasActiveFilter && (
              <p className="m-0 max-w-md text-[11px] leading-relaxed arena-text-soft">
                {d.emptyDesc}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => onChangeFilters({ mode: 'all' })}
                  className="arena-btn editorial-state-cta"
                >
                  {d.resetFiltersBtn}
                </button>
              )}
              <button
                type="button"
                onClick={onStartRapidMove12}
                className="arena-btn--primary editorial-state-cta"
              >
                {d.startRapidCta}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="editorial-diary-list">
              {items.map((game) => {
                const review = game.selfReview;
                const qualified = isPersistedSelfReviewQualified(review);
                const notes = review?.unassistedNotes?.trim() ?? '';
                const isLongNotes = notes.length > NOTES_PREVIEW_CHARS;
                const isExpanded = Boolean(expandedNotesById[game.gameId]);
                const displayedNotes =
                  isLongNotes && !isExpanded
                    ? `${notes.slice(0, NOTES_PREVIEW_CHARS).trimEnd()}…`
                    : notes;
                const move12Tags = review?.move12Imbalances ?? [];
                const turningPoints = review?.turningPoints ?? [];
                const scores = game.scores5d;
                const overall5d = computeGameOverall5d(scores);
                const modeLabel =
                  game.mode === 'rapid_training'
                    ? `${d.modeLabels.rapid_training}${game.timeControl ? ` · ${game.timeControl}` : ''}`
                    : d.modeLabels.sparring;

                return (
                  <article
                    key={game.gameId}
                    data-game-id={game.gameId}
                    data-qualified={qualified ? 'true' : 'false'}
                    className={`editorial-diary-card${
                      qualified ? ' editorial-diary-card--qualified' : ''
                    }`}
                  >
                    <div className="editorial-diary-card__top">
                      <span className="editorial-diary-card__meta editorial-tabular">
                        {formatSavedDate(game.savedAt)} · {modeLabel} · Lv{game.level}
                        {game.movesCount ? ` · ${d.movesCountLabel(game.movesCount)}` : ''}
                      </span>
                      {game.result && (
                        <span
                          className={`editorial-diary-result ${RESULT_BADGE_CLASSES[game.result]}`}
                        >
                          {d.resultLabels[game.result]}
                        </span>
                      )}
                    </div>

                    {game.highlightMove && (
                      <h2 className="editorial-display editorial-diary-card__title">
                        {game.highlightMove}
                      </h2>
                    )}

                    <div className="editorial-diary-card__badges">
                      <EditorialTag tone={qualified ? 'success' : 'warning'}>
                        {qualified ? `✓ ${d.qualifiedBadge}` : d.earlyRevealBadge}
                      </EditorialTag>
                      {review && (
                        <EditorialTag tone="muted">
                          <span className="editorial-tabular">
                            {d.wordCountLabel(review.wordCount)} ·{' '}
                            {d.variationCountLabel(review.variationCount)}
                          </span>
                        </EditorialTag>
                      )}
                      <EditorialTag tone="info">
                        <span className="editorial-tabular">5D {overall5d}</span>
                      </EditorialTag>
                    </div>

                    {notes && (
                      <div className="editorial-diary-card__notes">
                        <span className="editorial-diary-card__kicker">{d.notesSectionLabel}</span>
                        <p className="editorial-diary-card__text">{displayedNotes}</p>
                        {isLongNotes && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedNotesById((prev) => ({
                                ...prev,
                                [game.gameId]: !prev[game.gameId],
                              }))
                            }
                            className="editorial-diary-expand-btn"
                          >
                            {isExpanded ? d.collapseNotesBtn : d.expandNotesBtn}
                          </button>
                        )}
                      </div>
                    )}

                    {(move12Tags.length > 0 || turningPoints.length > 0 || game.turningPoint) && (
                      <div className="editorial-diary-card__tags-group">
                        {move12Tags.length > 0 && (
                          <div className="flex flex-col gap-1">
                            <span className="editorial-diary-card__kicker">
                              {d.move12SectionLabel}
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {move12Tags.map((tag) => {
                                const clean = tag.trim().toLowerCase();
                                const label = isSilmanImbalanceKey(clean)
                                  ? srCopy.imbalanceLabels[clean]
                                  : tag;
                                return (
                                  <EditorialTag key={tag} tone="default">
                                    {label}
                                  </EditorialTag>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {(turningPoints.length > 0 || game.turningPoint) && (
                          <div className="flex flex-col gap-1">
                            <span className="editorial-diary-card__kicker">
                              {d.turningPointsSectionLabel}
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {turningPoints.map((tp) => {
                                const label = isPresetTurningPointKey(tp)
                                  ? srCopy.presetTurningPoints[tp]
                                  : tp;
                                return (
                                  <EditorialTag key={tp} tone="warning">
                                    {label}
                                  </EditorialTag>
                                );
                              })}
                              {game.turningPoint && !turningPoints.includes(game.turningPoint) && (
                                <EditorialTag tone="muted">{game.turningPoint}</EditorialTag>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="editorial-diary-card__footer">
                      <div className="editorial-diary-card__scores editorial-tabular">
                        <span>M:{scores.material}</span>
                        <span>T:{scores.tactics}</span>
                        <span>C:{scores.calculation}</span>
                        <span>K:{scores.kingSafety}</span>
                        <span>Tp:{scores.tempo}</span>
                      </div>
                      <div className="editorial-diary-card__actions">
                        <button
                          type="button"
                          onClick={() => onOpenScorecard(game.gameId, 'review')}
                          className="arena-btn editorial-diary-action-btn"
                        >
                          {d.editReviewBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenScorecard(game.gameId, 'radar')}
                          className="editorial-diary-link-btn"
                        >
                          {d.openScorecardBtn} →
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {diaryData?.hasMore && diaryData.nextCursor && (
              <div
                id={ANCHORS.annotatedDiaryPagination}
                aria-label={d.paginationAria}
                className="editorial-diary-pagination"
              >
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                  className="arena-btn--primary editorial-state-cta disabled:opacity-60"
                >
                  {loadingMore ? d.loadingMoreBtn : d.loadMoreBtn}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </EditorialPageShell>
  );
}
