import {
  computeCooldownRemainingSecFromIso,
  formatCooldownCountdown,
  getYusupovBookInfo,
} from '../domain/lessonExam';
import {
  formatCountdownSec,
  formatWindowDuration,
  getCycleNumberForModule,
  getModuleIdForCycle,
  WOODPECKER_BOTTLENECK_MODULE_IDS,
  WOODPECKER_CYCLE1_BATCHES,
  WOODPECKER_RAPID_AUDIT_MODULE_ID,
  WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
  WOODPECKER_TRANSFER_BOSS_MODULE_ID,
} from '../domain/woodpeckerRunner';
import {
  useRoadmapController,
  type RoadmapViewProps,
} from '../hooks/useRoadmapController';
import { ANCHORS } from '../shared/anchors';
import { isReleasePlayable } from '../shared/releases';
import type { WoodpeckerCycleNumber } from '../shared/routes';
import type { ModuleProgressStatus, YusupovColorTier } from '../shared/types';
import { AppTopBar } from './AppTopBar';
import { FatigueBanner } from './FatigueBanner';

export type { RoadmapViewProps };

const WOODPECKER_SINGLE_DAY_GATE_MODULE_ID = 'wp_5_3_6';

const STATUS_BADGE_CLASSES: Record<ModuleProgressStatus, string> = {
  mastered: 'arena-card--success',
  in_progress: 'arena-card--info',
  unlocked: 'arena-card--purple',
  cooldown: 'arena-card--warning',
  locked: 'arena-panel-badge',
};

const COLOR_TIER_CARD_STYLES: Record<
  YusupovColorTier,
  { container: string; pill: string; heading: string; activeBtn: string }
> = {
  Orange: {
    container: 'arena-card--orange',
    pill: 'arena-card--orange',
    heading: 'arena-text-orange',
    activeBtn: 'arena-btn--orange',
  },
  Blue: {
    container: 'arena-card--info',
    pill: 'arena-card--info',
    heading: 'arena-text-info',
    activeBtn: 'arena-btn--info',
  },
  Green: {
    container: 'arena-card--success',
    pill: 'arena-card--success',
    heading: 'arena-text-success',
    activeBtn: 'arena-btn--active-success',
  },
};

function StarMeter({ stars, label }: { stars: number; label: string }) {
  const clamped = Math.max(0, Math.min(3, Math.round(stars)));
  return (
    <span
      aria-label={label}
      className="inline-flex shrink-0 items-center gap-0.5 text-[11px] leading-none"
    >
      {[1, 2, 3].map((idx) => (
        <span
          key={idx}
          aria-hidden="true"
          className={idx <= clamped ? 'arena-text-star' : 'arena-text-muted opacity-40'}
        >
          {idx <= clamped ? '★' : '☆'}
        </span>
      ))}
    </span>
  );
}

