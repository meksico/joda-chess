import type { BlunderReason } from '../domain/calibrator';
import { BOARD_THEMES, type BoardFrameMode, type BoardThemeId } from './boardThemes';
import type { TradeOutcome } from '../domain/chessTypes';
import type { PresetTurningPointKey, SilmanImbalanceKey } from '../domain/selfReview';
import type {
  BadgeFamilyFilter,
  BadgeRankFilter,
  DiaryModeFilter,
  EtudeId,
  RapidTimeControl,
  RouteNoticeKey,
} from './routes';
import type {
  AchievementFamily,
  AchievementTierRank,
  BotLevel,
  CanonicalImbalanceCategory,
  CoachDeliveryMode,
  CurriculumReleaseTag,
  ExerciseMode,
  FavoredSide,
  FeedbackReaction,
  GateRule,
  Lang,
  LessonContentType,
  ModuleProgressStatus,
  Persona,
  VariantEngineType,
  VisualAidsState,
  YusupovColorTier,
} from './types';
import type { MiniGameOutcomeReason } from '../domain/miniGameEngine';

function buildBoardThemeLabels(lang: Lang): Record<BoardThemeId, string> {
  return BOARD_THEMES.reduce(
    (acc, theme) => {
      acc[theme.id] = theme.label[lang];
      return acc;
    },
    {} as Record<BoardThemeId, string>,
  );
}

export interface CopyDictionary {
  signinAria: string;
  signinHeading: string;
  signinSub: string;
  signinBullets: readonly string[];
  signinCardTitle: string;
  googleLabel: string;
  signinSubmitting: string;
  signinLoading: string;
  signinConfigMissing: string;
  signinNotAllowed: string;
  signinFailed: string;
  signinCancelled: string;
  signinQuota: string;
  signinModeBadge: Record<'dev' | 'firebase', string>;
  playArenaAria: string;
  scenarioAria: string;
  sparringOption: string;
  rapidOption: (tc: RapidTimeControl) => string;
  materialLabel: string;
  formatMaterialBalance: (balance: number) => string;
  formatAdPill: (
    square: string,
    attackers: number,
    defenders: number,
    outcome: TradeOutcome,
    netTradeValue: number,
  ) => string;
  aidLabels: Record<keyof VisualAidsState, string>;
  chessboardAria: string;
  capturedPiecesAria: string;
  dismissAdPillAria: string;
  adPillSample: string;
  coachCornerAria: string;
  coachNames: Record<Persona, string>;
  switchLangAria: string;
  menuLangLabel: string;
  cycleDifficultyAria: string;
  accountMenuAria: string;
  closeAccountMenuAria: string;
  navPlay: string;
  navRoadmap: string;
  navMistakeVault: string;
  navAdmin: string;
  navSignout: string;
  backBtn: string;
  backToModuleBtn: string;
  unifiedRestartBtn: string;
  unifiedRefreshBtn: string;
  sparringObjective: string;
  coachWelcome: Record<Persona, string>;
  coachWelcomeSimpler: Record<Persona, string>;
  reactionBarAria: string;
  reactionLabels: Record<FeedbackReaction, string>;
  reactionAriaLabels: Record<FeedbackReaction, string>;
  reactionMoreAria: string;
  reactionTrayAria: string;
  closeReactionTrayAria: string;
  deliveryModeLabels: Record<CoachDeliveryMode, string>;
  toggleDeliveryModeAria: string;
  formatDebriefBanner: (deferredCount: number) => string;
  coachModeBadges: {
    gemini: string;
    fallback: string;
  };
  simplerPrefix: string;
  coachCardTitles: {
    hint: string;
    why: string;
    missed: string;
    brilliant: string;
  };
  statusAskingCoach: string;
  hintBtn: string;
  whyBtn: string;
  rewindBtn: string;
  rewindMoveBtn: string;
  finishBtn: string;
  keepMoveBtn: string;
  newGameBtn: string;
  blunderTitle: string;
  formatBlunderSummary: (
    moveSan: string,
    cpDelta: number,
    reasons: readonly BlunderReason[],
    hangingSquares: readonly string[],
  ) => string;
  formatBlunderSuggestion: (bestMoveSan: string | null, bestMoveUci: string) => string;
  statusEvaluating: string;
  statusAiThinking: string;
  formatAiMoveFeed: (moveSan: string, level: BotLevel) => string;
  formatRewindFeed: (moveSan: string | null) => string;
  gameOverOutcomes: Record<'white_win' | 'black_win' | 'draw', string>;
  rapid: {
    clockAria: (whiteClock: string, blackClock: string, tc: RapidTimeControl) => string;
    toggleTimeControlAria: (nextTc: RapidTimeControl) => string;
    cycleRapidLevelAria: (level: BotLevel, eloLabel: string) => string;
    objectiveLine: (tc: RapidTimeControl, level: BotLevel, eloLabel: string, moves: number) => string;
    welcomeText: (tc: RapidTimeControl, level: BotLevel, eloLabel: string) => string;
    welcomeSimpler: string;
    resignBtn: string;
    resignAria: string;
    pauseBtn: string;
    resumeBtn: string;
    clockTroubleBadge: string;
    timeoutWhiteLoss: string;
    timeoutWhiteWin: string;
    resignedOutcome: (moveNum: number) => string;
    scorecardRapidBadge: (tc: string, level: number) => string;
    strk07Qualified: string;
    strk07NeedsMoves: (moves: number) => string;
    strk07EarlyResign: (moveNum: number) => string;
  };
  scorecardAria: string;
  scorecardTitle: string;
  scorecardRadarAria: (overall: number) => string;
  scorecardLoading: string;
  scorecardOverallLbl: string;
  scorecardStrongestLbl: string;
  scorecardFocusLbl: string;
  scorecardDebriefTitle: string;
  scorecardSparringBadge: (level: number) => string;
  selfReview: {
    tablistAria: string;
    tabRadar: string;
    tabReview: string;
    panelAria: string;
    heading: string;
    subtitle: string;
    lockActiveBadge: string;
    lockActiveHint: string;
    lockBypassedBadge: string;
    lockBypassedHint: string;
    savedVerifiedBadge: string;
    savedAfterEngineBadge: string;
    savedDraftBadge: string;
    wordCounter: (count: number, target: number) => string;
    variationCounter: (count: number, target: number) => string;
    strk08ReadyPill: string;
    strk08NeededPill: string;
    notesLabel: string;
    notesPlaceholder: string;
    variationsLabel: string;
    variationsPlaceholder: string;
    turningPointsLabel: string;
    turningPointsPresetsAria: string;
    turningPointsPlaceholder: string;
    addTurningPointBtn: string;
    removeTurningPointAria: (tag: string) => string;
    presetTurningPoints: Record<PresetTurningPointKey, string>;
    imbalancesLabel: string;
    imbalanceLabels: Record<SilmanImbalanceKey, string>;
    saveBtn: string;
    savingBtn: string;
    editBtn: string;
    cancelEditBtn: string;
    revealEngineBeforeSaveBtn: string;
    openRadarBtn: string;
    openReviewCtaBtn: string;
    viewSavedReviewCtaBtn: string;
    engineDebriefTitle: string;
    engineLockedTitle: string;
    engineLockedHint: string;
    engineUnlockedTitle: string;
    savedSummaryMeta: (words: number, variations: number) => string;
    savedNotesEmpty: string;
    noDebriefNotes: string;
  };
  move12: {
    modalAria: string;
    modalTitle: string;
    moveBadge: (moveNum: number) => string;
    countdownAria: (secondsLeft: number) => string;
    countdownLabel: (secondsLeft: number) => string;
    clockPausedNotice: string;
    closeAria: string;
    imbalancesPrompt: (selected: number, max: number) => string;
    imbalancesGroupAria: string;
    planLabel: string;
    planPlaceholder: string;
    skipBtn: string;
    submitBtn: string;
    toggleBtnShort: string;
    toggleAria: (enabled: boolean) => string;
    triggerMoveLabel: string;
    triggerMoveAria: string;
    triggerOption: (moveNum: number) => string;
    loggedBadge: (moveNum: number) => string;
    loggedBannerTitle: (moveNum: number) => string;
    loggedBannerPlanPrefix: string;
    launchRapidCtaBtn: string;
    progressCounter: (completed: number, target: number) => string;
  };
  viewScorecardBtn: string;
  playAgainBtn: string;
  bestMoveLbl: string;
  turningPtLbl: string;
  pulseTitle: string;
  pulseSub: string;
  pulseEasy: string;
  pulseRight: string;
  pulseHard: string;
  pulseNoteLabel: string;
  pulseNotePlaceholder: string;
  submitPulseBtn: string;
  submittingPulseBtn: string;
  dimLabels: {
    material: string;
    tactics: string;
    calculation: string;
    kingSafety: string;
    tempo: string;
  };
  dimShortLabels: {
    material: string;
    tactics: string;
    calculation: string;
    kingSafety: string;
    tempo: string;
  };
  adminAria: string;
  adminTitle: string;
  adminLoading: string;
  adminRefreshBtn: string;
  adminRefreshAria: string;
  adminForbiddenTitle: string;
  adminForbiddenDesc: string;
  adminLoadError: string;
  adminRetryBtn: string;
  adminDistributionsAria: string;
  adminPulseDistTitle: string;
  adminReactionBreakdownTitle: string;
  adminTranscriptAria: string;
  adminTranscriptTitle: string;
  adminSavedGamesCount: (count: number) => string;
  adminNoEvents: string;
  adminNoGames: string;
  adminNoPgnMoves: string;
  adminFilterByGameBtn: string;
  adminClearGameFilterBtn: string;
  adminFilteringGameLabel: (gameId: string) => string;
  adminInspectGameBtn: string;
  adminOpenScorecardBtn: string;
  adminCopyFenBtn: string;
  adminCopyPgnBtn: string;
  adminPgnMovesTitle: string;
  adminPulseSummaryTitle: string;
  adminGameEndLabel: string;
  adminReactionCountBadge: (count: number) => string;
  adminConfusingCountBadge: (count: number) => string;
  adminFromDateLabel: string;
  adminClearDateBtn: string;
  adminLimitLabel: string;
  adminLimitOption: (count: number) => string;
  adminPaginationAria: string;
  adminPrevPageBtn: string;
  adminNextPageBtn: string;
  adminPageIndicator: (page: number) => string;
  adminEndOfResults: string;
  adminLoadingPage: string;
  fltAll: string;
  fltConfusing: string;
  fltPulses: string;
  kpiSessions: string;
  kpiHelpful: string;
  kpiRight: string;
  kpiConfused: string;
  kpiGames: string;
  dismissNotification: string;
  startSparringBtn: string;
  legacyEtudeTitles: Record<EtudeId, string>;
  curriculum: {
    roadmapAria: string;
    roadmapTitle: string;
    roadmapPhasesAria: string;
    roadmapTiersAria: string;
    roadmapLoading: string;
    roadmapLoadError: string;
    roadmapRetryBtn: string;
    comingInV030: string;
    comingInV030Desc: string;
    comingInRelease: (release: CurriculumReleaseTag) => string;
    comingInReleaseDesc: (release: CurriculumReleaseTag) => string;
    playableNowBadge: string;
    phaseUnlockedBadge: string;
    phaseLockedBadge: string;
    diagnosticNoHintsBadge: string;
    tierLabel: (tierCode: string) => string;
    eloBandLabel: (min: number, max: number) => string;
    phaseProgressPill: (mastered: number, total: number, earnedStars: number, maxStars: number) => string;
    starsAria: (stars: number) => string;
    statusLabels: Record<ModuleProgressStatus, string>;
    modeLabels: Record<ExerciseMode, string>;
    lessonTypeLabels: Record<LessonContentType, string>;
    formatGateRule: (gate: GateRule) => string;
    openLessonBtn: string;
    previewLessonBtn: string;
    lockedPrerequisiteNote: string;
    bestScoreLabel: (score: number, attempts: number) => string;
    rubricSummary: (one: number, two: number, three: number) => string;
    learnArenaAria: string;
    learnBoardAria: string;
    learnLoading: string;
    learnBackRoadmap: string;
    learnResetBoard: string;
    learnTabLesson: string;
    learnTabPractice: string;
    learnTabsAria: string;
    lessonStepperLabel: (current: number, total: number) => string;
    lessonPrevBtn: string;
    lessonNextBtn: string;
    microCheckTitle: string;
    microCheckHintBtn: string;
    microCheckSolvedBadge: string;
    microCheckRetryBadge: string;
    microCheckTryAgainBtn: string;
    microCheckWrongMove: (moveSan: string) => string;
    microCheckContinuePracticeBtn: string;
    learnNoLessonsV030Title: string;
    learnNoLessonsV030Desc: string;
    learnNoLessonsReleaseTitle: (release: CurriculumReleaseTag) => string;
    learnNoLessonsReleaseDesc: (release: CurriculumReleaseTag) => string;
    practiceTitle: string;
    practicePoolSummary: (drawCount: number, poolSize: number) => string;
    practiceMistakeVaultSummary: (count: number) => string;
    practiceRunnerRoadmapNote: string;
    practiceReviewLessonBtn: string;
    practiceOpenSparringBtn: string;
    turnToMoveLabel: (turn: 'w' | 'b') => string;
    sandboxBoardAria: string;
    sandboxEngineLabels: Record<VariantEngineType, string>;
    sandboxMovesBadge: (played: number, par?: number | null, max?: number | null) => string;
    sandboxGemsBadge: (collected: number, total: number) => string;
    sandboxHangsBadge: (count: number) => string;
    sandboxBotBadge: (level: BotLevel, elo: string) => string;
    sandboxStreakBadge: (current: number, required: number) => string;
    sandboxTimerLabel: (formatted: string, hasLimit: boolean) => string;
    sandboxBotThinking: string;
    sandboxYourTurn: string;
    sandboxRewindBtn: string;
    sandboxRestartBtn: string;
    sandboxPlayAgainBtn: string;
    sandboxNextRunBtn: (nextIndex: number, required: number) => string;
    sandboxNextModuleBtn: string;
    sandboxSavingResult: string;
    sandboxResultWon: string;
    sandboxResultLost: string;
    sandboxResultDraw: string;
    sandboxOutcomeReasons: Record<MiniGameOutcomeReason, string>;
    sandboxScoreSummary: (score: number, stars: number) => string;
    sandboxLockedPreviewNote: string;
    sandboxBlunderWarning: (moveSan: string) => string;
    sandboxMineBlockedNote: string;
    sandboxZeroHangTarget: (moves: number, target: number) => string;
    endgameArenaAria: string;
    endgameBoardAria: string;
    endgameDrawHoldBadge: (moves: number, target: number, evalText: string, bandPawns: string) => string;
    endgameWinConvertBadge: (winCondition: 'promotion' | 'checkmate') => string;
    endgamePlayingSideBadge: (color: 'w' | 'b') => string;
    endgameRandomizedChip: string;
    endgameHybridProgressBadge: (current: number, total: number) => string;
    endgameItemKindPuzzle: string;
    endgameItemKindSparring: string;
    endgameItemKindDrawHold: string;
    endgameNextItemBtn: string;
    endgameFinishSetBtn: string;
    endgameItemClearedBanner: string;
    endgameItemMissedBanner: string;
    endgameHybridResultTitlePassed: string;
    endgameHybridResultTitleRetry: string;
    endgameHybridSummaryLine: (solved: number, total: number, accuracyPct: number) => string;
    endgameHybridSessionSavedToast: (score: number, stars: number, passed: boolean) => string;
    endgameStreakHudBadge: (current: number, required: number) => string;
    endgameStreakBreakdown: (
      lucenaCleared: number,
      lucenaTotal: number,
      philidorCleared: number,
      philidorTotal: number,
    ) => string;
    endgameStreakZeroHintBanner: string;
    endgameStreakBrokenBanner: (brokenAt: number, required: number) => string;
    endgameStreakRestartBtn: (required: number) => string;
    endgameBossMixBadge: (
      puzzleDone: number,
      puzzleTotal: number,
      sparringDone: number,
      sparringTotal: number,
    ) => string;
    endgamePhase4UnlockedBanner: string;
    imbalanceArenaAria: string;
    imbalanceBoardAria: string;
    imbalanceItemKindTagger: string;
    imbalanceProgressBadge: (current: number, total: number) => string;
    imbalanceBossBadge: (current: number, total: number) => string;
    imbalanceZeroHintBanner: string;
    imbalanceBossBanner: string;
    imbalanceStep1Label: (selected: number, max: number) => string;
    imbalanceStep1Aria: string;
    imbalanceStep2Label: string;
    imbalanceStep2Aria: string;
    imbalanceStep3Label: string;
    imbalanceStep3Aria: string;
    imbalanceBoardMoveChip: (moveSan: string) => string;
    imbalanceClearBoardMoveBtn: string;
    imbalanceCategories: Record<CanonicalImbalanceCategory, string>;
    imbalanceFavoredSides: Record<FavoredSide, string>;
    imbalanceCommitBtn: string;
    imbalanceHintBtn: string;
    imbalanceHintUsedBadge: string;
    imbalanceKeySquaresLabel: (squares: string) => string;
    imbalanceScoreSummaryBanner: (
      points: number,
      imbalancePts: number,
      sidePts: number,
      planPts: number,
    ) => string;
    imbalanceTacticalBlunderBanner: (penalty: number, refutationSan: string | null) => string;
    imbalanceTimedOutBanner: string;
    imbalanceGroundTruthLine: (imbalancesText: string, sideText: string) => string;
    imbalanceNextItemBtn: string;
    imbalanceFinishSetBtn: string;
    imbalanceResultTitlePassed: string;
    imbalanceResultTitleRetry: string;
    imbalanceBossMasteredBanner: string;
    imbalanceSummaryLine: (
      solved: number,
      total: number,
      accuracyPct: number,
      blunders: number,
    ) => string;
    imbalanceSessionSavedToast: (score: number, stars: number, passed: boolean) => string;
    puzzleBoardAria: string;
    puzzleArenaAria: string;
    puzzleProgressBadge: (current: number, total: number) => string;
    puzzleItemTimerLabel: (formatted: string) => string;
    puzzleModuleTimerLabel: (formatted: string) => string;
    puzzleDiagnosticBlindBanner: string;
    puzzleHintRemainingBtn: (remaining: number, max: number) => string;
    puzzleHintUsedBadge: string;
    puzzleSkipBtn: string;
    puzzleNextBtn: string;
    puzzleFinishBtn: string;
    puzzleRestartBtn: string;
    puzzleFlagVaultBtn: string;
    puzzleFlaggedVaultBtn: string;
    puzzleVaultPriorityBadge: string;
    puzzleSolvedBanner: (moveSan: string, matchedAlt: boolean) => string;
    puzzleStepBanner: (playerSan: string, replySan: string) => string;
    puzzleWrongRetryBanner: (moveSan: string) => string;
    puzzleDiagnosticMissedBanner: (moveSan: string, expectedUci: string) => string;
    puzzleTimedOutBanner: (expectedUci: string) => string;
    puzzleResultTitlePassed: string;
    puzzleResultTitleReset: string;
    puzzleAccuracyLine: (
      accuracyPct: number,
      solved: number,
      total: number,
      firstTryPct: number,
    ) => string;
    puzzleGatePassedBadge: string;
    puzzleGateResetBadge: string;
    puzzleGateDiagnosticRequirement: (minAcc: number, timeMin: number) => string;
    puzzleGateLocalReasons: {
      passed: string;
      hints_exceeded: (used: number, max: number) => string;
      time_exceeded: (elapsedSec: number, limitSec: number) => string;
      accuracy_below_min: (actual: number, required: number) => string;
      score_below_min: (actual: number, required: number) => string;
    };
    puzzleRemedialHeading: string;
    puzzleVaultQueueSummary: (count: number) => string;
    puzzleOpenVaultBtn: string;
    puzzleItemTimeSec: (ms: number) => string;
    puzzleStatusSolved: string;
    puzzleStatusMissed: string;
    puzzleStatusTimedOut: string;
    puzzleSlowBadge: string;
    mistakeVaultBtn: string;
    mistakeVaultTitle: string;
    mistakeVaultAria: string;
    mistakeVaultBoardAria: string;
    mistakeVaultLoading: string;
    mistakeVaultLoadError: string;
    mistakeVaultEmptyTitle: string;
    mistakeVaultEmptyDesc: string;
    mistakeVaultQueueCount: (count: number) => string;
    mistakeVaultStreakBadge: (streak: number, target: number) => string;
    mistakeVaultFilteredByModule: (moduleId: string) => string;
    mistakeVaultClearFilterBtn: string;
    mistakeVaultOpenModuleBtn: string;
    mistakeVaultGraduatedBadge: string;
    mistakeVaultNextReviewNote: string;
    mistakeVaultSandboxNote: string;
    mistakeVaultOpenSandboxBtn: string;
    mistakeVaultRefreshBtn: string;
  };
  gamification: {
    streakPillAria: (streak: number, shields: number) => string;
    streakPopoverTitle: string;
    closeStreakPopoverAria: string;
    currentStreakLabel: string;
    longestStreakLabel: string;
    shieldsLabel: string;
    shieldsValue: (available: number, max: number) => string;
    todayQualifiedBadge: string;
    todayPendingBadge: string;
    todayRuleHint: string;
    todayMinutesLabel: (minutes: number, goal: number) => string;
    reboundWeekBanner: (done: number, target: number, peak: number) => string;
    weeklyCadenceTitle: string;
    cadenceBalancedBadge: string;
    cadencePhase1GraceBadge: string;
    cadenceBuildingBadge: string;
    cadenceSegments: {
      curriculum: string;
      rapid: string;
      review: string;
    };
    cadenceWeeksLabel: (weeks: number) => string;
    openBadgesBtn: (unlocked: number, total: number) => string;
    openSettingsBtn: string;
    navBadges: string;
    navSettings: string;
    fatigueWarningTitle: string;
    fatigueWarningBody: (minutes: number, cap: number) => string;
    fatigueCapTitle: string;
    fatigueCapBody: (minutes: number, cap: number) => string;
    fatigueAdjustBtn: string;
    fatigueDismissAria: string;
    settingsModalTitle: string;
    settingsModalAria: string;
    closeSettingsAria: string;
    settingsTimezoneLabel: string;
    settingsTimezoneHint: string;
    settingsDetectTzBtn: string;
    settingsRestDaysLabel: string;
    settingsRestDaysHint: string;
    settingsRestDaysMinError: string;
    settingsRestDaysMaxError: string;
    settingsDailyGoalLabel: string;
    settingsFatigueCapLabel: string;
    settingsFatigueCapHint: string;
    settingsSaveBtn: string;
    settingsSavingBtn: string;
    settingsCancelBtn: string;
    settingsSaveError: string;
    settingsBoardStyleTitle: string;
    settingsBoardStyleHint: string;
    settingsBoardThemesLabel: string;
    settingsBoardFrameLabel: string;
    settingsBoardFrameLabels: Record<BoardFrameMode, string>;
    settingsBoardThemeLabels: Record<BoardThemeId, string>;
    settingsTabsAria: string;
    settingsTabBoard: string;
    settingsTabSchedule: string;
    settingsVisualAidsTitle: string;
    settingsVisualAidsZeroHintNote: string;
    settingsPersonaTitle: string;
    settingsPersonaHint: string;
    weekdayShortNames: readonly [string, string, string, string, string, string, string];
    weekdayFullNames: readonly [string, string, string, string, string, string, string];
    badgeCabinetAria: string;
    badgeCabinetTitle: string;
    badgeCabinetSubtitle: (unlocked: number, total: number) => string;
    badgeCabinetLoading: string;
    badgeCabinetLoadError: string;
    badgeCabinetRetryBtn: string;
    badgeCabinetSummaryAria: string;
    badgeCabinetFiltersAria: string;
    badgeFamilyFilterAria: string;
    badgeRankFilterAria: string;
    badgeFamilyLabels: Record<BadgeFamilyFilter, string>;
    badgeFamilyShortLabels: Record<AchievementFamily, string>;
    badgeRankLabels: Record<BadgeRankFilter, string>;
    badgeRankShortLabels: Record<AchievementTierRank, string>;
    badgeUnlockedLabel: string;
    badgeLockedLabel: string;
    badgeProgressLabel: (current: string, target: string) => string;
    badgeComingInV030: string;
    badgeComingInRelease: (release: CurriculumReleaseTag) => string;
    badgeEmptyTitle: string;
    badgeResetFiltersBtn: string;
    badgeMatchesCount: (shown: number, total: number) => string;
    summaryActiveDaysLabel: string;
    summaryRestDaysLabel: string;
  };
  woodpecker: {
    stripAria: string;
    stripTitle: string;
    dashboardSubtitle: string;
    dashboardLoading: string;
    dashboardLoadError: string;
    dashboardRetryBtn: string;
    dashboardRefreshBtn: string;
    cyclesRailAria: string;
    cycleLabel: (cycleNum: number) => string;
    cycleShortLabel: (cycleNum: number) => string;
    cycleProgressChip: (cycleNum: number, done: number, total: number) => string;
    cycleWindowTag: (duration: string, factor: number) => string;
    cycleStatusLabels: {
      not_started: string;
      in_progress: string;
      completed: string;
      expired: string;
    };
    metricsSectionAria: string;
    kpiCycle1Baseline: string;
    kpiBestCompression: string;
    kpiSingleDayGate: string;
    kpiWindowCountdown: string;
    kpiPending: string;
    kpiVerifiedBadge: string;
    kpiPendingBadge: string;
    kpiCheckpointsLabel: (saved: number) => string;
    compressionChartTitle: string;
    compressionChartAria: string;
    compressionRatioValue: (ratio: number) => string;
    targetAccuracyLine: (pct: number) => string;
    strk06ExemptBadge: string;
    strk06ExemptNote: string;
    startCycleBtn: (cycleNum: number) => string;
    resumeCycleBtn: (cycleNum: number, done: number, total: number) => string;
    restartCycleBtn: (cycleNum: number) => string;
    cycle1BatchPrompt: string;
    bottleneckSectionAria: string;
    bottleneckTitle: string;
    bottleneckSubtitle: string;
    bottleneckEmptyDesc: string;
    bottleneckSlowMissedLabel: (count: number) => string;
    bottleneckOutliersLabel: (count: number) => string;
    bottleneckSourceCycle: (cycleNum: number) => string;
    launchBottleneck522Btn: string;
    launchOutliers533Btn: string;
    cardBottleneck522Chip: (count: number) => string;
    cardBottleneck533Chip: (count: number) => string;
    cardRapidAuditChip: (done: number, target: number) => string;
    cardSingleDayVerifiedChip: string;
    cardSingleDayLockedChip: string;
    openPracticeBtn: string;
    previewPracticeBtn: string;
    arenaAria: string;
    boardAria: string;
    cycleBadge: (cycleNum: number, duration: string) => string;
    bottleneck522Badge: string;
    bottleneck533Badge: string;
    bottleneckLiveSourceNote: (missed: number, slow: number, outliers: number) => string;
    bottleneckFallbackSourceNote: string;
    priorSolveTimeBadge: (secText: string) => string;
    progressBadge: (current: number, total: number) => string;
    deckResumedBadge: (resumedCount: number, deckSize: number) => string;
    batchBufferLabel: (pending: number, batchSize: number, saved: number) => string;
    checkpointNowBtn: string;
    checkpointSavingBtn: string;
    antiGuessBanner: (secText: string, penaltyPts: number, streak: number) => string;
    antiGuessStreakBanner: (streak: number, totalPenaltyPts: number) => string;
    antiGuessCountBadge: (count: number) => string;
    avgSolveLabel: (secText: string) => string;
    speedRatioBadge: (ratio: number) => string;
    zeroHintsLockedBadge: string;
    skipRevealBtn: string;
    nextItemBtn: string;
    finishRunBtn: string;
    restartRunBtn: string;
    solvedBanner: (moveSan: string, secText: string) => string;
    stepBanner: (playerSan: string, replySan: string) => string;
    missedBanner: (moveSan: string, expectedUci: string) => string;
    resultPassedTitle: string;
    resultRetryTitle: string;
    resultSummaryLine: (
      solved: number,
      total: number,
      accuracyPct: number,
      avgSec: string,
    ) => string;
    resultSprintExemptConfirmed: string;
    resultPenaltyNote: (count: number, pts: number) => string;
    transfer546Title: string;
    transfer546GateVerifiedBadge: string;
    transfer546GateLockedBadge: string;
    transfer546BossBannerVerified: string;
    transfer546BossBannerLocked: string;
    transfer546VerifyCycleBtn: string;
    transfer546BossClockLabel: (formatted: string) => string;
    transfer542Banner: (bankedText: string) => string;
    transfer544Banner: string;
    transfer545BannerTitle: string;
    transfer545ProgressLine: (rapidCount: number, reviewCount: number, target: number) => string;
    transfer545LaunchRapidBtn: string;
    transferPhase6UnlockedBanner: string;
    transferOpenPhase6Btn: string;
    transferBossLessonGateNote: string;
  };
  exam: {
    arenaAria: string;
    boardAria: string;
    navigatorAria: string;
    breakdownAria: string;
    cooldownBannerAria: string;
    zeroHintsBadge: string;
    clockLabel: (formatted: string) => string;
    resumedSessionBadge: string;
    bookTierBadge: (bookNumber: number, tierLabel: string) => string;
    synthesisExamBadge: string;
    grandGradBadge: string;
    colorTierLabels: Record<YusupovColorTier, string>;
    colorTierTitles: Record<YusupovColorTier, string>;
    colorTierBooksLabel: (startBook: number, endBook: number) => string;
    colorTierFilterAll: string;
    colorTierFilterAria: string;
    bookGroupHeader: (bookNumber: number) => string;
    grandGradRoadmapTitle: string;
    grandGradRoadmapModules: (mastered: number, total: number) => string;
    grandGradRoadmapExam: (passed: boolean) => string;
    grandGradRoadmapRapid: (done: number, required: number) => string;
    grandGradUnlockedBadge: string;
    grandGradPendingBadge: string;
    progressBadge: (answered: number, total: number) => string;
    questionSlotTitle: (slot: number, total: number, maxPts: number) => string;
    questionNavBtnAria: (slot: number, statusText: string) => string;
    navStatusAnswered: string;
    navStatusInProgress: string;
    navStatusUnanswered: string;
    navStatusPoints: (earned: number, max: number) => string;
    answerRecordedBanner: (uciLine: string) => string;
    continueLineBanner: (playerSan: string, replySan: string) => string;
    unansweredPromptHint: string;
    clearAnswerBtn: string;
    prevQuestionBtn: string;
    nextQuestionBtn: string;
    saveCheckpointBtn: string;
    savingCheckpointBtn: string;
    resetSessionBtn: string;
    submitExamBtn: (answered: number, total: number) => string;
    submittingExamBtn: string;
    cooldownBannerTitle: (days: number) => string;
    cooldownCountdownLine: (countdown: string, unlockDate: string) => string;
    cooldownExplanation: (passPts: number, partialMin: number) => string;
    cooldownRemedialHeading: string;
    cooldownReviewLessonBtn: string;
    cooldownRoadmapChip: (countdown: string) => string;
    resultPassedTitle: string;
    resultPassedPendingRapidTitle: string;
    resultCooldownTitle: (days: number) => string;
    resultResetTitle: string;
    pointsHeadline: (earned: number, max: number, score100: number) => string;
    creditSplitLine: (fullCount: number, partialCount: number, zeroCount: number) => string;
    resetNoticeTitle: string;
    resetNoticeBody: (count: number, partialMin: number) => string;
    resetStartFromBtn: (code: string) => string;
    grandGradPendingRapidNote: (done: number, required: number) => string;
    grandGradAchievedBanner: string;
    breakdownHeading: string;
    breakdownRowPoints: (earned: number, max: number) => string;
    breakdownSubmittedLabel: string;
    breakdownSolutionLabel: string;
    breakdownUnansweredLabel: string;
    breakdownInspectBtn: string;
    breakdownRemedialBtn: (code: string) => string;
    lockedPreviewNote: string;
    retrySubmitBtn: string;
    retakeExamBtn: string;
    nextModuleBtn: string;
    backToRoadmapBtn: string;
    lessonCooldownTitle: (countdown: string) => string;
    lessonCooldownDesc: string;
    lessonGrandGradTitle: string;
    lessonGrandGradDesc: (done: number, required: number) => string;
  };
  toasts: {
    signedIn: string;
    signedInGoogle: (email: string) => string;
    signedOut: string;
    aidToggled: (label: string, enabled: boolean) => string;
    langSwitched: string;
    personaSwitched: (name: string) => string;
    levelChanged: (level: number) => string;
    pulseSubmitted: string;
    pulseError: string;
    gameSaved: string;
    gameSaveError: string;
    reactionSaved: (label: string) => string;
    reactionError: string;
    coachExplained: string;
    coachError: string;
    coachArrowsShown: string;
    coachArrowsNone: string;
    deliveryModeChanged: (mode: CoachDeliveryMode) => string;
    engineHint: (moveSan: string | null, moveUci: string) => string;
    engineNoMoves: string;
    engineError: string;
    blunderDetected: (moveSan: string) => string;
    rewindSuccess: (moveSan: string | null) => string;
    rewindUnavailable: string;
    newGameStarted: string;
    aiError: string;
    lessonMicroCheckSolved: (moveSan: string) => string;
    lessonMicroCheckRetry: (moveSan: string) => string;
    lessonBoardReset: string;
    sandboxSessionSaved: (score: number, stars: number) => string;
    sandboxSessionLockedPreview: string;
    sandboxSessionError: string;
    sandboxRestarted: string;
    sandboxHangDetected: (moveSan: string) => string;
    sandboxGemCollected: (collected: number, total: number) => string;
    sandboxTimeExpired: string;
    puzzleSolved: (moveSan: string) => string;
    puzzleCorrectStep: (playerSan: string, replySan: string) => string;
    puzzleWrongRetry: (moveSan: string) => string;
    puzzleDiagnosticMissed: (moveSan: string) => string;
    puzzleHintRevealed: string;
    puzzleItemTimedOut: string;
    puzzleModuleTimedOut: string;
    puzzleVaultFlagged: (flagged: boolean) => string;
    puzzleSessionSaved: (score: number, stars: number, passed: boolean) => string;
    puzzleSessionLockedPreview: string;
    puzzleSessionError: string;
    puzzleRestarted: string;
    endgameStreakReset: (brokenAt: number, required: number) => string;
    endgamePhase4Unlocked: (score: number, stars: number) => string;
    imbalanceCommittedSolved: (points: number) => string;
    imbalanceCommittedMissed: (points: number, tacticalBlunder: boolean) => string;
    imbalanceItemTimedOut: string;
    imbalanceHintRevealed: string;
    imbalanceBoardMoveMatched: (moveSan: string, optionLetter: string) => string;
    imbalanceBoardMoveSelected: (moveSan: string) => string;
    imbalanceBossCleared: (score: number, stars: number) => string;
    vaultGraduated: string;
    vaultProgressSaved: (streak: number, target: number) => string;
    vaultRetryNeeded: string;
    vaultSaveError: string;
    copiedFen: string;
    copiedPgn: string;
    copyFailed: string;
    adminRefreshed: string;
    settingsSaved: string;
    settingsSaveError: string;
    badgeUnlockedSingle: (title: string) => string;
    badgeUnlockedMultiple: (firstTitle: string, extraCount: number) => string;
    rapidStarted: (tc: RapidTimeControl, level: BotLevel) => string;
    rapidLevelChanged: (level: BotLevel, eloLabel: string) => string;
    rapidTimeControlChanged: (tc: RapidTimeControl) => string;
    rapidClockPaused: (paused: boolean) => string;
    rapidFlagWhite: string;
    rapidFlagBlack: string;
    rapidResigned: (moveNum: number) => string;
    rapidResignedEarly: (moveNum: number) => string;
    rapidSavedQualified: (tc: RapidTimeControl, moves: number) => string;
    rapidSavedUnqualified: (tc: RapidTimeControl, moves: number) => string;
    rapidRewindDisabled: string;
    selfReviewSavedQualified: string;
    selfReviewSavedDraft: string;
    selfReviewSavedAfterEngine: string;
    selfReviewSaveError: string;
    engineDebriefUnlockedEarly: string;
    move12Enabled: (triggerMove: number) => string;
    move12Disabled: string;
    move12TriggerMoveChanged: (triggerMove: number) => string;
    move12CheckinOpened: (moveNum: number) => string;
    move12CheckinLogged: (count: number) => string;
    move12CheckinDismissed: string;
    move12CheckinTimedOut: string;
    phase5Unlocked: string;
    woodpeckerBatchSaved: (accepted: number, cycleNum: number, completed: number, total: number) => string;
    woodpeckerBatchError: string;
    woodpeckerCycleCompleted: (cycleNum: number, accuracyPct: number) => string;
    woodpeckerBlindGuessWarning: (secText: string, penaltyPts: number) => string;
    woodpeckerBlindGuessStreakAlert: (streak: number) => string;
    woodpeckerSessionSaved: (score: number, stars: number, sprintExempt: boolean) => string;
    woodpeckerSessionLockedPreview: string;
    woodpeckerSessionError: string;
    woodpeckerBossClockExpired: string;
    woodpeckerSegmentTimedOut: string;
    woodpeckerPhase6Unlocked: (score: number, stars: number) => string;
    examCheckpointSaved: (answered: number, total: number) => string;
    examCheckpointError: string;
    examSessionReset: string;
    examClockExpired: string;
    examPassed: (points: number, maxPoints: number, stars: number) => string;
    examCooldownApplied: (points: number, maxPoints: number, days: number) => string;
    examBlockResetApplied: (points: number, maxPoints: number, resetCount: number) => string;
    examGrandGradPendingRapid: (points: number, maxPoints: number) => string;
    examCooldownBlocked: (countdown: string) => string;
    examLockedPreview: string;
    examSubmitError: string;
    routeNotices: Record<RouteNoticeKey, string>;
  };
  diary: {
    navDiary: string;
    viewAria: string;
    title: string;
    subtitle: (total: number) => string;
    summaryAria: string;
    filtersAria: string;
    listAria: string;
    paginationAria: string;
    kpiTotalLabel: string;
    kpiQualifiedLabel: string;
    kpiQualifiedProgress: (count: number, goal: number) => string;
    kpiMove12Label: string;
    kpiMove12Progress: (count: number, goal: number) => string;
    modeFilterAria: string;
    modeLabels: Record<DiaryModeFilter, string>;
    qualifiedOnlyBtn: string;
    imbalanceFilterLabel: string;
    imbalanceAllOption: string;
    resetFiltersBtn: string;
    matchesCount: (shown: number, total: number) => string;
    loading: string;
    loadError: string;
    retryBtn: string;
    emptyTitle: string;
    emptyDesc: string;
    emptyFilteredTitle: string;
    startRapidCta: string;
    openBadgesBtn: string;
    qualifiedBadge: string;
    earlyRevealBadge: string;
    move12SectionLabel: string;
    turningPointsSectionLabel: string;
    notesSectionLabel: string;
    highlightMoveLabel: string;
    wordCountLabel: (words: number) => string;
    variationCountLabel: (count: number) => string;
    movesCountLabel: (moves: number) => string;
    resultLabels: Record<'win' | 'loss' | 'draw', string>;
    openScorecardBtn: string;
    editReviewBtn: string;
    expandNotesBtn: string;
    collapseNotesBtn: string;
    loadMoreBtn: string;
    loadingMoreBtn: string;
  };
  editorial: {
    brandTitle: string;
    bottomNavAria: string;
    tabHub: string;
    tabRoadmap: string;
    tabPlay: string;
    backToHubAria: string;
    avatarMenuAria: (name: string) => string;
    navHub: string;
    hubAria: string;
    hubHeading: string;
    hubSubtitle: string;
    hubSkillIndexLabel: string;
    hubStatusActive: string;
    hubViewRadarCta: string;
    hubClashReplayAria: string;
    hubStatGames: string;
    hubStatWins: string;
    hubStatDraws: string;
    hubStatLosses: string;
    hubEpicsHeading: string;
    hubSwipeHint: string;
    hubPhasePrefix: (order: number) => string;
    hubSparringTitle: string;
    hubSparringSubtitle: string;
    hubRadarModalTitle: string;
    hubRadarCloseAria: string;
    hubRadarEmptyNote: string;
    hubLoadError: string;
    hubRetryBtn: string;
    roadmapNextBadge: string;
    roadmapPlayLessonCta: string;
    roadmapPreviewLessonCta: string;
    roadmapStatusLabels: Record<ModuleProgressStatus, string>;
    roadmapPhaseSwitcherAria: string;
    roadmapPhaseSwitcherTitle: string;
    roadmapGateInfoAria: string;
    roadmapGateInfoTitle: string;
    roadmapGateInfoCloseAria: string;
    roadmapMapAria: string;
    roadmapTileAria: (
      lessonNumber: number,
      title: string,
      statusLabel: string,
      stars: number,
    ) => string;
    roadmapWoodpeckerDrawerBtn: string;
    roadmapWoodpeckerDrawerClose: string;
    roadmapWoodpeckerSprintExempt: string;
    roadmapWoodpeckerSprintExemptNote: string;
    roadmapWoodpeckerBatchLabel: (batchNum: number, rangeLabel: string) => string;
    roadmapWoodpeckerBottleneckReDrillBtn: string;
    roadmapWoodpeckerOutliersReDrillBtn: string;
    roadmapGraduationDrawerBtn: string;
    roadmapGraduationDrawerClose: string;
    roadmapGraduationTitle: string;
    roadmapGraduationExamLabel: (passed: boolean) => string;
    roadmapYusupovBooksRange: (start: number, end: number) => string;
    playModeSparringTitle: string;
    playModeRapidTitle: (tc: string) => string;
    playModeSwitcherAria: string;
    playModeSwitcherTitle: string;
    playLevelLabel: string;
    playEvalAria: (evalText: string) => string;
    playCoachNoteTitle: string;
    playCoachExpandAria: string;
    playCoachCollapseAria: string;
    playMatLabel: (diff: number) => string;
    playMoveCounter: (move: number) => string;
    playBackBtn: string;
    playResetBtn: string;
    lessonHeaderSubtitle: (tabLabel: string, phaseOrder: number) => string;
    lessonConceptStepper: (current: number, total: number) => string;
    lessonConceptExpandAria: string;
    lessonConceptCollapseAria: string;
    lessonStartPracticeCta: string;
    lessonBackToLessonCta: string;
    lessonMicroCheckPrefix: string;
    lessonMove12Title: string;
    lessonMove12Progress: (done: number, target: number) => string;
    lessonWpAuditTitle: string;
    lessonWpAuditProgress: (rapid: number, reviews: number, target: number) => string;
    lessonWpBossNote: string;
    lessonGrandGradTitle: string;
    lessonGrandGradDesc: (done: number, req: number) => string;
    lessonRemedialBtn: (index: number) => string;
    sandboxHeaderSubtitle: (tabLabel: string, engineLabel: string) => string;
    puzzleHeaderSubtitle: (phaseOrder: number, modeLabel: string) => string;
    hybridHeaderSubtitle: (phaseOrder: number, kindLabel: string) => string;
    drillMovesCompact: (moves: number) => string;
    drillScoreCompact: (score: number) => string;
    msgDeckAria: string;
    msgDeckPrevAria: string;
    msgDeckNextAria: string;
    msgDeckScrubberAria: string;
    msgDeckCounterAria: (current: number, total: number) => string;
    msgDeckHintMove: (san: string) => string;
    imbalanceHeaderSubtitle: (phaseOrder: number, kindLabel: string) => string;
    woodpeckerHeaderSubtitle: (phaseOrder: number, modeLabel: string) => string;
    woodpeckerKpiSolved: string;
    woodpeckerKpiAccuracy: string;
    woodpeckerKpiAvg: string;
    examHeaderSubtitle: (bookNumber: number, tierLabel: string, zeroHintsLabel: string) => string;
    examTargetPointsLabel: (passPts: number, maxPts: number) => string;
    examQuestionPointsMeta: (slot: number, maxPts: number) => string;
    examChapterLabel: (bookNumber: number, chapterNumber: number) => string;
    vaultHeaderSubtitle: string;
    vaultFilteredBadge: string;
    scorecardTabRadar: string;
    scorecardTabReview: string;
    scorecardOutcomeWin: string;
    scorecardOutcomeLoss: string;
    scorecardOutcomeDraw: string;
    scorecardOutcomeComplete: string;
    scorecardMovesMeta: (moves: number) => string;
    scorecardPlayAgainCta: string;
    scorecardSelfReviewBottomBtn: string;
    scorecardRadarBottomBtn: string;
    signinHeadline: string;
    signinKicker: string;
    signinCardHeading: string;
    badgeCabinetHeading: string;
    badgeCabinetSubKicker: string;
    diarySubtitle: string;
    diaryNewRapidCta: string;
    diaryKpiAvg5d: string;
    adminSubtitle: (version: string) => string;
  };
}

