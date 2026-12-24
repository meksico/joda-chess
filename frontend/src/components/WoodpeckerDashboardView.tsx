import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  extractBottleneckDashboardPreview,
  formatCountdownSec,
  formatSolveTimeSec,
  formatWindowDuration,
  getModuleIdForCycle,
  WOODPECKER_CLOCK_ECONOMY_MODULE_ID,
  WOODPECKER_CONVERSION_SPARRING_MODULE_ID,
  WOODPECKER_CYCLE1_BATCHES,
  WOODPECKER_RAPID_AUDIT_MODULE_ID,
  WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
  WOODPECKER_TRANSFER_BOSS_MODULE_ID,
  WOODPECKER_WINDOW_SPECS,
} from '../domain/woodpeckerRunner';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import type { LearnTab, PhaseId, WoodpeckerCycleNumber } from '../shared/routes';
import type {
  GamificationSummaryResponse,
  Lang,
  WoodpeckerCycleRecord,
  WoodpeckerCyclesListResponse,
} from '../shared/types';
import { FatigueBanner } from './FatigueBanner';
import { AppPageTopBar } from './LearnArenaChrome';
import { StreakHudPill } from './StreakHudPill';

export interface WoodpeckerDashboardViewProps {
  t: CopyDictionary;
  lang: Lang;
  selectedCycle?: WoodpeckerCycleNumber;
  api: ApiPort;
  gamificationSummary?: GamificationSummaryResponse | null;
  settingsOpen?: boolean;
  onSelectCycle: (cycle: WoodpeckerCycleNumber) => void;
  onOpenModule: (moduleId: string, tab?: LearnTab) => void;
  onOpenRoadmap: (phase?: PhaseId) => void;
  onOpenBadges?: () => void;
  onOpenSettings?: () => void;
  onToggleLang: () => void;
  onBackToBoard: () => void;
}

const CYCLE_STATUS_CLASSES: Record<
  'not_started' | 'in_progress' | 'completed' | 'expired',
  string
> = {
  completed: 'arena-card--success',
  in_progress: 'arena-card--info',
  expired: 'arena-card--danger',
  not_started: 'arena-panel-badge',
};

