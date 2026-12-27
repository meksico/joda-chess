import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildPulseBreakdown,
  buildReactionBreakdown,
  filterFeedbackEventsByGame,
  findTranscriptByGameId,
  formatShortTimestamp,
  parsePgnMovePairs,
} from '../domain/adminAnalytics';
import { computeOverallScore } from '../domain/scorecard5d';
import { AdminForbiddenError, type ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import { DEFAULT_ADMIN_LIMIT, type AdminFilter } from '../shared/routes';
import type {
  AdminFeedbackData,
  AdminFeedbackQueryOptions,
  AdminGameTranscript,
  FeedbackEventItem,
  FeedbackReaction,
  Lang,
  PulseRating,
  ToastTone,
} from '../shared/types';
import { APP_VERSION } from '../shared/version';
import { AppTopBar, useAppChrome } from './AppTopBar';
import { EditorialBottomNav, type EditorialBottomNavTab } from './EditorialBottomNav';
import { EditorialPageShell } from './EditorialPageShell';
import {
  EditorialFilterRow,
  EditorialKpiStrip,
  EditorialTag,
  type EditorialTagTone,
} from './EditorialPrimitives';
import type { SettingsTab } from './SettingsModal';

const PAGE_SIZE_PRESETS = [10, 25, 50, 100] as const;

interface AdminFeedbackShellProps {
  t: CopyDictionary;
  lang: Lang;
  filter: AdminFilter;
  fromDate?: string;
  limit?: number;
  api: ApiPort;
  onChangeFilter: (nextFilter: AdminFilter) => void;
  onChangeQuery?: (next: { filter: AdminFilter; fromDate?: string; limit?: number }) => void;
  onToggleLang: () => void;
  onOpenSettings?: (tab?: SettingsTab) => void;
  onBackToBoard: () => void;
  onOpenScorecard: (gameId: string) => void;
  onNotify?: (message: string, tone?: ToastTone) => void;
}

type LoadState = 'loading' | 'ready' | 'forbidden' | 'error';

function getReactionTagTone(reaction?: FeedbackReaction): EditorialTagTone {
  switch (reaction) {
    case 'helpful':
      return 'success';
    case 'confusing':
      return 'danger';
    case 'arrows':
      return 'info';
    case 'simpler':
    case 'harder':
      return 'warning';
    default:
      return 'muted';
  }
}

function getPulseTagTone(rating?: PulseRating | null): EditorialTagTone {
  switch (rating) {
    case 'just_right':
      return 'success';
    case 'brain_fried':
      return 'danger';
    case 'too_easy':
      return 'warning';
    default:
      return 'muted';
  }
}

function getPulseBarColor(rating: PulseRating): string {
  switch (rating) {
    case 'too_easy':
      return 'arena-progress-fill--warning';
    case 'just_right':
      return 'arena-progress-fill--success';
    case 'brain_fried':
      return 'arena-progress-fill--danger';
  }
}

function getReactionBarColor(reaction: FeedbackReaction): string {
  switch (reaction) {
    case 'helpful':
      return 'arena-progress-fill--success';
    case 'simpler':
      return 'arena-progress-fill--warning';
    case 'arrows':
      return 'arena-progress-fill--info';
    case 'harder':
      return 'arena-progress-fill--purple';
    case 'confusing':
      return 'arena-progress-fill--danger';
  }
}

function getPulseLabel(rating: PulseRating, t: CopyDictionary): string {
  switch (rating) {
    case 'too_easy':
      return t.pulseEasy;
    case 'just_right':
      return t.pulseRight;
    case 'brain_fried':
      return t.pulseHard;
  }
}

function getEventLocalizedLabel(evt: FeedbackEventItem, t: CopyDictionary): string {
  if (evt.kind === 'pulse' && evt.pulseRating) {
    return getPulseLabel(evt.pulseRating, t);
  }
  if (evt.kind === 'reaction' && evt.reaction) {
    return t.reactionAriaLabels[evt.reaction];
  }
  return evt.label;
}

function getGameScenarioLabel(game: AdminGameTranscript, t: CopyDictionary): string {
  if (game.mode === 'etude' && game.etudeId) {
    return t.legacyEtudeTitles[game.etudeId];
  }
  return t.scorecardSparringBadge(game.level);
}

export function AdminFeedbackShell({
  t,
  lang,
  filter,
  fromDate,
  limit,
  api,
  onChangeFilter,
  onChangeQuery,
  onToggleLang,
  onOpenSettings,
  onBackToBoard,
  onOpenScorecard,
  onNotify,
}: AdminFeedbackShellProps) {
  const chrome = useAppChrome();
  const [data, setData] = useState<AdminFeedbackData | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [isPageLoading, setIsPageLoading] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [gameFilterId, setGameFilterId] = useState<string | null>(null);
  const [localFromDate, setLocalFromDate] = useState<string>(fromDate ?? '');
  const [localLimit, setLocalLimit] = useState<number>(limit ?? DEFAULT_ADMIN_LIMIT);

  const effectiveFromDate = onChangeQuery ? (fromDate ?? '') : localFromDate;
  const effectiveLimit = onChangeQuery ? (limit ?? DEFAULT_ADMIN_LIMIT) : localLimit;

  const queryKey = `${filter}|${effectiveFromDate}|${effectiveLimit}|${refreshTick}`;
  const [pagination, setPagination] = useState<{
    key: string;
    stack: Array<string | null>;
    index: number;
  }>({ key: queryKey, stack: [null], index: 0 });

  const activeStack = pagination.key === queryKey ? pagination.stack : [null];
  const activePageIndex = pagination.key === queryKey ? pagination.index : 0;
  const activeCursor = activeStack[activePageIndex] ?? null;

  useEffect(() => {
    let active = true;
    setLoadState((prev) => (prev === 'ready' && data !== null ? prev : 'loading'));
    setIsPageLoading(true);

    const queryOptions: AdminFeedbackQueryOptions = {
      limit: effectiveLimit,
      ...(activeCursor ? { cursor: activeCursor } : {}),
      ...(effectiveFromDate ? { fromDate: effectiveFromDate } : {}),
    };

    void api
      .getAdminFeedback(filter, queryOptions)
      .then((loaded) => {
        if (!active) {
          return;
        }
        setData(loaded);
        setLoadState('ready');
        setIsPageLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) {
          return;
        }
        setIsPageLoading(false);
        if (err instanceof AdminForbiddenError) {
          setLoadState('forbidden');
        } else {
          setLoadState('error');
        }
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, filter, effectiveFromDate, effectiveLimit, activeCursor, refreshTick]);

  const handleFilterClick = useCallback(
    (nextFilter: AdminFilter) => {
      if (onChangeQuery) {
        onChangeQuery({
          filter: nextFilter,
          fromDate: effectiveFromDate || undefined,
          limit: effectiveLimit,
        });
      } else {
        onChangeFilter(nextFilter);
      }
    },
    [effectiveFromDate, effectiveLimit, onChangeFilter, onChangeQuery],
  );

  const handleFromDateChange = useCallback(
    (nextDate: string) => {
      if (onChangeQuery) {
        onChangeQuery({
          filter,
          fromDate: nextDate || undefined,
          limit: effectiveLimit,
        });
      } else {
        setLocalFromDate(nextDate);
      }
    },
    [effectiveLimit, filter, onChangeQuery],
  );

  const handleLimitChange = useCallback(
    (nextLimit: number) => {
      if (onChangeQuery) {
        onChangeQuery({
          filter,
          fromDate: effectiveFromDate || undefined,
          limit: nextLimit,
        });
      } else {
        setLocalLimit(nextLimit);
      }
    },
    [effectiveFromDate, filter, onChangeQuery],
  );

  const handlePrevPage = useCallback(() => {
    if (activePageIndex <= 0 || isPageLoading) {
      return;
    }
    setPagination((prev) => {
      const baseStack = prev.key === queryKey ? prev.stack : [null];
      const baseIndex = prev.key === queryKey ? prev.index : 0;
      return { key: queryKey, stack: baseStack, index: Math.max(0, baseIndex - 1) };
    });
  }, [activePageIndex, isPageLoading, queryKey]);

  const handleNextPage = useCallback(() => {
    const nextCursor = data?.nextCursor;
    if (!nextCursor || isPageLoading) {
      return;
    }
    setPagination((prev) => {
      const baseStack = prev.key === queryKey ? prev.stack : [null];
      const baseIndex = prev.key === queryKey ? prev.index : 0;
      const nextStack = [...baseStack.slice(0, baseIndex + 1), nextCursor];
      return { key: queryKey, stack: nextStack, index: baseIndex + 1 };
    });
  }, [data?.nextCursor, isPageLoading, queryKey]);

  const limitOptions = useMemo(() => {
    const values = new Set<number>(PAGE_SIZE_PRESETS);
    if (effectiveLimit >= 1 && effectiveLimit <= 100) {
      values.add(effectiveLimit);
    }
    return [...values].sort((a, b) => a - b);
  }, [effectiveLimit]);

  const handleRefresh = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
    onNotify?.(t.toasts.adminRefreshed, 'info');
  }, [onNotify, t.toasts.adminRefreshed]);

  const handleCopyText = useCallback(
    async (value: string, successMessage: string) => {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(value);
          onNotify?.(successMessage, 'success');
          return;
        }
      } catch {
        // Fallback notice below
      }
      onNotify?.(t.toasts.copyFailed, 'warning');
    },
    [onNotify, t.toasts.copyFailed],
  );

  const filterButtons: Array<{ value: AdminFilter; label: string }> = [
    { value: 'all', label: t.fltAll },
    { value: 'confusing', label: t.fltConfusing },
    { value: 'pulse', label: t.fltPulses },
  ];

  const games = useMemo(() => data?.games ?? [], [data?.games]);
  const gameIdSet = useMemo(() => new Set(games.map((g) => g.gameId)), [games]);

  const selectedGame = useMemo(
    () => findTranscriptByGameId(games, selectedGameId),
    [games, selectedGameId],
  );

  const visibleEvents = useMemo(
    () => filterFeedbackEventsByGame(data?.events ?? [], gameFilterId),
    [data?.events, gameFilterId],
  );

  const pulseBars = useMemo(
    () =>
      buildPulseBreakdown(
        data?.pulseDistribution ?? { tooEasy: 0, justRight: 0, brainFried: 0 },
      ),
    [data?.pulseDistribution],
  );

  const reactionBars = useMemo(
    () =>
      buildReactionBreakdown(
        data?.reactionCounts ?? {
          helpful: 0,
          simpler: 0,
          arrows: 0,
          harder: 0,
          confusing: 0,
        },
      ),
    [data?.reactionCounts],
  );

  const selectedPgnPairs = useMemo(
    () => (selectedGame ? parsePgnMovePairs(selectedGame.pgn) : []),
    [selectedGame],
  );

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
      id={ANCHORS.adminFeedback}
      ariaLabel={t.adminAria}
      wide={true}
      bodyClassName="editorial-admin-scroll"
      topBar={
        <AppTopBar
          variant="editorial-roadmap"
          t={t}
          lang={lang}
          onToggleLang={onToggleLang}
          onOpenSettings={onOpenSettings}
          onBack={() => (chrome ? chrome.onNavigate({ name: 'hub' }) : onBackToBoard())}
          backAriaLabel={t.editorial.backToHubAria}
          showMenuButton={true}
          leftSlot={
            <div className="flex min-w-0 flex-col justify-center">
              <h1 className="editorial-header-title m-0">{t.adminTitle}</h1>
              <span className="editorial-header-subtitle">
                {t.editorial.adminSubtitle(APP_VERSION)}
              </span>
            </div>
          }
          rightSlot={
            <div className="editorial-topbar-badge-group">
              {loadState === 'ready' && (
                <span className="editorial-topbar-badge hidden sm:inline-flex">
                  {t.adminSavedGamesCount(data?.kpis.totalGames ?? games.length)}
                </span>
              )}
              <button
                type="button"
                onClick={handleRefresh}
                aria-label={t.adminRefreshAria}
                className="editorial-topbar-badge editorial-topbar-badge--interactive"
              >
                ↻ <span className="hidden sm:inline">{t.adminRefreshBtn}</span>
              </button>
            </div>
          }
        />
      }
      bottomBar={<EditorialBottomNav activeTab={null} t={t} onSelectTab={handleSelectNavTab} />}
    >
      {loadState === 'forbidden' ? (
        <section
          role="alert"
          data-testid="admin-forbidden-alert"
          className="editorial-admin-alert arena-card--danger"
        >
          <h2 className="editorial-display m-0 text-base">{t.adminForbiddenTitle}</h2>
          <p className="m-0 text-xs leading-relaxed">{t.adminForbiddenDesc}</p>
          <button
            type="button"
            onClick={onBackToBoard}
            className="arena-btn--primary editorial-state-cta"
          >
            {t.backBtn}
          </button>
        </section>
      ) : loadState === 'error' ? (
        <section
          role="alert"
          data-testid="admin-error-alert"
          className="editorial-admin-alert arena-card--warning"
        >
          <p className="m-0 text-xs font-semibold">{t.adminLoadError}</p>
          <button
            type="button"
            onClick={handleRefresh}
            className="arena-btn--primary editorial-state-cta"
          >
            {t.adminRetryBtn}
          </button>
        </section>
      ) : loadState === 'loading' && data === null ? (
        <div role="status" aria-busy="true" className="editorial-page-state">
          {t.adminLoading}
        </div>
      ) : (
        <>
          <EditorialKpiStrip
            id={ANCHORS.adminFeedbackKpis}
            ariaLabel={t.adminTitle}
            columns={4}
            className="editorial-admin-kpis"
            items={[
              {
                key: 'events',
                label: t.kpiSessions,
                value: data?.kpis.totalEvents ?? 0,
                testId: 'kpi-total-events',
              },
              {
                key: 'helpful',
                label: t.kpiHelpful,
                value: `${Math.round((data?.kpis.helpfulRate ?? 0) * 100)}%`,
                testId: 'kpi-helpful-rate',
              },
              {
                key: 'justRight',
                label: t.kpiRight,
                value: data?.kpis.justRightCount ?? 0,
                testId: 'kpi-just-right',
              },
              {
                key: 'confusing',
                label: t.kpiConfused,
                value: data?.kpis.confusingCount ?? 0,
                testId: 'kpi-confusing-count',
              },
            ]}
          />

          <section
            id={ANCHORS.adminFeedbackDistributions}
            aria-label={t.adminDistributionsAria}
            className="editorial-admin-distributions"
          >
            <div data-testid="admin-pulse-distribution" className="editorial-admin-panel">
              <div className="editorial-admin-panel__head">
                <h2 className="editorial-display editorial-admin-panel__title">
                  {t.adminPulseDistTitle}
                </h2>
              </div>
              <div className="editorial-admin-bars">
                {pulseBars.map((item) => (
                  <div key={item.key} className="editorial-admin-bar-row">
                    <span className="editorial-admin-bar-label">{getPulseLabel(item.key, t)}</span>
                    <div className="editorial-admin-bar-track">
                      <div
                        className={`editorial-admin-bar-fill ${getPulseBarColor(item.key)}`}
                        style={{ width: `${item.percent}%` }}
                      />
                    </div>
                    <span className="editorial-tabular editorial-admin-bar-val">
                      {item.count} ({item.percent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div data-testid="admin-reaction-breakdown" className="editorial-admin-panel">
              <div className="editorial-admin-panel__head">
                <h2 className="editorial-display editorial-admin-panel__title">
                  {t.adminReactionBreakdownTitle}
                </h2>
              </div>
              <div className="editorial-admin-bars">
                {reactionBars.map((item) => (
                  <div key={item.key} className="editorial-admin-bar-row">
                    <span className="editorial-admin-bar-label">
                      {t.reactionAriaLabels[item.key]}
                    </span>
                    <div className="editorial-admin-bar-track">
                      <div
                        className={`editorial-admin-bar-fill ${getReactionBarColor(item.key)}`}
                        style={{ width: `${item.percent}%` }}
                      />
                    </div>
                    <span className="editorial-tabular editorial-admin-bar-val">
                      {item.count} ({item.percent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="editorial-admin-toolbar" aria-label={t.kpiSessions}>
            <EditorialFilterRow
              ariaLabel={t.kpiSessions}
              value={filter}
              onChange={handleFilterClick}
              options={filterButtons}
            />

            <div className="editorial-admin-query-controls">
              <div className="editorial-admin-field">
                <label htmlFor={ANCHORS.adminFeedbackFromDate} className="editorial-admin-label">
                  {t.adminFromDateLabel}
                </label>
                <input
                  id={ANCHORS.adminFeedbackFromDate}
                  type="date"
                  value={effectiveFromDate}
                  onChange={(e) => handleFromDateChange(e.target.value)}
                  className="arena-input editorial-admin-input"
                />
                {effectiveFromDate && (
                  <button
                    type="button"
                    onClick={() => handleFromDateChange('')}
                    className="arena-btn editorial-reset-btn"
                  >
                    ✕ {t.adminClearDateBtn}
                  </button>
                )}
              </div>

              <div className="editorial-admin-field">
                <label htmlFor={ANCHORS.adminFeedbackLimit} className="editorial-admin-label">
                  {t.adminLimitLabel}
                </label>
                <select
                  id={ANCHORS.adminFeedbackLimit}
                  value={effectiveLimit}
                  onChange={(e) => handleLimitChange(Number.parseInt(e.target.value, 10))}
                  className="arena-input editorial-admin-input"
                >
                  {limitOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {t.adminLimitOption(opt)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <div className="editorial-admin-split">
            <section
              id={ANCHORS.adminFeedbackList}
              aria-label={t.kpiSessions}
              className="editorial-admin-panel"
            >
              <div className="editorial-admin-panel__head">
                <h2 className="editorial-display editorial-admin-panel__title">
                  {t.kpiSessions} ({visibleEvents.length})
                </h2>
                {gameFilterId && (
                  <div className="editorial-admin-active-game">
                    <span className="truncate">{t.adminFilteringGameLabel(gameFilterId)}</span>
                    <button
                      type="button"
                      onClick={() => setGameFilterId(null)}
                      className="editorial-admin-chip-clear"
                    >
                      ✕ {t.adminClearGameFilterBtn}
                    </button>
                  </div>
                )}
              </div>

              {visibleEvents.length === 0 ? (
                <div className="editorial-page-state">{t.adminNoEvents}</div>
              ) : (
                <div className="editorial-admin-list">
                  {visibleEvents.map((evt) => {
                    const localizedLabel = getEventLocalizedLabel(evt, t);
                    const tagTone =
                      evt.kind === 'pulse'
                        ? getPulseTagTone(evt.pulseRating)
                        : getReactionTagTone(evt.reaction);
                    const hasMatchingGame = Boolean(evt.gameId && gameIdSet.has(evt.gameId));
                    const shortTime = formatShortTimestamp(evt.createdAt);
                    const displayMove = evt.kind === 'pulse' ? t.adminGameEndLabel : evt.moveSan;

                    return (
                      <article
                        key={evt.eventId}
                        data-testid="admin-feedback-item"
                        className="editorial-admin-event-row"
                      >
                        <div className="editorial-admin-event-row__top">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <EditorialTag tone={tagTone}>{localizedLabel}</EditorialTag>
                            <span className="editorial-admin-event-move">{displayMove}</span>
                            {evt.kind === 'reaction' && (
                              <span className="editorial-admin-event-meta">
                                {evt.lang.toUpperCase()} · {t.coachNames[evt.persona]}
                              </span>
                            )}
                          </div>
                          <div className="editorial-admin-event-meta">
                            {evt.userEmail && <span className="truncate">{evt.userEmail}</span>}
                            {shortTime && <span className="editorial-tabular">{shortTime}</span>}
                          </div>
                        </div>

                        {evt.note && <p className="editorial-admin-event-note">{evt.note}</p>}

                        <div className="editorial-admin-event-row__foot">
                          {evt.fen && evt.fen !== '—' ? (
                            <code className="arena-code-block editorial-admin-code">{evt.fen}</code>
                          ) : (
                            <span className="editorial-admin-event-meta">{evt.gameId ?? '—'}</span>
                          )}

                          <div className="flex shrink-0 items-center gap-1">
                            {evt.fen && evt.fen !== '—' && (
                              <button
                                type="button"
                                onClick={() => void handleCopyText(evt.fen, t.toasts.copiedFen)}
                                className="arena-btn editorial-admin-mini-btn"
                              >
                                {t.adminCopyFenBtn}
                              </button>
                            )}
                            {hasMatchingGame && evt.gameId && (
                              <button
                                type="button"
                                onClick={() => setSelectedGameId(evt.gameId ?? null)}
                                className="editorial-diary-link-btn"
                              >
                                {t.adminInspectGameBtn} →
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              <nav
                id={ANCHORS.adminFeedbackPagination}
                aria-label={t.adminPaginationAria}
                aria-busy={isPageLoading}
                className="editorial-admin-pagination"
              >
                <button
                  type="button"
                  disabled={activePageIndex === 0 || isPageLoading}
                  onClick={handlePrevPage}
                  className="arena-btn editorial-admin-mini-btn disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {t.adminPrevPageBtn}
                </button>
                <span
                  data-testid="admin-page-indicator"
                  className="editorial-tabular editorial-admin-page-indicator"
                >
                  {isPageLoading
                    ? t.adminLoadingPage
                    : `${t.adminPageIndicator(activePageIndex + 1)}${
                        !data?.nextCursor ? ` · ${t.adminEndOfResults}` : ''
                      }`}
                </span>
                <button
                  type="button"
                  disabled={!data?.nextCursor || isPageLoading}
                  onClick={handleNextPage}
                  className="arena-btn editorial-admin-mini-btn disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {t.adminNextPageBtn}
                </button>
              </nav>
            </section>

            <section
              id={ANCHORS.adminFeedbackTranscript}
              aria-label={t.adminTranscriptAria}
              className="editorial-admin-panel"
            >
              <div className="editorial-admin-panel__head">
                <h2 className="editorial-display editorial-admin-panel__title">
                  {t.adminTranscriptTitle} ({games.length})
                </h2>
              </div>

              {games.length === 0 || !selectedGame ? (
                <div className="editorial-page-state">{t.adminNoGames}</div>
              ) : (
                <div className="editorial-admin-transcript">
                  <div
                    role="group"
                    aria-label={t.adminTranscriptTitle}
                    className="editorial-admin-game-pills"
                  >
                    {games.map((game) => {
                      const isSelected = selectedGame.gameId === game.gameId;
                      const overall = computeOverallScore(game.scores5d);
                      return (
                        <button
                          key={game.gameId}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedGameId(game.gameId)}
                          className={`editorial-filter-chip${
                            isSelected ? ' editorial-filter-chip--active' : ''
                          }`}
                        >
                          <span className="truncate">{getGameScenarioLabel(game, t)}</span>
                          <span className="editorial-tabular">{overall}</span>
                          {game.confusingCount > 0 && (
                            <span className="editorial-tabular">
                              ({t.adminConfusingCountBadge(game.confusingCount)})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div data-testid="admin-transcript-detail" className="editorial-admin-detail">
                    <div className="editorial-admin-detail__head">
                      <div className="min-w-0">
                        <div className="editorial-display editorial-admin-detail__title">
                          {getGameScenarioLabel(selectedGame, t)}
                        </div>
                        <div className="editorial-admin-event-meta">
                          {selectedGame.userEmail && (
                            <span className="truncate">{selectedGame.userEmail}</span>
                          )}
                          <span>{t.adminReactionCountBadge(selectedGame.reactionCount)}</span>
                          {formatShortTimestamp(selectedGame.savedAt) && (
                            <span className="editorial-tabular">
                              {formatShortTimestamp(selectedGame.savedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                      <EditorialTag tone="accent">
                        <span className="editorial-tabular">
                          {t.scorecardOverallLbl}: {computeOverallScore(selectedGame.scores5d)}/100
                        </span>
                      </EditorialTag>
                    </div>

                    <EditorialKpiStrip
                      compact
                      columns={5}
                      items={[
                        {
                          key: 'material',
                          label: t.dimShortLabels.material,
                          value: selectedGame.scores5d.material,
                        },
                        {
                          key: 'tactics',
                          label: t.dimShortLabels.tactics,
                          value: selectedGame.scores5d.tactics,
                        },
                        {
                          key: 'calculation',
                          label: t.dimShortLabels.calculation,
                          value: selectedGame.scores5d.calculation,
                        },
                        {
                          key: 'kingSafety',
                          label: t.dimShortLabels.kingSafety,
                          value: selectedGame.scores5d.kingSafety,
                        },
                        {
                          key: 'tempo',
                          label: t.dimShortLabels.tempo,
                          value: selectedGame.scores5d.tempo,
                        },
                      ]}
                    />

                    <div className="editorial-admin-highlights">
                      <div className="editorial-admin-highlight-cell arena-card--success">
                        <strong>{t.bestMoveLbl}</strong>
                        <div className="break-words">{selectedGame.highlightMove || '—'}</div>
                      </div>
                      <div className="editorial-admin-highlight-cell arena-card--warning">
                        <strong>{t.turningPtLbl}</strong>
                        <div className="break-words">{selectedGame.turningPoint || '—'}</div>
                      </div>
                    </div>

                    {selectedGame.pulseRating && (
                      <div className="editorial-admin-pulse-box">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong>{t.adminPulseSummaryTitle}:</strong>
                          <EditorialTag tone={getPulseTagTone(selectedGame.pulseRating)}>
                            {getPulseLabel(selectedGame.pulseRating, t)}
                          </EditorialTag>
                        </div>
                        {selectedGame.pulseNote && (
                          <p className="m-0 mt-1 break-words">{selectedGame.pulseNote}</p>
                        )}
                      </div>
                    )}

                    <div className="arena-code-block editorial-admin-pgn-box">
                      <div className="flex items-center justify-between gap-1.5">
                        <strong className="text-[10px] uppercase tracking-wide">
                          {t.adminPgnMovesTitle}
                        </strong>
                        {selectedGame.pgn && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(selectedGame.pgn, t.toasts.copiedPgn)
                            }
                            className="arena-btn editorial-admin-mini-btn"
                          >
                            {t.adminCopyPgnBtn}
                          </button>
                        )}
                      </div>
                      {selectedPgnPairs.length === 0 ? (
                        <div className="editorial-admin-event-meta">{t.adminNoPgnMoves}</div>
                      ) : (
                        <ol
                          data-testid="admin-pgn-move-list"
                          className="editorial-admin-pgn-list editorial-tabular"
                        >
                          {selectedPgnPairs.map((pair) => (
                            <li key={pair.moveNumber} className="whitespace-nowrap">
                              <span className="editorial-admin-pgn-num">{pair.moveNumber}.</span>{' '}
                              <span>{pair.white}</span>
                              {pair.black ? ` ${pair.black}` : ''}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>

                    <div className="editorial-admin-detail__foot">
                      <button
                        type="button"
                        onClick={() =>
                          setGameFilterId((prev) =>
                            prev === selectedGame.gameId ? null : selectedGame.gameId,
                          )
                        }
                        aria-pressed={gameFilterId === selectedGame.gameId}
                        className={
                          gameFilterId === selectedGame.gameId
                            ? 'arena-btn--primary editorial-admin-action-btn'
                            : 'arena-btn editorial-admin-action-btn'
                        }
                      >
                        {gameFilterId === selectedGame.gameId
                          ? t.adminClearGameFilterBtn
                          : t.adminFilterByGameBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenScorecard(selectedGame.gameId)}
                        className="arena-btn--primary editorial-admin-action-btn"
                      >
                        {t.adminOpenScorecardBtn}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </EditorialPageShell>
  );
}
