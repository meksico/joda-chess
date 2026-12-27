import { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeCooldownRemainingSecFromIso,
  formatCooldownCountdown,
  getYusupovBookInfo,
} from '../domain/lessonExam';
import {
  formatEditorialPhaseTitle,
  resolveNextModuleId,
} from '../domain/roadmapGeometry';
import {
  formatCountdownSec,
  formatWindowDuration,
  getCycleNumberForModule,
  getModuleIdForCycle,
  WOODPECKER_BOTTLENECK_MODULE_IDS,
  WOODPECKER_CYCLE1_BATCHES,
} from '../domain/woodpeckerRunner';
import {
  useRoadmapController,
  type RoadmapViewProps,
} from '../hooks/useRoadmapController';
import { ANCHORS } from '../shared/anchors';
import { isReleasePlayable } from '../shared/releases';
import type { WoodpeckerCycleNumber } from '../shared/routes';
import type { ModuleWithProgress } from '../shared/types';
import { AppTopBar, useAppChrome } from './AppTopBar';
import { EditorialBottomNav, type EditorialBottomNavTab } from './EditorialBottomNav';
import { EditorialPageShell } from './EditorialPageShell';
import { FatigueBanner } from './FatigueBanner';
import { RoadmapZigzagMap } from './RoadmapZigzagMap';

export type { RoadmapViewProps };

