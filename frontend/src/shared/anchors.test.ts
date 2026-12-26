import { describe, expect, it } from 'vitest';
import { ANCHORS } from './anchors';

describe('ANCHORS registry (RULE-BEM-ID)', () => {
  it('uses strict kebab-case BEM Block or Block__Element format without modifiers', () => {
    const bemRegex = /^[a-z][a-z0-9-]*(__[a-z][a-z0-9-]*)?$/;
    const values = Object.values(ANCHORS);

    for (const id of values) {
      expect(id).toMatch(bemRegex);
      expect(id).not.toContain('--');
    }

    expect(new Set(values).size).toBe(values.length);
  });

  it('includes all canonical structural landmarks from ARCHITECTURE.md', () => {
    expect(ANCHORS.hubView).toBe('hub-view');
    expect(ANCHORS.hubHeroCard).toBe('hub-view__hero');
    expect(ANCHORS.hubStatsStrip).toBe('hub-view__stats');
    expect(ANCHORS.hubEpicsCarousel).toBe('hub-view__epics');
    expect(ANCHORS.hubSparringCta).toBe('hub-view__sparring-cta');
    expect(ANCHORS.hubRadarModal).toBe('hub-radar-modal');
    expect(ANCHORS.signinView).toBe('signin-view');
    expect(ANCHORS.signinViewCard).toBe('signin-view__card');
    expect(ANCHORS.playArena).toBe('play-arena');
    expect(ANCHORS.appTopbar).toBe('app-topbar');
    expect(ANCHORS.editorialBottomNav).toBe('editorial-bottom-nav');
    expect(ANCHORS.playArenaHud).toBe('play-arena__hud');
    expect(ANCHORS.playArenaMaterialBar).toBe('play-arena__material-bar');
    expect(ANCHORS.playArenaCapturedStrip).toBe('play-arena__captured-strip');
    expect(ANCHORS.playArenaBoardBar).toBe('play-arena__board-bar');
    expect(ANCHORS.playArenaBoard).toBe('play-arena__board');
    expect(ANCHORS.playArenaArrows).toBe('play-arena__arrows');
    expect(ANCHORS.playArenaAdPill).toBe('play-arena__ad-pill');
    expect(ANCHORS.playArenaMove12Trigger).toBe('play-arena__move12-trigger');
    expect(ANCHORS.move12CheckinModal).toBe('move12-checkin-modal');
    expect(ANCHORS.move12CheckinPlan).toBe('move12-checkin-modal__plan');
    expect(ANCHORS.accountMenuPopover).toBe('account-menu-popover');
    expect(ANCHORS.coachCorner).toBe('coach-corner');
    expect(ANCHORS.coachCornerHeader).toBe('coach-corner__header');
    expect(ANCHORS.coachCornerEtudeBar).toBe('coach-corner__etude-bar');
    expect(ANCHORS.coachCornerFeed).toBe('coach-corner__feed');
    expect(ANCHORS.coachCornerBlunderAlert).toBe('coach-corner__blunder-alert');
    expect(ANCHORS.coachCornerFooter).toBe('coach-corner__footer');
    expect(ANCHORS.scorecardView).toBe('scorecard-view');
    expect(ANCHORS.scorecardViewRadar).toBe('scorecard-view__radar');
    expect(ANCHORS.scorecardViewSelfReview).toBe('scorecard-view__self-review');
    expect(ANCHORS.scorecardViewPulse).toBe('scorecard-view__pulse');
    expect(ANCHORS.adminFeedback).toBe('admin-feedback');
    expect(ANCHORS.adminFeedbackKpis).toBe('admin-feedback__kpis');
    expect(ANCHORS.adminFeedbackList).toBe('admin-feedback__list');
    expect(ANCHORS.roadmapDrawer).toBe('roadmap-drawer');
    expect(ANCHORS.roadmapDrawerPhaseList).toBe('roadmap-drawer__phase-list');
    expect(ANCHORS.roadmapDrawerTierList).toBe('roadmap-drawer__tier-list');
    expect(ANCHORS.roadmapDrawerModuleCard).toBe('roadmap-drawer__module-card');
    expect(ANCHORS.roadmapDrawerWoodpeckerStrip).toBe('roadmap-drawer__woodpecker-strip');
    expect(ANCHORS.roadmapDrawerWoodpeckerCycles).toBe('roadmap-drawer__woodpecker-cycles');
    expect(ANCHORS.roadmapDrawerWoodpeckerBottleneck).toBe('roadmap-drawer__woodpecker-bottleneck');
    expect(ANCHORS.roadmapZigzagViewport).toBe('roadmap-zigzag-viewport');
    expect(ANCHORS.roadmapWoodpeckerDrawer).toBe('roadmap-drawer__woodpecker-drawer');
    expect(ANCHORS.roadmapGraduationDrawer).toBe('roadmap-drawer__graduation-drawer');
    expect(ANCHORS.learnArena).toBe('learn-arena');
    expect(ANCHORS.learnArenaBoard).toBe('learn-arena__board');
    expect(ANCHORS.learnArenaArrows).toBe('learn-arena__arrows');
    expect(ANCHORS.learnArenaLesson).toBe('learn-arena__lesson');
    expect(ANCHORS.learnArenaMicrocheck).toBe('learn-arena__microcheck');
    expect(ANCHORS.learnArenaPractice).toBe('learn-arena__practice');
    expect(ANCHORS.learnArenaSandbox).toBe('learn-arena__sandbox');
    expect(ANCHORS.learnArenaSandboxStatus).toBe('learn-arena__sandbox-status');
    expect(ANCHORS.learnArenaEndgame).toBe('learn-arena__endgame');
    expect(ANCHORS.learnArenaImbalance).toBe('learn-arena__imbalance');
    expect(ANCHORS.learnArenaWoodpecker).toBe('learn-arena__woodpecker');
    expect(ANCHORS.learnArenaWoodpeckerStatus).toBe('learn-arena__woodpecker-status');
    expect(ANCHORS.learnArenaWoodpeckerBatchBar).toBe('learn-arena__woodpecker-batch-bar');
    expect(ANCHORS.learnArenaExam).toBe('learn-arena__exam');
    expect(ANCHORS.learnArenaExamNav).toBe('learn-arena__exam-nav');
    expect(ANCHORS.learnArenaExamBreakdown).toBe('learn-arena__exam-breakdown');
    expect(ANCHORS.examCooldownBanner).toBe('exam-cooldown-banner');
    expect(ANCHORS.learnArenaPuzzle).toBe('learn-arena__puzzle');
    expect(ANCHORS.learnArenaPuzzleStatus).toBe('learn-arena__puzzle-status');
    expect(ANCHORS.learnArenaTimer).toBe('learn-arena__timer');
    expect(ANCHORS.learnArenaResult).toBe('learn-arena__result');
    expect(ANCHORS.mistakeVault).toBe('mistake-vault');
    expect(ANCHORS.mistakeVaultList).toBe('mistake-vault__list');
    expect(ANCHORS.mistakeVaultBoard).toBe('mistake-vault__board');
    expect(ANCHORS.mistakeVaultArrows).toBe('mistake-vault__arrows');
    expect(ANCHORS.settingsModal).toBe('settings-modal');
    expect(ANCHORS.settingsModalBoardPanel).toBe('settings-modal__board-panel');
    expect(ANCHORS.settingsModalSchedulePanel).toBe('settings-modal__schedule-panel');
    expect(ANCHORS.settingsModalVisualAids).toBe('settings-modal__visual-aids');
    expect(ANCHORS.settingsModalPersona).toBe('settings-modal__persona');
    expect(ANCHORS.toastBanner).toBe('toast-banner');
  });
});