export function WoodpeckerDashboardView({
  t,
  lang,
  selectedCycle,
  api,
  gamificationSummary = null,
  settingsOpen = false,
  onSelectCycle,
  onOpenModule,
  onOpenRoadmap,
  onOpenBadges,
  onOpenSettings,
  onToggleLang,
  onBackToBoard,
}: WoodpeckerDashboardViewProps) {
  const [data, setData] = useState<WoodpeckerCyclesListResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [elapsedTickSec, setElapsedTickSec] = useState<number>(0);

  const loadCycles = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      if (!api.getWoodpeckerCycles) {
        setData({
          cycles: [],
          activeCycleNumber: null,
          latestCompletedCycleNumber: null,
          recommendedNextCycleNumber: 1,
          totalCycles: 7,
          targetWindows: [...WOODPECKER_WINDOW_SPECS],
          bottleneckQueueIds: [],
          cycle1BaselineAvgSec: null,
          bestSpeedCompressionRatio: null,
          singleDaySprintVerified: false,
        });
      } else {
        const res = await api.getWoodpeckerCycles();
        setData(res);
      }
      setElapsedTickSec(0);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadCycles();
  }, [loadCycles]);

  // Live 1s countdown ticker for active compression window clock
  useEffect(() => {
    if (!data?.activeCycleNumber) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setElapsedTickSec((prev) => prev + 1);
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [data?.activeCycleNumber]);

  // RULE-OVERLAY-DISMISS: Pressing Escape closes the dashboard back to Play Arena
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

  const cyclesByNumber = useMemo(() => {
    const map = new Map<number, WoodpeckerCycleRecord>();
    for (const item of data?.cycles ?? []) {
      map.set(item.cycleNumber, item);
    }
    return map;
  }, [data]);

  const activeCycleNum: WoodpeckerCycleNumber = useMemo(() => {
    if (selectedCycle !== undefined) {
      return selectedCycle;
    }
    const rec = data?.recommendedNextCycleNumber ?? 1;
    return Math.max(1, Math.min(7, rec)) as WoodpeckerCycleNumber;
  }, [data?.recommendedNextCycleNumber, selectedCycle]);

  const windowSpecs = useMemo(
    () => (data && data.targetWindows.length > 0 ? data.targetWindows : WOODPECKER_WINDOW_SPECS),
    [data],
  );

  const selectedSpec = useMemo(
    () => windowSpecs.find((spec) => spec.cycleNumber === activeCycleNum) ?? WOODPECKER_WINDOW_SPECS[0],
    [activeCycleNum, windowSpecs],
  );

  const selectedRecord = cyclesByNumber.get(activeCycleNum) ?? null;
  const isSprintExemptCycle = activeCycleNum === 6 || activeCycleNum === 7;

  const selectedRemainingSec = useMemo(() => {
    if (!selectedRecord || selectedRecord.status !== 'in_progress') {
      return 0;
    }
    const base = selectedRecord.windowRemainingSec ?? selectedSpec.targetWindowHours * 3600;
    return Math.max(0, base - elapsedTickSec);
  }, [elapsedTickSec, selectedRecord, selectedSpec.targetWindowHours]);

  const bottleneckPreview = useMemo(
    () => extractBottleneckDashboardPreview(data?.cycles ?? [], 6),
    [data?.cycles],
  );

  const maxSpeedRatio = useMemo(() => {
    const ratios = (data?.cycles ?? [])
      .map((item) => item.speedCompressionRatio ?? 0)
      .filter((val) => val > 0);
    return Math.max(4, ...ratios);
  }, [data?.cycles]);

  const w = t.woodpecker;

  return (
    <main
      id={ANCHORS.woodpeckerDashboard}
      aria-label={w.dashboardAria}
      className="arena-shell"
    >
      <AppPageTopBar
        leftSlot={
          <>
            <span aria-hidden="true" className="shrink-0 text-sm">
              🪶
            </span>
            <h1 className="truncate text-xs font-extrabold text-[var(--topbar-text)] sm:text-sm">
              {w.dashboardTitle}
            </h1>
            <span className="arena-topbar-pill--accent hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold md:inline-block">
              {w.cycleLabel(activeCycleNum)} ·{' '}
              {formatWindowDuration(selectedSpec.targetWindowHours, lang)}
            </span>
          </>
        }
        rightSlot={
          <>
            {onOpenBadges && onOpenSettings && (
              <StreakHudPill
                t={t}
                summary={gamificationSummary}
                onOpenBadges={onOpenBadges}
                onOpenSettings={onOpenSettings}
              />
            )}
            <button
              type="button"
              onClick={() => onOpenRoadmap('phase_5')}
              className="arena-topbar-pill min-h-[26px] md:min-h-[30px] shrink-0 whitespace-nowrap rounded-full px-1.5 sm:px-2 text-[10px] font-bold"
            >
              {t.curriculum.learnBackRoadmap}
            </button>
          </>
        }
        lang={lang}
        switchLangAria={t.switchLangAria}
        onToggleLang={onToggleLang}
        settingsAria={t.gamification.openSettingsBtn}
        onOpenSettings={onOpenSettings}
        backBoardLabel={t.backBoard}
        onBackToBoard={onBackToBoard}
      />

      <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

      {loading ? (
        <div className="arena-page-stage flex items-center justify-center">
          <div className="arena-hub-panel arena-text-soft px-5 py-4 text-xs font-semibold">
            {w.dashboardLoading}
          </div>
        </div>
      ) : loadError || !data ? (
        <div className="arena-page-stage flex items-center justify-center">
          <div className="arena-hub-panel flex flex-col items-center justify-center gap-3 px-5 py-4 text-center">
            <p className="arena-text-danger m-0 text-xs font-semibold">{w.dashboardLoadError}</p>
            <button
              type="button"
              onClick={() => void loadCycles()}
              className="arena-btn--primary rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              {w.dashboardRetryBtn}
            </button>
          </div>
        </div>
      ) : (
        <div className="arena-page-stage flex">
          <div className="arena-hub-grid">
            <nav
              id={ANCHORS.woodpeckerDashboardCycles}
              aria-label={w.cyclesRailAria}
              className="arena-hub-panel flex min-h-0 w-[160px] shrink-0 flex-col gap-1 overflow-y-auto p-1.5 sm:w-[208px] md:w-[238px]"
            >
              {windowSpecs.map((spec) => {
                const cycleNum = spec.cycleNumber as WoodpeckerCycleNumber;
                const rec = cyclesByNumber.get(cycleNum) ?? null;
                const statusKey = rec ? rec.status : 'not_started';
                const isSelected = cycleNum === activeCycleNum;
                const pct =
                  rec && rec.deckSize > 0
                    ? Math.min(100, Math.round((100 * rec.completedCount) / rec.deckSize))
                    : 0;
                const isExempt = cycleNum === 6 || cycleNum === 7;

                return (
                  <button
                    key={cycleNum}
                    type="button"
                    data-woodpecker-cycle={cycleNum}
                    aria-current={isSelected ? 'page' : undefined}
                    aria-pressed={isSelected}
                    onClick={() => onSelectCycle(cycleNum)}
                    className={`flex w-full min-w-0 flex-col gap-1 rounded-lg border p-2 text-left transition-colors ${
                      isSelected ? 'arena-card--selected' : 'arena-option-card'
                    }`}
                  >
                    <div className="flex min-w-0 items-center justify-between gap-1">
                      <span
                        className={`truncate text-[11px] font-extrabold ${
                          isSelected ? 'arena-panel-accent' : 'arena-text'
                        }`}
                      >
                        {w.cycleLabel(cycleNum)}
                      </span>
                      <span
                        className={`shrink-0 rounded border px-1 py-0.5 text-[8px] font-bold ${CYCLE_STATUS_CLASSES[statusKey]}`}
                      >
                        {w.cycleStatusLabels[statusKey]}
                      </span>
                    </div>

                    <div className="arena-text-soft flex flex-wrap items-center justify-between gap-1 text-[9px] font-semibold">
                      <span>
                        {w.cycleWindowTag(
                          formatWindowDuration(spec.targetWindowHours, lang),
                          spec.windowCompressionFactor,
                        )}
                      </span>
                      {isExempt && (
                        <span className="arena-card--success rounded border px-1 py-0.5 text-[8px] font-extrabold">
                          STRK-06
                        </span>
                      )}
                    </div>

                    <div className="arena-progress-track h-1.5 w-full overflow-hidden rounded-full">
                      <div
                        className={`h-full transition-[width] duration-200 ${
                          statusKey === 'completed'
                            ? 'arena-progress-fill--success'
                            : statusKey === 'expired'
                              ? 'arena-progress-fill--danger'
                              : 'arena-progress-fill'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex min-w-0 items-center justify-between gap-1 text-[9px] font-semibold tabular-nums">
                      <span className="arena-text-muted truncate">
                        {rec ? `${rec.completedCount}/${rec.deckSize}` : '0/700'}
                      </span>
                      <span className="arena-text-star shrink-0">
                        {rec && rec.completedCount > 0
                          ? `${rec.accuracyPct}%${
                              rec.speedCompressionRatio
                                ? ` · ${w.compressionRatioValue(rec.speedCompressionRatio)}`
                                : ''
                            }`
                          : w.targetAccuracyLine(spec.targetAccuracyPct)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </nav>

            <div className="arena-hub-panel flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto p-2 sm:p-3">
              <section
                id={ANCHORS.woodpeckerDashboardMetrics}
                aria-label={w.metricsSectionAria}
                className="arena-surface-card flex flex-col gap-2 p-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="arena-text text-xs font-extrabold sm:text-sm">
                        {w.cycleLabel(activeCycleNum)} —{' '}
                        {formatWindowDuration(selectedSpec.targetWindowHours, lang)}
                      </h2>
                      <span className="arena-chip--selected rounded-full px-2 py-0.5 text-[10px] font-extrabold">
                        {selectedSpec.windowCompressionFactor}×
                      </span>
                      <span className="arena-panel-badge rounded-full px-2 py-0.5 text-[10px] font-bold">
                        {w.targetAccuracyLine(selectedSpec.targetAccuracyPct)}
                      </span>
                      {isSprintExemptCycle && (
                        <span
                          data-testid="woodpecker-strk06-badge"
                          className="arena-card--success rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                        >
                          {w.strk06ExemptBadge}
                        </span>
                      )}
                    </div>
                    <p className="arena-text-soft mt-1 text-[10px]">{w.dashboardSubtitle}</p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void loadCycles()}
                      className="arena-btn min-h-[28px] rounded-lg px-2 py-1 text-[10px] font-bold"
                    >
                      {w.dashboardRefreshBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule(getModuleIdForCycle(activeCycleNum), 'practice')}
                      className="arena-btn--primary min-h-[28px] rounded-lg px-3 py-1 text-[11px] font-extrabold"
                    >
                      {selectedRecord?.status === 'in_progress'
                        ? w.resumeCycleBtn(
                            activeCycleNum,
                            selectedRecord.completedCount,
                            selectedRecord.deckSize,
                          )
                        : selectedRecord?.status === 'expired' ||
                            selectedRecord?.status === 'completed'
                          ? w.restartCycleBtn(activeCycleNum)
                          : w.startCycleBtn(activeCycleNum)}
                    </button>
                  </div>
                </div>

                {isSprintExemptCycle && (
                  <p className="arena-card--success rounded-lg border px-2 py-1 text-[10px] font-semibold">
                    {w.strk06ExemptNote}
                  </p>
                )}

                {activeCycleNum === 1 && (
                  <div className="arena-surface-subtle flex flex-wrap items-center gap-1.5 px-2 py-1.5 text-[10px]">
                    <span className="arena-text-soft font-bold">{w.cycle1BatchPrompt}</span>
                    {WOODPECKER_CYCLE1_BATCHES.map((batchItem) => (
                      <button
                        key={batchItem.moduleId}
                        type="button"
                        onClick={() => onOpenModule(batchItem.moduleId, 'practice')}
                        className="arena-btn--accent min-h-[26px] rounded-md px-2 py-0.5 text-[10px] font-bold"
                      >
                        {batchItem.code} ({batchItem.rangeLabel})
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
                  <div className="arena-surface-subtle min-w-0 p-2">
                    <div className="arena-text-muted truncate text-[9px] font-bold uppercase">
                      {w.kpiCycle1Baseline}
                    </div>
                    <div className="arena-text mt-0.5 truncate text-xs font-extrabold tabular-nums">
                      {data.cycle1BaselineAvgSec !== null &&
                      data.cycle1BaselineAvgSec !== undefined
                        ? `${data.cycle1BaselineAvgSec.toFixed(1)}s`
                        : w.kpiPending}
                    </div>
                  </div>

                  <div className="arena-surface-subtle min-w-0 p-2">
                    <div className="arena-text-muted truncate text-[9px] font-bold uppercase">
                      {w.kpiBestCompression}
                    </div>
                    <div className="arena-text-success mt-0.5 truncate text-xs font-extrabold tabular-nums">
                      {data.bestSpeedCompressionRatio !== null &&
                      data.bestSpeedCompressionRatio !== undefined
                        ? w.compressionRatioValue(data.bestSpeedCompressionRatio)
                        : w.kpiPending}
                    </div>
                  </div>

                  <div className="arena-surface-subtle min-w-0 p-2">
                    <div className="arena-text-muted truncate text-[9px] font-bold uppercase">
                      {w.kpiSingleDayGate}
                    </div>
                    <div className="mt-0.5 truncate text-xs font-extrabold">
                      <span
                        className={
                          data.singleDaySprintVerified
                            ? 'arena-text-success'
                            : 'arena-text-warning'
                        }
                      >
                        {data.singleDaySprintVerified ? w.kpiVerifiedBadge : w.kpiPendingBadge}
                      </span>
                    </div>
                  </div>

                  <div className="arena-surface-subtle min-w-0 p-2">
                    <div className="arena-text-muted truncate text-[9px] font-bold uppercase">
                      {w.kpiWindowCountdown}
                    </div>
                    <div className="arena-panel-accent mt-0.5 truncate text-xs font-extrabold tabular-nums">
                      {selectedRecord?.status === 'in_progress'
                        ? formatCountdownSec(selectedRemainingSec, lang)
                        : formatWindowDuration(selectedSpec.targetWindowHours, lang)}
                    </div>
                    {selectedRecord && (
                      <div className="arena-text-muted truncate text-[9px] font-semibold">
                        {w.kpiCheckpointsLabel(selectedRecord.batchCheckpointsCount)}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  aria-label={w.compressionChartAria}
                  className="arena-surface-subtle flex flex-col gap-1.5 p-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <h3 className="arena-text-soft text-[10px] font-extrabold uppercase">
                      {w.compressionChartTitle}
                    </h3>
                    {selectedRecord && selectedRecord.blindGuessCount > 0 && (
                      <span className="arena-card--warning rounded border px-1.5 py-0.5 text-[9px] font-bold">
                        {w.antiGuessCountBadge(selectedRecord.blindGuessCount)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {windowSpecs.map((spec) => {
                      const cNum = spec.cycleNumber as WoodpeckerCycleNumber;
                      const rec = cyclesByNumber.get(cNum) ?? null;
                      const ratio = rec?.speedCompressionRatio ?? null;
                      const barHeightPct =
                        ratio !== null
                          ? Math.max(18, Math.min(100, Math.round((ratio / maxSpeedRatio) * 100)))
                          : Math.max(
                              12,
                              Math.min(
                                100,
                                Math.round((Math.log2(spec.windowCompressionFactor + 1) / 7) * 100),
                              ),
                            );
                      const isSelected = cNum === activeCycleNum;

                      return (
                        <div
                          key={cNum}
                          data-compression-bar={cNum}
                          className={`flex min-w-0 flex-col items-center gap-1 rounded-md border p-1 text-center ${
                            isSelected ? 'arena-card--selected' : 'arena-surface-card'
                          }`}
                        >
                          <div className="arena-progress-track flex h-12 w-full items-end justify-center rounded p-0.5">
                            <div
                              className={`w-full max-w-[22px] rounded-t transition-all duration-300 ${
                                ratio !== null ? 'arena-progress-fill' : 'arena-progress-fill--muted'
                              }`}
                              style={{ height: `${barHeightPct}%` }}
                            />
                          </div>
                          <span className="arena-text text-[9px] font-extrabold">C{cNum}</span>
                          <span
                            className={`truncate text-[8px] font-bold tabular-nums ${
                              ratio !== null ? 'arena-panel-accent' : 'arena-text-muted'
                            }`}
                          >
                            {ratio !== null
                              ? w.compressionRatioValue(ratio)
                              : `${spec.windowCompressionFactor}×`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section
                id={ANCHORS.woodpeckerDashboardBottleneck}
                aria-label={w.bottleneckSectionAria}
                className="arena-surface-card flex flex-col gap-2 p-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="arena-text-warning text-xs font-extrabold">
                        🎯 {w.bottleneckTitle}
                      </h2>
                      {bottleneckPreview.sourceCycleNumber !== null && (
                        <span className="arena-panel-badge rounded-full px-2 py-0.5 text-[9px] font-bold">
                          {w.bottleneckSourceCycle(bottleneckPreview.sourceCycleNumber)}
                        </span>
                      )}
                    </div>
                    <p className="arena-text-soft mt-0.5 text-[10px]">{w.bottleneckSubtitle}</p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenModule('wp_5_2_2', 'practice')}
                      className="arena-btn--active-warning min-h-[28px] rounded-lg px-2.5 py-1 text-[10px] font-extrabold"
                    >
                      {w.launchBottleneck522Btn}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModule('wp_5_3_3', 'practice')}
                      className="arena-btn--danger min-h-[28px] rounded-lg px-2.5 py-1 text-[10px] font-extrabold"
                    >
                      {w.launchOutliers533Btn}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span
                    data-testid="bottleneck-522-count"
                    className="arena-card--warning rounded-md border px-2 py-0.5"
                  >
                    {w.bottleneckSlowMissedLabel(bottleneckPreview.slowestAndMissedCount)}
                  </span>
                  <span
                    data-testid="bottleneck-533-count"
                    className="arena-card--danger rounded-md border px-2 py-0.5"
                  >
                    {w.bottleneckOutliersLabel(bottleneckPreview.outliersOver15sCount)}
                  </span>
                </div>

                {bottleneckPreview.topSlowestAndMissed.length === 0 ? (
                  <p className="arena-surface-subtle arena-text-muted px-2.5 py-2 text-[10px]">
                    {w.bottleneckEmptyDesc}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
                    {bottleneckPreview.topSlowestAndMissed.map((entry) => (
                      <div
                        key={entry.exerciseId}
                        className="arena-surface-subtle flex min-w-0 items-center justify-between gap-1.5 px-2 py-1 text-[10px]"
                      >
                        <span className="arena-text truncate font-mono font-bold">
                          {entry.exerciseId}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          {entry.timeSpentMs > 0 && (
                            <span
                              className={`rounded border px-1 py-0.5 text-[9px] font-bold tabular-nums ${
                                entry.isOutlierOver15s
                                  ? 'arena-card--danger'
                                  : 'arena-panel-badge'
                              }`}
                            >
                              {formatSolveTimeSec(entry.timeSpentMs)}
                            </span>
                          )}
                          {entry.missed && (
                            <span className="arena-card--warning rounded border px-1 py-0.5 text-[9px] font-bold">
                              {t.curriculum.puzzleStatusMissed}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section
                id={ANCHORS.woodpeckerDashboardTransfer}
                aria-label={w.transferSectionAria}
                className="arena-surface-card flex flex-col gap-2 p-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="arena-text-success text-xs font-extrabold">
                        🎓 {w.transferSectionTitle}
                      </h2>
                      <span
                        data-testid="woodpecker-transfer-gate-badge"
                        className={`rounded-full border px-2 py-0.5 text-[9px] font-extrabold ${
                          data.singleDaySprintVerified
                            ? 'arena-card--success'
                            : 'arena-card--warning'
                        }`}
                      >
                        {data.singleDaySprintVerified
                          ? w.transfer546GateVerifiedBadge
                          : w.transfer546GateLockedBadge}
                      </span>
                    </div>
                    <p className="arena-text-soft mt-0.5 text-[10px]">
                      {w.transferSectionSubtitle}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  <div className="arena-surface-subtle flex min-w-0 flex-col justify-between gap-1.5 p-2">
                    <div className="min-w-0">
                      <div className="arena-text-info truncate text-[11px] font-extrabold">
                        {w.transfer542Title}
                      </div>
                      <p className="arena-text-soft mt-0.5 text-[10px]">{w.transfer542Meta}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenModule(WOODPECKER_CLOCK_ECONOMY_MODULE_ID, 'practice')}
                      className="arena-btn--info min-h-[26px] self-start rounded-md px-2 py-0.5 text-[10px] font-bold"
                    >
                      {w.transfer542Btn}
                    </button>
                  </div>

                  <div className="arena-surface-subtle flex min-w-0 flex-col justify-between gap-1.5 p-2">
                    <div className="min-w-0">
                      <div className="arena-text-success truncate text-[11px] font-extrabold">
                        {w.transfer544Title}
                      </div>
                      <p className="arena-text-soft mt-0.5 text-[10px]">{w.transfer544Meta}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenModule(WOODPECKER_CONVERSION_SPARRING_MODULE_ID, 'practice')
                      }
                      className="arena-btn--active-success min-h-[26px] self-start rounded-md px-2 py-0.5 text-[10px] font-bold"
                    >
                      {w.transfer544Btn}
                    </button>
                  </div>

                  <div className="arena-surface-subtle flex min-w-0 flex-col justify-between gap-1.5 p-2">
                    <div className="min-w-0">
                      <div className="arena-text-purple truncate text-[11px] font-extrabold">
                        {w.transfer545Title}
                      </div>
                      <p className="arena-text-soft mt-0.5 text-[10px] tabular-nums">
                        {w.transfer545Meta(
                          Math.min(
                            WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
                            gamificationSummary?.streak.validRapidGamesCount ?? 0,
                          ),
                          Math.min(
                            WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
                            gamificationSummary?.streak.validSelfReviewsCount ?? 0,
                          ),
                          WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenModule(WOODPECKER_RAPID_AUDIT_MODULE_ID, 'lesson')}
                      className="arena-btn--purple min-h-[26px] self-start rounded-md px-2 py-0.5 text-[10px] font-bold"
                    >
                      {w.transfer545Btn}
                    </button>
                  </div>

                  <div className="arena-surface-subtle flex min-w-0 flex-col justify-between gap-1.5 p-2">
                    <div className="min-w-0">
                      <div className="arena-text-warning truncate text-[11px] font-extrabold">
                        {w.transfer546Title}
                      </div>
                      <p className="arena-text-soft mt-0.5 text-[10px]">{w.transfer546Meta}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenModule(WOODPECKER_TRANSFER_BOSS_MODULE_ID, 'practice')}
                      className="arena-btn--active-warning min-h-[26px] self-start rounded-md px-2 py-0.5 text-[10px] font-extrabold"
                    >
                      {w.transfer546Btn}
                    </button>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