export function RoadmapView(props: RoadmapViewProps) {
  const {
    t,
    lang,
    gamificationSummary = null,
    onSelectPhase,
    onOpenModule,
    onOpenSettings,
    onToggleLang,
  } = props;
  const {
    data,
    loading,
    loadError,
    setSelectedModuleId,
    selectedColorTier,
    setSelectedColorTier,
    phaseListRef,
    woodpeckerData,
    woodpeckerLoading,
    woodpeckerError,
    loadPhases,
    loadWoodpeckerCycles,
    activePhaseSummary,
    resolvedActiveReleases,
    isPhase5Playable,
    isPhase6,
    tierGroups,
    phase6ColorTierGroups,
    visiblePhase6ColorTierGroups,
    phase6GraduationStats,
    inspectedModule,
    cyclesByNumber,
    windowSpecs,
    activeCycleNum,
    selectedWindowSpec,
    selectedCycleRecord,
    isSprintExemptCycle,
    selectedRemainingSec,
    bottleneckPreview,
    maxSpeedRatio,
    rapidAuditDone,
    inspectedCycleNum,
    inspectedCycleRecord,
    overallStats,
  } = useRoadmapController(props);

  const c = t.curriculum;
  const w = t.woodpecker;

  return (
    <main
      id={ANCHORS.roadmapDrawer}
      aria-label={c.roadmapAria}
      className="arena-shell"
    >
      <AppTopBar
        t={t}
        lang={lang}
        gamificationSummary={gamificationSummary}
        onToggleLang={onToggleLang}
        onOpenSettings={onOpenSettings}
        leftSlot={
          <>
            <span aria-hidden="true" className="shrink-0 text-sm">
              🗺️
            </span>
            <h1 className="truncate text-xs font-extrabold text-[var(--topbar-text)] sm:text-sm">
              {c.roadmapTitle}
            </h1>
            {data && (
              <span className="arena-topbar-pill--accent hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-block">
                {c.phaseProgressPill(
                  overallStats.mastered,
                  overallStats.playable,
                  overallStats.earnedStars,
                  overallStats.maxStars,
                )}
              </span>
            )}
          </>
        }
      />

      <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />

      {loading ? (
        <div className="arena-page-stage flex items-center justify-center">
          <div className="arena-hub-panel arena-text-soft px-5 py-4 text-xs font-semibold">
            {c.roadmapLoading}
          </div>
        </div>
      ) : loadError || !data || !activePhaseSummary ? (
        <div className="arena-page-stage flex items-center justify-center">
          <div className="arena-hub-panel flex flex-col items-center justify-center gap-3 px-5 py-4 text-center">
            <p className="arena-text-danger m-0 text-xs font-semibold">{c.roadmapLoadError}</p>
            <button
              type="button"
              onClick={() => void loadPhases()}
              className="arena-btn--primary rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              {c.roadmapRetryBtn}
            </button>
          </div>
        </div>
      ) : (
        <div className="arena-page-stage flex">
          <div className="arena-hub-grid">
            <nav
              ref={phaseListRef}
              id={ANCHORS.roadmapDrawerPhaseList}
              data-scroll-x="true"
              aria-label={c.roadmapPhasesAria}
              className="arena-hub-panel flex min-h-0 w-[166px] shrink-0 flex-col gap-1.5 overflow-x-hidden overflow-y-auto p-1.5 sm:w-[216px] md:w-[252px]"
            >
              {data.phases.map((summary) => {
                const isSelected = summary.phase.phaseId === activePhaseSummary.phase.phaseId;
                const isPlayablePhase = isReleasePlayable(
                  summary.phase.playableInRelease,
                  resolvedActiveReleases,
                );
                const phasePct =
                  summary.totalModules > 0
                    ? Math.min(
                        100,
                        Math.round((100 * summary.masteredModules) / summary.totalModules),
                      )
                    : 0;
                return (
                  <button
                    key={summary.phase.phaseId}
                    type="button"
                    aria-current={isSelected ? 'page' : undefined}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedModuleId(null);
                      onSelectPhase(summary.phase.phaseId);
                    }}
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
                        {summary.phase.title[lang]}
                      </span>
                    </div>
                    <div className="roadmap-phase-meta flex flex-wrap items-center justify-between gap-1 text-[9px] font-bold">
                      <span className="arena-text-muted">
                        {c.eloBandLabel(
                          summary.phase.targetEloBand.min,
                          summary.phase.targetEloBand.max,
                        )}
                      </span>
                      {!isPlayablePhase ? (
                        <span className="arena-card--warning rounded border px-1.5 py-0.5">
                          {c.comingInRelease(summary.phase.playableInRelease)}
                        </span>
                      ) : (
                        <span
                          className={`rounded border px-1.5 py-0.5 ${
                            summary.unlocked ? 'arena-card--success' : 'arena-panel-badge'
                          }`}
                        >
                          {summary.unlocked ? c.phaseUnlockedBadge : c.phaseLockedBadge}
                        </span>
                      )}
                    </div>
                    {isPlayablePhase && (
                      <>
                        <div className="arena-progress-track h-1 w-full overflow-hidden rounded-full">
                          <div
                            className="arena-progress-fill h-full transition-[width] duration-200"
                            style={{ width: `${phasePct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[9px] font-semibold">
                          <span className="arena-text-soft tabular-nums">
                            {summary.masteredModules}/{summary.totalModules}
                          </span>
                          <span className="arena-text-star tabular-nums">
                            ★ {summary.earnedStars}/{summary.maxStars}
                          </span>
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </nav>

            <section
              id={ANCHORS.roadmapDrawerTierList}
              aria-label={c.roadmapTiersAria}
              className="arena-hub-panel flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto p-2 sm:p-3"
            >
              <div className="arena-surface-card p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <h2 className="arena-text text-xs font-extrabold sm:text-sm">
                      {activePhaseSummary.phase.title[lang]}
                    </h2>
                    <span className="arena-panel-badge rounded-full px-2 py-0.5 text-[10px] font-bold">
                      {c.eloBandLabel(
                        activePhaseSummary.phase.targetEloBand.min,
                        activePhaseSummary.phase.targetEloBand.max,
                      )}
                    </span>
                  </div>
                  {!isReleasePlayable(
                    activePhaseSummary.phase.playableInRelease,
                    resolvedActiveReleases,
                  ) ? (
                    <span className="arena-card--warning rounded-full border px-2 py-0.5 text-[10px] font-extrabold">
                      {c.comingInRelease(activePhaseSummary.phase.playableInRelease)}
                    </span>
                  ) : (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                        activePhaseSummary.unlocked ? 'arena-card--success' : 'arena-panel-badge'
                      }`}
                    >
                      {activePhaseSummary.unlocked
                        ? c.phaseUnlockedBadge
                        : c.phaseLockedBadge}
                    </span>
                  )}
                </div>

                <p className="arena-text-soft mt-1 text-[11px] leading-snug">
                  {activePhaseSummary.phase.summary[lang]}
                </p>

                <div className="arena-text-muted mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                  <span>{c.formatGateRule(activePhaseSummary.phase.unlockGate)}</span>
                  {isReleasePlayable(
                    activePhaseSummary.phase.playableInRelease,
                    resolvedActiveReleases,
                  ) && (
                    <span className="arena-text-star">
                      {c.phaseProgressPill(
                        activePhaseSummary.masteredModules,
                        activePhaseSummary.totalModules,
                        activePhaseSummary.earnedStars,
                        activePhaseSummary.maxStars,
                      )}
                    </span>
                  )}
                </div>

                {isReleasePlayable(
                  activePhaseSummary.phase.playableInRelease,
                  resolvedActiveReleases,
                ) && (
                  <div className="arena-progress-track mt-1.5 h-1.5 w-full overflow-hidden rounded-full">
                    <div
                      className="arena-progress-fill h-full transition-[width] duration-200"
                      style={{
                        width: `${
                          activePhaseSummary.totalModules > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (100 * activePhaseSummary.masteredModules) /
                                    activePhaseSummary.totalModules,
                                ),
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                )}

                {!isReleasePlayable(
                  activePhaseSummary.phase.playableInRelease,
                  resolvedActiveReleases,
                ) && (
                  <p className="arena-card--warning mt-1.5 rounded-lg border px-2 py-1 text-[10px] font-semibold">
                    {c.comingInReleaseDesc(activePhaseSummary.phase.playableInRelease)}
                  </p>
                )}

                {isPhase5Playable && (
                  <section
                    id={ANCHORS.roadmapDrawerWoodpeckerStrip}
                    aria-label={w.stripAria}
                    className="arena-surface-subtle mt-2 flex flex-col gap-2 p-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <h3 className="arena-text text-[11px] font-extrabold">
                          🪶 {w.stripTitle}
                        </h3>
                        <span
                          data-testid="woodpecker-transfer-gate-badge"
                          className={`rounded-full border px-2 py-0.5 text-[9px] font-extrabold ${
                            woodpeckerData?.singleDaySprintVerified
                              ? 'arena-card--success'
                              : 'arena-card--warning'
                          }`}
                        >
                          {woodpeckerData?.singleDaySprintVerified
                            ? w.transfer546GateVerifiedBadge
                            : w.transfer546GateLockedBadge}
                        </span>
                        {isSprintExemptCycle && (
                          <span
                            data-testid="woodpecker-strk06-badge"
                            className="arena-card--success rounded-full border px-2 py-0.5 text-[9px] font-extrabold"
                          >
                            {w.strk06ExemptBadge}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadWoodpeckerCycles()}
                        className="arena-btn min-h-[24px] shrink-0 rounded-md px-2 py-0.5 text-[9px] font-bold"
                      >
                        {w.dashboardRefreshBtn}
                      </button>
                    </div>

                    {(woodpeckerLoading || (!woodpeckerData && !woodpeckerError)) ? (
                      <p className="arena-text-soft text-[10px] font-semibold">
                        {w.dashboardLoading}
                      </p>
                    ) : woodpeckerError && !woodpeckerData ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <span className="arena-text-danger font-semibold">
                          {w.dashboardLoadError}
                        </span>
                        <button
                          type="button"
                          onClick={() => void loadWoodpeckerCycles()}
                          className="arena-btn min-h-[24px] rounded-md px-2 py-0.5 font-bold"
                        >
                          {w.dashboardRetryBtn}
                        </button>
                      </div>
                    ) : (
                      <>
                        {isSprintExemptCycle && (
                          <p className="arena-card--success rounded-md border px-2 py-1 text-[9px] font-semibold">
                            {w.strk06ExemptNote}
                          </p>
                        )}

                        <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
                          <div className="arena-surface-card min-w-0 p-1.5">
                            <div className="arena-text-muted truncate text-[8px] font-bold uppercase">
                              {w.kpiCycle1Baseline}
                            </div>
                            <div className="arena-text mt-0.5 truncate text-[11px] font-extrabold tabular-nums">
                              {woodpeckerData?.cycle1BaselineAvgSec !== null &&
                              woodpeckerData?.cycle1BaselineAvgSec !== undefined
                                ? `${woodpeckerData.cycle1BaselineAvgSec.toFixed(1)}s`
                                : w.kpiPending}
                            </div>
                          </div>

                          <div className="arena-surface-card min-w-0 p-1.5">
                            <div className="arena-text-muted truncate text-[8px] font-bold uppercase">
                              {w.kpiBestCompression}
                            </div>
                            <div className="arena-text-success mt-0.5 truncate text-[11px] font-extrabold tabular-nums">
                              {woodpeckerData?.bestSpeedCompressionRatio !== null &&
                              woodpeckerData?.bestSpeedCompressionRatio !== undefined
                                ? w.compressionRatioValue(woodpeckerData.bestSpeedCompressionRatio)
                                : w.kpiPending}
                            </div>
                          </div>

                          <div className="arena-surface-card min-w-0 p-1.5">
                            <div className="arena-text-muted truncate text-[8px] font-bold uppercase">
                              {w.kpiSingleDayGate}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] font-extrabold">
                              <span
                                className={
                                  woodpeckerData?.singleDaySprintVerified
                                    ? 'arena-text-success'
                                    : 'arena-text-warning'
                                }
                              >
                                {woodpeckerData?.singleDaySprintVerified
                                  ? w.kpiVerifiedBadge
                                  : w.kpiPendingBadge}
                              </span>
                            </div>
                          </div>

                          <div className="arena-surface-card min-w-0 p-1.5">
                            <div className="arena-text-muted truncate text-[8px] font-bold uppercase">
                              {w.kpiWindowCountdown}
                            </div>
                            <div className="arena-panel-accent mt-0.5 truncate text-[11px] font-extrabold tabular-nums">
                              {selectedCycleRecord?.status === 'in_progress'
                                ? formatCountdownSec(selectedRemainingSec, lang)
                                : formatWindowDuration(selectedWindowSpec.targetWindowHours, lang)}
                            </div>
                            {selectedCycleRecord && (
                              <div className="arena-text-muted truncate text-[8px] font-semibold">
                                {w.kpiCheckpointsLabel(selectedCycleRecord.batchCheckpointsCount)}
                              </div>
                            )}
                          </div>
                        </div>

                        <div
                          id={ANCHORS.roadmapDrawerWoodpeckerCycles}
                          role="group"
                          aria-label={w.cyclesRailAria}
                          className="grid grid-cols-4 gap-1 sm:grid-cols-7"
                        >
                          {windowSpecs.map((spec) => {
                            const cNum = spec.cycleNumber as WoodpeckerCycleNumber;
                            const rec = cyclesByNumber.get(cNum) ?? null;
                            const ratio = rec?.speedCompressionRatio ?? null;
                            const statusKey = rec ? rec.status : 'not_started';
                            const isSelected = cNum === activeCycleNum;
                            const isExempt = cNum === 6 || cNum === 7;
                            const barHeightPct =
                              ratio !== null
                                ? Math.max(
                                    18,
                                    Math.min(100, Math.round((ratio / maxSpeedRatio) * 100)),
                                  )
                                : Math.max(
                                    12,
                                    Math.min(
                                      100,
                                      Math.round(
                                        (Math.log2(spec.windowCompressionFactor + 1) / 7) * 100,
                                      ),
                                    ),
                                  );

                            return (
                              <button
                                key={cNum}
                                type="button"
                                data-woodpecker-cycle={cNum}
                                data-compression-bar={cNum}
                                aria-current={isSelected ? 'true' : undefined}
                                aria-pressed={isSelected}
                                aria-label={`${w.cycleLabel(cNum)} — ${formatWindowDuration(
                                  spec.targetWindowHours,
                                  lang,
                                )}`}
                                onClick={() => {
                                  setSelectedModuleId(getModuleIdForCycle(cNum));
                                  onSelectPhase('phase_5', cNum);
                                }}
                                className={`flex min-w-0 flex-col items-center gap-0.5 rounded-lg border p-1 text-center transition-colors ${
                                  isSelected ? 'arena-card--selected' : 'arena-option-card'
                                }`}
                              >
                                <div className="arena-progress-track flex h-7 w-full items-end justify-center rounded p-0.5">
                                  <div
                                    className={`w-full max-w-[18px] rounded-t transition-all duration-300 ${
                                      statusKey === 'completed'
                                        ? 'arena-progress-fill--success'
                                        : statusKey === 'expired'
                                          ? 'arena-progress-fill--danger'
                                          : ratio !== null
                                            ? 'arena-progress-fill'
                                            : 'arena-progress-fill--muted'
                                    }`}
                                    style={{ height: `${barHeightPct}%` }}
                                  />
                                </div>
                                <span
                                  className={`truncate text-[9px] font-extrabold ${
                                    isSelected ? 'arena-panel-accent' : 'arena-text'
                                  }`}
                                >
                                  {w.cycleShortLabel(cNum)}
                                </span>
                                <span className="arena-text-muted max-w-full truncate text-[8px] font-semibold tabular-nums">
                                  {rec && rec.completedCount > 0
                                    ? `${rec.completedCount}/${rec.deckSize}`
                                    : formatWindowDuration(spec.targetWindowHours, lang)}
                                </span>
                                {isExempt && (
                                  <span className="arena-card--success rounded border px-1 py-0 text-[7px] font-extrabold leading-tight">
                                    STRK-06
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {activeCycleNum === 1 && (
                          <div className="arena-surface-card flex flex-wrap items-center gap-1.5 px-2 py-1.5 text-[10px]">
                            <span className="arena-text-soft font-bold">{w.cycle1BatchPrompt}</span>
                            {WOODPECKER_CYCLE1_BATCHES.map((batchItem) => {
                              const isBatchFocused =
                                inspectedModule?.module.moduleId === batchItem.moduleId;
                              return (
                                <button
                                  key={batchItem.moduleId}
                                  type="button"
                                  aria-pressed={isBatchFocused}
                                  onClick={() => setSelectedModuleId(batchItem.moduleId)}
                                  className={`min-h-[24px] rounded-md px-2 py-0.5 text-[9px] font-bold ${
                                    isBatchFocused ? 'arena-btn--primary' : 'arena-btn--accent'
                                  }`}
                                >
                                  {batchItem.code} ({batchItem.rangeLabel})
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div
                          id={ANCHORS.roadmapDrawerWoodpeckerBottleneck}
                          aria-label={w.bottleneckSectionAria}
                          className="arena-surface-card flex flex-wrap items-center justify-between gap-1.5 px-2 py-1.5 text-[9px]"
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-1 font-bold">
                            <span
                              data-testid="bottleneck-522-count"
                              className="arena-card--warning rounded border px-1.5 py-0.5"
                            >
                              {w.bottleneckSlowMissedLabel(bottleneckPreview.slowestAndMissedCount)}
                            </span>
                            <span
                              data-testid="bottleneck-533-count"
                              className="arena-card--danger rounded border px-1.5 py-0.5"
                            >
                              {w.bottleneckOutliersLabel(bottleneckPreview.outliersOver15sCount)}
                            </span>
                          </div>
                          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenModule('wp_5_2_2', 'practice')}
                              className="arena-btn--active-warning min-h-[24px] rounded-md px-2 py-0.5 text-[9px] font-extrabold"
                            >
                              {w.launchBottleneck522Btn}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenModule('wp_5_3_3', 'practice')}
                              className="arena-btn--danger min-h-[24px] rounded-md px-2 py-0.5 text-[9px] font-extrabold"
                            >
                              {w.launchOutliers533Btn}
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </section>
                )}

                {phase6GraduationStats && (
                  <div
                    data-testid="phase6-graduation-indicator"
                    data-graduated={phase6GraduationStats.graduated ? 'true' : 'false'}
                    className={`mt-2 flex flex-col gap-1.5 rounded-lg border p-2 text-[10px] ${
                      phase6GraduationStats.graduated ? 'arena-card--success' : 'arena-card--purple'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="arena-text font-extrabold">
                        🎓 {t.exam.grandGradRoadmapTitle}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[9px] font-extrabold ${
                          phase6GraduationStats.graduated
                            ? 'arena-card--success'
                            : 'arena-panel-badge'
                        }`}
                      >
                        {phase6GraduationStats.graduated
                          ? t.exam.grandGradUnlockedBadge
                          : t.exam.grandGradPendingBadge}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 font-bold tabular-nums">
                      <span className="arena-surface-card arena-text-soft rounded px-1.5 py-0.5">
                        {t.exam.grandGradRoadmapModules(
                          phase6GraduationStats.masteredModules,
                          phase6GraduationStats.totalModules,
                        )}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 ${
                          phase6GraduationStats.grandExamPassed
                            ? 'arena-card--success'
                            : 'arena-surface-card arena-text-soft'
                        }`}
                      >
                        {t.exam.grandGradRoadmapExam(phase6GraduationStats.grandExamPassed)}
                      </span>
                      <span className="arena-card--info rounded border px-1.5 py-0.5">
                        {t.exam.grandGradRoadmapRapid(
                          phase6GraduationStats.rapidDone,
                          phase6GraduationStats.rapidRequired,
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {inspectedModule && (
                <article
                  id={ANCHORS.roadmapDrawerModuleCard}
                  aria-label={`${inspectedModule.module.code} ${inspectedModule.module.title[lang]}`}
                  className="arena-surface-card flex flex-col gap-1.5 border-[var(--theme-accent-border)] p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="arena-chip--selected rounded px-1.5 py-0.5 text-[10px] font-extrabold">
                        {inspectedModule.module.code}
                      </span>
                      <span className="arena-panel-badge rounded px-1.5 py-0.5 text-[10px] font-bold">
                        {inspectedModule.module.subTier}
                      </span>
                      <h3 className="arena-text text-xs font-extrabold">
                        {inspectedModule.module.title[lang]}
                      </h3>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <StarMeter
                        stars={inspectedModule.progress.stars}
                        label={c.starsAria(inspectedModule.progress.stars)}
                      />
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${
                          !isReleasePlayable(
                            inspectedModule.module.playableInRelease,
                            resolvedActiveReleases,
                          )
                            ? 'arena-card--warning'
                            : STATUS_BADGE_CLASSES[inspectedModule.progress.status]
                        }`}
                      >
                        {!isReleasePlayable(
                          inspectedModule.module.playableInRelease,
                          resolvedActiveReleases,
                        )
                          ? c.comingInRelease(inspectedModule.module.playableInRelease)
                          : c.statusLabels[inspectedModule.progress.status]}
                      </span>
                    </div>
                  </div>

                  <p className="arena-text-soft text-[11px] leading-snug">
                    {inspectedModule.module.objective[lang]}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="arena-text-muted flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="arena-panel-badge rounded px-1.5 py-0.5 font-semibold">
                        {c.modeLabels[inspectedModule.module.primaryMode]}
                      </span>
                      {(inspectedModule.module.secondaryModes ?? []).map((secMode) => (
                        <span
                          key={secMode}
                          className="arena-card--success rounded border px-1.5 py-0.5 font-semibold"
                        >
                          {c.modeLabels[secMode]}
                        </span>
                      ))}
                      {inspectedModule.module.isDiagnosticMix && (
                        <span className="arena-card--danger rounded border px-1.5 py-0.5 font-bold">
                          {c.diagnosticNoHintsBadge}
                        </span>
                      )}
                      {inspectedModule.module.exitGate.ruleType === 'consecutive_clears' &&
                        inspectedModule.module.exitGate.consecutiveClears && (
                          <span className="arena-card--purple rounded border px-1.5 py-0.5 font-bold">
                            {c.sandboxStreakBadge(
                              inspectedModule.progress.currentStreak,
                              inspectedModule.module.exitGate.consecutiveClears,
                            )}
                          </span>
                        )}
                      {inspectedCycleNum !== null && (
                        <span className="arena-card--info rounded border px-1.5 py-0.5 font-bold tabular-nums">
                          {w.cycleProgressChip(
                            inspectedCycleNum,
                            inspectedCycleRecord?.completedCount ?? 0,
                            inspectedCycleRecord?.deckSize ?? 700,
                          )}
                        </span>
                      )}
                      <span>{c.formatGateRule(inspectedModule.module.exitGate)}</span>
                      <span>
                        {c.rubricSummary(
                          inspectedModule.module.exitGate.starRubric.oneStarMin,
                          inspectedModule.module.exitGate.starRubric.twoStarMin,
                          inspectedModule.module.exitGate.starRubric.threeStarMin,
                        )}
                      </span>
                      <span>
                        {c.bestScoreLabel(
                          inspectedModule.progress.bestScore100,
                          inspectedModule.progress.attemptsCount,
                        )}
                      </span>
                    </div>

                    {isReleasePlayable(
                      inspectedModule.module.playableInRelease,
                      resolvedActiveReleases,
                    ) ? (
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {isPhase5Playable && inspectedCycleNum !== null && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenModule(inspectedModule.module.moduleId, 'practice')
                            }
                            className="arena-btn--accent min-h-[28px] shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold"
                          >
                            {inspectedCycleRecord?.status === 'in_progress'
                              ? w.resumeCycleBtn(
                                  inspectedCycleNum,
                                  inspectedCycleRecord.completedCount,
                                  inspectedCycleRecord.deckSize,
                                )
                              : inspectedCycleRecord?.status === 'expired' ||
                                  inspectedCycleRecord?.status === 'completed'
                                ? w.restartCycleBtn(inspectedCycleNum)
                                : w.startCycleBtn(inspectedCycleNum)}
                          </button>
                        )}
                        {isPhase5Playable &&
                          WOODPECKER_BOTTLENECK_MODULE_IDS.has(
                            inspectedModule.module.moduleId,
                          ) && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenModule(inspectedModule.module.moduleId, 'practice')
                              }
                              className="arena-btn--accent min-h-[28px] shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold"
                            >
                              {inspectedModule.progress.status === 'locked'
                                ? w.previewPracticeBtn
                                : w.openPracticeBtn}
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => onOpenModule(inspectedModule.module.moduleId, 'lesson')}
                          className="arena-btn--primary min-h-[28px] shrink-0 rounded-lg px-3 py-1 text-[11px] font-extrabold"
                        >
                          {inspectedModule.progress.status === 'locked'
                            ? c.previewLessonBtn
                            : c.openLessonBtn}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="arena-card--warning min-h-[28px] shrink-0 cursor-not-allowed rounded-lg border px-3 py-1 text-[11px] font-bold opacity-80"
                      >
                        {c.comingInRelease(inspectedModule.module.playableInRelease)}
                      </button>
                    )}
                  </div>

                  {isReleasePlayable(
                    inspectedModule.module.playableInRelease,
                    resolvedActiveReleases,
                  ) &&
                    inspectedModule.progress.status === 'locked' && (
                      <p className="arena-text-muted text-[10px] font-semibold">
                        {c.lockedPrerequisiteNote}
                      </p>
                    )}
                </article>
              )}

              {isPhase6 && phase6ColorTierGroups.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  <div
                    role="group"
                    aria-label={t.exam.colorTierFilterAria}
                    data-testid="phase6-color-tier-strip"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <button
                      type="button"
                      aria-pressed={selectedColorTier === 'all'}
                      onClick={() => setSelectedColorTier('all')}
                      className={`min-h-[26px] rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                        selectedColorTier === 'all' ? 'arena-btn--primary' : 'arena-btn'
                      }`}
                    >
                      {t.exam.colorTierFilterAll}
                    </button>
                    {phase6ColorTierGroups.map((group) => {
                      const styles = COLOR_TIER_CARD_STYLES[group.colorTier];
                      const isActive = selectedColorTier === group.colorTier;
                      return (
                        <button
                          key={group.colorTier}
                          type="button"
                          aria-pressed={isActive}
                          data-color-tier-filter={group.colorTier}
                          onClick={() => setSelectedColorTier(group.colorTier)}
                          className={`min-h-[26px] rounded-md px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                            isActive ? styles.activeBtn : 'arena-btn'
                          }`}
                        >
                          {t.exam.colorTierLabels[group.colorTier]} ({group.masteredCount}/
                          {group.items.length})
                        </button>
                      );
                    })}
                  </div>

                  {visiblePhase6ColorTierGroups.map((group) => {
                    const styles = COLOR_TIER_CARD_STYLES[group.colorTier];
                    return (
                      <section
                        key={group.colorTier}
                        data-color-tier-group={group.colorTier}
                        aria-label={t.exam.colorTierTitles[group.colorTier]}
                        className={`flex flex-col gap-2 rounded-xl border p-2 ${styles.container}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${styles.pill}`}
                            >
                              {t.exam.colorTierLabels[group.colorTier]}
                            </span>
                            <h3 className={`text-[11px] font-extrabold ${styles.heading}`}>
                              {t.exam.colorTierTitles[group.colorTier]}
                            </h3>
                          </div>
                          <div className="arena-text-soft flex shrink-0 items-center gap-1.5 text-[10px] font-bold tabular-nums">
                            <span>
                              {c.eloBandLabel(group.eloBand[0], group.eloBand[1])}
                            </span>
                            <span>
                              {group.masteredCount}/{group.items.length}
                            </span>
                            <span className="arena-text-star">
                              ★ {group.earnedStars}/{group.maxStars}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2">
                          {group.books.map((book) => (
                            <div
                              key={book.bookNumber}
                              data-book-group={book.bookNumber}
                              className="arena-surface-subtle flex flex-col gap-1.5 p-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 px-0.5">
                                <h4 className="arena-text-soft text-[10px] font-extrabold tracking-wide uppercase">
                                  {t.exam.bookGroupHeader(book.bookNumber)}
                                </h4>
                                <span className="arena-text-muted text-[10px] font-semibold tabular-nums">
                                  {book.masteredCount}/{book.items.length}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                                {book.items.map((entry) => {
                                  const { module: mod, progress } = entry;
                                  const isSelected =
                                    inspectedModule?.module.moduleId === mod.moduleId;
                                  const isPlayableMod = isReleasePlayable(
                                    mod.playableInRelease,
                                    resolvedActiveReleases,
                                  );
                                  const bInfo = getYusupovBookInfo(mod);
                                  const cdRem =
                                    progress.status === 'cooldown'
                                      ? computeCooldownRemainingSecFromIso(progress.cooldownUntil)
                                      : 0;
                                  return (
                                    <div
                                      key={mod.moduleId}
                                      className={`flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border p-2 transition-colors ${
                                        isSelected ? 'arena-card--selected' : 'arena-option-card'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() => setSelectedModuleId(mod.moduleId)}
                                        className="flex w-full min-w-0 flex-col gap-1 text-left"
                                      >
                                        <div className="flex min-w-0 items-center justify-between gap-1">
                                          <span className="arena-panel-accent truncate text-[10px] font-extrabold">
                                            {mod.code} · {t.exam.colorTierLabels[bInfo.colorTier]}
                                          </span>
                                          <StarMeter
                                            stars={progress.stars}
                                            label={c.starsAria(progress.stars)}
                                          />
                                        </div>
                                        <span className="arena-text line-clamp-2 text-[11px] leading-snug font-bold">
                                          {mod.title[lang]}
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1">
                                          <span
                                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                                              !isPlayableMod
                                                ? 'arena-card--warning'
                                                : STATUS_BADGE_CLASSES[progress.status]
                                            }`}
                                          >
                                            {!isPlayableMod
                                              ? c.comingInRelease(mod.playableInRelease)
                                              : progress.status === 'cooldown' && cdRem > 0
                                                ? t.exam.cooldownRoadmapChip(
                                                    formatCooldownCountdown(cdRem, lang),
                                                  )
                                                : c.statusLabels[progress.status]}
                                          </span>
                                          {bInfo.isGrandGraduation ? (
                                            <span className="arena-card--warning rounded border px-1.5 py-0.5 text-[9px] font-extrabold">
                                              🎓 18/24
                                            </span>
                                          ) : bInfo.isSynthesisExam ? (
                                            <span className="arena-card--purple rounded border px-1.5 py-0.5 text-[9px] font-bold">
                                              24-Q
                                            </span>
                                          ) : null}
                                        </div>
                                      </button>

                                      {isPlayableMod && (
                                        <button
                                          type="button"
                                          onClick={() => onOpenModule(mod.moduleId, 'lesson')}
                                          aria-label={`${mod.code} ${mod.title[lang]} — ${
                                            progress.status === 'locked'
                                              ? c.previewLessonBtn
                                              : c.openLessonBtn
                                          }`}
                                          className={`min-h-[24px] w-full rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                            progress.status === 'locked'
                                              ? 'arena-btn'
                                              : 'arena-btn--accent'
                                          }`}
                                        >
                                          {progress.status === 'locked'
                                            ? c.previewLessonBtn
                                            : c.openLessonBtn}
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {tierGroups.map((tier) => (
                    <div
                      key={tier.tierCode}
                      className="arena-surface-subtle flex flex-col gap-1.5 p-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="arena-text text-[11px] font-extrabold tracking-wide uppercase">
                          {c.tierLabel(tier.tierCode)}
                        </h3>
                        <span className="arena-text-muted text-[10px] font-semibold tabular-nums">
                          {tier.masteredCount}/{tier.items.length}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                        {tier.items.map((entry) => {
                          const { module: mod, progress } = entry;
                          const isSelected = inspectedModule?.module.moduleId === mod.moduleId;
                          const isPlayableMod = isReleasePlayable(
                            mod.playableInRelease,
                            resolvedActiveReleases,
                          );
                          const cardCycleNum = isPhase5Playable
                            ? getCycleNumberForModule(mod.moduleId)
                            : null;
                          const cardCycleRec =
                            cardCycleNum !== null ? cyclesByNumber.get(cardCycleNum) ?? null : null;
                          const isCardSprintExempt =
                            cardCycleNum === 6 || cardCycleNum === 7;
                          return (
                            <div
                              key={mod.moduleId}
                              className={`flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border p-2 transition-colors ${
                                isSelected ? 'arena-card--selected' : 'arena-option-card'
                              }`}
                            >
                              <button
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => setSelectedModuleId(mod.moduleId)}
                                className="flex w-full min-w-0 flex-col gap-1 text-left"
                              >
                                <div className="flex min-w-0 items-center justify-between gap-1">
                                  <span className="arena-panel-accent truncate text-[10px] font-extrabold">
                                    {mod.code} · {mod.subTier}
                                  </span>
                                  <StarMeter
                                    stars={progress.stars}
                                    label={c.starsAria(progress.stars)}
                                  />
                                </div>
                                <span className="arena-text line-clamp-2 text-[11px] leading-snug font-bold">
                                  {mod.title[lang]}
                                </span>
                                <div className="flex flex-wrap items-center gap-1">
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                                      !isPlayableMod
                                        ? 'arena-card--warning'
                                        : STATUS_BADGE_CLASSES[progress.status]
                                    }`}
                                  >
                                    {!isPlayableMod
                                      ? c.comingInRelease(mod.playableInRelease)
                                      : c.statusLabels[progress.status]}
                                  </span>
                                  {mod.isDiagnosticMix && (
                                    <span className="arena-card--danger rounded border px-1.5 py-0.5 text-[9px] font-bold">
                                      {c.diagnosticNoHintsBadge}
                                    </span>
                                  )}
                                  {isPhase5Playable && cardCycleNum !== null && (
                                    <span className="arena-card--info rounded border px-1.5 py-0.5 text-[9px] font-bold tabular-nums">
                                      {w.cycleProgressChip(
                                        cardCycleNum,
                                        cardCycleRec?.completedCount ?? 0,
                                        cardCycleRec?.deckSize ?? 700,
                                      )}
                                    </span>
                                  )}
                                  {isPhase5Playable && isCardSprintExempt && (
                                    <span className="arena-card--success rounded border px-1.5 py-0.5 text-[9px] font-extrabold">
                                      STRK-06
                                    </span>
                                  )}
                                  {isPhase5Playable &&
                                    mod.moduleId === 'wp_5_2_2' &&
                                    bottleneckPreview.slowestAndMissedCount > 0 && (
                                      <span className="arena-card--warning rounded border px-1.5 py-0.5 text-[9px] font-bold tabular-nums">
                                        {w.cardBottleneck522Chip(
                                          bottleneckPreview.slowestAndMissedCount,
                                        )}
                                      </span>
                                    )}
                                  {isPhase5Playable &&
                                    mod.moduleId === 'wp_5_3_3' &&
                                    bottleneckPreview.outliersOver15sCount > 0 && (
                                      <span className="arena-card--danger rounded border px-1.5 py-0.5 text-[9px] font-bold tabular-nums">
                                        {w.cardBottleneck533Chip(
                                          bottleneckPreview.outliersOver15sCount,
                                        )}
                                      </span>
                                    )}
                                  {isPhase5Playable &&
                                    mod.moduleId === WOODPECKER_SINGLE_DAY_GATE_MODULE_ID &&
                                    woodpeckerData?.singleDaySprintVerified && (
                                      <span className="arena-card--success rounded border px-1.5 py-0.5 text-[9px] font-extrabold">
                                        {w.cardSingleDayVerifiedChip}
                                      </span>
                                    )}
                                  {isPhase5Playable &&
                                    mod.moduleId === WOODPECKER_RAPID_AUDIT_MODULE_ID && (
                                      <span className="arena-card--info rounded border px-1.5 py-0.5 text-[9px] font-bold tabular-nums">
                                        {w.cardRapidAuditChip(
                                          rapidAuditDone,
                                          WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
                                        )}
                                      </span>
                                    )}
                                  {isPhase5Playable &&
                                    mod.moduleId === WOODPECKER_TRANSFER_BOSS_MODULE_ID && (
                                      <span
                                        className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold ${
                                          woodpeckerData?.singleDaySprintVerified
                                            ? 'arena-card--success'
                                            : 'arena-card--warning'
                                        }`}
                                      >
                                        {woodpeckerData?.singleDaySprintVerified
                                          ? w.cardSingleDayVerifiedChip
                                          : w.cardSingleDayLockedChip}
                                      </span>
                                    )}
                                </div>
                              </button>

                              {isPlayableMod && (
                                <button
                                  type="button"
                                  onClick={() => onOpenModule(mod.moduleId, 'lesson')}
                                  aria-label={`${mod.code} ${mod.title[lang]} — ${
                                    progress.status === 'locked'
                                      ? c.previewLessonBtn
                                      : c.openLessonBtn
                                  }`}
                                  className={`min-h-[24px] w-full rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                    progress.status === 'locked'
                                      ? 'arena-btn'
                                      : 'arena-btn--accent'
                                  }`}
                                >
                                  {progress.status === 'locked'
                                    ? c.previewLessonBtn
                                    : c.openLessonBtn}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