export const COPY: Record<Lang, CopyDictionary> = {
  en: {
    signinAria: 'Sign In',
    signinHeading: 'JodaChess — Your Open-Mind AI Coach',
    signinSub:
      'Learn piece values, safe captures, and real street intuition with an AI mentor that thinks out loud.',
    signinBullets: [
      '6-phase, 174-module roadmap from basics to 2100+ mastery',
      'Live Rapid & Street Sparring with an AI mentor that thinks out loud',
      '5D Skill Radar, Annotated Diary, streaks & 32 unlockable badges',
    ],
    signinCardTitle: 'Sign In',
    googleLabel: 'Continue with Google',
    signinSubmitting: 'Signing in with Google…',
    signinLoading: 'Restoring your Google session…',
    signinConfigMissing:
      'Firebase Web App config is missing. Set FIREBASE_WEB_API_KEY and FIREBASE_PROJECT_ID.',
    signinNotAllowed:
      'This Google account is not on the allowlist (ALLOWED_EMAILS). Please try another account.',
    signinFailed: 'Google Sign-In failed. Please try again.',
    signinCancelled: 'Google Sign-In was cancelled.',
    signinQuota: 'Free access · Saves your 5D progress, diary & streaks',
    signinModeBadge: {
      dev: 'Offline Dev Mode',
      firebase: 'Google Auth · Cloud Firestore',
    },
    playArenaAria: 'Play Arena',
    scenarioAria: 'Select Game Mode',
    sparringOption: 'Street Sparring',
    rapidOption: (tc) => `Rapid Training (${tc})`,
    materialLabel: 'Even (0)',
    formatMaterialBalance: (balance) => {
      if (balance > 0) {
        return `You +${balance}`;
      }
      if (balance < 0) {
        return `Coach +${Math.abs(balance)}`;
      }
      return 'Even (0)';
    },
    formatAdPill: (square, attackers, defenders, outcome, netTradeValue) => {
      const outcomeLabels: Record<TradeOutcome, string> = {
        safe: 'Safe',
        free_capture: 'Free capture',
        winning_capture: 'Winning capture',
        even_trade: 'Even trade',
        losing_capture: 'Losing capture',
      };
      const deltaSuffix =
        netTradeValue !== 0
          ? ` (${netTradeValue > 0 ? `+${netTradeValue}` : netTradeValue})`
          : '';
      return `${square}: ${attackers}A vs ${defenders}D · ${outcomeLabels[outcome]}${deltaSuffix}`;
    },
    aidLabels: {
      values: '1/3/3/5/9 Piece Values',
      halos: 'Danger Halos (Hanging)',
      arrows: 'Coach Tactical Arrows',
      ad: 'Attacker vs Defender Pill',
      sound: 'Tactile Sound Effects',
    },
    chessboardAria: 'Chessboard',
    capturedPiecesAria: 'Captured opponent pieces',
    dismissAdPillAria: 'Dismiss square inspection',
    adPillSample: 'Inspect square: 1 Attacker vs 1 Defender (Even trade)',
    coachCornerAria: "Coach's Corner",
    coachNames: {
      academy: 'Academy Coach',
      hustler: 'Park Hustler',
    },
    switchLangAria: 'Switch Language',
    menuLangLabel: 'Language',
    cycleDifficultyAria: 'Cycle Difficulty',
    accountMenuAria: 'Account Menu',
    closeAccountMenuAria: 'Close Account Menu',
    navPlay: 'Play',
    navRoadmap: 'Curriculum Roadmap',
    navMistakeVault: 'Mistake Vault',
    navAdmin: 'Admin Feedback Dashboard',
    navSignout: 'Sign Out',
    backBtn: '← Back',
    backToModuleBtn: '← Module',
    unifiedRestartBtn: '↻ Restart',
    unifiedRefreshBtn: '↻ Refresh',
    sparringObjective: 'Street Sparring: play a full game with live Open-Mind coaching.',
    coachWelcome: {
      academy:
        'Welcome to the board! Tap any square to inspect attackers vs defenders, or toggle your visual aids above.',
      hustler:
        'Alright rookie, eyes on the board. Count your guards before you swing—this park rewards sharp eyes!',
    },
    coachWelcomeSimpler: {
      academy: 'Tap any piece to count attackers vs defenders before you move.',
      hustler: 'Tap a square to check who guards it before swinging!',
    },
    reactionBarAria: 'Coach comment feedback',
    reactionLabels: {
      helpful: 'Helpful',
      simpler: 'Simpler',
      arrows: 'Show arrows',
      harder: 'Harder',
      confusing: 'Confusing',
    },
    reactionAriaLabels: {
      helpful: 'Helpful',
      simpler: 'Simpler',
      arrows: 'Show arrows',
      harder: 'Challenge me harder',
      confusing: 'Confusing',
    },
    reactionMoreAria: 'More coach comment reactions',
    reactionTrayAria: 'Choose reaction',
    closeReactionTrayAria: 'Close reactions',
    deliveryModeLabels: {
      live: 'Live',
      debrief: 'Debrief',
    },
    toggleDeliveryModeAria: 'Toggle Live or Debrief coaching mode',
    formatDebriefBanner: (deferredCount) =>
      deferredCount > 0
        ? `Debrief mode active — ${deferredCount} coaching note(s) saved for post-game review.`
        : 'Debrief mode active — play quietly and review full coaching notes after the game.',
    coachModeBadges: {
      gemini: 'Gemini',
      fallback: 'Offline',
    },
    simplerPrefix: 'Simpler:',
    coachCardTitles: {
      hint: 'Coach Hint',
      why: 'Coach Explains',
      missed: 'Missed Opportunity',
      brilliant: 'Great Tactic!',
    },
    statusAskingCoach: 'Coach is explaining…',
    hintBtn: 'Hint',
    whyBtn: 'Why?',
    rewindBtn: 'Rewind',
    rewindMoveBtn: 'Rewind Move',
    finishBtn: 'Finish',
    keepMoveBtn: 'Keep Move',
    newGameBtn: 'New Game',
    blunderTitle: 'Blunder Alert',
    formatBlunderSummary: (moveSan, cpDelta, reasons, hangingSquares) => {
      if (reasons.includes('allows_mate_in_1')) {
        return `${moveSan} allows checkmate in 1 move. Want to take it back?`;
      }
      if (reasons.includes('hanging_piece') && hangingSquares.length > 0) {
        const sqText = hangingSquares.join(', ');
        return `${moveSan} leaves a piece undefended on ${sqText} (${cpDelta} cp).`;
      }
      return `${moveSan} drops material or advantage (${cpDelta} cp).`;
    },
    formatBlunderSuggestion: (bestMoveSan, bestMoveUci) =>
      bestMoveSan
        ? `Safer idea: ${bestMoveSan} (${bestMoveUci})`
        : `Safer idea: ${bestMoveUci}`,
    statusEvaluating: 'Checking your move…',
    statusAiThinking: 'Coach is thinking…',
    formatAiMoveFeed: (moveSan, level) => `Coach played ${moveSan} (Lv${level}).`,
    formatRewindFeed: (moveSan) =>
      moveSan ? `Rewound ${moveSan} — try another move.` : 'Position restored.',
    gameOverOutcomes: {
      white_win: 'Checkmate! You win the sparring game.',
      black_win: 'Checkmate — Coach wins this round.',
      draw: 'Game drawn.',
    },
    rapid: {
      clockAria: (whiteClock, blackClock, tc) =>
        `Rapid Fischer clock (${tc}): White ${whiteClock}, Black ${blackClock}`,
      toggleTimeControlAria: (nextTc) => `Switch Rapid time control to ${nextTc}`,
      cycleRapidLevelAria: (level, eloLabel) =>
        `Cycle Rapid opponent level (currently Lv${level} ${eloLabel}, Lv1 to Lv8)`,
      objectiveLine: (tc, level, eloLabel, moves) =>
        `Rapid ${tc} · Lv${level} (${eloLabel}) · M${moves}/30`,
      welcomeText: (tc, level, eloLabel) =>
        `Live Rapid Training (${tc}) vs Stockfish Lv${level} (${eloLabel}). Play at least 30 moves without early resignation (< move 15) for Rapid streak credit.`,
      welcomeSimpler:
        'Manage your Fischer clock, avoid hanging pieces, and play 30+ moves for Rapid streak credit.',
      resignBtn: 'Resign',
      resignAria: 'Resign current Rapid game',
      pauseBtn: 'Pause',
      resumeBtn: 'Resume',
      clockTroubleBadge: 'Low time',
      timeoutWhiteLoss: 'Flag fell — your Rapid clock reached 00:00.',
      timeoutWhiteWin: 'Opponent flagged — you win on time!',
      resignedOutcome: (moveNum) => `You resigned on move ${moveNum}.`,
      scorecardRapidBadge: (tc, level) => `Rapid ${tc} · Lv${level}`,
      strk07Qualified: 'Rapid Credit Earned',
      strk07NeedsMoves: (moves) => `${moves}/30 moves`,
      strk07EarlyResign: (moveNum) => `Early resign (move ${moveNum} < 15)`,
    },
    scorecardAria: '5D Skill Scorecard',
    scorecardTitle: 'Post-Game 5D Skill Scorecard',
    scorecardRadarAria: (overall) => `5-Dimension Skill Radar, overall score ${overall} out of 100`,
    scorecardLoading: 'Loading 5D scorecard…',
    scorecardOverallLbl: 'Overall',
    scorecardStrongestLbl: 'Top skill',
    scorecardFocusLbl: 'Next focus',
    scorecardDebriefTitle: 'Debrief Coach Recap',
    scorecardSparringBadge: (level) => `Street Sparring · Lv${level}`,
    selfReview: {
      tablistAria: 'Scorecard views',
      tabRadar: '5D Radar',
      tabReview: 'Self-Review',
      panelAria: 'Unassisted post-game self-review journal',
      heading: 'Unassisted Self-Review Journal',
      subtitle:
        'Record your own turning points and candidate lines before checking the engine.',
      lockActiveBadge: 'Engine Locked · Unassisted',
      lockActiveHint:
        'Write >=200 words OR >=3 variation lines before engine reveal to earn unassisted journal credit.',
      lockBypassedBadge: 'Engine Revealed Early',
      lockBypassedHint:
        'Notes saved after revealing engine lines still save to your journal, but do not earn unassisted credit.',
      savedVerifiedBadge: 'Unassisted Verified',
      savedAfterEngineBadge: 'Saved After Engine',
      savedDraftBadge: 'Draft Saved',
      wordCounter: (count, target) => `${count}/${target} words`,
      variationCounter: (count, target) => `${count}/${target} lines`,
      strk08ReadyPill: 'Unassisted Ready',
      strk08NeededPill: 'Need 200+ words OR 3+ lines',
      notesLabel: 'Unassisted game notes',
      notesPlaceholder:
        'Where did your plan succeed or drift? What threats did you miss without engine help?',
      variationsLabel: 'Candidate variation lines (1 per line)',
      variationsPlaceholder:
        '12. Nd5 Nxd5 13. exd5\n15. Bxf6 gxf6 16. Qh5\n19. Re1+ Kf8 20. Qh6+',
      turningPointsLabel: 'Turning-point tags',
      turningPointsPresetsAria: 'Quick turning-point presets',
      turningPointsPlaceholder: 'e.g. 14. Nxd5 or missed fork',
      addTurningPointBtn: 'Add',
      removeTurningPointAria: (tag) => `Remove turning-point tag ${tag}`,
      presetTurningPoints: {
        opening_deviation: 'Opening deviation',
        missed_tactic: 'Missed tactic',
        critical_blunder: 'Critical blunder',
        endgame_transition: 'Endgame transition',
        time_trouble: 'Time trouble',
      },
      imbalancesLabel: 'Move-12 imbalances (optional)',
      imbalanceLabels: {
        minor_pieces: 'Minor pieces',
        pawn_structure: 'Pawn structure',
        space: 'Space',
        material: 'Material',
        files_squares: 'Files & squares',
        development: 'Development',
        initiative: 'Initiative',
      },
      saveBtn: 'Save Self-Review & Unlock Engine',
      savingBtn: 'Saving self-review…',
      editBtn: 'Edit Notes',
      cancelEditBtn: 'Cancel',
      revealEngineBeforeSaveBtn: 'Reveal Engine Debrief First',
      openRadarBtn: 'Open 5D Radar',
      openReviewCtaBtn: 'Write Self-Review →',
      viewSavedReviewCtaBtn: 'View Self-Review →',
      engineDebriefTitle: 'Engine Debrief Comparison',
      engineLockedTitle: 'Engine Debrief Locked',
      engineLockedHint:
        'Save your unassisted notes first to earn credit, then compare against Stockfish.',
      engineUnlockedTitle: 'Engine Debrief Unlocked',
      savedSummaryMeta: (words, variations) => `${words} words · ${variations} variation lines`,
      savedNotesEmpty: 'No free-form prose recorded (variation lines & tags saved).',
      noDebriefNotes: 'No move-by-move debrief notes recorded for this game.',
    },
    move12: {
      modalAria: 'IM-4.4.5 Move-12 Rapid Check-In Protocol',
      modalTitle: 'Move-12 Check-In',
      moveBadge: (moveNum) => `Move ${moveNum}`,
      countdownAria: (secondsLeft) => `Check-in countdown: ${secondsLeft} seconds remaining`,
      countdownLabel: (secondsLeft) => `${secondsLeft}s`,
      clockPausedNotice: 'Rapid clock auto-paused · Tag top 2 imbalances & your concrete plan.',
      closeAria: 'Dismiss Move-12 Check-In and resume clock',
      imbalancesPrompt: (selected, max) => `1. Top 2 Imbalances (${selected}/${max})`,
      imbalancesGroupAria: 'Move-12 top 2 Silman imbalances',
      planLabel: '2. Concrete Strategic Plan (linked to post-game Self-Review)',
      planPlaceholder:
        'e.g., Anchor Knight on d5 outpost, trade bad bishop, and double rooks on the c-file…',
      skipBtn: 'Skip & Resume',
      submitBtn: 'Log Check-In & Resume',
      toggleBtnShort: 'M12',
      toggleAria: (enabled) =>
        enabled
          ? 'Disable IM-4.4.5 Move-12 Rapid Check-In protocol'
          : 'Enable IM-4.4.5 Move-12 Rapid Check-In protocol',
      triggerMoveLabel: 'Check-In Move',
      triggerMoveAria: 'Configure Move-12 Check-In trigger move (10–12)',
      triggerOption: (moveNum) => `M${moveNum}`,
      loggedBadge: (moveNum) => `✓ M${moveNum}`,
      loggedBannerTitle: (moveNum) => `Move-${moveNum} Check-In Linked`,
      loggedBannerPlanPrefix: 'Plan:',
      launchRapidCtaBtn: 'Start Move-12 Rapid (15+10)',
      progressCounter: (completed, target) => `ACH-PH-04 Move-12 Rapid: ${completed}/${target}`,
    },
    viewScorecardBtn: '5D Scorecard →',
    playAgainBtn: 'Play Again',
    bestMoveLbl: 'Best Move',
    turningPtLbl: 'Biggest Turning Point',
    pulseTitle: '5-Second Session Pulse',
    pulseSub: 'How did the coach & difficulty feel in this session?',
    pulseEasy: 'Too easy',
    pulseRight: 'Just right',
    pulseHard: 'Brain fried',
    pulseNoteLabel: 'Optional 1-line note',
    pulseNotePlaceholder: 'e.g. Loved the danger halos on my queen!',
    submitPulseBtn: 'Save Pulse & Continue',
    submittingPulseBtn: 'Saving pulse…',
    dimLabels: {
      material: 'Material Discipline',
      tactics: 'Tactical Vision',
      calculation: 'Calculation Depth',
      kingSafety: 'King Safety & Defense',
      tempo: 'Tempo & Initiative',
    },
    dimShortLabels: {
      material: 'Mat',
      tactics: 'Tac',
      calculation: 'Calc',
      kingSafety: 'King',
      tempo: 'Tmp',
    },
    adminAria: 'Admin Feedback Dashboard',
    adminTitle: 'Tester Feedback & Transcript Review',
    adminLoading: 'Loading tester feedback & transcripts…',
    adminRefreshBtn: 'Refresh',
    adminRefreshAria: 'Refresh admin feedback',
    adminForbiddenTitle: 'Admin Access Required (403)',
    adminForbiddenDesc:
      'Your account is not listed in ADMIN_EMAILS. Sign in with an authorized reviewer email to inspect tester feedback and transcripts.',
    adminLoadError: 'Could not load admin feedback from the server.',
    adminRetryBtn: 'Retry',
    adminDistributionsAria: 'Pulse Distribution & Reaction Breakdown',
    adminPulseDistTitle: '5s Pulse Distribution',
    adminReactionBreakdownTitle: 'Reaction Chip Breakdown',
    adminTranscriptAria: 'Game Transcript Review',
    adminTranscriptTitle: 'Game Transcripts',
    adminSavedGamesCount: (count) => `${count} saved`,
    adminNoEvents: 'No feedback events match this filter yet.',
    adminNoGames: 'No completed games have been saved yet.',
    adminNoPgnMoves: 'No PGN movetext recorded for this session.',
    adminFilterByGameBtn: 'Filter Events',
    adminClearGameFilterBtn: 'Clear',
    adminFilteringGameLabel: (gameId) => `Game: ${gameId}`,
    adminInspectGameBtn: 'Transcript',
    adminOpenScorecardBtn: '5D Scorecard →',
    adminCopyFenBtn: 'Copy FEN',
    adminCopyPgnBtn: 'Copy PGN',
    adminPgnMovesTitle: 'PGN Move Transcript',
    adminPulseSummaryTitle: 'Session Pulse',
    adminGameEndLabel: 'Game End',
    adminReactionCountBadge: (count) => `${count} react`,
    adminConfusingCountBadge: (count) => `${count} conf`,
    adminFromDateLabel: 'From',
    adminClearDateBtn: 'Clear date',
    adminLimitLabel: 'Page size',
    adminLimitOption: (count) => `${count} / page`,
    adminPaginationAria: 'Admin feedback pagination',
    adminPrevPageBtn: '← Prev',
    adminNextPageBtn: 'Next →',
    adminPageIndicator: (page) => `Page ${page}`,
    adminEndOfResults: 'End of list',
    adminLoadingPage: 'Loading page…',
    fltAll: 'All',
    fltConfusing: 'Confusing',
    fltPulses: 'Pulses',
    kpiSessions: 'Feedback Events',
    kpiHelpful: 'Helpful Rate',
    kpiRight: 'Just Right Pulses',
    kpiConfused: 'Confusing Flags',
    kpiGames: 'Saved Games',
    dismissNotification: 'Dismiss notification',
    startSparringBtn: 'Street Sparring →',
    legacyEtudeTitles: {
      'etude-1': 'Etude 1: Free Lunch',
      'etude-2': 'Etude 2: Count Before You Bite',
      'etude-3': 'Etude 3: Save Your Queen',
      'etude-4': 'Etude 4: Back-Rank Rescue',
      'etude-5': 'Etude 5: Your First Fork',
    },
    curriculum: {
      roadmapAria: 'Curriculum Roadmap Drawer',
      roadmapTitle: '6-Phase Curriculum Roadmap',
      roadmapPhasesAria: 'Curriculum phases',
      roadmapTiersAria: 'Phase tiers and modules',
      roadmapLoading: 'Loading 6-phase curriculum roadmap…',
      roadmapLoadError: 'Could not load curriculum roadmap from the server.',
      roadmapRetryBtn: 'Retry',
      comingInV030: 'Coming in v0.3.0',
      comingInV030Desc:
        'Curriculum structure and mastery gates are previewable now; interactive drills unlock in v0.3.0.',
      comingInRelease: (release) => `Coming in ${release}`,
      comingInReleaseDesc: (release) =>
        `Curriculum structure and mastery gates are previewable now; interactive drills unlock in ${release}.`,
      playableNowBadge: 'Playable v0.2.0',
      phaseUnlockedBadge: 'Unlocked',
      phaseLockedBadge: 'Gate Locked',
      diagnosticNoHintsBadge: 'Diagnostic · No Hints',
      tierLabel: (tierCode) => `Tier ${tierCode}`,
      eloBandLabel: (min, max) => `${min}–${max} Elo`,
      phaseProgressPill: (mastered, total, earnedStars, maxStars) =>
        `${mastered}/${total} mastered · ★ ${earnedStars}/${maxStars}`,
      starsAria: (stars) => `${stars} of 3 stars earned`,
      statusLabels: {
        locked: 'Locked',
        unlocked: 'Unlocked',
        in_progress: 'In Progress',
        cooldown: 'Cooldown',
        mastered: 'Mastered',
      },
      modeLabels: {
        SANDBOX_DRILL: 'Mini-Game Drill',
        PUZZLE_GUIDED: 'Guided Puzzles',
        PUZZLE_DIAGNOSTIC: 'Diagnostic Mix',
        WOODPECKER_ITEM: 'Woodpecker Cycle',
        IMBALANCE_TAGGER: 'Imbalance Tagger',
        LESSON_EXAM: 'Mastery Exam',
      },
      lessonTypeLabels: {
        CONCEPT_CARD: 'Concept Card',
        ANNOTATED_GAME: 'Annotated Game',
        IMBALANCE_GUIDE: 'Imbalance Guide',
      },
      formatGateRule: (gate) => {
        if (gate.ruleType === 'none') {
          return 'Open entry — start anytime.';
        }
        if (gate.ruleType === 'consecutive_clears') {
          const req = gate.requiredModuleId ? ` (${gate.requiredModuleId.toUpperCase()})` : '';
          return `Clear ${gate.consecutiveClears ?? 3}× consecutively${req}.`;
        }
        if (gate.ruleType === 'diagnostic_accuracy') {
          const hintsNote =
            gate.maxHintsAllowed === 0 ? ' · 0 hints' : '';
          return `Diagnostic gate: >= ${gate.minAccuracyPct ?? 80}% accuracy${hintsNote}.`;
        }
        if (gate.ruleType === 'woodpecker_sprint') {
          return `Sprint gate: >= ${gate.minAccuracyPct ?? 85}% accuracy.`;
        }
        if (gate.ruleType === 'exam_points') {
          if (gate.minExamPoints) {
            return `Exam gate: >= ${gate.minExamPoints}/24 pts.`;
          }
          return `Exam gate: >= ${gate.minScore100 ?? 75} pts.`;
        }
        return `Exit gate: score >= ${gate.minScore100 ?? 60}/100 (1★+).`;
      },
      openLessonBtn: 'Open Lesson →',
      previewLessonBtn: 'Preview Lesson →',
      lockedPrerequisiteNote:
        'Complete the prior module or phase gate to unlock full progression.',
      bestScoreLabel: (score, attempts) =>
        attempts > 0 ? `Best ${score}/100 · ${attempts} run(s)` : 'Not attempted yet',
      rubricSummary: (one, two, three) => `1★ ${one}+ · 2★ ${two}+ · 3★ ${three}+`,
      learnArenaAria: 'Interactive Learning Arena',
      learnBoardAria: 'Lesson demonstration chessboard',
      learnLoading: 'Loading interactive lesson…',
      learnBackRoadmap: '← Roadmap',
      learnResetBoard: 'Reset',
      learnTabLesson: 'Lesson',
      learnTabPractice: 'Practice',
      learnTabsAria: 'Learning mode tabs',
      lessonStepperLabel: (current, total) => `Card ${current} / ${total}`,
      lessonPrevBtn: '← Prev',
      lessonNextBtn: 'Next →',
      microCheckTitle: 'Interactive Micro-Check',
      microCheckHintBtn: 'Show Hint',
      microCheckSolvedBadge: 'Solved ✓',
      microCheckRetryBadge: 'Try Again',
      microCheckTryAgainBtn: 'Try Again',
      microCheckWrongMove: (moveSan) => `${moveSan} is not the lesson target move yet.`,
      microCheckContinuePracticeBtn: 'Practice →',
      learnNoLessonsV030Title: 'Coming in v0.3.0',
      learnNoLessonsV030Desc:
        'This phase module is mapped on the roadmap; interactive lesson cards and drills arrive in v0.3.0.',
      learnNoLessonsReleaseTitle: (release) => `Coming in ${release}`,
      learnNoLessonsReleaseDesc: (release) =>
        `This phase module is mapped on the roadmap; interactive lesson cards and drills arrive in ${release}.`,
      practiceTitle: 'Module Practice Arena',
      practicePoolSummary: (drawCount, poolSize) =>
        `Draws ${drawCount} exercise(s) from a validated pool of ${poolSize}.`,
      practiceMistakeVaultSummary: (count) =>
        count > 0
          ? `${count} Mistake Vault exercise(s) queued for priority re-drill.`
          : 'No Mistake Vault items pending for this module.',
      practiceRunnerRoadmapNote:
        'Phase 1 Dual-Rule Sandbox (#39) and Phase 2 Steps Puzzle Runner (#40) plug directly into this Practice tab.',
      practiceReviewLessonBtn: '← Review Lesson',
      practiceOpenSparringBtn: 'Street Sparring →',
      turnToMoveLabel: (turn) => (turn === 'w' ? 'White to move' : 'Black to move'),
      sandboxBoardAria: 'Phase 1 mini-game sandbox chessboard',
      sandboxEngineLabels: {
        standard_8x8: '8×8 Stockfish',
        kingless_pawns: '8×8 Kingless Pawns',
        rook_gem_maze: 'Rook Gem Maze',
        advancing_pawns: 'Scripted Pawn Hunter',
        queen_vs_pawns: 'Queen vs 8 Pawns',
        rooks_vs_pawns: '2 Rooks vs 8 Pawns',
        micro_6x6: '6×6 Micro-Chess',
        half_board_4x8: '4×8 Half-Board',
      },
      sandboxMovesBadge: (played, par, max) => {
        const parts = [`Moves ${played}`];
        if (par) {
          parts.push(`par ${par}`);
        }
        if (max) {
          parts.push(`max ${max}`);
        }
        return parts.join(' · ');
      },
      sandboxGemsBadge: (collected, total) => `Gems ${collected}/${total}`,
      sandboxHangsBadge: (count) => `Hangs ${count}`,
      sandboxBotBadge: (level, elo) => `Lv${level} (${elo})`,
      sandboxStreakBadge: (current, required) => `Streak ${current}/${required}`,
      sandboxTimerLabel: (formatted, hasLimit) => (hasLimit ? `Left ${formatted}` : formatted),
      sandboxBotThinking: 'Opponent thinking…',
      sandboxYourTurn: 'Your move',
      sandboxRewindBtn: 'Rewind',
      sandboxRestartBtn: 'Restart',
      sandboxPlayAgainBtn: 'Play Again',
      sandboxNextRunBtn: (nextIndex, required) => `Next Run (${nextIndex}/${required}) →`,
      sandboxNextModuleBtn: 'Next Module →',
      sandboxSavingResult: 'Recording run & evaluating gate…',
      sandboxResultWon: 'Drill Cleared!',
      sandboxResultLost: 'Drill Missed — Try Again',
      sandboxResultDraw: 'Draw — Try for a Win',
      sandboxOutcomeReasons: {
        in_progress: 'In progress',
        checkmate: 'Checkmate delivered cleanly!',
        promotion: 'Pawn promoted safely!',
        collect_gems: 'All gems collected without hitting a mine!',
        eliminate_all: 'All opponent targets cleared!',
        zero_hang_clear: 'Zero-hang survival gauntlet cleared!',
        stalemate: 'Stalemate — leave the enemy King a legal move until mate.',
        blocked_stalemate: 'Position blocked — no pawns can move to achieve the goal.',
        draw: 'Game ended in a draw.',
        opponent_promotion: 'An opponent pawn reached the back rank.',
        player_eliminated: 'Your pieces were captured — protect every move.',
        player_checkmated: 'Your King was checkmated.',
        mine_hit: 'Blocked by a hazard mine.',
        max_moves_exceeded: 'Move limit reached before completing the objective.',
        time_expired: 'Time limit expired before finishing the drill.',
        hold_draw_stalemate: 'Theoretical draw held by stalemate!',
        hold_draw_repetition: 'Theoretical draw held by 3-fold repetition!',
        hold_draw_fifty_move: 'Theoretical draw held under the 50-move rule!',
        hold_draw_insufficient_material: 'Theoretical draw held — insufficient mating material!',
        hold_draw_survived: 'Theoretical draw held — survived 20+ moves within the draw eval band!',
      },
      sandboxScoreSummary: (score, stars) => `Score ${score}/100 · ${'★'.repeat(stars)}${'☆'.repeat(Math.max(0, 3 - stars))}`,
      sandboxLockedPreviewNote:
        'Preview run scored locally — clear prior roadmap modules to record official mastery.',
      sandboxBlunderWarning: (moveSan) =>
        `Hang alert on ${moveSan}: a valuable piece is undefended. Tap Rewind to fix it.`,
      sandboxMineBlockedNote: 'Mines (✹) block Rook paths — navigate around them to grab every gem (◆).',
      sandboxZeroHangTarget: (moves, target) => `Gauntlet ${moves}/${target} moves`,
      endgameArenaAria: 'Phase 3 endgame hybrid training arena',
      endgameBoardAria: 'Phase 3 endgame training chessboard',
      endgameDrawHoldBadge: (moves, target, evalText, bandPawns) =>
        `Hold Draw ${moves}/${target} · Eval ${evalText} (±${bandPawns})`,
      endgameWinConvertBadge: (winCondition) =>
        winCondition === 'checkmate' ? 'Goal: Checkmate' : 'Goal: Convert & Promote',
      endgamePlayingSideBadge: (color) => (color === 'w' ? 'Playing White' : 'Playing Black'),
      endgameRandomizedChip: 'Randomized Setup',
      endgameHybridProgressBadge: (current, total) => `Drill ${current}/${total}`,
      endgameItemKindPuzzle: 'Diagnostic Puzzle',
      endgameItemKindSparring: 'Live Sparring',
      endgameItemKindDrawHold: 'Hold Draw',
      endgameNextItemBtn: 'Next Drill →',
      endgameFinishSetBtn: 'Finish & Score →',
      endgameItemClearedBanner: 'Drill cleared — advance to the next position.',
      endgameItemMissedBanner: 'Drill missed — review the idea and continue.',
      endgameHybridResultTitlePassed: 'Endgame Session Passed — Gate Cleared!',
      endgameHybridResultTitleRetry: 'Endgame Session Complete — Keep Drilling',
      endgameHybridSummaryLine: (solved, total, accuracyPct) =>
        `Cleared ${solved}/${total} drills (${accuracyPct}%)`,
      endgameHybridSessionSavedToast: (score, stars, passed) =>
        passed
          ? `Endgame session mastered: ${score}/100 (${stars}★)!`
          : `Endgame session recorded: ${score}/100 (${stars}★).`,
      endgameStreakHudBadge: (current, required) => `Streak ${current}/${required} · 0 hints`,
      endgameStreakBreakdown: (lucenaCleared, lucenaTotal, philidorCleared, philidorTotal) =>
        `Lucena ${lucenaCleared}/${lucenaTotal} · Philidor ${philidorCleared}/${philidorTotal}`,
      endgameStreakZeroHintBanner:
        'Zero-hint streak trial: win 3 Lucena + draw 3 Philidor consecutively. Any miss resets streak to 0.',
      endgameStreakBrokenBanner: (brokenAt, required) =>
        `Streak broken at ${brokenAt}/${required} — reset to 0/${required}! Restart from Round 1.`,
      endgameStreakRestartBtn: (required) => `Restart Trial (0/${required})`,
      endgameBossMixBadge: (puzzleDone, puzzleTotal, sparringDone, sparringTotal) =>
        `Boss Mix: ${puzzleDone}/${puzzleTotal} Diag · ${sparringDone}/${sparringTotal} Spar`,
      endgamePhase4UnlockedBanner: 'Phase 4 (Imbalances) Unlocked!',
      imbalanceArenaAria: 'Phase 4 Imbalance Tagger arena',
      imbalanceBoardAria: 'Phase 4 strategic imbalance chessboard',
      imbalanceItemKindTagger: 'Imbalance Tagger',
      imbalanceProgressBadge: (current, total) => `Position ${current}/${total}`,
      imbalanceBossBadge: (current, total) => `Boss ${current}/${total} · 0 hints`,
      imbalanceZeroHintBanner:
        'Zero-hint diagnostic gate: tag top 2 imbalances, favored side & plan within 60s/pos.',
      imbalanceBossBanner:
        'Phase 4 Synthesis Boss: 15 unseen positions across all 7 Silman imbalances · 0 hints · >=80% to pass.',
      imbalanceStep1Label: (selected, max) => `1. Top ${max} Imbalances (${selected}/${max})`,
      imbalanceStep1Aria: 'Select top 2 positional imbalances',
      imbalanceStep2Label: '2. Favored Side',
      imbalanceStep2Aria: 'Select which side the imbalances favor',
      imbalanceStep3Label: '3. Commit Strategic Plan (or tap a move on board)',
      imbalanceStep3Aria: 'Select the strongest strategic plan',
      imbalanceBoardMoveChip: (moveSan) => `Board move: ${moveSan}`,
      imbalanceClearBoardMoveBtn: 'Clear move',
      imbalanceCategories: {
        superior_minor_piece: 'Minor Pieces',
        pawn_structure: 'Pawn Structure',
        space: 'Space',
        material: 'Material',
        control_of_key_files_squares: 'Files & Squares',
        lead_in_development: 'Development',
        initiative: 'Initiative',
      },
      imbalanceFavoredSides: {
        w: 'White',
        equal: 'Equal',
        b: 'Black',
      },
      imbalanceCommitBtn: 'Commit Plan',
      imbalanceHintBtn: 'Hint (-10 pts)',
      imbalanceHintUsedBadge: 'Hint used (-10)',
      imbalanceKeySquaresLabel: (squares) => `Key squares: ${squares}`,
      imbalanceScoreSummaryBanner: (points, imbalancePts, sidePts, planPts) =>
        `Score ${points}/100 · Tags ${imbalancePts}/40 · Side ${sidePts}/20 · Plan ${planPts}/40`,
      imbalanceTacticalBlunderBanner: (penalty, refutationSan) =>
        refutationSan
          ? `Tactical safety penalty (-${penalty} pts): refuted by ${refutationSan}.`
          : `Tactical safety penalty (-${penalty} pts): move violates tactical safety check.`,
      imbalanceTimedOutBanner:
        '60s diagnostic clock expired (0/100) — review the ground-truth imbalances and plan below.',
      imbalanceGroundTruthLine: (imbalancesText, sideText) =>
        `Ground truth: ${imbalancesText} · Favored: ${sideText}`,
      imbalanceNextItemBtn: 'Next Position →',
      imbalanceFinishSetBtn: 'Finish & Score →',
      imbalanceResultTitlePassed: 'Imbalance Module Passed — Gate Cleared!',
      imbalanceResultTitleRetry: 'Imbalance Session Complete — Review & Retry',
      imbalanceBossMasteredBanner: 'Phase 4 Synthesis Boss Mastered!',
      imbalanceSummaryLine: (solved, total, accuracyPct, blunders) =>
        `Solved ${solved}/${total} (${accuracyPct}%) · Tactical blunders: ${blunders}`,
      imbalanceSessionSavedToast: (score, stars, passed) =>
        passed
          ? `Imbalance module mastered: ${score}/100 (${stars}★)!`
          : `Imbalance session saved: ${score}/100 (${stars}★).`,
      puzzleBoardAria: 'Phase 2 tactical puzzle chessboard',
      puzzleArenaAria: 'Phase 2 Steps Method puzzle runner',
      puzzleProgressBadge: (current, total) => `Puzzle ${current}/${total}`,
      puzzleItemTimerLabel: (formatted) => `Item ${formatted}`,
      puzzleModuleTimerLabel: (formatted) => `Clock ${formatted}`,
      puzzleDiagnosticBlindBanner:
        'Unlabeled Mix Diagnostic: theme tags hidden, hints disabled, 1 try per puzzle.',
      puzzleHintRemainingBtn: (remaining, max) => `Hint (${remaining}/${max})`,
      puzzleHintUsedBadge: 'Hint used (1/1)',
      puzzleSkipBtn: 'Reveal & Skip',
      puzzleNextBtn: 'Next Puzzle →',
      puzzleFinishBtn: 'Finish & Score →',
      puzzleRestartBtn: 'Restart Set',
      puzzleFlagVaultBtn: 'Flag Vault',
      puzzleFlaggedVaultBtn: 'Vault Flagged ★',
      puzzleVaultPriorityBadge: 'Mistake Vault Priority',
      puzzleSolvedBanner: (moveSan, matchedAlt) =>
        matchedAlt
          ? `Exact alternate winning move ${moveSan}!`
          : `Solved cleanly with ${moveSan}!`,
      puzzleStepBanner: (playerSan, replySan) =>
        `Good move ${playerSan}! Opponent replied ${replySan} — find the follow-up.`,
      puzzleWrongRetryBanner: (moveSan) =>
        `${moveSan} is not the best tactic — inspect captures/checks and try again.`,
      puzzleDiagnosticMissedBanner: (moveSan, expectedUci) =>
        `Missed (${moveSan}). Best line started with ${expectedUci} — saved to Mistake Vault.`,
      puzzleTimedOutBanner: (expectedUci) =>
        `Time expired! Expected ${expectedUci} — flagged for Mistake Vault.`,
      puzzleResultTitlePassed: 'Module Passed — Gate Cleared!',
      puzzleResultTitleReset: 'Gate Reset — Review & Retry',
      puzzleAccuracyLine: (accuracyPct, solved, total, firstTryPct) =>
        `Accuracy ${accuracyPct}% (${solved}/${total}) · First-try ${firstTryPct}%`,
      puzzleGatePassedBadge: 'GATE PASSED',
      puzzleGateResetBadge: 'GATE RESET',
      puzzleGateDiagnosticRequirement: (minAcc, timeMin) =>
        `Diagnostic Gate: >= ${minAcc}% accuracy within ${timeMin}m · 0 hints`,
      puzzleGateLocalReasons: {
        passed: 'Exit gate mastered — next roadmap module unlocked.',
        hints_exceeded: (used, max) =>
          `Gate reset: used ${used} hint(s), max allowed is ${max}.`,
        time_exceeded: (elapsedSec, limitSec) =>
          `Gate reset: time ${elapsedSec}s exceeded ${limitSec}s limit.`,
        accuracy_below_min: (actual, required) =>
          `Gate reset: diagnostic accuracy ${actual}% below ${required}% threshold.`,
        score_below_min: (actual, required) =>
          `Gate reset: score ${actual}/100 below ${required}/100 minimum.`,
      },
      puzzleRemedialHeading: 'Recommended Remedial Modules',
      puzzleVaultQueueSummary: (count) =>
        count > 0
          ? `${count} puzzle(s) queued in your Mistake Vault for spaced re-drill.`
          : 'Clean sweep — 0 puzzles added to Mistake Vault!',
      puzzleOpenVaultBtn: 'Open Mistake Vault →',
      puzzleItemTimeSec: (ms) => `${(ms / 1000).toFixed(1)}s`,
      puzzleStatusSolved: 'Solved',
      puzzleStatusMissed: 'Missed',
      puzzleStatusTimedOut: 'Timed out',
      puzzleSlowBadge: 'Slow',
      mistakeVaultBtn: 'Mistake Vault',
      mistakeVaultTitle: 'Mistake Vault Re-Drill Queue',
      mistakeVaultAria: 'Mistake Vault tactical re-drill view',
      mistakeVaultBoardAria: 'Mistake Vault puzzle board',
      mistakeVaultLoading: 'Loading Mistake Vault queue…',
      mistakeVaultLoadError: 'Could not load your Mistake Vault queue.',
      mistakeVaultEmptyTitle: 'Mistake Vault is Clear!',
      mistakeVaultEmptyDesc:
        'Every missed, slow, or bookmarked puzzle from Phase 2 appears here until you solve it cleanly twice in a row.',
      mistakeVaultQueueCount: (count) => `${count} due`,
      mistakeVaultStreakBadge: (streak, target) => `Graduation ${streak}/${target}`,
      mistakeVaultFilteredByModule: (moduleId) => `Filtered: ${moduleId.toUpperCase()}`,
      mistakeVaultClearFilterBtn: 'Show All',
      mistakeVaultOpenModuleBtn: 'Open Module →',
      mistakeVaultGraduatedBadge: 'Graduated ✓',
      mistakeVaultNextReviewNote: 'Solve cleanly 2× in a row within par time to graduate.',
      mistakeVaultSandboxNote: 'This Mistake Vault entry is a Phase 1 sandbox mini-game.',
      mistakeVaultOpenSandboxBtn: 'Launch Sandbox Drill →',
      mistakeVaultRefreshBtn: 'Refresh',
    },
    gamification: {
      streakPillAria: (streak, shields) =>
        `Daily streak ${streak} days, ${shields} streak shields available`,
      streakPopoverTitle: 'Streak & Rhythm',
      closeStreakPopoverAria: 'Close streak summary',
      currentStreakLabel: 'Streak',
      longestStreakLabel: 'Best',
      shieldsLabel: 'Shields (14d)',
      shieldsValue: (available, max) => `${available}/${max}`,
      todayQualifiedBadge: 'Qualified today',
      todayPendingBadge: 'Daily goal open',
      todayRuleHint: '1+ module or 10+ puzzles at 70%+ (03:59 cutoff)',
      todayMinutesLabel: (minutes, goal) => `${minutes}m / ${goal}m goal today`,
      reboundWeekBanner: (done, target, peak) =>
        `Rebound Week: ${done}/${target} qualified days to restore your ${peak}-day peak streak.`,
      weeklyCadenceTitle: '50/30/20 Weekly Balance',
      cadenceBalancedBadge: 'Balanced',
      cadencePhase1GraceBadge: 'Phase 1 Grace',
      cadenceBuildingBadge: 'Building',
      cadenceSegments: {
        curriculum: 'Study',
        rapid: 'Rapid',
        review: 'Review',
      },
      cadenceWeeksLabel: (weeks) => `${weeks}w rhythm streak`,
      openBadgesBtn: (unlocked, total) => `Badges (${unlocked}/${total}) →`,
      openSettingsBtn: 'Schedule',
      navBadges: 'Trophy Cabinet',
      navSettings: 'Settings',
      fatigueWarningTitle: '60-Min Focus Check',
      fatigueWarningBody: (minutes, cap) =>
        `${minutes}m logged today. Take a short breather — daily credit pauses at ${cap}m to prevent burnout.`,
      fatigueCapTitle: 'Daily Fatigue Cap Reached',
      fatigueCapBody: (minutes, cap) =>
        `${minutes}m / ${cap}m logged today. New streak & badge credit pauses until 04:00 local time — great work!`,
      fatigueAdjustBtn: 'Schedule',
      fatigueDismissAria: 'Dismiss fatigue notice',
      settingsModalTitle: 'Settings',
      settingsModalAria: 'App and training settings',
      settingsTabsAria: 'Settings categories',
      settingsTabBoard: 'Board & Play',
      settingsTabSchedule: 'Schedule',
      settingsVisualAidsTitle: 'Visual Aids & Sound',
      settingsVisualAidsZeroHintNote:
        'Visual hints are disabled automatically during exams and diagnostic tests; sound always stays active.',
      settingsPersonaTitle: 'AI Coach Style',
      settingsPersonaHint: 'Applies to live sparring and rapid coaching.',
      closeSettingsAria: 'Close settings modal',
      settingsTimezoneLabel: 'Local Timezone (03:59 day cutoff)',
      settingsTimezoneHint: 'Late-night sessions before 04:00 count toward the prior training day.',
      settingsDetectTzBtn: 'Use browser',
      settingsRestDaysLabel: 'Weekly Rest Days (choose 1–2)',
      settingsRestDaysHint: 'Rest days freeze your streak automatically without spending a shield.',
      settingsRestDaysMinError: 'Keep at least 1 weekly rest day selected for sustainable recovery.',
      settingsRestDaysMaxError: 'You can schedule at most 2 weekly rest days.',
      settingsDailyGoalLabel: 'Daily Goal (min)',
      settingsFatigueCapLabel: 'Daily Fatigue Cap (min)',
      settingsFatigueCapHint: 'Soft break prompt at 60 min; credit cap defaults to 90 min.',
      settingsSaveBtn: 'Save Schedule',
      settingsSavingBtn: 'Saving…',
      settingsCancelBtn: 'Cancel',
      settingsSaveError: 'Could not save training settings — check values and retry.',
      settingsBoardStyleTitle: 'Board Style',
      settingsBoardStyleHint: 'Applies immediately across all arenas on this device.',
      settingsBoardThemesLabel: 'Board Theme (9 palettes)',
      settingsBoardFrameLabel: 'Frame Mode',
      settingsBoardFrameLabels: {
        tray: '3D Tray',
        slab: 'Slab',
      },
      settingsBoardThemeLabels: buildBoardThemeLabels('en'),
      weekdayShortNames: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      weekdayFullNames: [
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
        'Sunday',
      ],
      badgeCabinetAria: 'Trophy Cabinet',
      badgeCabinetTitle: 'Trophy Cabinet',
      badgeCabinetSubtitle: (unlocked, total) => `${unlocked} / ${total} badges unlocked`,
      badgeCabinetLoading: 'Loading streak telemetry and 32 badges…',
      badgeCabinetLoadError: 'Could not load gamification summary.',
      badgeCabinetRetryBtn: 'Retry',
      badgeCabinetSummaryAria: 'Streak and weekly cadence summary',
      badgeCabinetFiltersAria: 'Filter badges by family and rank',
      badgeFamilyFilterAria: 'Filter by badge family',
      badgeRankFilterAria: 'Filter by badge rank',
      badgeFamilyLabels: {
        ALL: 'All Families',
        PHASE_GATE: 'Phase Gates',
        COGNITIVE_SKILL: 'Cognitive 5D',
        CONTINUITY_PROCESS: 'Process & Mastery',
        STREAK_CADENCE: 'Streak & Cadence',
      },
      badgeFamilyShortLabels: {
        PHASE_GATE: 'Phase Gate',
        COGNITIVE_SKILL: 'Cognitive',
        CONTINUITY_PROCESS: 'Process',
        STREAK_CADENCE: 'Streak',
      },
      badgeRankLabels: {
        ALL: 'All Ranks',
        BRONZE: 'Bronze',
        SILVER: 'Silver',
        GOLD: 'Gold',
        MASTER: 'Master',
      },
      badgeRankShortLabels: {
        BRONZE: 'Bronze',
        SILVER: 'Silver',
        GOLD: 'Gold',
        MASTER: 'Master',
      },
      badgeUnlockedLabel: 'Unlocked',
      badgeLockedLabel: 'Locked',
      badgeProgressLabel: (current, target) => `${current} / ${target}`,
      badgeComingInV030: 'Coming in v0.3.0',
      badgeComingInRelease: (release) => `Coming in ${release}`,
      badgeEmptyTitle: 'No badges match the active family & rank filters.',
      badgeResetFiltersBtn: 'Reset Filters',
      badgeMatchesCount: (shown, total) => `Showing ${shown} of ${total} badges`,
      summaryActiveDaysLabel: 'Active Days',
      summaryRestDaysLabel: 'Rest Days',
    },
    woodpecker: {
      stripAria: 'Phase 5 Woodpecker 7-cycle compression progress',
      stripTitle: '7-Cycle Compression Progress',
      dashboardSubtitle: '700-puzzle core deck · Cycles 1–7 compression (28d → 6h)',
      dashboardLoading: 'Loading Woodpecker cycles & bottleneck telemetry…',
      dashboardLoadError: 'Could not load Woodpecker cycles from the server.',
      dashboardRetryBtn: 'Retry',
      dashboardRefreshBtn: 'Refresh',
      cyclesRailAria: 'Woodpecker Cycles 1 to 7',
      cycleLabel: (cycleNum) => `Cycle ${cycleNum}`,
      cycleShortLabel: (cycleNum) => `C${cycleNum}`,
      cycleProgressChip: (cycleNum, done, total) => `C${cycleNum} · ${done}/${total}`,
      cycleWindowTag: (duration, factor) => `${duration} · ${factor}×`,
      cycleStatusLabels: {
        not_started: 'Not Started',
        in_progress: 'In Progress',
        completed: 'Completed',
        expired: 'Expired',
      },
      metricsSectionAria: 'Woodpecker cycle speed compression metrics',
      kpiCycle1Baseline: 'Cycle 1 Baseline',
      kpiBestCompression: 'Best Speed Gain',
      kpiSingleDayGate: 'Single-Day >=85%',
      kpiWindowCountdown: 'Window Clock',
      kpiPending: 'Pending',
      kpiVerifiedBadge: 'Verified ✓',
      kpiPendingBadge: 'Cycle 6/7 Gate',
      kpiCheckpointsLabel: (saved) => `${saved} batch checkpoint(s)`,
      compressionChartTitle: 'Cycles 1–7 Speed Compression & Accuracy',
      compressionChartAria: 'Cycles 1 through 7 speed compression chart',
      compressionRatioValue: (ratio) => `${ratio.toFixed(2)}×`,
      targetAccuracyLine: (pct) => `Target >= ${pct}%`,
      strk06ExemptBadge: 'Sprint Exempt',
      strk06ExemptNote:
        'Cycle 6 & 7 single-day runs emit sessionType="woodpecker_sprint" — exempt from the 90-min daily fatigue credit cap.',
      startCycleBtn: (cycleNum) => `Start Cycle ${cycleNum} →`,
      resumeCycleBtn: (cycleNum, done, total) => `Resume Cycle ${cycleNum} (${done}/${total}) →`,
      restartCycleBtn: (cycleNum) => `Restart Cycle ${cycleNum} →`,
      cycle1BatchPrompt: 'Cycle 1 core deck batches (700 puzzles):',
      bottleneckSectionAria: 'Dynamic Woodpecker Bottleneck Queue',
      bottleneckTitle: 'Dynamic Bottleneck Queue',
      bottleneckSubtitle: 'Auto-built from missed puzzles, slowest 15%, and >15s outliers.',
      bottleneckEmptyDesc:
        'Complete your first 25-puzzle batch in Cycle 1 to populate your personalized Bottleneck Queue automatically.',
      bottleneckSlowMissedLabel: (count) => `WP-5.2.2 Slowest 15% + Missed: ${count}`,
      bottleneckOutliersLabel: (count) => `WP-5.3.3 >15s Outliers: ${count}`,
      bottleneckSourceCycle: (cycleNum) => `Telemetry source: Cycle ${cycleNum}`,
      launchBottleneck522Btn: 'Launch WP-5.2.2 Re-Drill →',
      launchOutliers533Btn: 'Launch WP-5.3.3 >15s Blitz →',
      cardBottleneck522Chip: (count) => `Queue: ${count}`,
      cardBottleneck533Chip: (count) => `>15s: ${count}`,
      cardRapidAuditChip: (done, target) => `${done}/${target}`,
      cardSingleDayVerifiedChip: '✓ C6/7 >=85%',
      cardSingleDayLockedChip: 'C6/7 >=85%',
      openPracticeBtn: 'Open Practice →',
      previewPracticeBtn: 'Preview Practice →',
      arenaAria: 'Phase 5 Woodpecker compression sprint arena',
      boardAria: 'Phase 5 Woodpecker tactical chessboard',
      cycleBadge: (cycleNum, duration) => `Cycle ${cycleNum} · ${duration}`,
      bottleneck522Badge: 'Bottleneck Queue (Slowest 15% + Missed)',
      bottleneck533Badge: 'Sticky Blitz (>15s Outliers)',
      bottleneckLiveSourceNote: (missed, slow, outliers) =>
        `Live telemetry queue: ${missed} missed · ${slow} slowest-15% · ${outliers} >15s outliers.`,
      bottleneckFallbackSourceNote:
        'Using calibrated catalog fallback order — complete Cycle 1 batches to personalize this queue.',
      priorSolveTimeBadge: (secText) => `Prior: ${secText}`,
      progressBadge: (current, total) => `Puzzle ${current}/${total}`,
      deckResumedBadge: (resumedCount, deckSize) => `Resumed ${resumedCount}/${deckSize}`,
      batchBufferLabel: (pending, batchSize, saved) =>
        `Batch ${pending}/${batchSize} · ${saved} saved`,
      checkpointNowBtn: 'Checkpoint Batch',
      checkpointSavingBtn: 'Saving…',
      antiGuessBanner: (secText, penaltyPts, streak) =>
        `Anti-Guessing Penalty (-${penaltyPts} pts): wrong move in ${secText} (< 1.5s). Calculate the full forcing line! (Streak ${streak})`,
      antiGuessStreakBanner: (streak, totalPenaltyPts) =>
        `Blind-Guessing Streak (${streak}× <1.5s)! Slow down and visualize every reply (-${totalPenaltyPts} pts total).`,
      antiGuessCountBadge: (count) => `Blind Guesses ${count}`,
      avgSolveLabel: (secText) => `Avg ${secText}`,
      speedRatioBadge: (ratio) => `${ratio.toFixed(2)}× vs C1`,
      zeroHintsLockedBadge: '0 Hints · Woodpecker',
      skipRevealBtn: 'Reveal & Skip',
      nextItemBtn: 'Next Puzzle →',
      finishRunBtn: 'Finish & Save →',
      restartRunBtn: 'Restart Run',
      solvedBanner: (moveSan, secText) => `Clean first-try solve (${moveSan}) in ${secText}!`,
      stepBanner: (playerSan, replySan) =>
        `${playerSan} is accurate! Opponent replies ${replySan} — finish the combination.`,
      missedBanner: (moveSan, expectedUci) =>
        `Missed (${moveSan}). Best move was ${expectedUci} — queued for Bottleneck Re-Drill.`,
      resultPassedTitle: 'Woodpecker Sprint Cleared!',
      resultRetryTitle: 'Woodpecker Run Logged — Keep Compressing',
      resultSummaryLine: (solved, total, accuracyPct, avgSec) =>
        `Solved ${solved}/${total} (${accuracyPct}%) · Avg ${avgSec}/puzzle`,
      resultSprintExemptConfirmed:
        'Sprint Fatigue-Cap Exemption applied (single-day sprint credited).',
      resultPenaltyNote: (count, pts) =>
        `Anti-guessing deductions: ${count}× <1.5s miss (-${pts} pts).`,
      transfer546Title: 'WP-5.4.6 · Unseen Transfer Boss',
      transfer546GateVerifiedBadge: 'Cycle 6/7 >=85% Verified ✓',
      transfer546GateLockedBadge: 'Requires Cycle 6/7 >=85%',
      transfer546BossBannerVerified:
        'Unseen Transfer Boss · Cycle 6/7 >=85% verified · Solve 26/30 (>=85%) within 10:00 (0 hints) to unlock Phase 6 Mastery.',
      transfer546BossBannerLocked:
        'Cycle 6/7 >=85% Gate Locked: complete Cycle 6 (24h) or Cycle 7 (6h) at >=85% first to unlock official Phase 6 graduation.',
      transfer546VerifyCycleBtn: 'Verify Cycle 6/7 →',
      transfer546BossClockLabel: (formatted) => `Boss ${formatted}`,
      transfer542Banner: (bankedText) =>
        `Clock Economy · 3:00 per middlegame segment · Banked ${bankedText} · >=80% (8/10)`,
      transfer544Banner:
        'Lv 7 (~1650) Conversion Sprint · Convert 5/6 (>=83.3%) cleanly under 5:00 clock · 0 hints',
      transfer545BannerTitle: '8-Game Rapid Speed-vs-Calculation Audit',
      transfer545ProgressLine: (rapidCount, reviewCount, target) =>
        `Rapid: ${rapidCount}/${target} · Self-Reviews: ${reviewCount}/${target}`,
      transfer545LaunchRapidBtn: 'Start 10+5 Rapid Audit',
      transferPhase6UnlockedBanner: 'Phase 6 (Yusupov Mastery School) Unlocked!',
      transferOpenPhase6Btn: 'Open Phase 6 Roadmap →',
      transferBossLessonGateNote:
        'Official Phase 6 & ACH-PH-07 graduation requires BOTH Cycle 6/7 >=85% AND 26/30 (>=85%) in 10:00 with 0 hints.',
    },
    exam: {
      arenaAria: 'Phase 6 Yusupov Mastery Exam Arena',
      boardAria: 'Mastery exam chessboard',
      navigatorAria: 'Exam question navigator',
      breakdownAria: 'Post-exam 24-point partial-credit breakdown',
      cooldownBannerAria: 'Active exam cooldown lockout notice',
      zeroHintsBadge: '0 Hints · Exam',
      clockLabel: (formatted) => `Exam ${formatted}`,
      resumedSessionBadge: 'Resumed checkpoint',
      bookTierBadge: (bookNumber, tierLabel) => `Book ${bookNumber} · ${tierLabel}`,
      synthesisExamBadge: '24-Item Synthesis (1 pt/item)',
      grandGradBadge: 'Grand Graduation · >=18/24 + 10 Rapid',
      colorTierLabels: {
        Orange: 'Orange',
        Blue: 'Blue',
        Green: 'Green',
      },
      colorTierTitles: {
        Orange: 'Orange Tier · Build Up Your Chess (Books 1–3)',
        Blue: 'Blue Tier · Boost Your Chess (Books 4–6)',
        Green: 'Green Tier · Chess Evolution (Books 7–9)',
      },
      colorTierBooksLabel: (startBook, endBook) => `Books ${startBook}–${endBook}`,
      colorTierFilterAll: 'All Tiers (54)',
      colorTierFilterAria: 'Filter Phase 6 by Yusupov Color Tier',
      bookGroupHeader: (bookNumber) => `Book ${bookNumber}`,
      grandGradRoadmapTitle: 'ACH-PH-08 · Yusupov Mastery School Graduation',
      grandGradRoadmapModules: (mastered, total) => `Modules ${mastered}/${total}`,
      grandGradRoadmapExam: (passed) =>
        passed ? 'YU-6.3.18 (>=18/24) ✓' : 'YU-6.3.18 (>=18/24) pending',
      grandGradRoadmapRapid: (done, required) => `Annotated Rapid ${done}/${required}`,
      grandGradUnlockedBadge: 'ACH-PH-08 Unlocked ✓',
      grandGradPendingBadge: 'In Progress',
      progressBadge: (answered, total) => `${answered}/${total} answered`,
      questionSlotTitle: (slot, total, maxPts) =>
        `Question ${slot}/${total} · Max ${maxPts} pt${maxPts === 1 ? '' : 's'}`,
      questionNavBtnAria: (slot, statusText) => `Question ${slot} — ${statusText}`,
      navStatusAnswered: 'Answered',
      navStatusInProgress: 'In progress',
      navStatusUnanswered: 'Unanswered',
      navStatusPoints: (earned, max) => `${earned}/${max} pts`,
      answerRecordedBanner: (uciLine) =>
        `Answer recorded (${uciLine}). Use navigator or Clear to revise before grading.`,
      continueLineBanner: (playerSan, replySan) =>
        `Played ${playerSan} · Opponent replied ${replySan} — enter the follow-up move.`,
      unansweredPromptHint:
        'Calculate your complete line and play the move on the board (0 hints; no spoilers until grading).',
      clearAnswerBtn: 'Clear Answer',
      prevQuestionBtn: '← Prev',
      nextQuestionBtn: 'Next →',
      saveCheckpointBtn: 'Save Checkpoint',
      savingCheckpointBtn: 'Saving…',
      resetSessionBtn: 'Reset Draft',
      submitExamBtn: (answered, total) => `Submit Exam (${answered}/${total})`,
      submittingExamBtn: 'Grading 24-Pt Exam…',
      cooldownBannerTitle: (days) => `Exam Cooldown Active (${days}-Day Lockout)`,
      cooldownCountdownLine: (countdown, unlockDate) =>
        `Unlocks in ${countdown} (until ${unlockDate}).`,
      cooldownExplanation: (passPts, partialMin) =>
        `Partial exam scores (${partialMin}–${passPts - 1}/24) enforce a mandatory study cooldown before retaking. Review remedial lessons below to come back sharp.`,
      cooldownRemedialHeading: 'Recommended Remedial Study',
      cooldownReviewLessonBtn: 'Review This Lesson Card →',
      cooldownRoadmapChip: (countdown) => `Cooldown ${countdown}`,
      resultPassedTitle: 'Mastery Exam Passed!',
      resultPassedPendingRapidTitle: 'Exam Score Passed — Complete 10 Annotated Rapid Games',
      resultCooldownTitle: (days) => `Partial Credit — ${days}-Day Cooldown Applied`,
      resultResetTitle: 'Below Partial Threshold — Mandatory Block Reset',
      pointsHeadline: (earned, max, score100) => `${earned} / ${max} pts (${score100}/100)`,
      creditSplitLine: (fullCount, partialCount, zeroCount) =>
        `Full: ${fullCount} · Partial: ${partialCount} · Zero: ${zeroCount}`,
      resetNoticeTitle: 'Mandatory 4-Chapter / Block Reset Triggered',
      resetNoticeBody: (count, partialMin) =>
        `Score fell below ${partialMin}/24. ${count} module(s) in this study block have been reset so you can rebuild full tactical accuracy.`,
      resetStartFromBtn: (code) => `Restart from ${code} →`,
      grandGradPendingRapidNote: (done, required) =>
        `Your graduation exam met >=18/24, with no cooldown penalty! Complete ${required - done} more annotated Rapid game(s) (${done}/${required}) to graduate.`,
      grandGradAchievedBanner: 'Mastery School Graduate Unlocked!',
      breakdownHeading: '24-Point Partial-Credit Breakdown',
      breakdownRowPoints: (earned, max) => `${earned}/${max} pt${max === 1 ? '' : 's'}`,
      breakdownSubmittedLabel: 'Your line',
      breakdownSolutionLabel: 'Model line',
      breakdownUnansweredLabel: 'Unanswered',
      breakdownInspectBtn: 'Inspect',
      breakdownRemedialBtn: (code) => `Study ${code}`,
      lockedPreviewNote:
        'Exam scored locally in preview — clear prior modules to record official Phase 6 mastery.',
      retrySubmitBtn: 'Retry Grading',
      retakeExamBtn: 'Retake Exam',
      nextModuleBtn: 'Next Module →',
      backToRoadmapBtn: '← Phase 6 Roadmap',
      lessonCooldownTitle: (countdown) => `Exam in Cooldown (${countdown} remaining)`,
      lessonCooldownDesc:
        'Review this concept card and remedial chapters while the cooldown window elapses.',
      lessonGrandGradTitle: 'YU-6.3.18 · Grand Graduation Dual Gate',
      lessonGrandGradDesc: (done, required) =>
        `Requires >=18/24 on the 180-minute 24-puzzle exam AND ${done}/${required} annotated Rapid games (STRK-08) for ACH-PH-08.`,
    },
    toasts: {
      signedIn: 'Signed in as local tester (offline dev mode).',
      signedInGoogle: (email) => `Signed in with Google as ${email}.`,
      signedOut: 'Signed out to Sign-In Gate.',
      aidToggled: (label, enabled) => `${label}: ${enabled ? 'ON' : 'OFF'}`,
      langSwitched: 'Interface switched to English (EN).',
      personaSwitched: (name) => `Coach persona switched to ${name}.`,
      levelChanged: (level) => `Sparring difficulty set to Lv${level}.`,
      pulseSubmitted: '5-second session pulse saved!',
      pulseError: 'Could not save session pulse — please retry.',
      gameSaved: '5D Scorecard saved to your profile!',
      gameSaveError: 'Could not save game summary — try again.',
      reactionSaved: (label) => `Feedback saved: ${label}`,
      reactionError: 'Could not save feedback — check connection and retry.',
      coachExplained: 'Coach added an explanation to the feed.',
      coachError: 'Coach explanation unavailable right now.',
      coachArrowsShown: 'Coach arrows highlighted on the board.',
      coachArrowsNone: 'No tactical arrows available for this comment.',
      deliveryModeChanged: (mode) =>
        mode === 'debrief'
          ? 'Coach set to Debrief mode (silent until post-game).'
          : 'Coach set to Live commentary mode.',
      engineHint: (moveSan, moveUci) =>
        moveSan ? `Hint: ${moveSan} (${moveUci})` : `Hint: ${moveUci}`,
      engineNoMoves: 'No legal moves available in this position.',
      engineError: 'Engine hint failed — please try again.',
      blunderDetected: (moveSan) =>
        `Blunder alert on ${moveSan} — tap Rewind to try again.`,
      rewindSuccess: (moveSan) =>
        moveSan ? `Rewound ${moveSan} to prior position.` : 'Rewound to prior position.',
      rewindUnavailable: 'Nothing to rewind yet.',
      newGameStarted: 'Started a fresh Street Sparring game.',
      aiError: 'Coach engine hit an error — tap Rewind or try again.',
      lessonMicroCheckSolved: (moveSan) => `Micro-check solved with ${moveSan}!`,
      lessonMicroCheckRetry: (moveSan) => `${moveSan} missed the target — check the hint arrow and retry.`,
      lessonBoardReset: 'Lesson board reset to starting position.',
      sandboxSessionSaved: (score, stars) =>
        `Drill recorded: ${score}/100 (${stars}★)!`,
      sandboxSessionLockedPreview:
        'Preview drill finished — clear prior modules to unlock official recording.',
      sandboxSessionError: 'Could not submit drill session — retry to save progress.',
      sandboxRestarted: 'Mini-game reset to starting position.',
      sandboxHangDetected: (moveSan) =>
        `Undefended piece after ${moveSan} — tap Rewind or guard it!`,
      sandboxGemCollected: (collected, total) =>
        `Gem collected (${collected}/${total})!`,
      sandboxTimeExpired: 'Drill timer expired — restart to try again.',
      puzzleSolved: (moveSan) => `Puzzle solved with ${moveSan}!`,
      puzzleCorrectStep: (playerSan, replySan) =>
        `${playerSan} is right! Opponent plays ${replySan}.`,
      puzzleWrongRetry: (moveSan) => `${moveSan} missed the tactic — try another move.`,
      puzzleDiagnosticMissed: (moveSan) =>
        `${moveSan} missed — recorded to Mistake Vault.`,
      puzzleHintRevealed: 'Hint revealed (1/1 used on this puzzle).',
      puzzleItemTimedOut: 'Puzzle timer expired — flagged for Mistake Vault.',
      puzzleModuleTimedOut: 'Diagnostic clock expired — scoring completed puzzles.',
      puzzleVaultFlagged: (flagged) =>
        flagged
          ? 'Puzzle flagged for Mistake Vault re-drill.'
          : 'Removed manual Mistake Vault flag.',
      puzzleSessionSaved: (score, stars, passed) =>
        passed
          ? `Module cleared: ${score}/100 (${stars}★)!`
          : `Session recorded: ${score}/100 (${stars}★) — gate reset.`,
      puzzleSessionLockedPreview:
        'Preview set scored locally — unlock prior roadmap modules to record official mastery.',
      puzzleSessionError: 'Could not submit puzzle session — retry to save progress.',
      puzzleRestarted: 'Puzzle set restarted from item 1.',
      endgameStreakReset: (brokenAt, required) =>
        `Streak reset to 0/${required} after missing round ${brokenAt + 1}.`,
      endgamePhase4Unlocked: (score, stars) =>
        `Phase 3 Boss mastered (${score}/100, ${stars}★) — Phase 4 (Imbalances) unlocked!`,
      imbalanceCommittedSolved: (points) => `Plan committed cleanly: ${points}/100!`,
      imbalanceCommittedMissed: (points, tacticalBlunder) =>
        tacticalBlunder
          ? `Plan missed with tactical refutation (${points}/100) — review red arrow.`
          : `Diagnosis needs work (${points}/100) — review ground truth below.`,
      imbalanceItemTimedOut: '60s diagnostic timer expired — recorded 0/100.',
      imbalanceHintRevealed: 'Strategic hint & key squares revealed (-10 pts).',
      imbalanceBoardMoveMatched: (moveSan, optionLetter) =>
        `Board move ${moveSan} matched Plan ${optionLetter}.`,
      imbalanceBoardMoveSelected: (moveSan) =>
        `Board move ${moveSan} staged for tactical safety check.`,
      imbalanceBossCleared: (score, stars) =>
        `IM-4.4.6 Phase 4 Boss mastered (${score}/100, ${stars}★)!`,
      vaultGraduated: 'Graduated from Mistake Vault (2/2 clean solves)!',
      vaultProgressSaved: (streak, target) =>
        `Clean solve recorded! Graduation streak ${streak}/${target}.`,
      vaultRetryNeeded: 'Missed again — streak reset to 0/2 in Mistake Vault.',
      vaultSaveError: 'Could not update Mistake Vault state — please retry.',
      copiedFen: 'FEN copied to clipboard.',
      copiedPgn: 'PGN transcript copied to clipboard.',
      copyFailed: 'Clipboard unavailable in this browser context.',
      adminRefreshed: 'Admin feedback refreshed.',
      settingsSaved: 'Training schedule & recovery settings saved!',
      settingsSaveError: 'Could not save training settings — please retry.',
      badgeUnlockedSingle: (title) => `Badge unlocked: ${title}!`,
      badgeUnlockedMultiple: (firstTitle, extraCount) =>
        `Unlocked ${firstTitle} (+${extraCount} more badges)!`,
      rapidStarted: (tc, level) => `Rapid Training ${tc} started vs Lv${level}.`,
      rapidLevelChanged: (level, eloLabel) =>
        `Rapid opponent set to Lv${level} (${eloLabel}).`,
      rapidTimeControlChanged: (tc) => `Rapid time control switched to ${tc}.`,
      rapidClockPaused: (paused) =>
        paused ? 'Rapid clock paused.' : 'Rapid clock resumed.',
      rapidFlagWhite: 'Time expired — your Rapid clock flagged (00:00).',
      rapidFlagBlack: 'Opponent flagged on time — you win!',
      rapidResigned: (moveNum) =>
        `Resigned on move ${moveNum}. Save scorecard to record Rapid telemetry.`,
      rapidResignedEarly: (moveNum) =>
        `Resigned early on move ${moveNum} (< 15) — does not qualify for STRK-07.`,
      rapidSavedQualified: (tc, moves) =>
        `Rapid ${tc} saved (${moves} moves · STRK-07 qualified)!`,
      rapidSavedUnqualified: (tc, moves) =>
        `Rapid ${tc} saved (${moves} moves · <30 moves or early resign for STRK-07).`,
      rapidRewindDisabled: 'Rewind is disabled in live Rapid Training mode.',
      selfReviewSavedQualified:
        'Unassisted self-review saved (STRK-08 qualified)! Engine Debrief unlocked.',
      selfReviewSavedDraft:
        'Self-review saved! Add >=200 words or >=3 variation lines before engine for STRK-08.',
      selfReviewSavedAfterEngine:
        'Journal notes saved (post-engine reveal — does not count for STRK-08).',
      selfReviewSaveError: 'Could not save self-review — please retry.',
      engineDebriefUnlockedEarly:
        'Engine Debrief unlocked early — notes saved now will not count for STRK-08.',
      move12Enabled: (triggerMove) =>
        `IM-4.4.5 Move-12 Check-In active — Rapid clock will auto-pause at move ${triggerMove}.`,
      move12Disabled: 'IM-4.4.5 Move-12 Check-In disabled for this Rapid game.',
      move12TriggerMoveChanged: (triggerMove) =>
        `Move-12 Check-In trigger set to move ${triggerMove}.`,
      move12CheckinOpened: (moveNum) =>
        `Move ${moveNum} reached — Rapid clock paused for your 60s imbalance check-in.`,
      move12CheckinLogged: (count) =>
        `Move-12 check-in logged (${count} imbalance${count === 1 ? '' : 's'}) — linked to post-game Self-Review.`,
      move12CheckinDismissed: 'Move-12 check-in dismissed — Rapid clock resumed.',
      move12CheckinTimedOut: '60s Move-12 check-in window finished — Rapid clock resumed.',
      phase5Unlocked: 'ACH-PH-04 Dual Gate Complete — Phase 5 Woodpecker Method Unlocked!',
      woodpeckerBatchSaved: (accepted, cycleNum, completed, total) =>
        `Cycle ${cycleNum} checkpoint saved (+${accepted} · ${completed}/${total}).`,
      woodpeckerBatchError: 'Could not save Woodpecker batch checkpoint — retry to sync.',
      woodpeckerCycleCompleted: (cycleNum, accuracyPct) =>
        `Woodpecker Cycle ${cycleNum} completed at ${accuracyPct}% accuracy!`,
      woodpeckerBlindGuessWarning: (secText, penaltyPts) =>
        `Anti-guessing guard: ${secText} wrong move (<1.5s, -${penaltyPts} pts).`,
      woodpeckerBlindGuessStreakAlert: (streak) =>
        `Slow down! ${streak} rapid blind guesses (<1.5s) in a row — calculate fully.`,
      woodpeckerSessionSaved: (score, stars, sprintExempt) =>
        sprintExempt
          ? `Cycle 6/7 sprint saved (${score}/100, ${stars}★ · STRK-06 exempt)!`
          : `Woodpecker run saved: ${score}/100 (${stars}★)!`,
      woodpeckerSessionLockedPreview:
        'Woodpecker batch checkpointed — unlock prior Phase 5 modules for official mastery credit.',
      woodpeckerSessionError: 'Could not submit Woodpecker session — retry to save progress.',
      woodpeckerBossClockExpired:
        '10-minute Transfer Boss clock expired — scoring completed puzzles.',
      woodpeckerSegmentTimedOut:
        'Segment clock expired — move to the next transfer position.',
      woodpeckerPhase6Unlocked: (score, stars) =>
        `WP-5.4.6 Boss mastered (${score}/100, ${stars}★) — Phase 6 (Yusupov) unlocked!`,
      examCheckpointSaved: (answered, total) =>
        `Exam checkpoint saved (${answered}/${total} answered).`,
      examCheckpointError: 'Could not sync exam checkpoint — local progress kept.',
      examSessionReset: 'Saved exam draft cleared — starting fresh.',
      examClockExpired: 'Exam timer reached 00:00:00 — submitting answers for 24-pt grading.',
      examPassed: (points, maxPoints, stars) =>
        `Mastery Exam passed: ${points}/${maxPoints} pts (${stars}★)!`,
      examCooldownApplied: (points, maxPoints, days) =>
        `Partial exam score (${points}/${maxPoints} pts) — ${days}-day cooldown applied.`,
      examBlockResetApplied: (points, maxPoints, resetCount) =>
        `Exam score ${points}/${maxPoints} pts — mandatory reset applied to ${resetCount} module(s).`,
      examGrandGradPendingRapid: (points, maxPoints) =>
        `YU-6.3.18 exam passed (${points}/${maxPoints} pts)! Finish 10 annotated Rapid games for ACH-PH-08.`,
      examCooldownBlocked: (countdown) =>
        `Exam is locked in cooldown (${countdown} remaining).`,
      examLockedPreview:
        'Exam scored locally in preview — unlock prior Phase 6 modules for official mastery.',
      examSubmitError: 'Could not grade exam — retry submission to save your score.',
      routeNotices: {
        missingGame: 'Scorecard game was not found — returned to Play Arena.',
        missingModule: 'Curriculum module was not found — returned to Roadmap.',
        unknownRoute: 'Route not found — returned to Play Arena.',
      },
    },
    diary: {
      navDiary: 'Annotated Diary',
      viewAria: 'Annotated Rapid Game Diary',
      title: 'Annotated Game Diary',
      subtitle: (total) => `${total} annotated`,
      summaryAria: 'Annotated diary progress summary',
      filtersAria: 'Annotated diary filters',
      listAria: 'Annotated games list',
      paginationAria: 'Annotated diary pagination',
      kpiTotalLabel: 'Annotated',
      kpiQualifiedLabel: 'Qualified',
      kpiQualifiedProgress: (count, goal) => `${count}/${goal} qualified`,
      kpiMove12Label: 'Move-12 Audits',
      kpiMove12Progress: (count, goal) => `${count}/${goal} audited`,
      modeFilterAria: 'Filter annotated games by mode',
      modeLabels: {
        all: 'All Modes',
        rapid_training: 'Rapid Training',
        sparring: 'Sparring',
      },
      qualifiedOnlyBtn: 'Qualified Only',
      imbalanceFilterLabel: 'Move-12 Imbalance',
      imbalanceAllOption: 'All 7 Silman Imbalances',
      resetFiltersBtn: 'Reset Filters',
      matchesCount: (shown, total) => `Showing ${shown} of ${total} annotated games`,
      loading: 'Loading your annotated game diary...',
      loadError: 'Could not load annotated games. Check your connection and retry.',
      retryBtn: 'Retry',
      emptyTitle: 'No annotated games yet',
      emptyDesc:
        'Play a Rapid Training game (15+10 or 10+5), run your Move-12 Check-In, and save an unassisted Self-Review before revealing the engine.',
      emptyFilteredTitle: 'No annotated games match your active filters.',
      startRapidCta: 'Play Rapid 15+10 (Move-12)',
      openBadgesBtn: 'Badges',
      qualifiedBadge: 'Qualified',
      earlyRevealBadge: 'Engine Revealed Early',
      move12SectionLabel: 'Move-12 Imbalances',
      turningPointsSectionLabel: 'Turning Points',
      notesSectionLabel: 'Unassisted Notes',
      highlightMoveLabel: 'Highlight',
      wordCountLabel: (words) => `${words} words`,
      variationCountLabel: (count) => `${count} var.`,
      movesCountLabel: (moves) => `${moves} moves`,
      resultLabels: {
        win: 'Win',
        loss: 'Loss',
        draw: 'Draw',
      },
      openScorecardBtn: '5D Scorecard',
      editReviewBtn: 'Edit Review',
      expandNotesBtn: 'Read full notes',
      collapseNotesBtn: 'Show less',
      loadMoreBtn: 'Load More Games',
      loadingMoreBtn: 'Loading...',
    },
    editorial: {
      brandTitle: 'JODA CHESS',
      bottomNavAria: 'Primary navigation',
      tabHub: 'HUB',
      tabRoadmap: 'ROADMAP',
      tabPlay: 'PLAY',
      backToHubAria: 'Back to Hub',
      avatarMenuAria: (name) => `Account Menu (${name})`,
      navHub: 'Hub',
      hubAria: 'JodaChess Dashboard Hub',
      hubHeading: 'DASHBOARD',
      hubSubtitle: 'Structured chess mastery, daily.',
      hubSkillIndexLabel: 'OVERALL SKILL INDEX',
      hubStatusActive: 'ACTIVE',
      hubViewRadarCta: 'VIEW 5D RADAR →',
      hubClashReplayAria: 'Shuffle chess clash pieces',
      hubStatGames: 'GAMES',
      hubStatWins: 'WINS',
      hubStatDraws: 'DRAWS',
      hubStatLosses: 'LOSSES',
      hubEpicsHeading: 'CURRICULUM EPICS',
      hubSwipeHint: 'SWIPE →',
      hubPhasePrefix: (order) => `PHASE ${order}`,
      hubSparringTitle: 'AI SPARRING →',
      hubSparringSubtitle: 'Adaptive engine match • Tactical feedback',
      hubRadarModalTitle: '5D SKILL RADAR',
      hubRadarCloseAria: 'Close 5D Radar',
      hubRadarEmptyNote: 'Play your first game to calibrate your live 5D skill breakdown.',
      hubLoadError: 'Could not load curriculum epics right now.',
      hubRetryBtn: 'Retry',
      roadmapNextBadge: 'NEXT',
      roadmapPlayLessonCta: 'PLAY LESSON →',
      roadmapPreviewLessonCta: 'PREVIEW LESSON →',
      roadmapStatusLabels: {
        locked: 'LOCKED',
        unlocked: 'ACTIVE',
        in_progress: 'ACTIVE',
        cooldown: 'COOLDOWN',
        mastered: 'DONE',
      },
      roadmapPhaseSwitcherAria: 'Switch curriculum phase',
      roadmapPhaseSwitcherTitle: 'SELECT PHASE',
      roadmapGateInfoAria: 'Lesson requirements and stats',
      roadmapGateInfoTitle: 'MODULE REQUIREMENTS',
      roadmapGateInfoCloseAria: 'Close module requirements',
      roadmapMapAria: '3D isometric curriculum roadmap',
      roadmapTileAria: (lessonNumber, title, statusLabel, stars) =>
        `Lesson ${lessonNumber}: ${title} — ${statusLabel}, ${stars} of 3 stars`,
      roadmapWoodpeckerDrawerBtn: 'CYCLES & METRICS ▸',
      roadmapWoodpeckerDrawerClose: 'Close cycles drawer',
      roadmapWoodpeckerSprintExempt: 'Daily Cap Exempt',
      roadmapWoodpeckerSprintExemptNote:
        'Cycle 6 & 7 single-day sprints are exempt from the 90-minute daily fatigue credit cap.',
      roadmapWoodpeckerBatchLabel: (batchNum, rangeLabel) => `Batch ${batchNum} (${rangeLabel})`,
      roadmapWoodpeckerBottleneckReDrillBtn: 'Slow & Missed Re-Drill',
      roadmapWoodpeckerOutliersReDrillBtn: 'Outliers (>15s) Drill',
      roadmapGraduationDrawerBtn: 'GRADUATION ▸',
      roadmapGraduationDrawerClose: 'Close graduation drawer',
      roadmapGraduationTitle: 'Mastery Graduation',
      roadmapGraduationExamLabel: (passed) =>
        passed ? 'Grand Exam: Passed ✓' : 'Grand Exam: Pending',
      roadmapYusupovBooksRange: (start, end) => `Books ${start}–${end}`,
      playModeSparringTitle: 'AI SPARRING',
      playModeRapidTitle: (tc) => `RAPID ${tc}`,
      playModeSwitcherAria: 'Change game mode or level',
      playModeSwitcherTitle: 'GAME MODE & LEVEL',
      playLevelLabel: 'Opponent level',
      playEvalAria: (evalText) => `Position evaluation ${evalText}`,
      playCoachNoteTitle: 'COACH NOTE',
      playCoachExpandAria: 'Expand coach note',
      playCoachCollapseAria: 'Collapse coach note',
      playMatLabel: (diff) => `Mat: ${diff > 0 ? `+${diff}` : String(diff)}`,
      playMoveCounter: (move) => `Move ${move}`,
      playBackBtn: 'Back',
      playResetBtn: 'Reset',
      lessonHeaderSubtitle: (tabLabel, phaseOrder) => `${tabLabel} · Phase ${phaseOrder}`,
      lessonConceptStepper: (current, total) => `CONCEPT ${current} / ${total}`,
      lessonConceptExpandAria: 'Expand concept card',
      lessonConceptCollapseAria: 'Collapse concept card',
      lessonStartPracticeCta: 'Start Practice →',
      lessonBackToLessonCta: '← Lesson',
      lessonMicroCheckPrefix: 'Micro-check:',
      lessonMove12Title: 'Move-12 Rapid Check-In',
      lessonMove12Progress: (done, target) => `Move-12 Rapid Audits: ${done}/${target}`,
      lessonWpAuditTitle: '8-Game Rapid Speed Audit',
      lessonWpAuditProgress: (rapid, reviews, target) =>
        `Rapid Games: ${rapid}/${target} · Self-Reviews: ${reviews}/${target}`,
      lessonWpBossNote:
        'Phase 6 graduation requires Cycle 6/7 >=85% AND 26/30 (>=85%) in 10:00 with 0 hints.',
      lessonGrandGradTitle: 'Grand Graduation Dual Gate',
      lessonGrandGradDesc: (done, req) =>
        `Requires >=18/24 on the 180-minute 24-puzzle exam AND ${done}/${req} annotated Rapid games.`,
      lessonRemedialBtn: (index) => `Review Chapter ${index}`,
      sandboxHeaderSubtitle: (tabLabel, engineLabel) => `${tabLabel} · ${engineLabel}`,
      puzzleHeaderSubtitle: (phaseOrder, modeLabel) => `Phase ${phaseOrder} · ${modeLabel}`,
      hybridHeaderSubtitle: (phaseOrder, kindLabel) => `Phase ${phaseOrder} · ${kindLabel}`,
      drillMovesCompact: (moves) => `Moves: ${moves}`,
      drillScoreCompact: (score) => `Score: ${score}/100`,
      msgDeckAria: 'Arena messages',
      msgDeckPrevAria: 'Newer message',
      msgDeckNextAria: 'Older message',
      msgDeckScrubberAria: 'Scroll arena messages',
      msgDeckCounterAria: (current, total) => `Message ${current} of ${total}`,
      msgDeckHintMove: (san) => `Suggested move: ${san}`,
      imbalanceHeaderSubtitle: (phaseOrder, kindLabel) => `Phase ${phaseOrder} · ${kindLabel}`,
      woodpeckerHeaderSubtitle: (phaseOrder, modeLabel) => `Phase ${phaseOrder} · ${modeLabel}`,
      woodpeckerKpiSolved: 'SOLVED',
      woodpeckerKpiAccuracy: 'ACCURACY',
      woodpeckerKpiAvg: 'AVG',
      examHeaderSubtitle: (bookNumber, tierLabel, zeroHintsLabel) =>
        `Book ${bookNumber} · ${tierLabel} · ${zeroHintsLabel}`,
      examTargetPointsLabel: (passPts, maxPts) => `TARGET ${passPts} / ${maxPts} PTS`,
      examQuestionPointsMeta: (slot, maxPts) =>
        `Q${slot} · ${maxPts} PT${maxPts === 1 ? '' : 'S'}`,
      examChapterLabel: (bookNumber, chapterNumber) => `Book ${bookNumber} · Ch. ${chapterNumber}`,
      vaultHeaderSubtitle: 'Spaced Repetition Queue',
      vaultFilteredBadge: 'Filtered ×',
      scorecardTabRadar: 'Radar',
      scorecardTabReview: 'Review',
      scorecardOutcomeWin: 'VICTORY',
      scorecardOutcomeLoss: 'DEFEAT',
      scorecardOutcomeDraw: 'DRAW',
      scorecardOutcomeComplete: 'SESSION COMPLETE',
      scorecardMovesMeta: (moves) => `${moves} Moves`,
      scorecardPlayAgainCta: 'Play Again →',
      scorecardSelfReviewBottomBtn: 'Self-Review',
      scorecardRadarBottomBtn: '5D Radar',
      signinHeadline: 'Structured Chess Mastery',
      signinKicker: 'Member Access',
      signinCardHeading: 'Continue Your Training',
      badgeCabinetHeading: 'Badge Cabinet',
      badgeCabinetSubKicker: 'Mastery Honours',
      diarySubtitle: 'Unassisted Game Journal',
      diaryNewRapidCta: 'New Rapid',
      diaryKpiAvg5d: 'Avg 5D',
      adminSubtitle: (version) => `Admin Review · v${version}`,
    },
  },
  uk: {
    signinAria: 'Вхід у систему',
    signinHeading: 'JodaChess — Ваш відкритий AI-тренер',
    signinSub:
      'Вивчайте цінність фігур, безпечні взяття та тактичну інтуїцію з наставником, який пояснює кожен крок.',
    signinBullets: [
      '6-етапна програма (174 модулі) від основ до рівня 2100+',
      'Живий рапід і спаринг з AI-тренером, який пояснює кожен крок',
      '5D-радар, щоденник партій, серії та 32 відзнаки',
    ],
    signinCardTitle: 'Вхід',
    googleLabel: 'Продовжити з Google',
    signinSubmitting: 'Вхід через Google…',
    signinLoading: 'Відновлення сесії Google…',
    signinConfigMissing:
      'Відсутня конфігурація Firebase Web App. Задайте FIREBASE_WEB_API_KEY та FIREBASE_PROJECT_ID.',
    signinNotAllowed:
      'Цей Google-акаунт не входить до списку доступу (ALLOWED_EMAILS). Спробуйте інший акаунт.',
    signinFailed: 'Не вдалося увійти через Google. Спробуйте ще раз.',
    signinCancelled: 'Вхід через Google скасовано.',
    signinQuota: 'Безкоштовний доступ · Зберігає 5D прогрес, щоденник і серії',
    signinModeBadge: {
      dev: 'Локальний офлайн-режим',
      firebase: 'Google Auth · Cloud Firestore',
    },
    playArenaAria: 'Ігрова арена',
    scenarioAria: 'Обрати режим гри',
    sparringOption: 'Вуличний спаринг',
    rapidOption: (tc) => `Рапід-тренування (${tc})`,
    materialLabel: 'Рівно (0)',
    formatMaterialBalance: (balance) => {
      if (balance > 0) {
        return `Ви +${balance}`;
      }
      if (balance < 0) {
        return `Тренер +${Math.abs(balance)}`;
      }
      return 'Рівно (0)';
    },
    formatAdPill: (square, attackers, defenders, outcome, netTradeValue) => {
      const outcomeLabels: Record<TradeOutcome, string> = {
        safe: 'Безпечно',
        free_capture: 'Вільне взяття',
        winning_capture: 'Вигідне взяття',
        even_trade: 'Рівний розмін',
        losing_capture: 'Програшне взяття',
      };
      const deltaSuffix =
        netTradeValue !== 0
          ? ` (${netTradeValue > 0 ? `+${netTradeValue}` : netTradeValue})`
          : '';
      return `${square}: ${attackers}А vs ${defenders}З · ${outcomeLabels[outcome]}${deltaSuffix}`;
    },
    aidLabels: {
      values: 'Цінність фігур (1/3/3/5/9)',
      halos: 'Ореоли загрози (незахищені)',
      arrows: 'Стрілки тактики тренера',
      ad: 'Лічильник Атака / Захист',
      sound: 'Звукові ефекти ходів',
    },
    chessboardAria: 'Шахова дошка',
    capturedPiecesAria: 'Захоплені фігури суперника',
    dismissAdPillAria: 'Закрити перевірку клітинки',
    adPillSample: 'Перевірка клітинки: 1 Атака проти 1 Захисту (Рівний розмін)',
    coachCornerAria: 'Куточок тренера',
    coachNames: {
      academy: 'Тренер Академії',
      hustler: 'Парковий Майстер',
    },
    switchLangAria: 'Змінити мову',
    menuLangLabel: 'Мова',
    cycleDifficultyAria: 'Змінити складність',
    accountMenuAria: 'Меню акаунта',
    closeAccountMenuAria: 'Закрити меню акаунта',
    navPlay: 'Грати',
    navRoadmap: 'Дорожня карта навчання',
    navMistakeVault: 'Сховище помилок',
    navAdmin: 'Панель відгуків (Admin)',
    navSignout: 'Вийти',
    backBtn: '← Назад',
    backToModuleBtn: '← Модуль',
    unifiedRestartBtn: '↻ Спочатку',
    unifiedRefreshBtn: '↻ Оновити',
    sparringObjective: 'Вуличний спаринг: зіграйте партію з живим коментарем тренера.',
    coachWelcome: {
      academy:
        'Вітаю за дошкою! Натисніть на клітинку для перевірки атак і захисту або налаштуйте підказки зліва.',
      hustler:
        'Ну що, новачку, дивись уважно на дошку. Рахуй захисників перед тим, як бити!',
    },
    coachWelcomeSimpler: {
      academy: 'Торкніться будь-якої клітинки, щоб порахувати нападників і захисників.',
      hustler: 'Натисни на клітинку й перевір захист перед тим, як ходити!',
    },
    reactionBarAria: 'Відгук на коментар тренера',
    reactionLabels: {
      helpful: 'Корисно',
      simpler: 'Простіше',
      arrows: 'Стрілки',
      harder: 'Складніше',
      confusing: 'Незрозуміло',
    },
    reactionAriaLabels: {
      helpful: 'Корисно',
      simpler: 'Простіше',
      arrows: 'Показати стрілки',
      harder: 'Зробити складніше',
      confusing: 'Незрозуміло',
    },
    reactionMoreAria: 'Інші реакції на коментар тренера',
    reactionTrayAria: 'Оберіть реакцію',
    closeReactionTrayAria: 'Закрити реакції',
    deliveryModeLabels: {
      live: 'Наживо',
      debrief: 'Після гри',
    },
    toggleDeliveryModeAria: 'Перемкнути живий або післяматчевий режим тренера',
    formatDebriefBanner: (deferredCount) =>
      deferredCount > 0
        ? `Режим післяматчевого розбору — збережено ${deferredCount} нотат(ок) для фінального звіту.`
        : 'Режим післяматчевого розбору — грайте спокійно, а коментарі зʼявляться після партії.',
    coachModeBadges: {
      gemini: 'Gemini',
      fallback: 'Офлайн',
    },
    simplerPrefix: 'Простіше:',
    coachCardTitles: {
      hint: 'Підказка тренера',
      why: 'Пояснення тренера',
      missed: 'Втрачена можливість',
      brilliant: 'Чудова тактика!',
    },
    statusAskingCoach: 'Тренер пояснює…',
    hintBtn: 'Підказка',
    whyBtn: 'Чому?',
    rewindBtn: 'Назад',
    rewindMoveBtn: 'Повернути хід',
    finishBtn: 'Фініш',
    keepMoveBtn: 'Залишити хід',
    newGameBtn: 'Нова партія',
    blunderTitle: 'Обережно: позіх!',
    formatBlunderSummary: (moveSan, cpDelta, reasons, hangingSquares) => {
      if (reasons.includes('allows_mate_in_1')) {
        return `Хід ${moveSan} дозволяє мат в 1 хід. Повернути позицію?`;
      }
      if (reasons.includes('hanging_piece') && hangingSquares.length > 0) {
        const sqText = hangingSquares.join(', ');
        return `Хід ${moveSan} залишає фігуру без захисту на ${sqText} (${cpDelta} cp).`;
      }
      return `Хід ${moveSan} втрачає матеріал або перевагу (${cpDelta} cp).`;
    },
    formatBlunderSuggestion: (bestMoveSan, bestMoveUci) =>
      bestMoveSan
        ? `Надійніший хід: ${bestMoveSan} (${bestMoveUci})`
        : `Надійніший хід: ${bestMoveUci}`,
    statusEvaluating: 'Перевіряю ваш хід…',
    statusAiThinking: 'Тренер думає…',
    formatAiMoveFeed: (moveSan, level) => `Тренер зіграв ${moveSan} (Lv${level}).`,
    formatRewindFeed: (moveSan) =>
      moveSan ? `Скасовано ${moveSan} — спробуйте інший хід.` : 'Позицію відновлено.',
    gameOverOutcomes: {
      white_win: 'Мат! Ви перемогли у спарингу.',
      black_win: 'Мат — тренер переміг у цій партії.',
      draw: 'Партія завершилась унічию.',
    },
    rapid: {
      clockAria: (whiteClock, blackClock, tc) =>
        `Годинник Фішера (${tc}): Білі ${whiteClock}, Чорні ${blackClock}`,
      toggleTimeControlAria: (nextTc) => `Перемкнути контроль часу Рапіду на ${nextTc}`,
      cycleRapidLevelAria: (level, eloLabel) =>
        `Змінити рівень суперника Рапіду (зараз Lv${level} ${eloLabel}, Lv1–Lv8)`,
      objectiveLine: (tc, level, eloLabel, moves) =>
        `Рапід ${tc} · Lv${level} (${eloLabel}) · Хід ${moves}/30`,
      welcomeText: (tc, level, eloLabel) =>
        `Живе Рапід-тренування (${tc}) проти Stockfish Lv${level} (${eloLabel}). Зіграйте щонайменше 30 ходів без ранньої здачі (< 15 ходу) для заліку Рапіду.`,
      welcomeSimpler:
        'Стежте за годинником Фішера, уникайте позіхів і зіграйте 30+ ходів для заліку Рапіду.',
      resignBtn: 'Здатися',
      resignAria: 'Здатися в поточній партії Рапіду',
      pauseBtn: 'Пауза',
      resumeBtn: 'Далі',
      clockTroubleBadge: 'Цейтнот',
      timeoutWhiteLoss: 'Час вичерпано — ваш годинник Рапіду досяг 00:00.',
      timeoutWhiteWin: 'У суперника впав прапорець — ви перемогли за часом!',
      resignedOutcome: (moveNum) => `Ви здалися на ${moveNum}-му ході.`,
      scorecardRapidBadge: (tc, level) => `Рапід ${tc} · Lv${level}`,
      strk07Qualified: 'Залік Рапіду отримано',
      strk07NeedsMoves: (moves) => `${moves}/30 ходів`,
      strk07EarlyResign: (moveNum) => `Рання здача (хід ${moveNum} < 15)`,
    },
    scorecardAria: '5D-картка навичок',
    scorecardTitle: 'Післяматчева 5D-картка навичок',
    scorecardRadarAria: (overall) => `5D-радар навичок, загальний бал ${overall} зі 100`,
    scorecardLoading: 'Завантаження 5D-картки…',
    scorecardOverallLbl: 'Загалом',
    scorecardStrongestLbl: 'Сильна сторона',
    scorecardFocusLbl: 'Фокус росту',
    scorecardDebriefTitle: 'Післяматчевий розбір тренера',
    scorecardSparringBadge: (level) => `Вуличний спаринг · Lv${level}`,
    selfReview: {
      tablistAria: 'Вкладки 5D-картки',
      tabRadar: '5D-радар',
      tabReview: 'Самоаналіз',
      panelAria: 'Щоденник самостійного післяматчевого аналізу',
      heading: 'Самостійний післяматчевий аналіз',
      subtitle:
        'Запишіть власні ключові моменти та варіанти до відкриття рушія.',
      lockActiveBadge: 'Рушій заблоковано · Без підказок',
      lockActiveHint:
        'Напишіть >=200 слів АБО >=3 варіанти до відкриття рушія для заліку самостійного аналізу.',
      lockBypassedBadge: 'Рушій відкрито заздалегідь',
      lockBypassedHint:
        'Нотатки після відкриття рушія збережуться в щоденнику, але без заліку самостійного аналізу.',
      savedVerifiedBadge: 'Самоаналіз підтверджено',
      savedAfterEngineBadge: 'Збережено після рушія',
      savedDraftBadge: 'Чернетку збережено',
      wordCounter: (count, target) => `${count}/${target} слів`,
      variationCounter: (count, target) => `${count}/${target} варіантів`,
      strk08ReadyPill: 'Залік готовий',
      strk08NeededPill: 'Потрібно 200+ слів АБО 3+ варіанти',
      notesLabel: 'Самостійні нотатки до партії',
      notesPlaceholder:
        'Де ваш план спрацював або збився? Які загрози ви помітили без допомоги рушія?',
      variationsLabel: 'Варіанти-кандидати (по 1 в рядку)',
      variationsPlaceholder:
        '12. Nd5 Nxd5 13. exd5\n15. Bxf6 gxf6 16. Qh5\n19. Re1+ Kf8 20. Qh6+',
      turningPointsLabel: 'Теги ключових моментів',
      turningPointsPresetsAria: 'Швидкі шаблони ключових моментів',
      turningPointsPlaceholder: 'напр. 14. Nxd5 або пропущена вилка',
      addTurningPointBtn: 'Додати',
      removeTurningPointAria: (tag) => `Видалити тег ключового моменту ${tag}`,
      presetTurningPoints: {
        opening_deviation: 'Відхилення в дебюті',
        missed_tactic: 'Пропущена тактика',
        critical_blunder: 'Критичний позіх',
        endgame_transition: 'Перехід в ендшпіль',
        time_trouble: 'Цейтнот',
      },
      imbalancesLabel: 'Дисбаланси на 12-му ході (необовʼязково)',
      imbalanceLabels: {
        minor_pieces: 'Легкі фігури',
        pawn_structure: 'Пішакова структура',
        space: 'Простір',
        material: 'Матеріал',
        files_squares: 'Лінії та поля',
        development: 'Розвиток',
        initiative: 'Ініціатива',
      },
      saveBtn: 'Зберегти самоаналіз і відкрити рушій',
      savingBtn: 'Збереження самоаналізу…',
      editBtn: 'Редагувати нотатки',
      cancelEditBtn: 'Скасувати',
      revealEngineBeforeSaveBtn: 'Відкрити розбір рушія зараз',
      openRadarBtn: 'Відкрити 5D-радар',
      openReviewCtaBtn: 'Написати самоаналіз →',
      viewSavedReviewCtaBtn: 'Переглянути самоаналіз →',
      engineDebriefTitle: 'Порівняння з розбором рушія',
      engineLockedTitle: 'Розбір рушія заблоковано',
      engineLockedHint:
        'Спочатку збережіть самостійний аналіз для заліку, а потім порівняйте зі Stockfish.',
      engineUnlockedTitle: 'Розбір рушія розблоковано',
      savedSummaryMeta: (words, variations) => `${words} слів · ${variations} варіантів`,
      savedNotesEmpty: 'Текстових нотаток немає (збережено варіанти та теги).',
      noDebriefNotes: 'Покрокових коментарів розбору для цієї партії немає.',
    },
    move12: {
      modalAria: 'Протокол оцінки IM-4.4.5 на 12-му ході рапіду',
      modalTitle: 'Оцінка на 12-му ході',
      moveBadge: (moveNum) => `Хід ${moveNum}`,
      countdownAria: (secondsLeft) => `Таймер перевірки: залишилось ${secondsLeft} секунд`,
      countdownLabel: (secondsLeft) => `${secondsLeft}с`,
      clockPausedNotice: 'Годинник рапіду на паузі · Позначте топ-2 дисбаланси та свій план.',
      closeAria: 'Закрити оцінку на 12-му ході та відновити годинник',
      imbalancesPrompt: (selected, max) => `1. Топ-2 дисбаланси (${selected}/${max})`,
      imbalancesGroupAria: 'Топ-2 дисбаланси Сільмана на 12-му ході',
      planLabel: '2. Конкретний стратегічний план (передається в Самоаналіз)',
      planPlaceholder:
        'Напр., поставити коня на форпост d5, розміняти поганого слона та здвоїти тури по c…',
      skipBtn: 'Пропустити',
      submitBtn: 'Зберегти й продовжити',
      toggleBtnShort: 'Х12',
      toggleAria: (enabled) =>
        enabled
          ? 'Вимкнути протокол оцінки IM-4.4.5 на 12-му ході рапіду'
          : 'Увімкнути протокол оцінки IM-4.4.5 на 12-му ході рапіду',
      triggerMoveLabel: 'Хід паузи',
      triggerMoveAria: 'Налаштувати хід паузи для протоколу IM-4.4.5 (10–12)',
      triggerOption: (moveNum) => `Х${moveNum}`,
      loggedBadge: (moveNum) => `✓ Х${moveNum}`,
      loggedBannerTitle: (moveNum) => `Прив’язано оцінку (Хід ${moveNum})`,
      loggedBannerPlanPrefix: 'План:',
      launchRapidCtaBtn: 'Рапід з паузою Х12 (15+10)',
      progressCounter: (completed, target) => `ACH-PH-04 Рапід Х12: ${completed}/${target}`,
    },
    viewScorecardBtn: '5D-картка →',
    playAgainBtn: 'Зіграти ще',
    bestMoveLbl: 'Найкращий хід',
    turningPtLbl: 'Ключовий момент',
    pulseTitle: '5-секундний пульс сесії',
    pulseSub: 'Як відчувалися складність та пояснення тренера?',
    pulseEasy: 'Занадто легко',
    pulseRight: 'Саме те',
    pulseHard: 'Мозок кипить',
    pulseNoteLabel: 'Коротка нотатка (необовʼязково)',
    pulseNotePlaceholder: 'напр. Сподобалися ореоли загрози для ферзя!',
    submitPulseBtn: 'Зберегти відгук',
    submittingPulseBtn: 'Збереження…',
    dimLabels: {
      material: 'Дисципліна матеріалу',
      tactics: 'Тактичне бачення',
      calculation: 'Глибина розрахунку',
      kingSafety: 'Безпека короля',
      tempo: 'Темп і ініціатива',
    },
    dimShortLabels: {
      material: 'Мат',
      tactics: 'Такт',
      calculation: 'Розр',
      kingSafety: 'Кор',
      tempo: 'Темп',
    },
    adminAria: 'Панель відгуків адміністратора',
    adminTitle: 'Відгуки тестерів та аналіз коментарів',
    adminLoading: 'Завантаження відгуків і транскриптів…',
    adminRefreshBtn: 'Оновити',
    adminRefreshAria: 'Оновити панель відгуків',
    adminForbiddenTitle: 'Потрібен доступ адміністратора (403)',
    adminForbiddenDesc:
      'Ваш обліковий запис не входить до списку ADMIN_EMAILS. Увійдіть із дозволеною поштою рев’юера для перегляду відгуків і транскриптів.',
    adminLoadError: 'Не вдалося завантажити відгуки із сервера.',
    adminRetryBtn: 'Повторити',
    adminDistributionsAria: 'Розподіл пульсу та реакцій',
    adminPulseDistTitle: 'Розподіл 5-секундного пульсу',
    adminReactionBreakdownTitle: 'Статистика реакцій',
    adminTranscriptAria: 'Перегляд транскриптів партій',
    adminTranscriptTitle: 'Транскрипти партій',
    adminSavedGamesCount: (count) => `Збережено: ${count}`,
    adminNoEvents: 'За цим фільтром ще немає подій відгуку.',
    adminNoGames: 'Ще не збережено жодної завершеної партії.',
    adminNoPgnMoves: 'Для цієї сесії не зафіксовано PGN-ходів.',
    adminFilterByGameBtn: 'Фільтр подій',
    adminClearGameFilterBtn: 'Скинути',
    adminFilteringGameLabel: (gameId) => `Партія: ${gameId}`,
    adminInspectGameBtn: 'Транскрипт',
    adminOpenScorecardBtn: '5D-картка →',
    adminCopyFenBtn: 'Копіювати FEN',
    adminCopyPgnBtn: 'Копіювати PGN',
    adminPgnMovesTitle: 'Запис ходів PGN',
    adminPulseSummaryTitle: 'Пульс сесії',
    adminGameEndLabel: 'Кінець партії',
    adminReactionCountBadge: (count) => `${count} реакц.`,
    adminConfusingCountBadge: (count) => `${count} незр.`,
    adminFromDateLabel: 'Від дати',
    adminClearDateBtn: 'Скинути дату',
    adminLimitLabel: 'На сторінці',
    adminLimitOption: (count) => `${count} / стор.`,
    adminPaginationAria: 'Пагінація відгуків адміністратора',
    adminPrevPageBtn: '← Назад',
    adminNextPageBtn: 'Далі →',
    adminPageIndicator: (page) => `Стор. ${page}`,
    adminEndOfResults: 'Кінець списку',
    adminLoadingPage: 'Завантаження…',
    fltAll: 'Усі',
    fltConfusing: 'Незрозумілі',
    fltPulses: 'Пульси',
    kpiSessions: 'Події відгуку',
    kpiHelpful: 'Частка корисних',
    kpiRight: 'Пульсів «Саме те»',
    kpiConfused: 'Прапорців «Незрозуміло»',
    kpiGames: 'Збережені партії',
    dismissNotification: 'Закрити сповіщення',
    startSparringBtn: 'У спаринг →',
    legacyEtudeTitles: {
      'etude-1': 'Етюд 1: Безкоштовний обід',
      'etude-2': 'Етюд 2: Рахуй перед взяттям',
      'etude-3': 'Етюд 3: Врятуй ферзя',
      'etude-4': 'Етюд 4: Удар по 8-й горизонталі',
      'etude-5': 'Етюд 5: Перша вилка конем',
    },
    curriculum: {
      roadmapAria: 'Панель дорожньої карти навчання',
      roadmapTitle: 'Дорожня карта навчання (6 етапів)',
      roadmapPhasesAria: 'Етапи навчальної програми',
      roadmapTiersAria: 'Рівні та модулі етапу',
      roadmapLoading: 'Завантаження 6-етапної дорожньої карти…',
      roadmapLoadError: 'Не вдалося завантажити дорожню карту з сервера.',
      roadmapRetryBtn: 'Повторити',
      comingInV030: 'Скоро у v0.3.0',
      comingInV030Desc:
        'Структуру та умови переходу вже можна переглядати; інтерактивні вправи відкриються у v0.3.0.',
      comingInRelease: (release) => `Скоро у ${release}`,
      comingInReleaseDesc: (release) =>
        `Структуру та умови переходу вже можна переглядати; інтерактивні вправи відкриються у ${release}.`,
      playableNowBadge: 'Доступно v0.2.0',
      phaseUnlockedBadge: 'Відкрито',
      phaseLockedBadge: 'Закрито умовою',
      diagnosticNoHintsBadge: 'Діагностика · Без підказок',
      tierLabel: (tierCode) => `Рівень ${tierCode}`,
      eloBandLabel: (min, max) => `${min}–${max} Ело`,
      phaseProgressPill: (mastered, total, earnedStars, maxStars) =>
        `${mastered}/${total} опановано · ★ ${earnedStars}/${maxStars}`,
      starsAria: (stars) => `Здобуто ${stars} з 3 зірок`,
      statusLabels: {
        locked: 'Закрито',
        unlocked: 'Відкрито',
        in_progress: 'У процесі',
        cooldown: 'Пауза',
        mastered: 'Опановано',
      },
      modeLabels: {
        SANDBOX_DRILL: 'Міні-гра',
        PUZZLE_GUIDED: 'Керовані задачі',
        PUZZLE_DIAGNOSTIC: 'Діагностичний мікс',
        WOODPECKER_ITEM: 'Цикл Вудпекера',
        IMBALANCE_TAGGER: 'Оцінка дисбалансів',
        LESSON_EXAM: 'Іспит майстерності',
      },
      lessonTypeLabels: {
        CONCEPT_CARD: 'Картка концепції',
        ANNOTATED_GAME: 'Коментована партія',
        IMBALANCE_GUIDE: 'Гід дисбалансів',
      },
      formatGateRule: (gate) => {
        if (gate.ruleType === 'none') {
          return 'Вільний вхід — можна починати одразу.';
        }
        if (gate.ruleType === 'consecutive_clears') {
          const req = gate.requiredModuleId ? ` (${gate.requiredModuleId.toUpperCase()})` : '';
          return `Пройти ${gate.consecutiveClears ?? 3}× поспіль${req}.`;
        }
        if (gate.ruleType === 'diagnostic_accuracy') {
          const hintsNote =
            gate.maxHintsAllowed === 0 ? ' · 0 підказок' : '';
          return `Діагностичний поріг: >= ${gate.minAccuracyPct ?? 80}% точності${hintsNote}.`;
        }
        if (gate.ruleType === 'woodpecker_sprint') {
          return `Спринт-поріг: >= ${gate.minAccuracyPct ?? 85}% точності.`;
        }
        if (gate.ruleType === 'exam_points') {
          if (gate.minExamPoints) {
            return `Іспит: >= ${gate.minExamPoints}/24 балів.`;
          }
          return `Іспит: >= ${gate.minScore100 ?? 75} балів.`;
        }
        return `Умова проходження: >= ${gate.minScore100 ?? 60}/100 балів (1★+).`;
      },
      openLessonBtn: 'Відкрити урок →',
      previewLessonBtn: 'Переглянути урок →',
      lockedPrerequisiteNote:
        'Пройдіть попередній модуль або етап, щоб відкрити повний прогрес.',
      bestScoreLabel: (score, attempts) =>
        attempts > 0 ? `Найкраще ${score}/100 · ${attempts} спроб(и)` : 'Ще не проходили',
      rubricSummary: (one, two, three) => `1★ ${one}+ · 2★ ${two}+ · 3★ ${three}+`,
      learnArenaAria: 'Інтерактивна навчальна арена',
      learnBoardAria: 'Навчальна шахова дошка',
      learnLoading: 'Завантаження інтерактивного уроку…',
      learnBackRoadmap: '← Карта',
      learnResetBoard: 'Скинути',
      learnTabLesson: 'Урок',
      learnTabPractice: 'Практика',
      learnTabsAria: 'Вкладки навчання',
      lessonStepperLabel: (current, total) => `Картка ${current} / ${total}`,
      lessonPrevBtn: '← Назад',
      lessonNextBtn: 'Далі →',
      microCheckTitle: 'Інтерактивна мікро-перевірка',
      microCheckHintBtn: 'Підказка',
      microCheckSolvedBadge: 'Виконано ✓',
      microCheckRetryBadge: 'Спробуйте ще',
      microCheckTryAgainBtn: 'Спробувати ще',
      microCheckWrongMove: (moveSan) => `Хід ${moveSan} ще не є цільовим ходом уроку.`,
      microCheckContinuePracticeBtn: 'До практики →',
      learnNoLessonsV030Title: 'Скоро у v0.3.0',
      learnNoLessonsV030Desc:
        'Цей модуль уже є на дорожній карті; інтерактивні уроки та вправи зʼявляться у v0.3.0.',
      learnNoLessonsReleaseTitle: (release) => `Скоро у ${release}`,
      learnNoLessonsReleaseDesc: (release) =>
        `Цей модуль уже є на дорожній карті; інтерактивні уроки та вправи зʼявляться у ${release}.`,
      practiceTitle: 'Практична арена модуля',
      practicePoolSummary: (drawCount, poolSize) =>
        `Вибирає ${drawCount} вправ(у) із перевіреного пулу (${poolSize}).`,
      practiceMistakeVaultSummary: (count) =>
        count > 0
          ? `У Сховищі помилок очікує ${count} вправ(и) для повторення.`
          : 'Для цього модуля немає відкладених вправ у Сховищі помилок.',
      practiceRunnerRoadmapNote:
        'Пісочниця міні-ігор Етапу 1 (#39) та діагностичний тренажер Етапу 2 (#40) підключаються просто у цю вкладку.',
      practiceReviewLessonBtn: '← Повторити урок',
      practiceOpenSparringBtn: 'Вуличний спаринг →',
      turnToMoveLabel: (turn) => (turn === 'w' ? 'Хід білих' : 'Хід чорних'),
      sandboxBoardAria: 'Шахова дошка пісочниці міні-гри Етапу 1',
      sandboxEngineLabels: {
        standard_8x8: '8×8 Stockfish',
        kingless_pawns: '8×8 Без королів',
        rook_gem_maze: 'Лабіринт самоцвітів',
        advancing_pawns: 'Перехоплення пішаків',
        queen_vs_pawns: 'Ферзь проти 8 пішаків',
        rooks_vs_pawns: '2 Тури проти 8 пішаків',
        micro_6x6: '6×6 Мікро-шахи',
        half_board_4x8: '4×8 Півдошки',
      },
      sandboxMovesBadge: (played, par, max) => {
        const parts = [`Ходи ${played}`];
        if (par) {
          parts.push(`пар ${par}`);
        }
        if (max) {
          parts.push(`макс ${max}`);
        }
        return parts.join(' · ');
      },
      sandboxGemsBadge: (collected, total) => `Самоцвіти ${collected}/${total}`,
      sandboxHangsBadge: (count) => `Зівки ${count}`,
      sandboxBotBadge: (level, elo) => `Lv${level} (${elo})`,
      sandboxStreakBadge: (current, required) => `Серія ${current}/${required}`,
      sandboxTimerLabel: (formatted, hasLimit) => (hasLimit ? `Лиш. ${formatted}` : formatted),
      sandboxBotThinking: 'Суперник думає…',
      sandboxYourTurn: 'Ваш хід',
      sandboxRewindBtn: 'Назад',
      sandboxRestartBtn: 'Спочатку',
      sandboxPlayAgainBtn: 'Грати знову',
      sandboxNextRunBtn: (nextIndex, required) => `Наступна партія (${nextIndex}/${required}) →`,
      sandboxNextModuleBtn: 'Наступний модуль →',
      sandboxSavingResult: 'Збереження результату та перевірка умов…',
      sandboxResultWon: 'Вправу пройдено!',
      sandboxResultLost: 'Спробуйте ще раз',
      sandboxResultDraw: 'Нічия — спробуйте виграти',
      sandboxOutcomeReasons: {
        in_progress: 'У процесі',
        checkmate: 'Чистий мат!',
        promotion: 'Пішака успішно проведено!',
        collect_gems: 'Усі самоцвіти зібрано без жодної міни!',
        eliminate_all: 'Усі цілі суперника захоплено!',
        zero_hang_clear: 'Серію без зівків успішно пройдено!',
        stalemate: 'Пат — залишайте королю хід до самого мату.',
        blocked_stalemate: 'Позицію заблоковано — немає ходів для досягнення мети.',
        draw: 'Партія завершилася внічию.',
        opponent_promotion: 'Пішак суперника дійшов до останньої лінії.',
        player_eliminated: 'Ваші фігури втрачено — захищайте кожен хід.',
        player_checkmated: 'Вашому королю поставили мат.',
        mine_hit: 'Шлях перекрито міною.',
        max_moves_exceeded: 'Перевищено ліміт ходів для цієї вправи.',
        time_expired: 'Час на виконання вправи вичерпано.',
        hold_draw_stalemate: 'Теоретичну нічию втримано патом!',
        hold_draw_repetition: 'Теоретичну нічию втримано триразовим повторенням позиції!',
        hold_draw_fifty_move: 'Теоретичну нічию втримано за правилом 50 ходів!',
        hold_draw_insufficient_material: 'Теоретичну нічию втримано — недостатньо матеріалу для мату!',
        hold_draw_survived: 'Теоретичну нічию втримано — 20+ ходів у межах нічийної оцінки!',
      },
      sandboxScoreSummary: (score, stars) => `Бали ${score}/100 · ${'★'.repeat(stars)}${'☆'.repeat(Math.max(0, 3 - stars))}`,
      sandboxLockedPreviewNote:
        'Тренувальний перегляд оцінено локально — пройдіть попередні модулі для офіційного заліку.',
      sandboxBlunderWarning: (moveSan) =>
        `Увага на ході ${moveSan}: цінна фігура без захисту. Натисніть «Назад».`,
      sandboxMineBlockedNote: 'Міни (✹) блокують шлях тури — обходьте їх, щоб зібрати всі самоцвіти (◆).',
      sandboxZeroHangTarget: (moves, target) => `Гантлет ${moves}/${target} ходів`,
      endgameArenaAria: 'Гібридна арена ендшпілю Етапу 3',
      endgameBoardAria: 'Шахова дошка тренажера ендшпілю',
      endgameDrawHoldBadge: (moves, target, evalText, bandPawns) =>
        `Нічия ${moves}/${target} · Оцінка ${evalText} (±${bandPawns})`,
      endgameWinConvertBadge: (winCondition) =>
        winCondition === 'checkmate' ? 'Мета: Мат' : 'Мета: Реалізація й ферзь',
      endgamePlayingSideBadge: (color) => (color === 'w' ? 'Гра за білих' : 'Гра за чорних'),
      endgameRandomizedChip: 'Випадкова орієнтація',
      endgameHybridProgressBadge: (current, total) => `Вправа ${current}/${total}`,
      endgameItemKindPuzzle: 'Діагностика',
      endgameItemKindSparring: 'Спаринг',
      endgameItemKindDrawHold: 'Захист нічиєї',
      endgameNextItemBtn: 'Наступна вправа →',
      endgameFinishSetBtn: 'Завершити й оцінити →',
      endgameItemClearedBanner: 'Вправу пройдено — переходьте до наступної позиції.',
      endgameItemMissedBanner: 'Спробу не зараховано — перегляньте ідею й рухайтеся далі.',
      endgameHybridResultTitlePassed: 'Ендшпільну сесію пройдено — ворота відкрито!',
      endgameHybridResultTitleRetry: 'Сесію завершено — продовжуйте практику',
      endgameHybridSummaryLine: (solved, total, accuracyPct) =>
        `Пройдено ${solved}/${total} вправ (${accuracyPct}%)`,
      endgameHybridSessionSavedToast: (score, stars, passed) =>
        passed
          ? `Ендшпільний модуль опановано: ${score}/100 (${stars}★)!`
          : `Ендшпільну сесію збережено: ${score}/100 (${stars}★).`,
      endgameStreakHudBadge: (current, required) => `Серія ${current}/${required} · 0 підказок`,
      endgameStreakBreakdown: (lucenaCleared, lucenaTotal, philidorCleared, philidorTotal) =>
        `Луцена ${lucenaCleared}/${lucenaTotal} · Філідор ${philidorCleared}/${philidorTotal}`,
      endgameStreakZeroHintBanner:
        'Серійний іспит без підказок: 3 перемоги Луцени + 3 нічиї Філідора поспіль. Помилка скидає серію на 0.',
      endgameStreakBrokenBanner: (brokenAt, required) =>
        `Серію перервано на ${brokenAt}/${required} — скинуто до 0/${required}! Почніть з Раунду 1.`,
      endgameStreakRestartBtn: (required) => `Почати серію заново (0/${required})`,
      endgameBossMixBadge: (puzzleDone, puzzleTotal, sparringDone, sparringTotal) =>
        `Іспит: ${puzzleDone}/${puzzleTotal} діaгн. · ${sparringDone}/${sparringTotal} спар.`,
      endgamePhase4UnlockedBanner: 'Етап 4 (Дисбаланси) відкрито!',
      imbalanceArenaAria: 'Арена діагностики дисбалансів Етапу 4',
      imbalanceBoardAria: 'Шахова дошка дисбалансів Етапу 4',
      imbalanceItemKindTagger: 'Дисбаланси',
      imbalanceProgressBadge: (current, total) => `Позиція ${current}/${total}`,
      imbalanceBossBadge: (current, total) => `Бос ${current}/${total} · 0 підказок`,
      imbalanceZeroHintBanner:
        'Діагностичні ворота без підказок: оберіть 2 дисбаланси, сторону та план за 60с.',
      imbalanceBossBanner:
        'Фінальний іспит Етапу 4: 15 позицій з усіх 7 дисбалансів Сільмана · 0 підказок · >=80%.',
      imbalanceStep1Label: (selected, max) => `1. Головні ${max} дисбаланси (${selected}/${max})`,
      imbalanceStep1Aria: 'Оберіть 2 головні позиційні дисбаланси',
      imbalanceStep2Label: '2. Кому вигідно',
      imbalanceStep2Aria: 'Оберіть сторону з перевагою',
      imbalanceStep3Label: '3. Оберіть стратегічний план (або хід на дошці)',
      imbalanceStep3Aria: 'Оберіть найсильніший стратегічний план',
      imbalanceBoardMoveChip: (moveSan) => `Хід на дошці: ${moveSan}`,
      imbalanceClearBoardMoveBtn: 'Скинути хід',
      imbalanceCategories: {
        superior_minor_piece: 'Легкі фігури',
        pawn_structure: 'Пішакова структура',
        space: 'Простір',
        material: 'Матеріал',
        control_of_key_files_squares: 'Лінії та поля',
        lead_in_development: 'Розвиток',
        initiative: 'Ініціатива',
      },
      imbalanceFavoredSides: {
        w: 'Білі',
        equal: 'Рівно',
        b: 'Чорні',
      },
      imbalanceCommitBtn: 'Підтвердити план',
      imbalanceHintBtn: 'Підказка (-10 б.)',
      imbalanceHintUsedBadge: 'Підказку використано (-10)',
      imbalanceKeySquaresLabel: (squares) => `Ключові поля: ${squares}`,
      imbalanceScoreSummaryBanner: (points, imbalancePts, sidePts, planPts) =>
        `Бал ${points}/100 · Теги ${imbalancePts}/40 · Сторона ${sidePts}/20 · План ${planPts}/40`,
      imbalanceTacticalBlunderBanner: (penalty, refutationSan) =>
        refutationSan
          ? `Штраф тактичної безпеки (-${penalty} б.): спростування ${refutationSan}.`
          : `Штраф тактичної безпеки (-${penalty} б.): хід не проходить тактичну перевірку.`,
      imbalanceTimedOutBanner:
        'Час 60с вичерпано (0/100) — перегляньте еталонні дисбаланси та план нижче.',
      imbalanceGroundTruthLine: (imbalancesText, sideText) =>
        `Еталон: ${imbalancesText} · Перевага: ${sideText}`,
      imbalanceNextItemBtn: 'Наступна позиція →',
      imbalanceFinishSetBtn: 'Завершити й оцінити →',
      imbalanceResultTitlePassed: 'Модуль дисбалансів пройдено — ворота відкрито!',
      imbalanceResultTitleRetry: 'Сесію завершено — перегляньте й спробуйте ще',
      imbalanceBossMasteredBanner: 'Фінального боса Етапу 4 опановано!',
      imbalanceSummaryLine: (solved, total, accuracyPct, blunders) =>
        `Розвʼязано ${solved}/${total} (${accuracyPct}%) · Тактичних позіхів: ${blunders}`,
      imbalanceSessionSavedToast: (score, stars, passed) =>
        passed
          ? `Модуль дисбалансів опановано: ${score}/100 (${stars}★)!`
          : `Сесію дисбалансів збережено: ${score}/100 (${stars}★).`,
      puzzleBoardAria: 'Шахова дошка тактичної задачі Етапу 2',
      puzzleArenaAria: 'Тренажер задач Методу Кроків (Етап 2)',
      puzzleProgressBadge: (current, total) => `Задача ${current}/${total}`,
      puzzleItemTimerLabel: (formatted) => `Задача ${formatted}`,
      puzzleModuleTimerLabel: (formatted) => `Таймер ${formatted}`,
      puzzleDiagnosticBlindBanner:
        'Діагностичний мікс без підказок: теги мотивів приховано, підказки вимкнено, 1 спроба на задачу.',
      puzzleHintRemainingBtn: (remaining, max) => `Підказка (${remaining}/${max})`,
      puzzleHintUsedBadge: 'Підказку використано (1/1)',
      puzzleSkipBtn: 'Показати й далі',
      puzzleNextBtn: 'Наступна задача →',
      puzzleFinishBtn: 'Завершити й оцінити →',
      puzzleRestartBtn: 'Почати знову',
      puzzleFlagVaultBtn: 'У Сховище',
      puzzleFlaggedVaultBtn: 'У Сховищі ★',
      puzzleVaultPriorityBadge: 'Пріоритет Сховища помилок',
      puzzleSolvedBanner: (moveSan, matchedAlt) =>
        matchedAlt
          ? `Точний альтернативний виграшний хід ${moveSan}!`
          : `Задачу розвʼязано ходом ${moveSan}!`,
      puzzleStepBanner: (playerSan, replySan) =>
        `Точний хід ${playerSan}! Суперник відповів ${replySan} — знайдіть продовження.`,
      puzzleWrongRetryBanner: (moveSan) =>
        `${moveSan} — не найсильніша тактика. Перевірте шахи та взяття й спробуйте ще.`,
      puzzleDiagnosticMissedBanner: (moveSan, expectedUci) =>
        `Помилка (${moveSan}). Найкраща лінія: ${expectedUci} — додано до Сховища помилок.`,
      puzzleTimedOutBanner: (expectedUci) =>
        `Час вичерпано! Очікувався хід ${expectedUci} — додано до Сховища помилок.`,
      puzzleResultTitlePassed: 'Модуль пройдено — ворота відкрито!',
      puzzleResultTitleReset: 'Скидання прогресу — повторіть і спробуйте ще',
      puzzleAccuracyLine: (accuracyPct, solved, total, firstTryPct) =>
        `Точність ${accuracyPct}% (${solved}/${total}) · З 1-ї спроби ${firstTryPct}%`,
      puzzleGatePassedBadge: 'ПРОЙДЕНО',
      puzzleGateResetBadge: 'СКИНУТО',
      puzzleGateDiagnosticRequirement: (minAcc, timeMin) =>
        `Діагностика: >= ${minAcc}% точності за ${timeMin} хв · 0 підказок`,
      puzzleGateLocalReasons: {
        passed: 'Умову модуля виконано — відкрито наступний модуль.',
        hints_exceeded: (used, max) =>
          `Ворота не пройдено: використано ${used} підказ(ок), ліміт ${max}.`,
        time_exceeded: (elapsedSec, limitSec) =>
          `Ворота не пройдено: час ${elapsedSec}с перевищив ліміт ${limitSec}с.`,
        accuracy_below_min: (actual, required) =>
          `Ворота не пройдено: точність ${actual}% нижче порогу ${required}%.`,
        score_below_min: (actual, required) =>
          `Ворота не пройдено: бал ${actual}/100 нижче мінімуму ${required}/100.`,
      },
      puzzleRemedialHeading: 'Рекомендовані модулі для повторення',
      puzzleVaultQueueSummary: (count) =>
        count > 0
          ? `${count} задач(і) додано до Сховища помилок для інтервального повторення.`
          : 'Бездоганно — 0 задач додано до Сховища помилок!',
      puzzleOpenVaultBtn: 'Відкрити Сховище помилок →',
      puzzleItemTimeSec: (ms) => `${(ms / 1000).toFixed(1)}с`,
      puzzleStatusSolved: 'Розвʼязано',
      puzzleStatusMissed: 'Помилка',
      puzzleStatusTimedOut: 'Час вийшов',
      puzzleSlowBadge: 'Повільно',
      mistakeVaultBtn: 'Сховище помилок',
      mistakeVaultTitle: 'Сховище помилок — черга повторення',
      mistakeVaultAria: 'Екран повторення Сховища помилок',
      mistakeVaultBoardAria: 'Шахова дошка Сховища помилок',
      mistakeVaultLoading: 'Завантаження черги Сховища помилок…',
      mistakeVaultLoadError: 'Не вдалося завантажити Сховище помилок.',
      mistakeVaultEmptyTitle: 'Сховище помилок порожнє!',
      mistakeVaultEmptyDesc:
        'Усі пропущені, повільні чи позначені задачі Етапу 2 потрапляють сюди, доки ви не розвʼяжете їх чисто двічі поспіль.',
      mistakeVaultQueueCount: (count) => `Очікує: ${count}`,
      mistakeVaultStreakBadge: (streak, target) => `Закріплення ${streak}/${target}`,
      mistakeVaultFilteredByModule: (moduleId) => `Фільтр: ${moduleId.toUpperCase()}`,
      mistakeVaultClearFilterBtn: 'Показати всі',
      mistakeVaultOpenModuleBtn: 'Відкрити модуль →',
      mistakeVaultGraduatedBadge: 'Закріплено ✓',
      mistakeVaultNextReviewNote: 'Розвʼяжіть чисто 2 рази поспіль у межах часу, щоб випустити задачу.',
      mistakeVaultSandboxNote: 'Цей запис Сховища помилок належить до міні-гри Етапу 1.',
      mistakeVaultOpenSandboxBtn: 'Відкрити пісочницю →',
      mistakeVaultRefreshBtn: 'Оновити',
    },
    gamification: {
      streakPillAria: (streak, shields) =>
        `Щоденна серія ${streak} дн., доступно щитів серії: ${shields}`,
      streakPopoverTitle: 'Серія та ритм',
      closeStreakPopoverAria: 'Закрити зведення серії',
      currentStreakLabel: 'Серія',
      longestStreakLabel: 'Рекорд',
      shieldsLabel: 'Щити (14 дн.)',
      shieldsValue: (available, max) => `${available}/${max}`,
      todayQualifiedBadge: 'День зараховано',
      todayPendingBadge: 'Ціль на сьогодні',
      todayRuleHint: '1+ модуль або 10+ задач із 70%+ (межа 03:59)',
      todayMinutesLabel: (minutes, goal) => `${minutes} хв / ціль ${goal} хв сьогодні`,
      reboundWeekBanner: (done, target, peak) =>
        `Тиждень відновлення: ${done}/${target} залікових днів для повернення серії ${peak} дн.`,
      weeklyCadenceTitle: 'Тижневий баланс 50/30/20',
      cadenceBalancedBadge: 'Збалансовано',
      cadencePhase1GraceBadge: 'Пільга Етапу 1',
      cadenceBuildingBadge: 'Формується',
      cadenceSegments: {
        curriculum: 'Курс',
        rapid: 'Рапід',
        review: 'Розбір',
      },
      cadenceWeeksLabel: (weeks) => `${weeks} тиж. у ритмі`,
      openBadgesBtn: (unlocked, total) => `Відзнаки (${unlocked}/${total}) →`,
      openSettingsBtn: 'Розклад',
      navBadges: 'Кабінет відзнак',
      navSettings: 'Налаштування',
      fatigueWarningTitle: 'Перевірка фокусу (60 хв)',
      fatigueWarningBody: (minutes, cap) =>
        `Сьогодні вже ${minutes} хв тренувань. Зробіть паузу — денний ліміт заліку настає на ${cap} хв.`,
      fatigueCapTitle: 'Досягнуто денного ліміту втоми',
      fatigueCapBody: (minutes, cap) =>
        `${minutes} / ${cap} хв сьогодні. Зарахування серії та відзнак на паузі до 04:00 — чудова робота!`,
      fatigueAdjustBtn: 'Графік',
      fatigueDismissAria: 'Приховати попередження про втому',
      settingsModalTitle: 'Налаштування',
      settingsModalAria: 'Налаштування додатку і графіка тренувань',
      settingsTabsAria: 'Категорії налаштувань',
      settingsTabBoard: 'Дошка та гра',
      settingsTabSchedule: 'Графік',
      settingsVisualAidsTitle: 'Підказки та звук',
      settingsVisualAidsZeroHintNote:
        'Візуальні підказки автоматично вимкнені під час іспитів і діагностики; звук працює завжди.',
      settingsPersonaTitle: 'Стиль ШІ-тренера',
      settingsPersonaHint: 'Застосовується у спарингу та рапід-тренуванні.',
      closeSettingsAria: 'Закрити вікно налаштувань',
      settingsTimezoneLabel: 'Часовий пояс (межа дня 03:59)',
      settingsTimezoneHint: 'Вечірні сесії до 04:00 зараховуються до попереднього навчального дня.',
      settingsDetectTzBtn: 'З браузера',
      settingsRestDaysLabel: 'Вихідні дні на тиждень (оберіть 1–2)',
      settingsRestDaysHint: 'У вихідні серія заморожується автоматично без витрати щита.',
      settingsRestDaysMinError: 'Залиште щонайменше 1 вихідний день для здорового відновлення.',
      settingsRestDaysMaxError: 'Можна обрати не більше 2 вихідних днів на тиждень.',
      settingsDailyGoalLabel: 'Денна ціль (хв)',
      settingsFatigueCapLabel: 'Ліміт втоми (хв)',
      settingsFatigueCapHint: 'Мʼяке нагадування на 60 хв; ліміт заліку за замовчуванням 90 хв.',
      settingsSaveBtn: 'Зберегти графік',
      settingsSavingBtn: 'Збереження…',
      settingsCancelBtn: 'Скасувати',
      settingsSaveError: 'Не вдалося зберегти налаштування — перевірте значення й повторіть.',
      settingsBoardStyleTitle: 'Стиль дошки',
      settingsBoardStyleHint: 'Застосовується миттєво на всіх аренах цього пристрою.',
      settingsBoardThemesLabel: 'Тема дошки (9 палітр)',
      settingsBoardFrameLabel: 'Тип рамки',
      settingsBoardFrameLabels: {
        tray: '3D-лоток',
        slab: 'Плита',
      },
      settingsBoardThemeLabels: buildBoardThemeLabels('uk'),
      weekdayShortNames: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'],
      weekdayFullNames: [
        'Понеділок',
        'Вівторок',
        'Середа',
        'Четвер',
        'Пʼятниця',
        'Субота',
        'Неділя',
      ],
      badgeCabinetAria: 'Кабінет відзнак',
      badgeCabinetTitle: 'Кабінет відзнак',
      badgeCabinetSubtitle: (unlocked, total) => `Відкрито ${unlocked} / ${total} відзнак`,
      badgeCabinetLoading: 'Завантаження телеметрії серії та 32 відзнак…',
      badgeCabinetLoadError: 'Не вдалося завантажити зведення досягнень.',
      badgeCabinetRetryBtn: 'Повторити',
      badgeCabinetSummaryAria: 'Зведення серії та тижневого ритму',
      badgeCabinetFiltersAria: 'Фільтр відзнак за категорією та рангом',
      badgeFamilyFilterAria: 'Фільтр за категорією відзнак',
      badgeRankFilterAria: 'Фільтр за рангом відзнак',
      badgeFamilyLabels: {
        ALL: 'Усі категорії',
        PHASE_GATE: 'Рубежі етапів',
        COGNITIVE_SKILL: 'Когнітивні 5D',
        CONTINUITY_PROCESS: 'Процес і майстерність',
        STREAK_CADENCE: 'Серія та ритм',
      },
      badgeFamilyShortLabels: {
        PHASE_GATE: 'Рубіж',
        COGNITIVE_SKILL: '5D-навичка',
        CONTINUITY_PROCESS: 'Процес',
        STREAK_CADENCE: 'Серія',
      },
      badgeRankLabels: {
        ALL: 'Усі ранги',
        BRONZE: 'Бронза',
        SILVER: 'Срібло',
        GOLD: 'Золото',
        MASTER: 'Майстер',
      },
      badgeRankShortLabels: {
        BRONZE: 'Бронза',
        SILVER: 'Срібло',
        GOLD: 'Золото',
        MASTER: 'Майстер',
      },
      badgeUnlockedLabel: 'Отримано',
      badgeLockedLabel: 'Закрито',
      badgeProgressLabel: (current, target) => `${current} / ${target}`,
      badgeComingInV030: 'Скоро у v0.3.0',
      badgeComingInRelease: (release) => `Скоро у ${release}`,
      badgeEmptyTitle: 'За вибраними фільтрами категорії та рангу відзнак не знайдено.',
      badgeResetFiltersBtn: 'Скинути фільтри',
      badgeMatchesCount: (shown, total) => `Показано ${shown} із ${total} відзнак`,
      summaryActiveDaysLabel: 'Активні дні',
      summaryRestDaysLabel: 'Вихідні',
    },
    woodpecker: {
      stripAria: 'Прогрес стиснення 7 циклів Етапу 5',
      stripTitle: 'Стиснення 7 циклів (700 задач)',
      dashboardSubtitle: 'Базова колода 700 задач · Цикли 1–7 стиснення (28 дн → 6 год)',
      dashboardLoading: 'Завантаження циклів Вудпекера та черги вузьких місць…',
      dashboardLoadError: 'Не вдалося завантажити цикли Вудпекера із сервера.',
      dashboardRetryBtn: 'Повторити',
      dashboardRefreshBtn: 'Оновити',
      cyclesRailAria: 'Цикли Вудпекера з 1 по 7',
      cycleLabel: (cycleNum) => `Цикл ${cycleNum}`,
      cycleShortLabel: (cycleNum) => `Ц${cycleNum}`,
      cycleProgressChip: (cycleNum, done, total) => `Ц${cycleNum} · ${done}/${total}`,
      cycleWindowTag: (duration, factor) => `${duration} · ${factor}×`,
      cycleStatusLabels: {
        not_started: 'Не розпочато',
        in_progress: 'У процесі',
        completed: 'Завершено',
        expired: 'Час вичерпано',
      },
      metricsSectionAria: 'Метрики стиснення швидкості циклів Вудпекера',
      kpiCycle1Baseline: 'База Циклу 1',
      kpiBestCompression: 'Найкраще прискорення',
      kpiSingleDayGate: 'Одноденний >=85%',
      kpiWindowCountdown: 'Таймер вікна',
      kpiPending: 'Очікується',
      kpiVerifiedBadge: 'Підтверджено ✓',
      kpiPendingBadge: 'Рубіж Циклу 6/7',
      kpiCheckpointsLabel: (saved) => `${saved} збережених батчів`,
      compressionChartTitle: 'Стиснення швидкості та точність (Цикли 1–7)',
      compressionChartAria: 'Графік стиснення швидкості для циклів 1–7',
      compressionRatioValue: (ratio) => `${ratio.toFixed(2)}×`,
      targetAccuracyLine: (pct) => `Ціль >= ${pct}%`,
      strk06ExemptBadge: 'Виняток спринту',
      strk06ExemptNote:
        'Одноденні спринти Циклів 6 і 7 надсилають sessionType="woodpecker_sprint" — без блокування 90-хвилинним лімітом втоми.',
      startCycleBtn: (cycleNum) => `Почати Цикл ${cycleNum} →`,
      resumeCycleBtn: (cycleNum, done, total) => `Продовжити Цикл ${cycleNum} (${done}/${total}) →`,
      restartCycleBtn: (cycleNum) => `Перезапустити Цикл ${cycleNum} →`,
      cycle1BatchPrompt: 'Блоки базової колоди Циклу 1 (700 задач):',
      bottleneckSectionAria: 'Динамічна черга вузьких місць Вудпекера',
      bottleneckTitle: 'Динамічна черга вузьких місць',
      bottleneckSubtitle: 'Автоматично збирається з помилок, найповільніших 15% та задач >15с.',
      bottleneckEmptyDesc:
        'Завершіть перший батч із 25 задач у Циклі 1, щоб сформувати персональну чергу вузьких місць.',
      bottleneckSlowMissedLabel: (count) => `WP-5.2.2 Повільні 15% + Помилки: ${count}`,
      bottleneckOutliersLabel: (count) => `WP-5.3.3 Задачі >15с: ${count}`,
      bottleneckSourceCycle: (cycleNum) => `Джерело телеметрії: Цикл ${cycleNum}`,
      launchBottleneck522Btn: 'Запустити WP-5.2.2 Повтор →',
      launchOutliers533Btn: 'Запустити WP-5.3.3 Бліц >15с →',
      cardBottleneck522Chip: (count) => `Черга: ${count}`,
      cardBottleneck533Chip: (count) => `>15с: ${count}`,
      cardRapidAuditChip: (done, target) => `${done}/${target}`,
      cardSingleDayVerifiedChip: '✓ Ц6/7 >=85%',
      cardSingleDayLockedChip: 'Ц6/7 >=85%',
      openPracticeBtn: 'Відкрити практику →',
      previewPracticeBtn: 'Огляд практики →',
      arenaAria: 'Арена стиснення методу Вудпекера (Етап 5)',
      boardAria: 'Тактична дошка методу Вудпекера (Етап 5)',
      cycleBadge: (cycleNum, duration) => `Цикл ${cycleNum} · ${duration}`,
      bottleneck522Badge: 'Черга вузьких місць (15% + помилки)',
      bottleneck533Badge: 'Бліц «липких» задач (>15с)',
      bottleneckLiveSourceNote: (missed, slow, outliers) =>
        `Жива черга телеметрії: ${missed} помил. · ${slow} повіл. 15% · ${outliers} >15с.`,
      bottleneckFallbackSourceNote:
        'Використано калібрований порядок каталогу — завершіть батчі Циклу 1 для персоналізації.',
      priorSolveTimeBadge: (secText) => `Раніше: ${secText}`,
      progressBadge: (current, total) => `Задача ${current}/${total}`,
      deckResumedBadge: (resumedCount, deckSize) => `Відновлено ${resumedCount}/${deckSize}`,
      batchBufferLabel: (pending, batchSize, saved) =>
        `Батч ${pending}/${batchSize} · ${saved} збер.`,
      checkpointNowBtn: 'Зберегти батч',
      checkpointSavingBtn: 'Збереження…',
      antiGuessBanner: (secText, penaltyPts, streak) =>
        `Штраф за вгадування (-${penaltyPts} б.): помилковий хід за ${secText} (< 1.5с). Порахуйте варіант до кінця! (Серія ${streak})`,
      antiGuessStreakBanner: (streak, totalPenaltyPts) =>
        `Серія сліпого вгадування (${streak}× <1.5с)! Сповільніться та перевірте відповіді суперника (-${totalPenaltyPts} б. разом).`,
      antiGuessCountBadge: (count) => `Вгадування ${count}`,
      avgSolveLabel: (secText) => `Сер. ${secText}`,
      speedRatioBadge: (ratio) => `${ratio.toFixed(2)}× до Ц1`,
      zeroHintsLockedBadge: '0 підказок · Вудпекер',
      skipRevealBtn: 'Показати й пропустити',
      nextItemBtn: 'Наступна задача →',
      finishRunBtn: 'Завершити й зберегти →',
      restartRunBtn: 'Почати заново',
      solvedBanner: (moveSan, secText) => `Чисте рішення з 1-ї спроби (${moveSan}) за ${secText}!`,
      stepBanner: (playerSan, replySan) =>
        `${playerSan} — точно! Суперник відповідає ${replySan} — завершіть комбінацію.`,
      missedBanner: (moveSan, expectedUci) =>
        `Помилка (${moveSan}). Найкращий хід ${expectedUci} — додано до черги вузьких місць.`,
      resultPassedTitle: 'Спринт Вудпекера пройдено!',
      resultRetryTitle: 'Забіг Вудпекера збережено — продовжуйте стиснення',
      resultSummaryLine: (solved, total, accuracyPct, avgSec) =>
        `Розвʼязано ${solved}/${total} (${accuracyPct}%) · Сер. ${avgSec}/задачу`,
      resultSprintExemptConfirmed:
        'Застосовано виняток ліміту втоми для спринту (одноденний забіг зараховано).',
      resultPenaltyNote: (count, pts) =>
        `Штраф за вгадування: ${count}× промах <1.5с (-${pts} б.).`,
      transfer546Title: 'WP-5.4.6 · Бос переносу (нові задачі)',
      transfer546GateVerifiedBadge: 'Цикл 6/7 >=85% підтверджено ✓',
      transfer546GateLockedBadge: 'Потрібен Цикл 6/7 >=85%',
      transfer546BossBannerVerified:
        'Бос переносу · Цикл 6/7 >=85% підтверджено · Розвʼяжіть 26/30 (>=85%) за 10:00 (0 підказок), щоб відкрити Етап 6.',
      transfer546BossBannerLocked:
        'Рубіж Циклу 6/7 >=85% закрито: спершу пройдіть Цикл 6 (24 год) або Цикл 7 (6 год) із >=85% для офіційного випуску в Етап 6.',
      transfer546VerifyCycleBtn: 'Підтвердити Цикл 6/7 →',
      transfer546BossClockLabel: (formatted) => `Бос ${formatted}`,
      transfer542Banner: (bankedText) =>
        `Економія часу · 3:00 на сегмент · Заощаджено ${bankedText} · >=80% (8/10)`,
      transfer544Banner:
        'Спаринг Lv 7 (~1650) · Реалізуйте 5/6 (>=83.3%) під таймером 5:00 · 0 підказок',
      transfer545BannerTitle: 'Аудит швидкості й розрахунку (8 рапід-партій)',
      transfer545ProgressLine: (rapidCount, reviewCount, target) =>
        `Рапід: ${rapidCount}/${target} · Самоаналіз: ${reviewCount}/${target}`,
      transfer545LaunchRapidBtn: 'Почати Рапід 10+5 для аудиту',
      transferPhase6UnlockedBanner: 'Етап 6 (Школа майстерності Юсупова) відкрито!',
      transferOpenPhase6Btn: 'Відкрити Етап 6 у Дорожній карті →',
      transferBossLessonGateNote:
        'Офіційний випуск у Етап 6 та відзнака ACH-PH-07 вимагають ОДНОЧАСНО Цикл 6/7 >=85% та 26/30 (>=85%) за 10:00 без підказок.',
    },
    exam: {
      arenaAria: 'Арена іспиту Етапу 6 (Школа Юсупова)',
      boardAria: 'Шахівниця іспиту майстерності',
      navigatorAria: 'Навігатор питань іспиту',
      breakdownAria: 'Післяіспитова 24-бальна розбивка з частковим заліком',
      cooldownBannerAria: 'Банер активного періоду очікування іспиту',
      zeroHintsBadge: '0 підказок · Іспит',
      clockLabel: (formatted) => `Іспит ${formatted}`,
      resumedSessionBadge: 'Сесію відновлено',
      bookTierBadge: (bookNumber, tierLabel) => `Книга ${bookNumber} · ${tierLabel}`,
      synthesisExamBadge: 'Синтез 24 задачі (1 б./задача)',
      grandGradBadge: 'Великий випуск · >=18/24 + 10 рапідів',
      colorTierLabels: {
        Orange: 'Помаранчевий',
        Blue: 'Синій',
        Green: 'Зелений',
      },
      colorTierTitles: {
        Orange: 'Помаранчевий рівень · Фундамент майстерності (Книги 1–3)',
        Blue: 'Синій рівень · Підсилення гри (Книги 4–6)',
        Green: 'Зелений рівень · Еволюція майстерності (Книги 7–9)',
      },
      colorTierBooksLabel: (startBook, endBook) => `Книги ${startBook}–${endBook}`,
      colorTierFilterAll: 'Усі рівні (54)',
      colorTierFilterAria: 'Фільтрувати Етап 6 за колірним рівнем Юсупова',
      bookGroupHeader: (bookNumber) => `Книга ${bookNumber}`,
      grandGradRoadmapTitle: 'ACH-PH-08 · Випуск зі Школи майстерності Юсупова',
      grandGradRoadmapModules: (mastered, total) => `Модулі ${mastered}/${total}`,
      grandGradRoadmapExam: (passed) =>
        passed ? 'YU-6.3.18 (>=18/24) ✓' : 'YU-6.3.18 (>=18/24) очікується',
      grandGradRoadmapRapid: (done, required) => `Анотовані рапіди ${done}/${required}`,
      grandGradUnlockedBadge: 'ACH-PH-08 Отримано ✓',
      grandGradPendingBadge: 'У процесі',
      progressBadge: (answered, total) => `${answered}/${total} відповід.`,
      questionSlotTitle: (slot, total, maxPts) =>
        `Питання ${slot}/${total} · Макс. ${maxPts} б.`,
      questionNavBtnAria: (slot, statusText) => `Питання ${slot} — ${statusText}`,
      navStatusAnswered: 'Відповідь записано',
      navStatusInProgress: 'У процесі',
      navStatusUnanswered: 'Без відповіді',
      navStatusPoints: (earned, max) => `${earned}/${max} б.`,
      answerRecordedBanner: (uciLine) =>
        `Відповідь записано (${uciLine}). Перейдіть до іншого питання або очистьте хід до здачі.`,
      continueLineBanner: (playerSan, replySan) =>
        `Зіграно ${playerSan} · Відповідь ${replySan} — введіть продовження варіанта.`,
      unansweredPromptHint:
        'Порахуйте повний варіант і зіграйте хід на дошці (0 підказок; оцінювання після здачі).',
      clearAnswerBtn: 'Очистити хід',
      prevQuestionBtn: '← Назад',
      nextQuestionBtn: 'Далі →',
      saveCheckpointBtn: 'Зберегти паузу',
      savingCheckpointBtn: 'Збереження…',
      resetSessionBtn: 'Скинути чернетку',
      submitExamBtn: (answered, total) => `Здати іспит (${answered}/${total})`,
      submittingExamBtn: 'Перевірка 24-бального іспиту…',
      cooldownBannerTitle: (days) => `Іспит на паузі (${days}-денне блокування)`,
      cooldownCountdownLine: (countdown, unlockDate) =>
        `Відкриється через ${countdown} (до ${unlockDate}).`,
      cooldownExplanation: (passPts, partialMin) =>
        `Частковий результат (${partialMin}–${passPts - 1}/24) запускає обовʼязкову паузу на повторення. Опрацюйте рекомендовані модулі нижче перед перескладанням.`,
      cooldownRemedialHeading: 'Рекомендовані уроки для повторення',
      cooldownReviewLessonBtn: 'Повторити картку уроку →',
      cooldownRoadmapChip: (countdown) => `Пауза ${countdown}`,
      resultPassedTitle: 'Іспит майстерності складено!',
      resultPassedPendingRapidTitle: 'Бал іспиту складено — завершіть 10 анотованих рапідів',
      resultCooldownTitle: (days) => `Частковий залік — пауза ${days} днів`,
      resultResetTitle: 'Нижче порогу часткового заліку — скидання блоку',
      pointsHeadline: (earned, max, score100) => `${earned} / ${max} б. (${score100}/100)`,
      creditSplitLine: (fullCount, partialCount, zeroCount) =>
        `Повний: ${fullCount} · Частковий: ${partialCount} · Нуль: ${zeroCount}`,
      resetNoticeTitle: 'Спрацювало обовʼязкове скидання блоку глав',
      resetNoticeBody: (count, partialMin) =>
        `Результат нижчий за ${partialMin}/24. Скинуто ${count} модул(ів) цього блоку для повторного глибокого опрацювання.`,
      resetStartFromBtn: (code) => `Почати заново з ${code} →`,
      grandGradPendingRapidNote: (done, required) =>
        `Випускний іспит набрав >=18/24 без штрафу паузи! Завершіть ще ${required - done} анотованих рапід-партій (${done}/${required}), щоб отримати випуск.`,
      grandGradAchievedBanner: 'Відзнаку «Випускник Школи майстерності» отримано!',
      breakdownHeading: '24-бальна розбивка з частковим заліком',
      breakdownRowPoints: (earned, max) => `${earned}/${max} б.`,
      breakdownSubmittedLabel: 'Ваш варіант',
      breakdownSolutionLabel: 'Еталон',
      breakdownUnansweredLabel: 'Без відповіді',
      breakdownInspectBtn: 'Огляд',
      breakdownRemedialBtn: (code) => `Повторити ${code}`,
      lockedPreviewNote:
        'Іспит оцінено локально у попередньому перегляді — відкрийте попередні модулі для офіційного заліку.',
      retrySubmitBtn: 'Повторити здачу',
      retakeExamBtn: 'Перескласти іспит',
      nextModuleBtn: 'Наступний модуль →',
      backToRoadmapBtn: '← Етап 6 у карті',
      lessonCooldownTitle: (countdown) => `Іспит на паузі (залишилось ${countdown})`,
      lessonCooldownDesc:
        'Повторіть цю картку теорії та суміжні розділи, доки триває вікно очікування.',
      lessonGrandGradTitle: 'YU-6.3.18 · Подвійний шлюз Великого випуску',
      lessonGrandGradDesc: (done, required) =>
        `Потрібно >=18/24 на 180-хвилинному іспиті (24 задачі) ТА ${done}/${required} анотованих рапід-партій (STRK-08) для ACH-PH-08.`,
    },
    toasts: {
      signedIn: 'Вхід виконано як локальний тестер (офлайн-режим).',
      signedInGoogle: (email) => `Вхід через Google виконано: ${email}.`,
      signedOut: 'Вихід виконано на екран входу.',
      aidToggled: (label, enabled) => `${label}: ${enabled ? 'УВІМК' : 'ВИМК'}`,
      langSwitched: 'Мову інтерфейсу змінено на українську (UK).',
      personaSwitched: (name) => `Стиль тренера змінено на «${name}».`,
      levelChanged: (level) => `Складність спарингу змінено на Lv${level}.`,
      pulseSubmitted: '5-секундний відгук збережено!',
      pulseError: 'Не вдалося зберегти відгук — спробуйте ще раз.',
      gameSaved: '5D-картку збережено у вашому профілі!',
      gameSaveError: 'Не вдалося зберегти підсумок партії — спробуйте ще раз.',
      reactionSaved: (label) => `Відгук збережено: ${label}`,
      reactionError: 'Не вдалося зберегти відгук — перевірте зʼєднання.',
      coachExplained: 'Тренер додав пояснення у стрічку.',
      coachError: 'Пояснення тренера тимчасово недоступне.',
      coachArrowsShown: 'Стрілки тренера показано на дошці.',
      coachArrowsNone: 'Для цього коментаря немає тактичних стрілок.',
      deliveryModeChanged: (mode) =>
        mode === 'debrief'
          ? 'Режим тренера: Після гри (без переривань під час партії).'
          : 'Режим тренера: Наживо (коментарі під час гри).',
      engineHint: (moveSan, moveUci) =>
        moveSan ? `Підказка: ${moveSan} (${moveUci})` : `Підказка: ${moveUci}`,
      engineNoMoves: 'У цій позиції немає легальних ходів.',
      engineError: 'Помилка рушія підказки — спробуйте ще раз.',
      blunderDetected: (moveSan) =>
        `Позіх на ході ${moveSan} — натисніть «Назад», щоб переходити.`,
      rewindSuccess: (moveSan) =>
        moveSan ? `Хід ${moveSan} скасовано.` : 'Попередню позицію відновлено.',
      rewindUnavailable: 'Поки що нічого скасовувати.',
      newGameStarted: 'Розпочато нову партію вуличного спарингу.',
      aiError: 'Збій рушія тренера — натисніть «Назад» або спробуйте знову.',
      lessonMicroCheckSolved: (moveSan) => `Мікро-перевірку виконано ходом ${moveSan}!`,
      lessonMicroCheckRetry: (moveSan) =>
        `Хід ${moveSan} не збігається з ціллю — перегляньте стрілку підказки та спробуйте ще.`,
      lessonBoardReset: 'Навчальну дошку скинуто до початкової позиції.',
      sandboxSessionSaved: (score, stars) =>
        `Результат збережено: ${score}/100 (${stars}★)!`,
      sandboxSessionLockedPreview:
        'Перегляд завершено — відкрийте попередні модулі для офіційного збереження.',
      sandboxSessionError: 'Не вдалося зберегти результат вправи — спробуйте ще раз.',
      sandboxRestarted: 'Міні-гру скинуто до початкової позиції.',
      sandboxHangDetected: (moveSan) =>
        `Незахищена фігура після ${moveSan} — натисніть «Назад» або прикрийте її!`,
      sandboxGemCollected: (collected, total) =>
        `Самоцвіт зібрано (${collected}/${total})!`,
      sandboxTimeExpired: 'Час вичерпано — почніть вправу спочатку.',
      puzzleSolved: (moveSan) => `Задачу розвʼязано ходом ${moveSan}!`,
      puzzleCorrectStep: (playerSan, replySan) =>
        `${playerSan} — правильно! Суперник відповідає ${replySan}.`,
      puzzleWrongRetry: (moveSan) => `${moveSan} не влучає в тактику — спробуйте інший хід.`,
      puzzleDiagnosticMissed: (moveSan) =>
        `Хід ${moveSan} помилковий — збережено у Сховище помилок.`,
      puzzleHintRevealed: 'Підказку відкрито (1/1 використано для цієї задачі).',
      puzzleItemTimedOut: 'Час на задачу вичерпано — додано до Сховища помилок.',
      puzzleModuleTimedOut: 'Час діагностики вичерпано — підрахунок результатів.',
      puzzleVaultFlagged: (flagged) =>
        flagged
          ? 'Задачу позначено для повторення у Сховищі помилок.'
          : 'Ручну позначку Сховища помилок знято.',
      puzzleSessionSaved: (score, stars, passed) =>
        passed
          ? `Модуль пройдено: ${score}/100 (${stars}★)!`
          : `Сесію збережено: ${score}/100 (${stars}★) — ворота скинуто.`,
      puzzleSessionLockedPreview:
        'Перегляд оцінено локально — відкрийте попередні модулі для офіційного заліку.',
      puzzleSessionError: 'Не вдалося зберегти сесію задач — спробуйте ще раз.',
      puzzleRestarted: 'Набір задач розпочато спочатку.',
      endgameStreakReset: (brokenAt, required) =>
        `Серію скинуто до 0/${required} після помилки в раунді ${brokenAt + 1}.`,
      endgamePhase4Unlocked: (score, stars) =>
        `Боса Етапу 3 пройдено (${score}/100, ${stars}★) — Етап 4 (Дисбаланси) відкрито!`,
      imbalanceCommittedSolved: (points) => `План підтверджено точно: ${points}/100!`,
      imbalanceCommittedMissed: (points, tacticalBlunder) =>
        tacticalBlunder
          ? `План спростовано тактично (${points}/100) — перевірте червону стрілку.`
          : `Діагностику треба уточнити (${points}/100) — дивіться еталон нижче.`,
      imbalanceItemTimedOut: 'Таймер 60с вичерпано — зафіксовано 0/100.',
      imbalanceHintRevealed: 'Стратегічну підказку й ключові поля відкрито (-10 б.).',
      imbalanceBoardMoveMatched: (moveSan, optionLetter) =>
        `Хід ${moveSan} на дошці обрав План ${optionLetter}.`,
      imbalanceBoardMoveSelected: (moveSan) =>
        `Хід ${moveSan} підготовлено для перевірки тактичної безпеки.`,
      imbalanceBossCleared: (score, stars) =>
        `Боса Етапу 4 IM-4.4.6 опановано (${score}/100, ${stars}★)!`,
      vaultGraduated: 'Задачу випущено зі Сховища помилок (2/2 чистих розвʼязання)!',
      vaultProgressSaved: (streak, target) =>
        `Чистий розвʼязок збережено! Серія закріплення ${streak}/${target}.`,
      vaultRetryNeeded: 'Помилка — серію скинуто до 0/2 у Сховищі помилок.',
      vaultSaveError: 'Не вдалося оновити Сховище помилок — спробуйте ще раз.',
      copiedFen: 'FEN скопійовано у буфер обміну.',
      copiedPgn: 'PGN-транскрипт скопійовано у буфер обміну.',
      copyFailed: 'Буфер обміну недоступний у цьому браузері.',
      adminRefreshed: 'Панель відгуків оновлено.',
      settingsSaved: 'Графік тренувань і відпочинку збережено!',
      settingsSaveError: 'Не вдалося зберегти графік — спробуйте ще раз.',
      badgeUnlockedSingle: (title) => `Отримано відзнаку: ${title}!`,
      badgeUnlockedMultiple: (firstTitle, extraCount) =>
        `Отримано «${firstTitle}» (та ще +${extraCount})!`,
      rapidStarted: (tc, level) => `Розпочато Рапід-тренування ${tc} проти Lv${level}.`,
      rapidLevelChanged: (level, eloLabel) =>
        `Суперника Рапіду змінено на Lv${level} (${eloLabel}).`,
      rapidTimeControlChanged: (tc) => `Контроль часу Рапіду змінено на ${tc}.`,
      rapidClockPaused: (paused) =>
        paused ? 'Годинник Рапіду на паузі.' : 'Годинник Рапіду відновлено.',
      rapidFlagWhite: 'Час вичерпано — ваш годинник Рапіду впав (00:00).',
      rapidFlagBlack: 'У суперника вичерпався час — перемога за вами!',
      rapidResigned: (moveNum) =>
        `Партію здано на ${moveNum}-му ході. Збережіть 5D-картку для запису телеметрії.`,
      rapidResignedEarly: (moveNum) =>
        `Рання здача на ${moveNum}-му ході (< 15) — не зараховується для STRK-07.`,
      rapidSavedQualified: (tc, moves) =>
        `Рапід ${tc} збережено (${moves} ходів · STRK-07 зараховано)!`,
      rapidSavedUnqualified: (tc, moves) =>
        `Рапід ${tc} збережено (${moves} ходів · <30 ходів або рання здача для STRK-07).`,
      rapidRewindDisabled: 'Скасування ходу вимкнено в живому Рапід-тренуванні.',
      selfReviewSavedQualified:
        'Самостійний аналіз збережено (STRK-08 зараховано)! Розбір рушія відкрито.',
      selfReviewSavedDraft:
        'Самоаналіз збережено! Додайте >=200 слів або >=3 варіанти до рушія для STRK-08.',
      selfReviewSavedAfterEngine:
        'Нотатки збережено (після відкриття рушія — без заліку STRK-08).',
      selfReviewSaveError: 'Не вдалося зберегти самоаналіз — спробуйте ще раз.',
      engineDebriefUnlockedEarly:
        'Розбір рушія відкрито заздалегідь — нотатки тепер не зарахуються для STRK-08.',
      move12Enabled: (triggerMove) =>
        `Протокол IM-4.4.5 активний — годинник рапіду стане на паузу на ${triggerMove}-му ході.`,
      move12Disabled: 'Протокол оцінки на 12-му ході вимкнено для цієї партії.',
      move12TriggerMoveChanged: (triggerMove) =>
        `Паузу протоколу IM-4.4.5 встановлено на ${triggerMove}-й хід.`,
      move12CheckinOpened: (moveNum) =>
        `Досягнуто ${moveNum}-го ходу — годинник рапіду на паузі (60с) для оцінки дисбалансів.`,
      move12CheckinLogged: (count) =>
        `Оцінку на 12-му ході збережено (${count} дисбаланс.) — прив’язано до Самоаналізу.`,
      move12CheckinDismissed: 'Оцінку на 12-му ході закрито — годинник рапіду відновлено.',
      move12CheckinTimedOut: '60-секундне вікно оцінки завершено — годинник рапіду відновлено.',
      phase5Unlocked: 'Подвійний шлюз ACH-PH-04 виконано — Етап 5 Вудпекера відкрито!',
      woodpeckerBatchSaved: (accepted, cycleNum, completed, total) =>
        `Чекпоїнт Циклу ${cycleNum} збережено (+${accepted} · ${completed}/${total}).`,
      woodpeckerBatchError: 'Не вдалося зберегти батч Вудпекера — повторіть синхронізацію.',
      woodpeckerCycleCompleted: (cycleNum, accuracyPct) =>
        `Цикл ${cycleNum} Вудпекера завершено з точністю ${accuracyPct}%!`,
      woodpeckerBlindGuessWarning: (secText, penaltyPts) =>
        `Захист від вгадування: помилка за ${secText} (<1.5с, -${penaltyPts} б.).`,
      woodpeckerBlindGuessStreakAlert: (streak) =>
        `Сповільніться! ${streak} швидкі помилки (<1.5с) поспіль — рахуйте варіант повністю.`,
      woodpeckerSessionSaved: (score, stars, sprintExempt) =>
        sprintExempt
          ? `Спринт Циклу 6/7 збережено (${score}/100, ${stars}★ · виняток STRK-06)!`
          : `Забіг Вудпекера збережено: ${score}/100 (${stars}★)!`,
      woodpeckerSessionLockedPreview:
        'Батч Вудпекера збережено — відкрийте попередні модулі Етапу 5 для офіційного заліку.',
      woodpeckerSessionError: 'Не вдалося зберегти сесію Вудпекера — спробуйте ще раз.',
      woodpeckerBossClockExpired:
        '10-хвилинний таймер Боса переносу вичерпано — підрахунок результатів.',
      woodpeckerSegmentTimedOut:
        'Таймер сегмента вичерпано — переходьте до наступної позиції.',
      woodpeckerPhase6Unlocked: (score, stars) =>
        `Боса WP-5.4.6 пройдено (${score}/100, ${stars}★) — Етап 6 (Юсупов) відкрито!`,
      examCheckpointSaved: (answered, total) =>
        `Чекпоїнт іспиту збережено (${answered}/${total} відповідей).`,
      examCheckpointError: 'Не вдалося синхронізувати чекпоїнт іспиту — чернетку збережено локально.',
      examSessionReset: 'Збережену чернетку іспиту очищено.',
      examClockExpired: 'Час іспиту вичерпано (00:00:00) — передаємо відповіді на 24-бальну перевірку.',
      examPassed: (points, maxPoints, stars) =>
        `Іспит майстерності складено: ${points}/${maxPoints} б. (${stars}★)!`,
      examCooldownApplied: (points, maxPoints, days) =>
        `Частковий результат (${points}/${maxPoints} б.) — застосовано ${days}-денну паузу.`,
      examBlockResetApplied: (points, maxPoints, resetCount) =>
        `Результат іспиту ${points}/${maxPoints} б. — скинуто ${resetCount} модул(ів) блоку.`,
      examGrandGradPendingRapid: (points, maxPoints) =>
        `Іспит YU-6.3.18 складено (${points}/${maxPoints} б.)! Дограйте 10 анотованих рапідів для ACH-PH-08.`,
      examCooldownBlocked: (countdown) =>
        `Іспит заблоковано на паузі (залишилось ${countdown}).`,
      examLockedPreview:
        'Іспит оцінено локально — відкрийте попередні модулі Етапу 6 для офіційного заліку.',
      examSubmitError: 'Не вдалося перевірити іспит — повторіть відправку.',
      routeNotices: {
        missingGame: 'Партію не знайдено — повернення на ігрову арену.',
        missingModule: 'Навчальний модуль не знайдено — повернення до дорожньої карти.',
        unknownRoute: 'Сторінку не знайдено — повернення на ігрову арену.',
      },
    },
    diary: {
      navDiary: 'Щоденник партій',
      viewAria: 'Щоденник анотованих рапід-партій',
      title: 'Щоденник партій',
      subtitle: (total) => `${total} анотованих`,
      summaryAria: 'Зведення прогресу щоденника партій',
      filtersAria: 'Фільтри щоденника партій',
      listAria: 'Список анотованих партій',
      paginationAria: 'Пагінація щоденника партій',
      kpiTotalLabel: 'Анотовано',
      kpiQualifiedLabel: 'Залікові',
      kpiQualifiedProgress: (count, goal) => `${count}/${goal} залікових`,
      kpiMove12Label: 'Оцінки (Хід 12)',
      kpiMove12Progress: (count, goal) => `${count}/${goal} з аналізом`,
      modeFilterAria: 'Фільтр анотованих партій за режимом',
      modeLabels: {
        all: 'Усі режими',
        rapid_training: 'Рапід-тренування',
        sparring: 'Спаринг',
      },
      qualifiedOnlyBtn: 'Лише залікові',
      imbalanceFilterLabel: 'Дисбаланс (хід 12)',
      imbalanceAllOption: 'Усі 7 дисбалансів Сільмана',
      resetFiltersBtn: 'Скинути фільтри',
      matchesCount: (shown, total) => `Показано ${shown} із ${total} анотованих партій`,
      loading: 'Завантажуємо ваш щоденник партій...',
      loadError: 'Не вдалося завантажити щоденник партій. Спробуйте ще раз.',
      retryBtn: 'Повторити',
      emptyTitle: 'Ще немає анотованих партій',
      emptyDesc:
        'Зіграйте рапід-партію (15+10 або 10+5), заповніть перевірку на 12-му ході та збережіть самостійний розбір до ввімкнення рушія.',
      emptyFilteredTitle: 'Жодна анотована партія не відповідає фільтрам.',
      startRapidCta: 'Грати рапід 15+10 (Хід 12)',
      openBadgesBtn: 'Нагороди',
      qualifiedBadge: 'Залік',
      earlyRevealBadge: 'Рушій відкрито раніше',
      move12SectionLabel: 'Дисбаланси на 12-му ході',
      turningPointsSectionLabel: 'Переломні моменти',
      notesSectionLabel: 'Самостійні нотатки',
      highlightMoveLabel: 'Найкращий хід',
      wordCountLabel: (words) => `${words} сл.`,
      variationCountLabel: (count) => `${count} вар.`,
      movesCountLabel: (moves) => `${moves} ход.`,
      resultLabels: {
        win: 'Перемога',
        loss: 'Поразка',
        draw: 'Нічия',
      },
      openScorecardBtn: '5D-картка',
      editReviewBtn: 'Редагувати розбір',
      expandNotesBtn: 'Читати повністю',
      collapseNotesBtn: 'Згорнути',
      loadMoreBtn: 'Завантажити ще партії',
      loadingMoreBtn: 'Завантаження...',
    },
    editorial: {
      brandTitle: 'JODA CHESS',
      bottomNavAria: 'Основна навігація',
      tabHub: 'ХАБ',
      tabRoadmap: 'КАРТА',
      tabPlay: 'ГРАТИ',
      backToHubAria: 'Назад до хабу',
      avatarMenuAria: (name) => `Меню акаунта (${name})`,
      navHub: 'Хаб',
      hubAria: 'Головний дашборд JodaChess',
      hubHeading: 'ДАШБОРД',
      hubSubtitle: 'Системна шахова майстерність щодня.',
      hubSkillIndexLabel: 'ЗАГАЛЬНИЙ ІНДЕКС НАВИЧОК',
      hubStatusActive: 'АКТИВНИЙ',
      hubViewRadarCta: 'ПЕРЕГЛЯНУТИ 5D-РАДАР →',
      hubClashReplayAria: 'Змінити фігури зіткнення',
      hubStatGames: 'ПАРТІЇ',
      hubStatWins: 'ПЕРЕМОГИ',
      hubStatDraws: 'НІЧИЇ',
      hubStatLosses: 'ПОРАЗКИ',
      hubEpicsHeading: 'ЕПІКИ ПРОГРАМИ',
      hubSwipeHint: 'ГОРТАЙТЕ →',
      hubPhasePrefix: (order) => `ЕТАП ${order}`,
      hubSparringTitle: 'AI-СПАРИНГ →',
      hubSparringSubtitle: 'Адаптивна партія з рушієм • Тактичні підказки',
      hubRadarModalTitle: '5D-РАДАР НАВИЧОК',
      hubRadarCloseAria: 'Закрити 5D-радар',
      hubRadarEmptyNote: 'Зіграйте першу партію, щоб сформувати ваш 5D-профіль.',
      hubLoadError: 'Не вдалося завантажити епіки програми.',
      hubRetryBtn: 'Повторити',
      roadmapNextBadge: 'ДАЛІ',
      roadmapPlayLessonCta: 'ПОЧАТИ УРОК →',
      roadmapPreviewLessonCta: 'ПЕРЕГЛЯД УРОКУ →',
      roadmapStatusLabels: {
        locked: 'ЗАБЛОКОВАНО',
        unlocked: 'АКТИВНИЙ',
        in_progress: 'АКТИВНИЙ',
        cooldown: 'ПАУЗА',
        mastered: 'ПРОЙДЕНО',
      },
      roadmapPhaseSwitcherAria: 'Змінити етап програми',
      roadmapPhaseSwitcherTitle: 'ОБЕРІТЬ ЕТАП',
      roadmapGateInfoAria: 'Умови проходження та статистика',
      roadmapGateInfoTitle: 'УМОВИ МОДУЛЯ',
      roadmapGateInfoCloseAria: 'Закрити умови модуля',
      roadmapMapAria: '3D ізометрична карта уроків',
      roadmapTileAria: (lessonNumber, title, statusLabel, stars) =>
        `Урок ${lessonNumber}: ${title} — ${statusLabel}, ${stars} із 3 зірок`,
      roadmapWoodpeckerDrawerBtn: 'ЦИКЛИ ТА МЕТРИКИ ▸',
      roadmapWoodpeckerDrawerClose: 'Закрити панель циклів',
      roadmapWoodpeckerSprintExempt: 'Без денного ліміту',
      roadmapWoodpeckerSprintExemptNote:
        'Одноденні спринти Циклів 6 і 7 не обмежені 90-хвилинним денним лімітом втоми.',
      roadmapWoodpeckerBatchLabel: (batchNum, rangeLabel) => `Батч ${batchNum} (${rangeLabel})`,
      roadmapWoodpeckerBottleneckReDrillBtn: 'Повтор складних задач',
      roadmapWoodpeckerOutliersReDrillBtn: 'Повтор повільних (>15с)',
      roadmapGraduationDrawerBtn: 'ВИПУСК ▸',
      roadmapGraduationDrawerClose: 'Закрити панель випуску',
      roadmapGraduationTitle: 'Випуск зі школи майстерності',
      roadmapGraduationExamLabel: (passed) =>
        passed ? 'Фінальний іспит: Складено ✓' : 'Фінальний іспит: Очікує',
      roadmapYusupovBooksRange: (start, end) => `Книги ${start}–${end}`,
      playModeSparringTitle: 'AI-СПАРИНГ',
      playModeRapidTitle: (tc) => `РАПІД ${tc}`,
      playModeSwitcherAria: 'Змінити режим або рівень',
      playModeSwitcherTitle: 'РЕЖИМ ТА РІВЕНЬ',
      playLevelLabel: 'Рівень суперника',
      playEvalAria: (evalText) => `Оцінка позиції ${evalText}`,
      playCoachNoteTitle: 'НОТАТКА ТРЕНЕРА',
      playCoachExpandAria: 'Розгорнути нотатку тренера',
      playCoachCollapseAria: 'Згорнути нотатку тренера',
      playMatLabel: (diff) => `Мат: ${diff > 0 ? `+${diff}` : String(diff)}`,
      playMoveCounter: (move) => `Хід ${move}`,
      playBackBtn: 'Назад',
      playResetBtn: 'Скинути',
      lessonHeaderSubtitle: (tabLabel, phaseOrder) => `${tabLabel} · Етап ${phaseOrder}`,
      lessonConceptStepper: (current, total) => `КОНЦЕПТ ${current} / ${total}`,
      lessonConceptExpandAria: 'Розгорнути картку концепту',
      lessonConceptCollapseAria: 'Згорнути картку концепту',
      lessonStartPracticeCta: 'Почати практику →',
      lessonBackToLessonCta: '← Урок',
      lessonMicroCheckPrefix: 'Мікро-перевірка:',
      lessonMove12Title: 'Оцінка на 12-му ході',
      lessonMove12Progress: (done, target) => `Оцінки Рапід Х12: ${done}/${target}`,
      lessonWpAuditTitle: 'Аудит швидкості (8 рапід-партій)',
      lessonWpAuditProgress: (rapid, reviews, target) =>
        `Рапід-партії: ${rapid}/${target} · Самоаналіз: ${reviews}/${target}`,
      lessonWpBossNote:
        'Випуск у Етап 6 вимагає Цикл 6/7 >=85% та 26/30 (>=85%) за 10:00 без підказок.',
      lessonGrandGradTitle: 'Подвійний шлюз Великого випуску',
      lessonGrandGradDesc: (done, req) =>
        `Потрібно >=18/24 на 180-хвилинному іспиті (24 задачі) ТА ${done}/${req} анотованих рапід-партій.`,
      lessonRemedialBtn: (index) => `Повторити розділ ${index}`,
      sandboxHeaderSubtitle: (tabLabel, engineLabel) => `${tabLabel} · ${engineLabel}`,
      puzzleHeaderSubtitle: (phaseOrder, modeLabel) => `Етап ${phaseOrder} · ${modeLabel}`,
      hybridHeaderSubtitle: (phaseOrder, kindLabel) => `Етап ${phaseOrder} · ${kindLabel}`,
      drillMovesCompact: (moves) => `Ходів: ${moves}`,
      drillScoreCompact: (score) => `Бал: ${score}/100`,
      msgDeckAria: 'Повідомлення арени',
      msgDeckPrevAria: 'Новіше повідомлення',
      msgDeckNextAria: 'Старіше повідомлення',
      msgDeckScrubberAria: 'Прокрутка повідомлень арени',
      msgDeckCounterAria: (current, total) => `Повідомлення ${current} з ${total}`,
      msgDeckHintMove: (san) => `Рекомендований хід: ${san}`,
      imbalanceHeaderSubtitle: (phaseOrder, kindLabel) => `Етап ${phaseOrder} · ${kindLabel}`,
      woodpeckerHeaderSubtitle: (phaseOrder, modeLabel) => `Етап ${phaseOrder} · ${modeLabel}`,
      woodpeckerKpiSolved: 'РОЗВʼЯЗАНО',
      woodpeckerKpiAccuracy: 'ТОЧНІСТЬ',
      woodpeckerKpiAvg: 'СЕР.',
      examHeaderSubtitle: (bookNumber, tierLabel, zeroHintsLabel) =>
        `Книга ${bookNumber} · ${tierLabel} · ${zeroHintsLabel}`,
      examTargetPointsLabel: (passPts, maxPts) => `ЦІЛЬ ${passPts} / ${maxPts} Б.`,
      examQuestionPointsMeta: (slot, maxPts) => `№${slot} · ${maxPts} Б.`,
      examChapterLabel: (bookNumber, chapterNumber) => `Кн. ${bookNumber} · Розд. ${chapterNumber}`,
      vaultHeaderSubtitle: 'Черга інтервального повторення',
      vaultFilteredBadge: 'Фільтр ×',
      scorecardTabRadar: 'Радар',
      scorecardTabReview: 'Аналіз',
      scorecardOutcomeWin: 'ПЕРЕМОГА',
      scorecardOutcomeLoss: 'ПОРАЗКА',
      scorecardOutcomeDraw: 'НІЧИЯ',
      scorecardOutcomeComplete: 'ПАРТІЮ ЗАВЕРШЕНО',
      scorecardMovesMeta: (moves) => `${moves} ходів`,
      scorecardPlayAgainCta: 'Грати ще →',
      scorecardSelfReviewBottomBtn: 'Самоаналіз',
      scorecardRadarBottomBtn: '5D-радар',
      signinHeadline: 'Системна шахова майстерність',
      signinKicker: 'Доступ учасника',
      signinCardHeading: 'Продовжуйте тренування',
      badgeCabinetHeading: 'Кабінет відзнак',
      badgeCabinetSubKicker: 'Відзнаки майстерності',
      diarySubtitle: 'Журнал самостійного аналізу',
      diaryNewRapidCta: 'Новий рапід',
      diaryKpiAvg5d: 'Сер. 5D',
      adminSubtitle: (version) => `Панель ревʼю · v${version}`,
    },
  },
};