function StarMeter({ stars, label }: { stars: number; label: string }) {
  const clamped = Math.max(0, Math.min(3, Math.round(stars)));
  return (
    <span
      aria-label={label}
      className="inline-flex shrink-0 items-center gap-0.5 text-[12px] leading-none"
    >
      {[1, 2, 3].map((idx) => (
        <span key={idx} aria-hidden="true" className={idx <= clamped ? 'opacity-100' : 'opacity-30'}>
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
    selectedPhase,
    gamificationSummary = null,
    onSelectPhase,
    onOpenModule,
    onOpenSettings,
    onToggleLang,
    onBackToBoard,
  } = props;
  const appChrome = useAppChrome();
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
    phase6ColorTierGroups,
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
    inspectedCycleNum,
    inspectedCycleRecord,
  } = useRoadmapController(props);

  const [phaseSwitcherOpen, setPhaseSwitcherOpen] = useState<boolean>(false);
  const [woodpeckerDrawerOpen, setWoodpeckerDrawerOpen] = useState<boolean>(false);
  const [graduationDrawerOpen, setGraduationDrawerOpen] = useState<boolean>(false);
  const [gateInfoOpen, setGateInfoOpen] = useState<boolean>(false);

  const phaseTriggerRef = useRef<HTMLButtonElement | null>(null);
  const woodpeckerTriggerRef = useRef<HTMLButtonElement | null>(null);
  const woodpeckerStripRef = useRef<HTMLDivElement | null>(null);
  const woodpeckerDrawerRef = useRef<HTMLDivElement | null>(null);
  const graduationTriggerRef = useRef<HTMLButtonElement | null>(null);
  const graduationStripRef = useRef<HTMLDivElement | null>(null);
  const graduationDrawerRef = useRef<HTMLDivElement | null>(null);
  const gateInfoTriggerRef = useRef<HTMLButtonElement | null>(null);
  const gateInfoPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPhaseSwitcherOpen(false);
    setWoodpeckerDrawerOpen(false);
    setGraduationDrawerOpen(false);
    setGateInfoOpen(false);
  }, [selectedPhase]);

  // Capture-phase Escape guard so local overlays dismiss before frozen useRoadmapController's
  // bubble-phase Escape listener triggers onBackToBoard().
  useEffect(() => {
    const anyOverlayOpen =
      phaseSwitcherOpen || woodpeckerDrawerOpen || graduationDrawerOpen || gateInfoOpen;
    if (!anyOverlayOpen) {
      return undefined;
    }

    const handleCaptureKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (
        document.getElementById(ANCHORS.accountMenuPopover) ||
        document.getElementById(ANCHORS.streakHudPopover) ||
        document.getElementById(ANCHORS.settingsModal)
      ) {
        return;
      }
      event.preventDefault();
      if (gateInfoOpen) {
        setGateInfoOpen(false);
        gateInfoTriggerRef.current?.focus();
      } else if (phaseSwitcherOpen) {
        setPhaseSwitcherOpen(false);
        phaseTriggerRef.current?.focus();
      } else if (woodpeckerDrawerOpen) {
        setWoodpeckerDrawerOpen(false);
        woodpeckerTriggerRef.current?.focus();
      } else if (graduationDrawerOpen) {
        setGraduationDrawerOpen(false);
        graduationTriggerRef.current?.focus();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }
      if (
        phaseSwitcherOpen &&
        !phaseListRef.current?.contains(target) &&
        !phaseTriggerRef.current?.contains(target)
      ) {
        setPhaseSwitcherOpen(false);
      }
      if (
        woodpeckerDrawerOpen &&
        !woodpeckerDrawerRef.current?.contains(target) &&
        !woodpeckerTriggerRef.current?.contains(target) &&
        !woodpeckerStripRef.current?.contains(target)
      ) {
        setWoodpeckerDrawerOpen(false);
      }
      if (
        graduationDrawerOpen &&
        !graduationDrawerRef.current?.contains(target) &&
        !graduationTriggerRef.current?.contains(target) &&
        !graduationStripRef.current?.contains(target)
      ) {
        setGraduationDrawerOpen(false);
      }
      if (
        gateInfoOpen &&
        !gateInfoPopoverRef.current?.contains(target) &&
        !gateInfoTriggerRef.current?.contains(target)
      ) {
        setGateInfoOpen(false);
      }
    };

    document.addEventListener('keydown', handleCaptureKeyDown, true);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleCaptureKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [
    gateInfoOpen,
    graduationDrawerOpen,
    phaseListRef,
    phaseSwitcherOpen,
    woodpeckerDrawerOpen,
  ]);

  const activePhase6Tier = useMemo(() => {
    if (!isPhase6 || phase6ColorTierGroups.length === 0) {
      return null;
    }
    if (
      selectedColorTier !== 'all' &&
      phase6ColorTierGroups.some((group) => group.colorTier === selectedColorTier)
    ) {
      return selectedColorTier;
    }
    if (inspectedModule && inspectedModule.module.phaseId === 'phase_6') {
      return getYusupovBookInfo(inspectedModule.module).colorTier;
    }
    return phase6ColorTierGroups[0].colorTier;
  }, [inspectedModule, isPhase6, phase6ColorTierGroups, selectedColorTier]);

  const activePhase6Group = useMemo(() => {
    if (!activePhase6Tier) {
      return null;
    }
    return (
      phase6ColorTierGroups.find((group) => group.colorTier === activePhase6Tier) ??
      phase6ColorTierGroups[0] ??
      null
    );
  }, [activePhase6Tier, phase6ColorTierGroups]);

  const displayedModules: readonly ModuleWithProgress[] = useMemo(() => {
    if (isPhase6 && activePhase6Group) {
      return activePhase6Group.items;
    }
    return activePhaseSummary?.modules ?? [];
  }, [activePhase6Group, activePhaseSummary?.modules, isPhase6]);

  const nextModuleId = useMemo(
    () => resolveNextModuleId(displayedModules),
    [displayedModules],
  );

  const focusedModule: ModuleWithProgress | null = useMemo(() => {
    if (displayedModules.length === 0) {
      return inspectedModule;
    }
    if (
      inspectedModule &&
      displayedModules.some((entry) => entry.module.moduleId === inspectedModule.module.moduleId)
    ) {
      return inspectedModule;
    }
    if (nextModuleId) {
      return displayedModules.find((entry) => entry.module.moduleId === nextModuleId) ?? displayedModules[0];
    }
    return displayedModules[0];
  }, [displayedModules, inspectedModule, nextModuleId]);

  const c = t.curriculum;
  const w = t.woodpecker;
  const ed = t.editorial;

  const handleBackToHub = () => {
    if (appChrome) {
      appChrome.onNavigate({ name: 'hub' });
      return;
    }
    onBackToBoard();
  };

  const handleSelectNavTab = (tab: EditorialBottomNavTab) => {
    if (tab === 'hub') {
      handleBackToHub();
    } else if (tab === 'play') {
      if (appChrome) {
        appChrome.onNavigate(appChrome.lastPlayRoute);
      } else {
        onBackToBoard();
      }
    }
  };

  const phaseHeaderTitle = activePhaseSummary
    ? formatEditorialPhaseTitle(
        activePhaseSummary.phase.order,
        activePhaseSummary.phase.title[lang],
        lang,
      )
    : c.roadmapTitle;

  const focusedPlayable = focusedModule
    ? isReleasePlayable(focusedModule.module.playableInRelease, resolvedActiveReleases)
    : false;

  const focusedCooldownSec =
    focusedModule?.progress.status === 'cooldown'
      ? computeCooldownRemainingSecFromIso(focusedModule.progress.cooldownUntil)
      : 0;

  const focusedStatusLabel = focusedModule
    ? !focusedPlayable
      ? c.comingInRelease(focusedModule.module.playableInRelease)
      : focusedModule.progress.status === 'cooldown' && focusedCooldownSec > 0
        ? t.exam.cooldownRoadmapChip(formatCooldownCountdown(focusedCooldownSec, lang))
        : ed.roadmapStatusLabels[focusedModule.progress.status]
    : '';

  const focusedStatusClass = focusedModule
    ? focusedModule.progress.status === 'unlocked' ||
      focusedModule.progress.status === 'in_progress'
      ? 'editorial-roadmap-status-badge editorial-roadmap-status-badge--active'
      : focusedModule.progress.status === 'locked' || !focusedPlayable
        ? 'editorial-roadmap-status-badge editorial-roadmap-status-badge--muted'
        : 'editorial-roadmap-status-badge'
    : 'editorial-roadmap-status-badge';

  const focusedCycleNum =
    isPhase5Playable && focusedModule
      ? inspectedCycleNum ?? getCycleNumberForModule(focusedModule.module.moduleId)
      : null;

  const focusedCycleRec =
    focusedCycleNum !== null
      ? inspectedCycleRecord ?? cyclesByNumber.get(focusedCycleNum) ?? null
      : null;

  return (
    <EditorialPageShell
      id={ANCHORS.roadmapDrawer}
      ariaLabel={c.roadmapAria}
      scrollable={false}
      topBar={
        <AppTopBar
          variant="editorial-roadmap"
          t={t}
          lang={lang}
          gamificationSummary={gamificationSummary}
          onToggleLang={onToggleLang}
          onOpenSettings={onOpenSettings}
          onBack={handleBackToHub}
          backAriaLabel={ed.backToHubAria}
          showMenuButton={true}
          leftSlot={
            activePhaseSummary ? (
              <button
                ref={phaseTriggerRef}
                type="button"
                data-testid="roadmap-phase-switcher-btn"
                aria-expanded={phaseSwitcherOpen}
                aria-controls={ANCHORS.roadmapDrawerPhaseList}
                aria-label={ed.roadmapPhaseSwitcherAria}
                onClick={() => {
                  setWoodpeckerDrawerOpen(false);
                  setGraduationDrawerOpen(false);
                  setGateInfoOpen(false);
                  setPhaseSwitcherOpen((prev) => !prev);
                }}
                className="editorial-roadmap-phase-btn"
              >
                <span className="flex max-w-full min-w-0 items-center gap-1">
                  <h1 className="editorial-header-title m-0">{phaseHeaderTitle}</h1>
                  <span aria-hidden="true" className="shrink-0 text-[10px] leading-none">
                    ▾
                  </span>
                </span>
                <span className="editorial-header-subtitle">
                  {c.eloBandLabel(
                    activePhaseSummary.phase.targetEloBand.min,
                    activePhaseSummary.phase.targetEloBand.max,
                  )}
                </span>
              </button>
            ) : (
              <h1 className="editorial-header-title m-0">{c.roadmapTitle}</h1>
            )
          }
          rightSlot={
            activePhaseSummary ? (
              <span
                data-testid="roadmap-progress-pill"
                className="editorial-topbar-badge"
              >
                {activePhaseSummary.masteredModules} / {activePhaseSummary.totalModules}
              </span>
            ) : null
          }
        />
      }
      subHeader={
        <FatigueBanner t={t} summary={gamificationSummary} onOpenSettings={onOpenSettings} />
      }
      bottomBar={
        <EditorialBottomNav activeTab="roadmap" t={t} onSelectTab={handleSelectNavTab} />
      }
    >

        {loading ? (
          <div className="flex flex-1 items-center justify-center p-4">
            <div className="border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-4 text-xs font-semibold text-[var(--muted)]">
              {c.roadmapLoading}
            </div>
          </div>
        ) : loadError || !data || !activePhaseSummary ? (
          <div className="flex flex-1 items-center justify-center p-4">
            <div className="flex flex-col items-center gap-3 border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-4 text-center">
              <p className="m-0 text-xs font-semibold text-[var(--ink)]">{c.roadmapLoadError}</p>
              <button
                type="button"
                onClick={() => void loadPhases()}
                className="arena-btn--primary px-3 py-1.5 text-xs font-bold uppercase"
              >
                {c.roadmapRetryBtn}
              </button>
            </div>
          </div>
        ) : (
          <>
            {phaseSwitcherOpen && (
              <nav
                ref={phaseListRef}
                id={ANCHORS.roadmapDrawerPhaseList}
                aria-label={c.roadmapPhasesAria}
                className="editorial-roadmap-phase-popover"
              >
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-1.5">
                  <span className="editorial-display text-[13px]">{ed.roadmapPhaseSwitcherTitle}</span>
                  <button
                    type="button"
                    onClick={() => setPhaseSwitcherOpen(false)}
                    aria-label={ed.roadmapPhaseSwitcherAria}
                    className="editorial-roadmap-info-btn"
                  >
                    ✕
                  </button>
                </div>
                {data.phases.map((summary) => {
                  const isSelected = summary.phase.phaseId === activePhaseSummary.phase.phaseId;
                  const isPlayablePhase = isReleasePlayable(
                    summary.phase.playableInRelease,
                    resolvedActiveReleases,
                  );
                  return (
                    <button
                      key={summary.phase.phaseId}
                      type="button"
                      aria-current={isSelected ? 'page' : undefined}
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedModuleId(null);
                        setPhaseSwitcherOpen(false);
                        onSelectPhase(summary.phase.phaseId);
                      }}
                      className={`editorial-roadmap-phase-item${
                        isSelected ? ' editorial-roadmap-phase-item--active' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="editorial-display truncate text-[15px]">
                          {summary.phase.title[lang]}
                        </span>
                        <span className="shrink-0 text-[10px] font-bold text-[var(--muted)] editorial-tabular">
                          {c.eloBandLabel(
                            summary.phase.targetEloBand.min,
                            summary.phase.targetEloBand.max,
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[var(--muted)] editorial-tabular">
                        <span>
                          {!isPlayablePhase
                            ? c.comingInRelease(summary.phase.playableInRelease)
                            : `${summary.masteredModules}/${summary.totalModules} · ★ ${summary.earnedStars}/${summary.maxStars}`}
                        </span>
                        <span className="uppercase">
                          {isPlayablePhase
                            ? summary.unlocked
                              ? c.phaseUnlockedBadge
                              : c.phaseLockedBadge
                            : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </nav>
            )}

            {isPhase5Playable && (
              <div
                ref={woodpeckerStripRef}
                id={ANCHORS.roadmapDrawerWoodpeckerStrip}
                aria-label={w.stripAria}
                className="editorial-roadmap-substrip"
              >
                <div
                  id={ANCHORS.roadmapDrawerWoodpeckerCycles}
                  role="group"
                  data-scroll-x="true"
                  aria-label={w.cyclesRailAria}
                  className="editorial-roadmap-substrip__tabs"
                >
                  {windowSpecs.map((spec) => {
                    const cNum = spec.cycleNumber as WoodpeckerCycleNumber;
                    const isSelected = cNum === activeCycleNum;
                    return (
                      <button
                        key={cNum}
                        type="button"
                        data-woodpecker-cycle={cNum}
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
                        className={`editorial-roadmap-chip${
                          isSelected ? ' editorial-roadmap-chip--active' : ''
                        }`}
                      >
                        {w.cycleShortLabel(cNum)}
                      </button>
                    );
                  })}
                </div>
                <button
                  ref={woodpeckerTriggerRef}
                  type="button"
                  data-testid="woodpecker-drawer-toggle"
                  aria-expanded={woodpeckerDrawerOpen}
                  aria-controls={ANCHORS.roadmapWoodpeckerDrawer}
                  onClick={() => {
                    setPhaseSwitcherOpen(false);
                    setGraduationDrawerOpen(false);
                    setGateInfoOpen(false);
                    setWoodpeckerDrawerOpen((prev) => !prev);
                  }}
                  className={`editorial-roadmap-drawer-toggle${
                    woodpeckerDrawerOpen ? ' editorial-roadmap-drawer-toggle--open' : ''
                  }`}
                >
                  {ed.roadmapWoodpeckerDrawerBtn}
                </button>
              </div>
            )}

            {isPhase5Playable && woodpeckerDrawerOpen && (
              <div
                ref={woodpeckerDrawerRef}
                id={ANCHORS.roadmapWoodpeckerDrawer}
                role="dialog"
                aria-label={w.stripTitle}
                className="editorial-roadmap-drawer"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <h2 className="editorial-display m-0 text-[15px]">{w.stripTitle}</h2>
                    <span
                      data-testid="woodpecker-transfer-gate-badge"
                      className="editorial-roadmap-status-badge"
                    >
                      {woodpeckerData?.singleDaySprintVerified
                        ? w.transfer546GateVerifiedBadge
                        : w.transfer546GateLockedBadge}
                    </span>
                    {isSprintExemptCycle && (
                      <span
                        data-testid="woodpecker-strk06-badge"
                        className="editorial-roadmap-status-badge editorial-roadmap-status-badge--active"
                      >
                        {ed.roadmapWoodpeckerSprintExempt}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void loadWoodpeckerCycles()}
                      className="editorial-roadmap-chip"
                    >
                      {w.dashboardRefreshBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => setWoodpeckerDrawerOpen(false)}
                      aria-label={ed.roadmapWoodpeckerDrawerClose}
                      className="editorial-roadmap-info-btn"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {woodpeckerLoading || (!woodpeckerData && !woodpeckerError) ? (
                  <p className="m-0 text-xs font-semibold text-[var(--muted)]">
                    {w.dashboardLoading}
                  </p>
                ) : woodpeckerError && !woodpeckerData ? (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--ink)]">{w.dashboardLoadError}</span>
                    <button
                      type="button"
                      onClick={() => void loadWoodpeckerCycles()}
                      className="arena-btn--primary px-2.5 py-1 text-[10px] font-bold uppercase"
                    >
                      {w.dashboardRetryBtn}
                    </button>
                  </div>
                ) : (
                  <>
                    {isSprintExemptCycle && (
                      <p className="m-0 border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[11px] font-medium text-[var(--ink)]">
                        {ed.roadmapWoodpeckerSprintExemptNote}
                      </p>
                    )}

                    <div className="editorial-roadmap-kpi-grid">
                      <div className="editorial-roadmap-kpi-cell">
                        <div className="text-[9px] font-bold uppercase text-[var(--muted)]">
                          {w.kpiCycle1Baseline}
                        </div>
                        <div className="editorial-tabular mt-0.5 text-xs font-extrabold text-[var(--ink)]">
                          {woodpeckerData?.cycle1BaselineAvgSec !== null &&
                          woodpeckerData?.cycle1BaselineAvgSec !== undefined
                            ? `${woodpeckerData.cycle1BaselineAvgSec.toFixed(1)}s`
                            : w.kpiPending}
                        </div>
                      </div>
                      <div className="editorial-roadmap-kpi-cell">
                        <div className="text-[9px] font-bold uppercase text-[var(--muted)]">
                          {w.kpiBestCompression}
                        </div>
                        <div className="editorial-tabular mt-0.5 text-xs font-extrabold text-[var(--ink)]">
                          {woodpeckerData?.bestSpeedCompressionRatio !== null &&
                          woodpeckerData?.bestSpeedCompressionRatio !== undefined
                            ? w.compressionRatioValue(woodpeckerData.bestSpeedCompressionRatio)
                            : w.kpiPending}
                        </div>
                      </div>
                      <div className="editorial-roadmap-kpi-cell">
                        <div className="text-[9px] font-bold uppercase text-[var(--muted)]">
                          {w.kpiSingleDayGate}
                        </div>
                        <div className="mt-0.5 text-xs font-extrabold text-[var(--ink)]">
                          {woodpeckerData?.singleDaySprintVerified
                            ? w.kpiVerifiedBadge
                            : w.kpiPendingBadge}
                        </div>
                      </div>
                      <div className="editorial-roadmap-kpi-cell">
                        <div className="text-[9px] font-bold uppercase text-[var(--muted)]">
                          {w.kpiWindowCountdown}
                        </div>
                        <div className="editorial-tabular mt-0.5 text-xs font-extrabold text-[var(--ink)]">
                          {selectedCycleRecord?.status === 'in_progress'
                            ? formatCountdownSec(selectedRemainingSec, lang)
                            : formatWindowDuration(selectedWindowSpec.targetWindowHours, lang)}
                        </div>
                      </div>
                    </div>

                    <div className="editorial-roadmap-bars" aria-label={w.compressionChartAria}>
                      {windowSpecs.map((spec) => {
                        const cNum = spec.cycleNumber as WoodpeckerCycleNumber;
                        const rec = cyclesByNumber.get(cNum) ?? null;
                        const ratio = rec?.speedCompressionRatio ?? null;
                        const isSelected = cNum === activeCycleNum;
                        const barHeightPct =
                          ratio !== null
                            ? Math.max(18, Math.min(100, Math.round((ratio / maxSpeedRatio) * 100)))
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
                            data-compression-bar={cNum}
                            aria-pressed={isSelected}
                            onClick={() => {
                              setSelectedModuleId(getModuleIdForCycle(cNum));
                              onSelectPhase('phase_5', cNum);
                            }}
                            className={`editorial-roadmap-bar-btn${
                              isSelected ? ' editorial-roadmap-bar-btn--active' : ''
                            }`}
                          >
                            <span className="editorial-roadmap-bar-track">
                              <span
                                className={
                                  ratio !== null
                                    ? 'editorial-roadmap-bar-fill'
                                    : 'editorial-roadmap-bar-fill editorial-roadmap-bar-fill--muted'
                                }
                                style={{ height: `${barHeightPct}%` }}
                              />
                            </span>
                            <span className="text-[9px] font-extrabold">{w.cycleShortLabel(cNum)}</span>
                            <span className="editorial-tabular max-w-full truncate text-[8px] text-[var(--muted)]">
                              {rec && rec.completedCount > 0
                                ? w.cycleProgressChip(cNum, rec.completedCount, rec.deckSize)
                                : formatWindowDuration(spec.targetWindowHours, lang)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setWoodpeckerDrawerOpen(false);
                        onOpenModule(getModuleIdForCycle(activeCycleNum), 'practice');
                      }}
                      className="arena-btn--primary w-full py-2 text-xs font-extrabold uppercase"
                    >
                      {selectedCycleRecord?.status === 'in_progress'
                        ? w.resumeCycleBtn(
                            activeCycleNum,
                            selectedCycleRecord.completedCount,
                            selectedCycleRecord.deckSize,
                          )
                        : selectedCycleRecord?.status === 'expired' ||
                            selectedCycleRecord?.status === 'completed'
                          ? w.restartCycleBtn(activeCycleNum)
                          : w.startCycleBtn(activeCycleNum)}
                    </button>

                    {activeCycleNum === 1 && (
                      <div className="flex flex-col gap-1.5 border border-[var(--border)] bg-[var(--surface)] p-2">
                        <span className="text-[10px] font-bold text-[var(--muted)]">
                          {w.cycle1BatchPrompt}
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {WOODPECKER_CYCLE1_BATCHES.map((batchItem, idx) => {
                            const isBatchFocused =
                              focusedModule?.module.moduleId === batchItem.moduleId;
                            return (
                              <button
                                key={batchItem.moduleId}
                                type="button"
                                data-module-id={batchItem.moduleId}
                                data-module-code={batchItem.code}
                                aria-pressed={isBatchFocused}
                                onClick={() => setSelectedModuleId(batchItem.moduleId)}
                                className={`editorial-roadmap-chip${
                                  isBatchFocused ? ' editorial-roadmap-chip--active' : ''
                                }`}
                              >
                                {ed.roadmapWoodpeckerBatchLabel(idx + 1, batchItem.rangeLabel)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div
                      id={ANCHORS.roadmapDrawerWoodpeckerBottleneck}
                      aria-label={w.bottleneckSectionAria}
                      className="flex flex-col gap-2 border border-[var(--border)] bg-[var(--surface)] p-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
                        <span data-testid="bottleneck-522-count" className="editorial-tabular">
                          Slowest 15% + Missed: {bottleneckPreview.slowestAndMissedCount}
                        </span>
                        <span data-testid="bottleneck-533-count" className="editorial-tabular">
                          &gt;15s Outliers: {bottleneckPreview.outliersOver15sCount}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setWoodpeckerDrawerOpen(false);
                            onOpenModule('wp_5_2_2', 'practice');
                          }}
                          className="editorial-roadmap-chip"
                        >
                          {ed.roadmapWoodpeckerBottleneckReDrillBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWoodpeckerDrawerOpen(false);
                            onOpenModule('wp_5_3_3', 'practice');
                          }}
                          className="editorial-roadmap-chip"
                        >
                          {ed.roadmapWoodpeckerOutliersReDrillBtn}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {isPhase6 && phase6ColorTierGroups.length > 0 && (
              <div ref={graduationStripRef} className="editorial-roadmap-substrip">
                <div
                  role="group"
                  data-scroll-x="true"
                  data-testid="phase6-color-tier-strip"
                  aria-label={t.exam.colorTierFilterAria}
                  className="editorial-roadmap-substrip__tabs"
                >
                  {phase6ColorTierGroups.map((group) => {
                    const isActive = group.colorTier === activePhase6Tier;
                    return (
                      <button
                        key={group.colorTier}
                        type="button"
                        aria-pressed={isActive}
                        data-color-tier-filter={group.colorTier}
                        onClick={() => {
                          setSelectedColorTier(group.colorTier);
                          const nextId =
                            resolveNextModuleId(group.items) ?? group.items[0]?.module.moduleId ?? null;
                          setSelectedModuleId(nextId);
                        }}
                        className={`editorial-roadmap-chip${
                          isActive ? ' editorial-roadmap-chip--active' : ''
                        }`}
                      >
                        {t.exam.colorTierLabels[group.colorTier]} · {group.items.length}
                      </button>
                    );
                  })}
                </div>
                <button
                  ref={graduationTriggerRef}
                  type="button"
                  data-testid="yusupov-graduation-toggle"
                  aria-expanded={graduationDrawerOpen}
                  aria-controls={ANCHORS.roadmapGraduationDrawer}
                  onClick={() => {
                    setPhaseSwitcherOpen(false);
                    setWoodpeckerDrawerOpen(false);
                    setGateInfoOpen(false);
                    setGraduationDrawerOpen((prev) => !prev);
                  }}
                  className={`editorial-roadmap-drawer-toggle${
                    graduationDrawerOpen ? ' editorial-roadmap-drawer-toggle--open' : ''
                  }`}
                >
                  {ed.roadmapGraduationDrawerBtn}
                </button>
              </div>
            )}

            {isPhase6 && graduationDrawerOpen && phase6GraduationStats && (
              <div
                ref={graduationDrawerRef}
                id={ANCHORS.roadmapGraduationDrawer}
                role="dialog"
                aria-label={ed.roadmapGraduationTitle}
                className="editorial-roadmap-drawer"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                  <h2 className="editorial-display m-0 text-[15px]">
                    {ed.roadmapGraduationTitle}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setGraduationDrawerOpen(false)}
                    aria-label={ed.roadmapGraduationDrawerClose}
                    className="editorial-roadmap-info-btn"
                  >
                    ✕
                  </button>
                </div>

                <div
                  data-testid="phase6-graduation-indicator"
                  data-graduated={phase6GraduationStats.graduated ? 'true' : 'false'}
                  className="flex flex-col gap-2 border border-[var(--border-strong)] bg-[var(--surface)] p-2.5 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {t.exam.grandGradRoadmapModules(
                        phase6GraduationStats.masteredModules,
                        phase6GraduationStats.totalModules,
                      )}
                    </span>
                    <span
                      className={
                        phase6GraduationStats.graduated
                          ? 'editorial-roadmap-status-badge editorial-roadmap-status-badge--active'
                          : 'editorial-roadmap-status-badge'
                      }
                    >
                      {phase6GraduationStats.graduated
                        ? ed.roadmapStatusLabels.mastered
                        : ed.roadmapStatusLabels.in_progress}
                    </span>
                  </div>
                  <div className="editorial-roadmap-kpi-grid">
                    <div className="editorial-roadmap-kpi-cell">
                      <span className="text-[10px] font-semibold text-[var(--ink)]">
                        {ed.roadmapGraduationExamLabel(phase6GraduationStats.grandExamPassed)}
                      </span>
                    </div>
                    <div className="editorial-roadmap-kpi-cell">
                      <span className="editorial-tabular text-[10px] font-semibold text-[var(--ink)]">
                        {t.exam.grandGradRoadmapRapid(
                          phase6GraduationStats.rapidDone,
                          phase6GraduationStats.rapidRequired,
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  {phase6ColorTierGroups.map((group) => (
                    <div
                      key={group.colorTier}
                      data-color-tier-group={group.colorTier}
                      className="flex items-center justify-between gap-2 border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex min-w-0 flex-col">
                        <span className="editorial-display text-[14px]">
                          {t.exam.colorTierLabels[group.colorTier]}
                        </span>
                        <span className="text-[10px] font-medium text-[var(--muted)] editorial-tabular">
                          {ed.roadmapYusupovBooksRange(group.bookRange[0], group.bookRange[1])} ·{' '}
                          {c.eloBandLabel(group.eloBand[0], group.eloBand[1])}
                        </span>
                      </div>
                      <div className="flex shrink-0 flex-col items-end text-[10px] font-bold editorial-tabular">
                        <span>
                          {group.masteredCount}/{group.items.length}
                        </span>
                        <span className="text-[var(--muted)]">
                          ★ {group.earnedStars}/{group.maxStars}
                          {group.cooldownCount > 0 ? ` · ⏳ ${group.cooldownCount}` : ''}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <section
              id={ANCHORS.roadmapDrawerTierList}
              aria-label={c.roadmapTiersAria}
              className="editorial-roadmap-map-section"
            >
              <RoadmapZigzagMap
                modules={displayedModules}
                selectedModuleId={focusedModule?.module.moduleId ?? null}
                nextModuleId={nextModuleId}
                phaseKey={`${activePhaseSummary.phase.phaseId}:${isPhase6 ? activePhase6Tier ?? 'all' : 'all'}`}
                lang={lang}
                t={t}
                onSelectModule={(moduleId) => setSelectedModuleId(moduleId)}
              />
            </section>

            {focusedModule && (
              <article
                id={ANCHORS.roadmapDrawerModuleCard}
                data-module-id={focusedModule.module.moduleId}
                data-module-code={focusedModule.module.code}
                data-status={focusedModule.progress.status}
                aria-label={focusedModule.module.title[lang]}
                className="editorial-roadmap-footer"
              >
                <div className="editorial-roadmap-footer__meta">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={focusedStatusClass}>{focusedStatusLabel}</span>
                    <StarMeter
                      stars={focusedModule.progress.stars}
                      label={c.starsAria(focusedModule.progress.stars)}
                    />
                  </div>
                  <button
                    ref={gateInfoTriggerRef}
                    type="button"
                    data-testid="roadmap-gate-info-btn"
                    aria-expanded={gateInfoOpen}
                    aria-label={ed.roadmapGateInfoAria}
                    onClick={() => setGateInfoOpen((prev) => !prev)}
                    className="editorial-roadmap-info-btn"
                  >
                    ⓘ
                  </button>
                </div>

                {gateInfoOpen && (
                  <div
                    ref={gateInfoPopoverRef}
                    role="dialog"
                    aria-label={ed.roadmapGateInfoAria}
                    className="editorial-roadmap-info-popover"
                  >
                    <div className="flex flex-col gap-1.5">
                      <span className="font-bold">
                        {c.formatGateRule({
                          ...focusedModule.module.exitGate,
                          requiredModuleId: null,
                        })}
                      </span>
                      <span className="editorial-tabular text-[var(--muted)]">
                        {c.rubricSummary(
                          focusedModule.module.exitGate.starRubric.oneStarMin,
                          focusedModule.module.exitGate.starRubric.twoStarMin,
                          focusedModule.module.exitGate.starRubric.threeStarMin,
                        )}
                      </span>
                      <span className="editorial-tabular text-[var(--muted)]">
                        {c.bestScoreLabel(
                          focusedModule.progress.bestScore100,
                          focusedModule.progress.attemptsCount,
                        )}
                      </span>
                      {focusedCycleNum !== null && (
                        <span className="editorial-tabular font-semibold">
                          {w.cycleProgressChip(
                            focusedCycleNum,
                            focusedCycleRec?.completedCount ?? 0,
                            focusedCycleRec?.deckSize ?? 700,
                          )}
                        </span>
                      )}
                      {focusedPlayable &&
                        isPhase5Playable &&
                        WOODPECKER_BOTTLENECK_MODULE_IDS.has(focusedModule.module.moduleId) && (
                          <button
                            type="button"
                            onClick={() => {
                              setGateInfoOpen(false);
                              onOpenModule(focusedModule.module.moduleId, 'practice');
                            }}
                            className="editorial-roadmap-chip mt-1"
                          >
                            {focusedModule.progress.status === 'locked'
                              ? w.previewPracticeBtn
                              : w.openPracticeBtn}
                          </button>
                        )}
                    </div>
                  </div>
                )}

                <h2 className="editorial-display editorial-roadmap-footer__title">
                  {focusedModule.module.title[lang]}
                </h2>
                <p className="editorial-roadmap-footer__goal">
                  {focusedModule.module.objective[lang]}
                </p>

                {focusedPlayable ? (
                  <button
                    type="button"
                    onClick={() => onOpenModule(focusedModule.module.moduleId, 'lesson')}
                    className="arena-btn--primary editorial-roadmap-cta"
                  >
                    {focusedModule.progress.status === 'locked'
                      ? ed.roadmapPreviewLessonCta
                      : ed.roadmapPlayLessonCta}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="editorial-roadmap-cta cursor-not-allowed border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] opacity-80"
                  >
                    {c.comingInRelease(focusedModule.module.playableInRelease)}
                  </button>
                )}
              </article>
            )}
          </>
        )}

    </EditorialPageShell>
  );
}
