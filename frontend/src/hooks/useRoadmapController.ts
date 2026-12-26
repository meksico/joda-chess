import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  groupPhase6ByColorTier,
  YUSUPOV_ANNOTATED_GAMES_REQUIRED,
  YUSUPOV_GRADUATION_BADGE_ID,
  YUSUPOV_GRAND_GRAD_MODULE_ID,
  YUSUPOV_TOTAL_PHASE6_MODULES,
} from '../domain/lessonExam';
import {
  extractBottleneckDashboardPreview,
  getCycleNumberForModule,
  getModuleIdForCycle,
  WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
  WOODPECKER_WINDOW_SPECS,
} from '../domain/woodpeckerRunner';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import type { CopyDictionary } from '../shared/i18n';
import { DEFAULT_ACTIVE_PLAYABLE_RELEASES, isReleasePlayable } from '../shared/releases';
import type { LearnTab, PhaseId, WoodpeckerCycleNumber } from '../shared/routes';
import type {
  CurriculumPhasesResponse,
  CurriculumPhaseSummary,
  CurriculumReleaseTag,
  GamificationSummaryResponse,
  Lang,
  ModuleWithProgress,
  WoodpeckerCycleRecord,
  WoodpeckerCyclesListResponse,
  YusupovColorTier,
} from '../shared/types';
import type { SettingsTab } from '../components/SettingsModal';

export interface RoadmapViewProps {
  t: CopyDictionary;
  lang: Lang;
  selectedPhase: PhaseId;
  selectedCycle?: WoodpeckerCycleNumber;
  api: ApiPort;
  activeReleases?: readonly CurriculumReleaseTag[];
  gamificationSummary?: GamificationSummaryResponse | null;
  settingsOpen?: boolean;
  onSelectPhase: (phase: PhaseId, cycle?: WoodpeckerCycleNumber) => void;
  onOpenModule: (moduleId: string, tab?: LearnTab) => void;
  onOpenMistakeVault?: (moduleId?: string) => void;
  onOpenBadges?: () => void;
  onOpenSettings?: (tab?: SettingsTab) => void;
  onToggleLang: () => void;
  onBackToBoard: () => void;
}

export interface TierGroup {
  tierCode: string;
  items: ModuleWithProgress[];
  masteredCount: number;
}

export function groupModulesByTier(modules: readonly ModuleWithProgress[]): TierGroup[] {
  const map = new Map<string, ModuleWithProgress[]>();
  for (const item of modules) {
    const existing = map.get(item.module.tierCode);
    if (existing) {
      existing.push(item);
    } else {
      map.set(item.module.tierCode, [item]);
    }
  }
  return Array.from(map.entries()).map(([tierCode, items]) => ({
    tierCode,
    items,
    masteredCount: items.filter((entry) => entry.progress.status === 'mastered').length,
  }));
}

export function createEmptyWoodpeckerData(): WoodpeckerCyclesListResponse {
  return {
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
  };
}

