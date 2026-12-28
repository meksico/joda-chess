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
    expect(m.getByRole('button', { name: /^Play$/i })).not.toHaveAttribute('aria-current');
    expect(m.getAllByRole('separator')).toHaveLength(3);
    expect(m.getByText('admin@jodachess.local')).toBeInTheDocument();

    const expectedIcons = [
      'bank',
      'chess-pawn',
      'roadmap',
      'vault',
      'notebook',
      'medal',
      'settings',
      'shield',
    ];
    for (const iconName of expectedIcons) {
      expect(menu!.querySelector(`.fi-ts-${iconName}`)).not.toBeNull();
    }
    const attribution = m.getByRole('link', { name: 'Uicons by Flaticon' });
    expect(attribution).toHaveAttribute('href', 'https://www.flaticon.com/uicons');
    expect(attribution).toHaveAttribute('target', '_blank');
    expect(attribution).toHaveAttribute('rel', 'noopener noreferrer');
    expect(attribution).toHaveClass('editorial-menu-attribution');

    fireEvent.click(m.getByRole('button', { name: /^Play$/i }));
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

  it('renders editorial-hub variant with crown mark, sharp StreakHudPill, and square Avatar opening editorial popover (#136)', () => {
    const onOpenSettings = vi.fn();
    render(
      <AppChromeProvider
        value={{
          t: COPY.en,
          lang: 'en',
          route: { name: 'roadmap', phase: 'phase_1' },
          user: { ...ADMIN_USER, displayName: 'Eugene Garkavtsev' },
          gamificationSummary: SUMMARY,
          lastPlayRoute: { name: 'play', mode: 'sparring', level: 1 },
          onNavigate: vi.fn(),
          onSelectLang: vi.fn(),
          onOpenSettings,
          onSignOut: vi.fn(),
        }}
      >
        <AppTopBar variant="editorial-hub" />
      </AppChromeProvider>,
    );

    const header = document.getElementById(ANCHORS.appTopbar);
    expect(header).toHaveClass('arena-topbar', 'editorial-topbar', 'editorial-topbar--hub');
    expect(header).toHaveAttribute('data-topbar-variant', 'editorial-hub');
    expect(screen.getByText('JODA CHESS')).toBeInTheDocument();

    const streakPill = document.getElementById(ANCHORS.streakHudPill)!;
    expect(streakPill).toHaveClass('editorial-streak-pill');
    expect(streakPill).toHaveAttribute('data-variant', 'editorial');
    expect(streakPill).toHaveTextContent('|');

    fireEvent.click(streakPill);
    const streakDialog = document.getElementById(ANCHORS.streakHudPopover)!;
    expect(streakDialog).toHaveClass('editorial-modal');
    expect(streakDialog.parentElement).toHaveAttribute('data-editorial-modal-backdrop', 'true');
    expect(streakDialog.innerHTML).not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById(ANCHORS.streakHudPopover)).toBeNull();

    const avatarBtn = screen.getByTestId('editorial-avatar-btn');
    expect(avatarBtn).toHaveTextContent('EG');
    expect(avatarBtn).toHaveClass('editorial-avatar-btn');

    fireEvent.click(avatarBtn);
    const menu = document.getElementById(ANCHORS.accountMenuPopover)!;
    expect(menu).toHaveClass('editorial-modal');
    expect(menu.parentElement).toHaveAttribute('data-editorial-modal-backdrop', 'true');
    expect(menu.innerHTML).not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById(ANCHORS.accountMenuPopover)).toBeNull();

    fireEvent.click(avatarBtn);
    const reopenedMenu = document.getElementById(ANCHORS.accountMenuPopover)!;
    fireEvent.pointerDown(reopenedMenu.parentElement!);
    expect(document.getElementById(ANCHORS.accountMenuPopover)).toBeNull();
  });

  it('renders editorial-roadmap and editorial-game variants with back button, title/subtitle, rightSlot, and optional menu toggle (#136)', () => {
    const onBack = vi.fn();
    const { rerender } = render(
      <AppChromeProvider
        value={{
          t: COPY.en,
          lang: 'en',
          route: { name: 'roadmap', phase: 'phase_1' },
          user: REGULAR_USER,
          gamificationSummary: SUMMARY,
          lastPlayRoute: { name: 'play', mode: 'sparring', level: 1 },
          onNavigate: vi.fn(),
          onSelectLang: vi.fn(),
          onOpenSettings: vi.fn(),
          onSignOut: vi.fn(),
        }}
      >
        <AppTopBar
          variant="editorial-roadmap"
          title="PHASE 1 · MINI-GAMES"
          subtitle="600–900 Elo"
          onBack={onBack}
          rightSlot={<span className="editorial-topbar-badge">12 / 24</span>}
        />
      </AppChromeProvider>,
    );

    const roadmapHeader = document.getElementById(ANCHORS.appTopbar);
    expect(roadmapHeader).toHaveClass('arena-topbar', 'editorial-topbar', 'editorial-topbar--roadmap');
    expect(roadmapHeader).toHaveAttribute('data-topbar-variant', 'editorial-roadmap');
    expect(screen.getByText('PHASE 1 · MINI-GAMES')).toBeInTheDocument();
    expect(screen.getByText('600–900 Elo')).toBeInTheDocument();
    expect(screen.getByText('12 / 24')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Hub' }));
    expect(onBack).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Account Menu' }));
    expect(document.getElementById(ANCHORS.accountMenuPopover)).toHaveClass('editorial-modal');
    fireEvent.keyDown(document, { key: 'Escape' });

    rerender(
      <AppChromeProvider
        value={{
          t: COPY.en,
          lang: 'en',
          route: { name: 'play', mode: 'sparring', level: 1 },
          user: REGULAR_USER,
          gamificationSummary: SUMMARY,
          lastPlayRoute: { name: 'play', mode: 'sparring', level: 1 },
          onNavigate: vi.fn(),
          onSelectLang: vi.fn(),
          onOpenSettings: vi.fn(),
          onSignOut: vi.fn(),
        }}
      >
        <AppTopBar
          variant="editorial-game"
          title="AI SPARRING"
          subtitle="White to move"
          onBack={onBack}
          rightSlot={<span className="editorial-topbar-badge">+0.0</span>}
          showMenuButton={false}
        />
      </AppChromeProvider>,
    );

    const gameHeader = document.getElementById(ANCHORS.appTopbar);
    expect(gameHeader).toHaveClass('arena-topbar', 'editorial-topbar', 'editorial-topbar--game');
    expect(gameHeader).toHaveAttribute('data-topbar-variant', 'editorial-game');
    expect(screen.getByText('+0.0')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Account Menu' })).not.toBeInTheDocument();
  });

  it('highlights Hub nav item when active route is hub (#137)', () => {
    const { onNavigate } = renderWithChrome({ name: 'hub' });
    fireEvent.click(screen.getByRole('button', { name: 'Account Menu' }));
    const menu = within(document.getElementById(ANCHORS.accountMenuPopover)!);
    const hubBtn = menu.getByRole('button', { name: /Hub/i });
    expect(hubBtn).toHaveAttribute('aria-current', 'page');
    expect(menu.getByRole('button', { name: /^Play$/i })).not.toHaveAttribute('aria-current');
    fireEvent.click(hubBtn);
    expect(onNavigate).toHaveBeenCalledWith({ name: 'hub' });
  });
});
