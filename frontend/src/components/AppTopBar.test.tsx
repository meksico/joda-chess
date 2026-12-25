import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_SETTINGS } from '../domain/gamification';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import type { AppRoute } from '../shared/routes';
import type { GamificationSummaryResponse, UserSession } from '../shared/types';
import { AppChromeProvider, AppTopBar } from './AppTopBar';

const ADMIN_USER: UserSession = {
  uid: 'u1',
  email: 'admin@jodachess.local',
  displayName: 'Admin',
  isAdmin: true,
  settings: DEFAULT_USER_SETTINGS,
};

const REGULAR_USER: UserSession = {
  uid: 'u2',
  email: 'player@jodachess.local',
  displayName: 'Player',
  isAdmin: false,
  settings: DEFAULT_USER_SETTINGS,
};

const SUMMARY: GamificationSummaryResponse = {
  uid: 'u1',
  logicalDate: '2026-12-25',
  timezone: 'UTC',
  restDays: [6],
  dailyGoalMin: 20,
  fatigueCapMin: 90,
  streak: {
    uid: 'u1',
    currentDailyStreak: 4,
    longestDailyStreak: 7,
    totalActiveDays: 10,
    streakShieldsAvailable: 1,
    shieldsConsumedInRun: 0,
    shieldEarnedDates: [],
    pausedPeakStreak: 0,
    reboundWeekActive: false,
    reboundQualifiedDays: 0,
    reboundRestoredCount: 0,
    lastQualifiedLocalDate: '2026-12-25',
    lastEvaluatedLocalDate: '2026-12-25',
    weeklyCadenceStreak: 1,
    weeklyLoopRatio: {
      curriculumPct: 50,
      rapidPct: 30,
      reviewPct: 20,
      balanced: true,
      phase1GraceActive: false,
      totalActiveMinutes7d: 100,
    },
    dailyActiveMinutesToday: 25,
    fatigueWarningActive: false,
    fatigueCapReachedToday: false,
    distinctPhasesTouched: ['phase_1'],
    zeroHangPuzzleStreak: 0,
    bestZeroHangPuzzleStreak: 0,
    totalCalibratedPuzzlesSolved: 0,
    totalCalibratedPuzzlesCorrect: 0,
    validRapidGamesCount: 0,
    validSelfReviewsCount: 0,
    updatedAt: '2026-12-25T10:00:00Z',
  },
  unlockedCount: 5,
  totalBadges: 32,
  achievements: [],
};

function renderWithChrome(
  route: AppRoute,
  overrides?: {
    user?: UserSession;
    lang?: 'en' | 'uk';
    onNavigate?: (next: AppRoute) => void;
    onSelectLang?: (next: 'en' | 'uk') => void;
    onOpenSettings?: (tab?: 'board' | 'schedule') => void;
    onSignOut?: () => void;
  },
) {
  const lang = overrides?.lang ?? 'en';
  const onNavigate = overrides?.onNavigate ?? vi.fn();
  const onSelectLang = overrides?.onSelectLang ?? vi.fn();
  const onOpenSettings = overrides?.onOpenSettings ?? vi.fn();
  const onSignOut = overrides?.onSignOut ?? vi.fn();
  const lastPlayRoute: Extract<AppRoute, { name: 'play' }> = {
    name: 'play',
    mode: 'rapid_training',
    tc: '15+10',
    level: 4,
  };

  render(
    <AppChromeProvider
      value={{
        t: COPY[lang],
        lang,
        route,
        user: overrides?.user ?? ADMIN_USER,
        gamificationSummary: SUMMARY,
        lastPlayRoute,
        onNavigate,
        onSelectLang,
        onOpenSettings,
        onSignOut,
      }}
    >
      <AppTopBar leftSlot={<span>Left Context</span>} />
    </AppChromeProvider>,
  );

  return { onNavigate, onSelectLang, onOpenSettings, onSignOut, lastPlayRoute };
}

describe('AppTopBar & global navigation menu (#120)', () => {
  it('renders unified right block, 4 menu groups, removes 5D Scorecard/demo-game, and highlights active route', () => {
    const { onNavigate, lastPlayRoute } = renderWithChrome({
      name: 'learn',
      moduleId: 'mg_1_1_1',
      tab: 'lesson',
    });

    expect(document.getElementById(ANCHORS.appTopbar)).toHaveClass('arena-topbar');
    expect(screen.getByText('Left Context')).toBeInTheDocument();
    expect(document.getElementById(ANCHORS.streakHudPill)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Account Menu' }));
    const menu = document.getElementById(ANCHORS.accountMenuPopover);
    expect(menu).not.toBeNull();
    const m = within(menu!);

    expect(m.queryByText(/5D Scorecard/i)).not.toBeInTheDocument();
    expect(m.queryByText(/demo-game/i)).not.toBeInTheDocument();

    expect(m.getByRole('button', { name: /Curriculum Roadmap/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(m.getByRole('button', { name: /^♟️ Play$/i })).not.toHaveAttribute('aria-current');
    expect(m.getAllByRole('separator')).toHaveLength(3);
    expect(m.getByText('admin@jodachess.local')).toBeInTheDocument();

    fireEvent.click(m.getByRole('button', { name: /^♟️ Play$/i }));
    expect(onNavigate).toHaveBeenCalledWith(lastPlayRoute);
    expect(document.getElementById(ANCHORS.accountMenuPopover)).toBeNull();
  });

  it('switches language inline without closing menu and hides Admin for non-admins', () => {
    const { onSelectLang, onOpenSettings } = renderWithChrome(
      { name: 'mistakeVault' },
      { user: REGULAR_USER },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Account Menu' }));
    const menu = within(document.getElementById(ANCHORS.accountMenuPopover)!);

    expect(menu.queryByRole('button', { name: /Admin Feedback/i })).not.toBeInTheDocument();
    expect(menu.getByRole('button', { name: /Mistake Vault/i })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const enBtn = menu.getByRole('button', { name: 'EN' });
    const ukBtn = menu.getByRole('button', { name: 'UK' });
    expect(enBtn).toHaveAttribute('aria-pressed', 'true');
    expect(ukBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(enBtn);
    expect(onSelectLang).not.toHaveBeenCalled();

    fireEvent.click(ukBtn);
    expect(onSelectLang).toHaveBeenCalledWith('uk');
    expect(document.getElementById(ANCHORS.accountMenuPopover)).not.toBeNull();

    fireEvent.click(menu.getByRole('button', { name: /Settings/i }));
    expect(onOpenSettings).toHaveBeenCalledWith('board');
    expect(document.getElementById(ANCHORS.accountMenuPopover)).toBeNull();
  });

  it('opens SettingsModal on Schedule tab from StreakHudPill and dismisses menu on Escape & click-outside', () => {
    const { onOpenSettings } = renderWithChrome({ name: 'badges', family: 'ALL', rank: 'ALL' });

    fireEvent.click(document.getElementById(ANCHORS.streakHudPill)!);
    fireEvent.click(
      within(document.getElementById(ANCHORS.streakHudPopover)!).getByRole('button', {
        name: /Schedule/i,
      }),
    );
    expect(onOpenSettings).toHaveBeenCalledWith('schedule');

    fireEvent.click(screen.getByRole('button', { name: 'Account Menu' }));
    expect(document.getElementById(ANCHORS.accountMenuPopover)).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById(ANCHORS.accountMenuPopover)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Account Menu' }));
    fireEvent.pointerDown(document.body);
    expect(document.getElementById(ANCHORS.accountMenuPopover)).toBeNull();
  });
});
