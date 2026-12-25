import { useCallback, useEffect, useId, useState } from 'react';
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
import { FatigueBanner } from './FatigueBanner';
import { AppPageTopBar } from './LearnArenaChrome';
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
  onOpenBadges,
  onOpenSettings,
  onToggleLang,
  onBackToBoard,
}: AnnotatedDiaryViewProps) {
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
      if (event.key === 'Escape') {
        onBackToBoard();
      }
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

  return (
    <main
      id={ANCHORS.annotatedDiary}
      aria-label={d.viewAria}
      className="arena-shell"
    >
      <AppPageTopBar
        leftSlot={
          <>
            <span aria-hidden="true" className="shrink-0 text-sm">
              📓
            </span>
            <h1 className="m-0 truncate text-xs font-extrabold text-[var(--topbar-text)] sm:text-sm">
              {d.title}
            </h1>
            {diaryData && (
              <span className="arena-topbar-pill--accent hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-block">
                {d.subtitle(diaryData.total)}
              </span>
            )}
          </>
        }
        rightSlot={
          <button
            type="button"
            onClick={onOpenBadges}
            className="arena-topbar-pill--warning min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-2 text-[10px] font-bold"
          >
            🏅 {d.openBadgesBtn}
          </button>
        }
        lang={lang}
        switchLangAria={t.switchLangAria}
        onToggleLang={onToggleLang}
        settingsAria={t.gamification.openSettingsBtn}
        onOpenSettings={() => onOpenSettings('board')}
        backBoardLabel={t.backBoard}
        onBackToBoard={onBackToBoard}
      />

      <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

      <div className="arena-page-stage flex">
        <div className="arena-hub-panel flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <section
            id={ANCHORS.annotatedDiarySummary}
            aria-label={d.summaryAria}
            className="arena-panel-header flex shrink-0 flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 text-[10px]"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="arena-card--success inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold">
                <span aria-hidden="true">✓</span>
                {d.kpiQualifiedLabel}: {d.kpiQualifiedProgress(qualifiedCount, 10)}
              </span>
              <span className="arena-card--purple inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold">
                <span aria-hidden="true">🧭</span>
                {d.kpiMove12Label}: {d.kpiMove12Progress(move12Count, 10)}
              </span>
              <span className="arena-panel-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold">
                {d.kpiTotalLabel}: {totalMatches}
              </span>
            </div>

            <button
              type="button"
              onClick={onStartRapidMove12}
              className="arena-btn--primary min-h-[26px] shrink-0 rounded-md px-2.5 text-[10px] font-bold"
            >
              ⏱️ {d.startRapidCta}
            </button>
          </section>

          <section
            id={ANCHORS.annotatedDiaryFilters}
            aria-label={d.filtersAria}
            className="arena-divider flex shrink-0 flex-col gap-1.5 border-b px-2.5 py-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div
                role="group"
                aria-label={d.modeFilterAria}
                className="flex flex-wrap items-center gap-1"
              >
                {DIARY_MODE_FILTERS.map((item) => {
                  const active = mode === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onChangeFilters({
                          mode: item,
                          imbalance,
                          qualifiedOnly,
                        })
                      }
                      className={`min-h-[26px] rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
                        active ? 'arena-chip--selected' : 'arena-chip'
                      }`}
                    >
                      {d.modeLabels[item]}
                    </button>
                  );
                })}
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
                  className={`min-h-[26px] rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
                    qualifiedOnly ? 'arena-chip--active' : 'arena-chip'
                  }`}
                >
                  {d.qualifiedOnlyBtn}
                </button>
              </div>

              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <label
                  htmlFor={imbalanceSelectId}
                  className="arena-text-soft text-[10px] font-semibold"
                >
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
                  className="arena-input min-h-[26px] max-w-[180px] rounded-md px-2 text-[10px] font-semibold"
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

            <div className="arena-text-muted flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <span>{d.matchesCount(items.length, totalMatches)}</span>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => onChangeFilters({ mode: 'all' })}
                  className="arena-btn rounded px-2 py-0.5 text-[10px] font-bold"
                >
                  {d.resetFiltersBtn}
                </button>
              )}
            </div>
          </section>

          <section
            id={ANCHORS.annotatedDiaryList}
            aria-label={d.listAria}
            className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2"
          >
            {loading ? (
              <div
                role="status"
                aria-busy="true"
                className="arena-text-soft flex h-full items-center justify-center text-xs font-semibold"
              >
                {d.loading}
              </div>
            ) : loadError && items.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <p className="arena-text-danger m-0 text-xs font-semibold">{d.loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadTick((prev) => prev + 1)}
                  className="arena-btn--primary min-h-[32px] rounded-lg px-3 text-xs font-bold"
                >
                  {d.retryBtn}
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="arena-surface-subtle flex flex-col items-center justify-center gap-2 p-4 text-center">
                <p className="arena-text m-0 text-xs font-extrabold">
                  {hasActiveFilter ? d.emptyFilteredTitle : d.emptyTitle}
                </p>
                {!hasActiveFilter && (
                  <p className="arena-text-soft m-0 max-w-md text-[11px] leading-relaxed">
                    {d.emptyDesc}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() => onChangeFilters({ mode: 'all' })}
                      className="arena-btn min-h-[30px] rounded-lg px-3 text-xs font-bold"
                    >
                      {d.resetFiltersBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onStartRapidMove12}
                    className="arena-btn--primary min-h-[30px] rounded-lg px-3 text-xs font-bold"
                  >
                    ⏱️ {d.startRapidCta}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
                    const overall5d = Math.round(
                      (scores.material +
                        scores.tactics +
                        scores.calculation +
                        scores.kingSafety +
                        scores.tempo) /
                        5,
                    );

                    return (
                      <article
                        key={game.gameId}
                        data-game-id={game.gameId}
                        data-qualified={qualified ? 'true' : 'false'}
                        className={`flex min-w-0 flex-col justify-between gap-2 p-2.5 ${
                          qualified ? 'arena-surface-card--success' : 'arena-surface-card'
                        }`}
                      >
                        <div className="flex min-w-0 flex-col gap-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <div className="flex min-w-0 flex-wrap items-center gap-1">
                              {game.result && (
                                <span
                                  className={`rounded-full border px-1.5 py-0.5 text-[9px] font-extrabold ${RESULT_BADGE_CLASSES[game.result]}`}
                                >
                                  {d.resultLabels[game.result]}
                                </span>
                              )}
                              <span className="arena-panel-badge rounded-full px-1.5 py-0.5 text-[9px] font-bold">
                                {game.mode === 'rapid_training'
                                  ? `${d.modeLabels.rapid_training}${game.timeControl ? ` · ${game.timeControl}` : ''}`
                                  : d.modeLabels.sparring}
                              </span>
                              <span className="arena-text-muted text-[9px] font-semibold">
                                Lv{game.level}
                                {game.movesCount ? ` · ${d.movesCountLabel(game.movesCount)}` : ''}
                              </span>
                            </div>
                            <span className="arena-text-muted shrink-0 font-mono text-[9px]">
                              {formatSavedDate(game.savedAt)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1 text-[9px]">
                            <span
                              className={`rounded-full border px-1.5 py-0.5 font-bold ${
                                qualified ? 'arena-card--success' : 'arena-card--warning'
                              }`}
                            >
                              {qualified ? `✓ ${d.qualifiedBadge}` : d.earlyRevealBadge}
                            </span>
                            {review && (
                              <span className="arena-panel-badge rounded-full px-1.5 py-0.5 font-mono">
                                {d.wordCountLabel(review.wordCount)} ·{' '}
                                {d.variationCountLabel(review.variationCount)}
                              </span>
                            )}
                            <span className="arena-card--info rounded-full border px-1.5 py-0.5 font-mono font-bold">
                              5D {overall5d}
                            </span>
                          </div>

                          {move12Tags.length > 0 && (
                            <div className="flex flex-col gap-0.5">
                              <span className="arena-text-purple text-[9px] font-bold tracking-wide uppercase">
                                {d.move12SectionLabel}
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {move12Tags.map((tag) => {
                                  const clean = tag.trim().toLowerCase();
                                  const label = isSilmanImbalanceKey(clean)
                                    ? srCopy.imbalanceLabels[clean]
                                    : tag;
                                  return (
                                    <span
                                      key={tag}
                                      className="arena-card--purple rounded-md border px-1.5 py-0.5 text-[9px] font-bold"
                                    >
                                      {label}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {(turningPoints.length > 0 || game.turningPoint) && (
                            <div className="flex flex-col gap-0.5">
                              <span className="arena-text-warning text-[9px] font-bold tracking-wide uppercase">
                                {d.turningPointsSectionLabel}
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {turningPoints.map((tp) => {
                                  const label = isPresetTurningPointKey(tp)
                                    ? srCopy.presetTurningPoints[tp]
                                    : tp;
                                  return (
                                    <span
                                      key={tp}
                                      className="arena-card--warning rounded-md border px-1.5 py-0.5 text-[9px] font-semibold"
                                    >
                                      {label}
                                    </span>
                                  );
                                })}
                                {game.turningPoint && !turningPoints.includes(game.turningPoint) && (
                                  <span className="arena-panel-badge rounded-md px-1.5 py-0.5 text-[9px] font-semibold">
                                    {game.turningPoint}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {notes && (
                            <div className="flex flex-col gap-0.5">
                              <span className="arena-text-muted text-[9px] font-bold tracking-wide uppercase">
                                {d.notesSectionLabel}
                              </span>
                              <p className="arena-text-soft m-0 break-words text-[11px] leading-snug">
                                {displayedNotes}
                              </p>
                              {isLongNotes && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedNotesById((prev) => ({
                                      ...prev,
                                      [game.gameId]: !prev[game.gameId],
                                    }))
                                  }
                                  className="arena-panel-accent self-start text-[10px] font-bold underline"
                                >
                                  {isExpanded ? d.collapseNotesBtn : d.expandNotesBtn}
                                </button>
                              )}
                            </div>
                          )}

                          {game.highlightMove && (
                            <div className="arena-text-muted truncate text-[10px]">
                              <span className="arena-text-soft font-bold">
                                {d.highlightMoveLabel}:
                              </span>{' '}
                              {game.highlightMove}
                            </div>
                          )}
                        </div>

                        <div className="arena-divider flex flex-wrap items-center justify-between gap-1.5 border-t pt-2">
                          <div className="arena-text-muted flex flex-wrap items-center gap-1 font-mono text-[9px]">
                            <span>M:{scores.material}</span>
                            <span>T:{scores.tactics}</span>
                            <span>C:{scores.calculation}</span>
                            <span>K:{scores.kingSafety}</span>
                            <span>Tp:{scores.tempo}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenScorecard(game.gameId, 'review')}
                              className="arena-btn min-h-[26px] rounded-md px-2 text-[10px] font-bold"
                            >
                              {d.editReviewBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenScorecard(game.gameId, 'radar')}
                              className="arena-btn--accent min-h-[26px] rounded-md px-2 text-[10px] font-bold"
                            >
                              📊 {d.openScorecardBtn}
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
                    className="mt-3 flex justify-center pb-2"
                  >
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => void handleLoadMore()}
                      className="arena-btn--primary min-h-[32px] rounded-lg px-4 text-xs font-bold disabled:opacity-60"
                    >
                      {loadingMore ? d.loadingMoreBtn : d.loadMoreBtn}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
