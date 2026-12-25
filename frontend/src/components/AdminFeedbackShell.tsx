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
import { AppPageTopBar } from './LearnArenaChrome';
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

function getReactionBadgeStyle(reaction?: FeedbackReaction): string {
  switch (reaction) {
    case 'helpful':
      return 'arena-card--success';
    case 'confusing':
      return 'arena-card--danger';
    case 'arrows':
      return 'arena-card--info';
    case 'simpler':
    case 'harder':
      return 'arena-card--warning';
    default:
      return 'arena-panel-badge';
  }
}

function getPulseBadgeStyle(rating?: PulseRating | null): string {
  switch (rating) {
    case 'just_right':
      return 'arena-card--success';
    case 'brain_fried':
      return 'arena-card--danger';
    case 'too_easy':
      return 'arena-card--warning';
    default:
      return 'arena-panel-badge';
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

  return (
    <main
      id={ANCHORS.adminFeedback}
      aria-label={t.adminAria}
      className="arena-shell"
    >
      <AppPageTopBar
        leftSlot={
          <>
            <span aria-hidden="true" className="shrink-0 text-sm">
              🛡️
            </span>
            <h1 className="m-0 truncate text-xs font-extrabold text-[var(--topbar-text)] sm:text-sm">
              {t.adminTitle}
            </h1>
            {loadState === 'ready' && (
              <span className="arena-topbar-pill--accent hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-block">
                {t.adminSavedGamesCount(data?.kpis.totalGames ?? games.length)}
              </span>
            )}
          </>
        }
        rightSlot={
          <button
            type="button"
            onClick={handleRefresh}
            aria-label={t.adminRefreshAria}
            className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-1.5 sm:px-2 text-[10px] font-bold"
          >
            ↻ <span className="hidden sm:inline">{t.adminRefreshBtn}</span>
          </button>
        }
        lang={lang}
        switchLangAria={t.switchLangAria}
        onToggleLang={onToggleLang}
        settingsAria={t.gamification.openSettingsBtn}
        onOpenSettings={onOpenSettings ? () => onOpenSettings('board') : undefined}
        backBoardLabel={t.backBoard}
        onBackToBoard={onBackToBoard}
      />

      <div className="arena-admin-scroll">
        <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-2">
          {loadState === 'ready' && (
            <div className="arena-hub-panel flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-1">
                {filterButtons.map((btn) => (
                  <button
                    key={btn.value}
                    type="button"
                    aria-pressed={filter === btn.value}
                    onClick={() => handleFilterClick(btn.value)}
                    className={`min-h-7 rounded-lg px-2 text-[11px] font-bold ${
                      filter === btn.value ? 'arena-btn--primary' : 'arena-btn'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <label
                    htmlFor={ANCHORS.adminFeedbackFromDate}
                    className="arena-text-soft text-[10px] font-semibold"
                  >
                    {t.adminFromDateLabel}
                  </label>
                  <input
                    id={ANCHORS.adminFeedbackFromDate}
                    type="date"
                    value={effectiveFromDate}
                    onChange={(e) => handleFromDateChange(e.target.value)}
                    className="arena-input min-h-7 max-w-[140px] min-w-0 rounded-lg px-2 text-[11px]"
                  />
                  {effectiveFromDate && (
                    <button
                      type="button"
                      onClick={() => handleFromDateChange('')}
                      className="arena-btn min-h-7 rounded-lg px-2 text-[10px] font-semibold"
                    >
                      ✕ {t.adminClearDateBtn}
                    </button>
                  )}
                </div>
                <div className="flex min-w-0 items-center gap-1.5">
                  <label
                    htmlFor={ANCHORS.adminFeedbackLimit}
                    className="arena-text-soft text-[10px] font-semibold"
                  >
                    {t.adminLimitLabel}
                  </label>
                  <select
                    id={ANCHORS.adminFeedbackLimit}
                    value={effectiveLimit}
                    onChange={(e) => handleLimitChange(Number.parseInt(e.target.value, 10))}
                    className="arena-input min-h-7 rounded-lg px-2 text-[11px] font-semibold"
                  >
                    {limitOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {t.adminLimitOption(opt)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {loadState === 'forbidden' ? (
            <section
              role="alert"
              data-testid="admin-forbidden-alert"
              className="arena-hub-panel arena-card--danger mx-auto my-6 flex max-w-md flex-col items-start gap-2 border p-4 text-xs"
            >
              <h2 className="m-0 text-sm font-bold">{t.adminForbiddenTitle}</h2>
              <p className="m-0 leading-relaxed">{t.adminForbiddenDesc}</p>
              <button
                type="button"
                onClick={onBackToBoard}
                className="arena-btn--primary mt-1 min-h-8 rounded-lg px-3 text-xs font-bold"
              >
                {t.backBoard}
              </button>
            </section>
          ) : loadState === 'error' ? (
            <section
              role="alert"
              data-testid="admin-error-alert"
              className="arena-hub-panel arena-card--warning mx-auto my-6 flex max-w-md flex-col items-start gap-2 border p-4 text-xs"
            >
              <p className="m-0 font-semibold">{t.adminLoadError}</p>
              <button
                type="button"
                onClick={handleRefresh}
                className="arena-btn--primary min-h-8 rounded-lg px-3 text-xs font-bold"
              >
                {t.adminRetryBtn}
              </button>
            </section>
          ) : loadState === 'loading' && data === null ? (
            <div className="arena-text-muted flex flex-1 items-center justify-center py-12 text-xs">
              {t.adminLoading}
            </div>
          ) : (
            <>
              <section
                id={ANCHORS.adminFeedbackKpis}
                aria-label={t.adminTitle}
                className="grid shrink-0 grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2"
              >
                <div className="arena-hub-panel min-w-0 p-2">
                  <div
                    data-testid="kpi-total-events"
                    className="arena-panel-accent text-base font-extrabold tabular-nums"
                  >
                    {data?.kpis.totalEvents ?? 0}
                  </div>
                  <div className="arena-text-muted truncate text-[10px]">{t.kpiSessions}</div>
                </div>
                <div className="arena-hub-panel min-w-0 p-2">
                  <div
                    data-testid="kpi-helpful-rate"
                    className="arena-text-success text-base font-extrabold tabular-nums"
                  >
                    {Math.round((data?.kpis.helpfulRate ?? 0) * 100)}%
                  </div>
                  <div className="arena-text-muted truncate text-[10px]">{t.kpiHelpful}</div>
                </div>
                <div className="arena-hub-panel min-w-0 p-2">
                  <div
                    data-testid="kpi-just-right"
                    className="arena-text-info text-base font-extrabold tabular-nums"
                  >
                    {data?.kpis.justRightCount ?? 0}
                  </div>
                  <div className="arena-text-muted truncate text-[10px]">{t.kpiRight}</div>
                </div>
                <div className="arena-hub-panel min-w-0 p-2">
                  <div
                    data-testid="kpi-confusing-count"
                    className="arena-text-danger text-base font-extrabold tabular-nums"
                  >
                    {data?.kpis.confusingCount ?? 0}
                  </div>
                  <div className="arena-text-muted truncate text-[10px]">{t.kpiConfused}</div>
                </div>
              </section>

              <section
                id={ANCHORS.adminFeedbackDistributions}
                aria-label={t.adminDistributionsAria}
                className="grid shrink-0 grid-cols-1 gap-2 min-[540px]:grid-cols-2"
              >
                <div
                  data-testid="admin-pulse-distribution"
                  className="arena-hub-panel min-w-0 p-2.5"
                >
                  <h2 className="arena-text m-0 mb-1.5 text-[11px] font-bold">
                    {t.adminPulseDistTitle}
                  </h2>
                  <div className="grid gap-1.5">
                    {pulseBars.map((item) => (
                      <div key={item.key} className="space-y-0.5 text-[10px]">
                        <div className="arena-text-soft flex items-center justify-between gap-2">
                          <span className="truncate font-semibold">
                            {getPulseLabel(item.key, t)}
                          </span>
                          <span className="arena-text-muted shrink-0 tabular-nums">
                            {item.count} ({item.percent}%)
                          </span>
                        </div>
                        <div className="arena-progress-track h-1.5 w-full overflow-hidden rounded-full">
                          <div
                            className={`h-full rounded-full ${getPulseBarColor(item.key)}`}
                            style={{ width: `${item.percent}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div
                  data-testid="admin-reaction-breakdown"
                  className="arena-hub-panel min-w-0 p-2.5"
                >
                  <h2 className="arena-text m-0 mb-1.5 text-[11px] font-bold">
                    {t.adminReactionBreakdownTitle}
                  </h2>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {reactionBars.map((item) => (
                      <div key={item.key} className="min-w-0 space-y-0.5 text-[10px]">
                        <div className="arena-text-soft flex items-center justify-between gap-1">
                          <span className="truncate font-semibold">
                            {t.reactionAriaLabels[item.key]}
                          </span>
                          <span className="arena-text-muted shrink-0 tabular-nums">
                            {item.count} ({item.percent}%)
                          </span>
                        </div>
                        <div className="arena-progress-track h-1.5 w-full overflow-hidden rounded-full">
                          <div
                            className={`h-full rounded-full ${getReactionBarColor(item.key)}`}
                            style={{ width: `${item.percent}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 min-[640px]:grid-cols-[1.15fr_0.85fr]">
                <section
                  id={ANCHORS.adminFeedbackList}
                  aria-label={t.kpiSessions}
                  className="arena-hub-panel flex min-h-0 min-w-0 flex-col gap-1.5 p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <h2 className="arena-text m-0 text-[11px] font-bold">
                      {t.kpiSessions} ({visibleEvents.length})
                    </h2>
                    {gameFilterId && (
                      <div className="arena-chip--selected flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold">
                        <span className="max-w-36 truncate">
                          {t.adminFilteringGameLabel(gameFilterId)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setGameFilterId(null)}
                          className="rounded px-1 text-[10px] font-bold hover:opacity-80"
                        >
                          ✕ {t.adminClearGameFilterBtn}
                        </button>
                      </div>
                    )}
                  </div>

                  {visibleEvents.length === 0 ? (
                    <div className="arena-surface-subtle arena-text-muted flex flex-1 items-center justify-center border-dashed p-4 text-center text-xs">
                      {t.adminNoEvents}
                    </div>
                  ) : (
                    <div className="grid min-h-0 flex-1 content-start gap-1.5 overflow-y-auto pr-0.5">
                      {visibleEvents.map((evt) => {
                        const localizedLabel = getEventLocalizedLabel(evt, t);
                        const badgeStyle =
                          evt.kind === 'pulse'
                            ? getPulseBadgeStyle(evt.pulseRating)
                            : getReactionBadgeStyle(evt.reaction);
                        const hasMatchingGame = Boolean(evt.gameId && gameIdSet.has(evt.gameId));
                        const shortTime = formatShortTimestamp(evt.createdAt);
                        const displayMove =
                          evt.kind === 'pulse' ? t.adminGameEndLabel : evt.moveSan;

                        return (
                          <article
                            key={evt.eventId}
                            data-testid="admin-feedback-item"
                            className="arena-surface-card flex min-w-0 flex-col gap-1 p-2 text-[11px]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <span
                                  className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                                >
                                  {localizedLabel}
                                </span>
                                <span className="arena-text font-bold">{displayMove}</span>
                                {evt.kind === 'reaction' && (
                                  <span className="arena-text-muted text-[10px]">
                                    {evt.lang.toUpperCase()} · {t.coachNames[evt.persona]}
                                  </span>
                                )}
                              </div>
                              <div className="arena-text-muted flex shrink-0 items-center gap-1.5 text-[10px]">
                                {evt.userEmail && (
                                  <span className="max-w-36 truncate">{evt.userEmail}</span>
                                )}
                                {shortTime && <span className="tabular-nums">{shortTime}</span>}
                              </div>
                            </div>

                            {evt.note && (
                              <p className="arena-text-soft m-0 break-words text-[11px] leading-snug">
                                {evt.note}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              {evt.fen && evt.fen !== '—' ? (
                                <code className="arena-code-block min-w-0 max-w-full flex-1 truncate rounded px-1.5 py-0.5 text-[10px]">
                                  {evt.fen}
                                </code>
                              ) : (
                                <span className="arena-text-muted text-[10px]">
                                  {evt.gameId ?? '—'}
                                </span>
                              )}

                              <div className="flex shrink-0 items-center gap-1">
                                {evt.fen && evt.fen !== '—' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyText(evt.fen, t.toasts.copiedFen)
                                    }
                                    className="arena-btn min-h-6 rounded px-1.5 text-[10px] font-semibold"
                                  >
                                    {t.adminCopyFenBtn}
                                  </button>
                                )}
                                {hasMatchingGame && evt.gameId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedGameId(evt.gameId ?? null);
                                    }}
                                    className="arena-btn--accent min-h-6 rounded px-1.5 text-[10px] font-semibold"
                                  >
                                    {t.adminInspectGameBtn}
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
                    className="arena-divider flex flex-wrap items-center justify-between gap-1.5 border-t pt-1.5 text-[10px]"
                  >
                    <button
                      type="button"
                      disabled={activePageIndex === 0 || isPageLoading}
                      onClick={handlePrevPage}
                      className="arena-btn min-h-7 rounded-lg px-2 font-bold disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {t.adminPrevPageBtn}
                    </button>
                    <span
                      data-testid="admin-page-indicator"
                      className="arena-text-soft font-semibold tabular-nums"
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
                      className="arena-btn--accent min-h-7 rounded-lg px-2 font-bold disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {t.adminNextPageBtn}
                    </button>
                  </nav>
                </section>

                <section
                  id={ANCHORS.adminFeedbackTranscript}
                  aria-label={t.adminTranscriptAria}
                  className="arena-hub-panel flex min-h-0 min-w-0 flex-col gap-2 p-2.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <h2 className="arena-text m-0 text-[11px] font-bold">
                      {t.adminTranscriptTitle} ({games.length})
                    </h2>
                  </div>

                  {games.length === 0 || !selectedGame ? (
                    <div className="arena-surface-subtle arena-text-muted flex flex-1 items-center justify-center border-dashed p-4 text-center text-xs">
                      {t.adminNoGames}
                    </div>
                  ) : (
                    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
                      <div
                        role="group"
                        aria-label={t.adminTranscriptTitle}
                        className="flex flex-wrap gap-1"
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
                              className={`flex min-w-0 max-w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-[10px] font-semibold ${
                                isSelected ? 'arena-chip--selected' : 'arena-chip'
                              }`}
                            >
                              <span className="truncate">{getGameScenarioLabel(game, t)}</span>
                              <span className="arena-panel-accent shrink-0 tabular-nums">
                                {overall}
                              </span>
                              {game.confusingCount > 0 && (
                                <span className="arena-card--danger shrink-0 rounded border px-1 text-[9px]">
                                  {t.adminConfusingCountBadge(game.confusingCount)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div
                        data-testid="admin-transcript-detail"
                        className="arena-surface-card flex min-w-0 flex-col gap-2 p-2.5 text-[11px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="min-w-0">
                            <div className="arena-text truncate font-bold">
                              {getGameScenarioLabel(selectedGame, t)}
                            </div>
                            <div className="arena-text-muted flex flex-wrap items-center gap-1.5 text-[10px]">
                              {selectedGame.userEmail && (
                                <span className="truncate">{selectedGame.userEmail}</span>
                              )}
                              <span>{t.adminReactionCountBadge(selectedGame.reactionCount)}</span>
                              {formatShortTimestamp(selectedGame.savedAt) && (
                                <span className="tabular-nums">
                                  {formatShortTimestamp(selectedGame.savedAt)}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="arena-chip--selected shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                            {t.scorecardOverallLbl}: {computeOverallScore(selectedGame.scores5d)}/100
                          </span>
                        </div>

                        <div className="grid grid-cols-5 gap-1 text-center text-[10px]">
                          {(
                            [
                              ['material', t.dimShortLabels.material, selectedGame.scores5d.material],
                              ['tactics', t.dimShortLabels.tactics, selectedGame.scores5d.tactics],
                              [
                                'calculation',
                                t.dimShortLabels.calculation,
                                selectedGame.scores5d.calculation,
                              ],
                              [
                                'kingSafety',
                                t.dimShortLabels.kingSafety,
                                selectedGame.scores5d.kingSafety,
                              ],
                              ['tempo', t.dimShortLabels.tempo, selectedGame.scores5d.tempo],
                            ] as const
                          ).map(([dimKey, shortLabel, val]) => (
                            <div
                              key={dimKey}
                              className="arena-surface-subtle min-w-0 rounded-lg px-1 py-1"
                            >
                              <div className="arena-text-muted truncate text-[9px]">{shortLabel}</div>
                              <div className="arena-text font-extrabold tabular-nums">{val}</div>
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                          <div className="arena-card--success min-w-0 rounded-lg border p-1.5">
                            <strong className="block">{t.bestMoveLbl}</strong>
                            <div className="arena-text break-words">
                              {selectedGame.highlightMove || '—'}
                            </div>
                          </div>
                          <div className="arena-card--warning min-w-0 rounded-lg border p-1.5">
                            <strong className="block">{t.turningPtLbl}</strong>
                            <div className="arena-text break-words">
                              {selectedGame.turningPoint || '—'}
                            </div>
                          </div>
                        </div>

                        {selectedGame.pulseRating && (
                          <div className="arena-surface-subtle rounded-lg p-1.5 text-[10px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <strong className="arena-text-soft">{t.adminPulseSummaryTitle}:</strong>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${getPulseBadgeStyle(
                                  selectedGame.pulseRating,
                                )}`}
                              >
                                {getPulseLabel(selectedGame.pulseRating, t)}
                              </span>
                            </div>
                            {selectedGame.pulseNote && (
                              <p className="arena-text m-0 mt-1 break-words">
                                {selectedGame.pulseNote}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="arena-code-block rounded-lg p-2">
                          <div className="mb-1 flex items-center justify-between gap-1.5">
                            <strong className="arena-text-soft text-[10px]">
                              {t.adminPgnMovesTitle}
                            </strong>
                            {selectedGame.pgn && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText(selectedGame.pgn, t.toasts.copiedPgn)
                                }
                                className="arena-btn min-h-6 rounded px-1.5 text-[10px] font-semibold"
                              >
                                {t.adminCopyPgnBtn}
                              </button>
                            )}
                          </div>
                          {selectedPgnPairs.length === 0 ? (
                            <div className="arena-text-muted text-[10px]">{t.adminNoPgnMoves}</div>
                          ) : (
                            <ol
                              data-testid="admin-pgn-move-list"
                              className="arena-text m-0 flex max-h-24 list-none flex-wrap gap-x-2.5 gap-y-1 overflow-y-auto p-0 font-mono text-[10px]"
                            >
                              {selectedPgnPairs.map((pair) => (
                                <li key={pair.moveNumber} className="whitespace-nowrap">
                                  <span className="arena-text-muted">{pair.moveNumber}.</span>{' '}
                                  <span>{pair.white}</span>
                                  {pair.black ? ` ${pair.black}` : ''}
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setGameFilterId((prev) =>
                                prev === selectedGame.gameId ? null : selectedGame.gameId,
                              )
                            }
                            aria-pressed={gameFilterId === selectedGame.gameId}
                            className={`min-h-7 rounded-lg px-2 text-[10px] font-bold ${
                              gameFilterId === selectedGame.gameId
                                ? 'arena-btn--primary'
                                : 'arena-btn'
                            }`}
                          >
                            {gameFilterId === selectedGame.gameId
                              ? t.adminClearGameFilterBtn
                              : t.adminFilterByGameBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenScorecard(selectedGame.gameId)}
                            className="arena-btn--primary min-h-7 rounded-lg px-2.5 text-[10px] font-bold"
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
        </div>
      </div>
    </main>
  );
}