export function useRoadmapController({
  selectedPhase,
  selectedCycle,
  api,
  activeReleases,
  gamificationSummary = null,
  settingsOpen = false,
  onOpenMistakeVault: _onOpenMistakeVault,
  onOpenBadges: _onOpenBadges,
  onBackToBoard,
}: RoadmapViewProps) {
  void _onOpenMistakeVault;
  void _onOpenBadges;
  const [data, setData] = useState<CurriculumPhasesResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [selectedColorTier, setSelectedColorTier] = useState<YusupovColorTier | 'all'>('all');
  const phaseListRef = useRef<HTMLElement | null>(null);

  const [woodpeckerData, setWoodpeckerData] = useState<WoodpeckerCyclesListResponse | null>(null);
  const [woodpeckerLoading, setWoodpeckerLoading] = useState<boolean>(false);
  const [woodpeckerError, setWoodpeckerError] = useState<boolean>(false);
  const [elapsedTickSec, setElapsedTickSec] = useState<number>(0);

  const loadPhases = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const response = await api.getCurriculumPhases();
      setData(response);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadWoodpeckerCycles = useCallback(async () => {
    setWoodpeckerLoading(true);
    setWoodpeckerError(false);
    try {
      if (!api.getWoodpeckerCycles) {
        setWoodpeckerData(createEmptyWoodpeckerData());
      } else {
        const res = await api.getWoodpeckerCycles();
        setWoodpeckerData(res);
      }
      setElapsedTickSec(0);
    } catch {
      setWoodpeckerError(true);
    } finally {
      setWoodpeckerLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadPhases();
  }, [loadPhases]);

  // RULE-OVERLAY-DISMISS: Pressing Escape closes the Roadmap Drawer back to Play Arena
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

  const activePhaseSummary: CurriculumPhaseSummary | null = useMemo(() => {
    if (!data || data.phases.length === 0) {
      return null;
    }
    return (
      data.phases.find((item) => item.phase.phaseId === selectedPhase) ?? data.phases[0]
    );
  }, [data, selectedPhase]);

  useEffect(() => {
    const activeBtn = phaseListRef.current?.querySelector<HTMLButtonElement>(
      'button[aria-current="page"]',
    );
    if (typeof activeBtn?.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
    }
  }, [activePhaseSummary?.phase.phaseId]);

  const resolvedActiveReleases = useMemo(
    () => activeReleases ?? data?.activeReleases ?? DEFAULT_ACTIVE_PLAYABLE_RELEASES,
    [activeReleases, data?.activeReleases],
  );

  const isPhase5 = activePhaseSummary?.phase.phaseId === 'phase_5';
  const isPhase5Playable = Boolean(
    isPhase5 &&
      activePhaseSummary &&
      isReleasePlayable(activePhaseSummary.phase.playableInRelease, resolvedActiveReleases),
  );
  const isPhase6 = activePhaseSummary?.phase.phaseId === 'phase_6';

  // Fetch Woodpecker cycles ONLY when Phase 5 is active and playable (0 extra reads on Phases 1–4, 6)
  useEffect(() => {
    if (!isPhase5Playable) {
      return;
    }
    void loadWoodpeckerCycles();
  }, [isPhase5Playable, loadWoodpeckerCycles]);

  // Live 1s countdown ticker for active compression window clock while viewing Phase 5
  useEffect(() => {
    if (!isPhase5Playable || !woodpeckerData?.activeCycleNumber) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setElapsedTickSec((prev) => prev + 1);
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [isPhase5Playable, woodpeckerData?.activeCycleNumber]);

  // Sync focused module card when Phase 5 URL cycle param changes (deep-link / Back / Forward)
  useEffect(() => {
    if (selectedPhase === 'phase_5' && selectedCycle !== undefined) {
      setSelectedModuleId(getModuleIdForCycle(selectedCycle));
    }
  }, [selectedCycle, selectedPhase]);

  const tierGroups = useMemo(
    () => (activePhaseSummary ? groupModulesByTier(activePhaseSummary.modules) : []),
    [activePhaseSummary],
  );

  const phase6ColorTierGroups = useMemo(
    () => (isPhase6 && activePhaseSummary ? groupPhase6ByColorTier(activePhaseSummary.modules) : []),
    [activePhaseSummary, isPhase6],
  );

  const visiblePhase6ColorTierGroups = useMemo(
    () =>
      selectedColorTier === 'all'
        ? phase6ColorTierGroups
        : phase6ColorTierGroups.filter((group) => group.colorTier === selectedColorTier),
    [phase6ColorTierGroups, selectedColorTier],
  );

  const phase6GraduationStats = useMemo(() => {
    if (!isPhase6 || !activePhaseSummary) {
      return null;
    }
    const grandMod = activePhaseSummary.modules.find(
      (entry) => entry.module.moduleId === YUSUPOV_GRAND_GRAD_MODULE_ID,
    );
    const grandExamPassed = grandMod?.progress.status === 'mastered';
    const rapidDone = Math.min(
      YUSUPOV_ANNOTATED_GAMES_REQUIRED,
      gamificationSummary?.streak.validSelfReviewsCount ?? 0,
    );
    const achPh08 = gamificationSummary?.achievements.find(
      (item) => item.badgeId === YUSUPOV_GRADUATION_BADGE_ID,
    );
    const graduated = Boolean(achPh08?.unlocked) || (
      activePhaseSummary.masteredModules >= YUSUPOV_TOTAL_PHASE6_MODULES &&
      grandExamPassed &&
      rapidDone >= YUSUPOV_ANNOTATED_GAMES_REQUIRED
    );
    return {
      masteredModules: activePhaseSummary.masteredModules,
      totalModules: activePhaseSummary.totalModules || YUSUPOV_TOTAL_PHASE6_MODULES,
      grandExamPassed,
      rapidDone,
      rapidRequired: YUSUPOV_ANNOTATED_GAMES_REQUIRED,
      graduated,
    };
  }, [activePhaseSummary, gamificationSummary, isPhase6]);

  // Keep a valid focused module inside the active phase for #roadmap-drawer__module-card
  const inspectedModule: ModuleWithProgress | null = useMemo(() => {
    if (!activePhaseSummary || activePhaseSummary.modules.length === 0) {
      return null;
    }
    if (selectedModuleId) {
      const found = activePhaseSummary.modules.find(
        (entry) => entry.module.moduleId === selectedModuleId,
      );
      if (found) {
        return found;
      }
    }
    if (selectedPhase === 'phase_5' && selectedCycle !== undefined) {
      const byCycle = activePhaseSummary.modules.find(
        (entry) => entry.module.moduleId === getModuleIdForCycle(selectedCycle),
      );
      if (byCycle) {
        return byCycle;
      }
    }
    return (
      activePhaseSummary.modules.find((entry) => entry.progress.status === 'in_progress') ??
      activePhaseSummary.modules.find((entry) => entry.progress.status === 'unlocked') ??
      activePhaseSummary.modules[0]
    );
  }, [activePhaseSummary, selectedCycle, selectedModuleId, selectedPhase]);

  const cyclesByNumber = useMemo(() => {
    const map = new Map<number, WoodpeckerCycleRecord>();
    for (const item of woodpeckerData?.cycles ?? []) {
      map.set(item.cycleNumber, item);
    }
    return map;
  }, [woodpeckerData]);

  const windowSpecs = useMemo(
    () =>
      woodpeckerData && woodpeckerData.targetWindows.length > 0
        ? woodpeckerData.targetWindows
        : WOODPECKER_WINDOW_SPECS,
    [woodpeckerData],
  );

  const activeCycleNum: WoodpeckerCycleNumber = useMemo(() => {
    if (selectedCycle !== undefined) {
      return selectedCycle;
    }
    const modCycle = inspectedModule
      ? getCycleNumberForModule(inspectedModule.module.moduleId)
      : null;
    if (modCycle !== null) {
      return modCycle;
    }
    const rec = woodpeckerData?.recommendedNextCycleNumber ?? 1;
    return Math.max(1, Math.min(7, rec)) as WoodpeckerCycleNumber;
  }, [inspectedModule, selectedCycle, woodpeckerData?.recommendedNextCycleNumber]);

  const selectedWindowSpec = useMemo(
    () => windowSpecs.find((spec) => spec.cycleNumber === activeCycleNum) ?? WOODPECKER_WINDOW_SPECS[0],
    [activeCycleNum, windowSpecs],
  );

  const selectedCycleRecord = cyclesByNumber.get(activeCycleNum) ?? null;
  const isSprintExemptCycle = activeCycleNum === 6 || activeCycleNum === 7;

  const selectedRemainingSec = useMemo(() => {
    if (!selectedCycleRecord || selectedCycleRecord.status !== 'in_progress') {
      return 0;
    }
    const base =
      selectedCycleRecord.windowRemainingSec ?? selectedWindowSpec.targetWindowHours * 3600;
    return Math.max(0, base - elapsedTickSec);
  }, [elapsedTickSec, selectedCycleRecord, selectedWindowSpec.targetWindowHours]);

  const bottleneckPreview = useMemo(
    () => extractBottleneckDashboardPreview(woodpeckerData?.cycles ?? [], 6),
    [woodpeckerData?.cycles],
  );

  const maxSpeedRatio = useMemo(() => {
    const ratios = (woodpeckerData?.cycles ?? [])
      .map((item) => item.speedCompressionRatio ?? 0)
      .filter((val) => val > 0);
    return Math.max(4, ...ratios);
  }, [woodpeckerData?.cycles]);

  const rapidAuditDone = Math.min(
    WOODPECKER_RAPID_AUDIT_TARGET_GAMES,
    gamificationSummary?.streak.validRapidGamesCount ?? 0,
  );

  const inspectedCycleNum = useMemo(
    () =>
      isPhase5Playable && inspectedModule
        ? getCycleNumberForModule(inspectedModule.module.moduleId)
        : null,
    [inspectedModule, isPhase5Playable],
  );

  const inspectedCycleRecord =
    inspectedCycleNum !== null ? cyclesByNumber.get(inspectedCycleNum) ?? null : null;

  const overallStats = useMemo(() => {
    if (!data) {
      return { mastered: 0, playable: 0, earnedStars: 0, maxStars: 0 };
    }
    let mastered = 0;
    let playable = 0;
    let earnedStars = 0;
    let maxStars = 0;
    for (const item of data.phases) {
      if (isReleasePlayable(item.phase.playableInRelease, resolvedActiveReleases)) {
        mastered += item.masteredModules;
        playable += item.playableModules;
        earnedStars += item.earnedStars;
        maxStars += item.maxStars;
      }
    }
    return { mastered, playable, earnedStars, maxStars };
  }, [data, resolvedActiveReleases]);

  return {
    data,
    loading,
    loadError,
    selectedModuleId,
    setSelectedModuleId,
    selectedColorTier,
    setSelectedColorTier,
    phaseListRef,
    woodpeckerData,
    woodpeckerLoading,
    woodpeckerError,
    elapsedTickSec,
    loadPhases,
    loadWoodpeckerCycles,
    activePhaseSummary,
    resolvedActiveReleases,
    isPhase5,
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
  };
}
