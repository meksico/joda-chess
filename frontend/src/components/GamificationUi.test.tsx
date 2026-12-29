import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { HttpApiAdapter } from '../adapters/httpApiAdapter';
import { resolveActiveBoardArrows } from '../domain/boardGeometry';
import { buildDemoGamificationSummary } from '../domain/gamification';
import { analyzePosition } from '../domain/tacticalFacts';
import type { ApiPort } from '../ports/apiPort';
import type { AuthPort, AuthState } from '../ports/authPort';
import { ANCHORS } from '../shared/anchors';
import {
  BOARD_FRAME_STORAGE_KEY,
  BOARD_THEME_IDS,
  BOARD_THEME_STORAGE_KEY,
} from '../shared/boardThemes';
import { COPY } from '../shared/i18n';
import {
  DEFAULT_VISUAL_AIDS,
  type GamificationSummaryResponse,
  type UserSettings,
} from '../shared/types';
import { BadgeCabinetView } from './BadgeCabinetView';
import { ChessBoard } from './ChessBoard';
import { FatigueBanner } from './FatigueBanner';
import { SettingsModal } from './SettingsModal';
import { StreakHudPill } from './StreakHudPill';
import { ToastBanner } from './ToastBanner';

function buildRichSummary(overrides?: Partial<GamificationSummaryResponse>): GamificationSummaryResponse {
  const base = buildDemoGamificationSummary(
    { timezone: 'Europe/Kyiv', restDays: [5, 6], dailyGoalMin: 30, fatigueCapMin: 90 },
    ['ACH-ST-01', 'ACH-ST-08'],
  );
  return {
    ...base,
    streak: {
      ...base.streak,
      currentDailyStreak: 5,
      longestDailyStreak: 12,
      totalActiveDays: 19,
      streakShieldsAvailable: 1,
      reboundWeekActive: true,
      reboundQualifiedDays: 3,
      pausedPeakStreak: 14,
      lastQualifiedLocalDate: base.logicalDate,
      weeklyCadenceStreak: 2,
      weeklyLoopRatio: {
        curriculumPct: 52,
        rapidPct: 28,
        reviewPct: 20,
        balanced: true,
        phase1GraceActive: false,
        totalActiveMinutes7d: 140,
      },
      dailyActiveMinutesToday: 35,
      fatigueWarningActive: false,
      fatigueCapReachedToday: false,
    },
    ...overrides,
  };
}

function createMockAuth(): AuthPort {
  const state: AuthState = {
    provider: 'dev',
    status: 'authenticated',
    configReady: true,
    identity: {
      uid: 'dev-local-player',
      email: 'player@jodachess.local',
      displayName: 'Local Tester',
      idToken: 'dev:player@jodachess.local',
    },
  };
  return {
    provider: 'dev',
    initialize: vi.fn(async () => state),
    getState: () => state,
    subscribe: () => () => undefined,
    signInWithGoogle: vi.fn(async () => state.identity!),
    signOut: vi.fn(async () => undefined),
    getAccessToken: vi.fn(async () => null),
  };
}

describe('StreakHudPill, FatigueBanner, SettingsModal & BadgeCabinetView (#46)', () => {
  afterEach(() => {
    window.localStorage.removeItem(BOARD_THEME_STORAGE_KEY);
    window.localStorage.removeItem(BOARD_FRAME_STORAGE_KEY);
    delete document.documentElement.dataset.boardTheme;
    delete document.documentElement.dataset.boardFrame;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    window.localStorage.removeItem(BOARD_THEME_STORAGE_KEY);
    window.localStorage.removeItem(BOARD_FRAME_STORAGE_KEY);
    delete document.documentElement.dataset.boardTheme;
    delete document.documentElement.dataset.boardFrame;
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  it('renders StreakHudPill popover with 50/30/20 cadence + Rebound Week and closes on click-outside & Escape', async () => {
    const user = userEvent.setup();
    const summary = buildRichSummary();
    const onOpenBadges = vi.fn();
    const onOpenSettings = vi.fn();

    render(
      <div>
        <button type="button">Outside Element</button>
        <StreakHudPill
          t={COPY.en}
          summary={summary}
          onOpenBadges={onOpenBadges}
          onOpenSettings={onOpenSettings}
        />
      </div>,
    );

    const pill = screen.getByRole('button', { name: /Daily streak 5 days, 1 streak shields/i });
    expect(pill.querySelector('.fi-ts-flame')).not.toBeNull();
    expect(pill.querySelector('.fi-ts-shield')).not.toBeNull();
    await user.click(pill);

    const popover = screen.getByRole('dialog', { name: /Streak & Rhythm/i });
    expect(popover).toBeInTheDocument();
    expect(popover.querySelector('.fi-ts-flame')).not.toBeNull();
    expect(popover.querySelector('.fi-ts-settings')).not.toBeNull();
    expect(popover).toHaveClass('arena-modal-card', 'editorial-modal');
    expect(popover).toHaveAttribute('aria-modal', 'true');
    expect(popover.parentElement).toHaveAttribute('data-editorial-modal-backdrop', 'true');
    expect(popover.innerHTML).not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);
    expect(popover).toHaveTextContent(/Qualified today/i);
    expect(popover).toHaveTextContent(/Rebound Week: 3\/5/i);
    expect(popover).toHaveTextContent(/50\/30\/20 Weekly Balance/i);
    expect(popover).toHaveTextContent(/Balanced/i);

    // Click backdrop dismisses modal
    fireEvent.pointerDown(popover.parentElement!);
    expect(screen.queryByRole('dialog', { name: /Streak & Rhythm/i })).not.toBeInTheDocument();

    // Reopen and close with Escape
    await user.click(pill);
    expect(screen.getByRole('dialog', { name: /Streak & Rhythm/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /Streak & Rhythm/i })).not.toBeInTheDocument();

    // Reopen and navigate to Badges
    await user.click(pill);
    await user.click(screen.getByRole('button', { name: /Badges \(2\/32\)/i }));
    expect(onOpenBadges).toHaveBeenCalledTimes(1);
  });

  it('renders 60-min soft warning and 90-min credit cap FatigueBanner states', async () => {
    const user = userEvent.setup();
    const onOpenSettings = vi.fn();
    const warningSummary = buildRichSummary();
    warningSummary.streak.dailyActiveMinutesToday = 65;
    warningSummary.streak.fatigueWarningActive = true;
    warningSummary.streak.fatigueCapReachedToday = false;

    const { rerender } = render(
      <FatigueBanner t={COPY.en} summary={warningSummary} onOpenSettings={onOpenSettings} />,
    );
    const warningEl = screen.getByRole('status');
    expect(warningEl).toHaveAttribute('id', ANCHORS.fatigueBanner);
    expect(warningEl).toHaveAttribute('data-fatigue-level', 'warning');
    expect(warningEl.querySelector('.fi-ts-stopwatch')).not.toBeNull();
    expect(warningEl).toHaveTextContent(/60-Min Focus Check/i);
    expect(warningEl).toHaveTextContent(/65m logged today/i);

    const capSummary = buildRichSummary();
    capSummary.streak.dailyActiveMinutesToday = 95;
    capSummary.streak.fatigueWarningActive = true;
    capSummary.streak.fatigueCapReachedToday = true;

    rerender(<FatigueBanner t={COPY.en} summary={capSummary} onOpenSettings={onOpenSettings} />);
    const capEl = screen.getByRole('status');
    expect(capEl).toHaveAttribute('data-fatigue-level', 'cap');
    expect(capEl.querySelector('.fi-ts-octagon-exclamation')).not.toBeNull();
    expect(capEl).toHaveClass('editorial-fatigue-banner', 'editorial-fatigue-banner--cap');
    expect(capEl.querySelector('strong')).toHaveClass('editorial-display');
    expect(capEl).toHaveTextContent(/Daily Fatigue Cap Reached/i);
    expect(capEl).toHaveTextContent(/95m \/ 90m/i);
    expect(capEl.innerHTML).not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);

    await user.click(screen.getByRole('button', { name: /Schedule/i }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Dismiss fatigue notice/i }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders ToastBanner strictly for error tone with sharp 0px editorial styling and accessible dismiss (#158, REQ-UX-021)', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();

    const { rerender } = render(
      <ToastBanner
        t={COPY.en}
        toast={{ id: 1, message: 'Settings saved.', tone: 'success' }}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    rerender(
      <ToastBanner
        t={COPY.en}
        toast={{ id: 2, message: 'Info message.', tone: 'info' }}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    rerender(
      <ToastBanner
        t={COPY.en}
        toast={{ id: 3, message: 'Warning message.', tone: 'warning' }}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    rerender(
      <ToastBanner
        t={COPY.en}
        toast={{ id: 4, message: 'Could not save settings.', tone: 'error' }}
        onDismiss={onDismiss}
      />,
    );

    const toast = screen.getByRole('status');
    expect(toast).toHaveAttribute('id', ANCHORS.toastBanner);
    expect(toast).toHaveClass('arena-toast', 'editorial-toast', 'editorial-toast--error');
    expect(toast).toHaveTextContent('Could not save settings.');
    expect(toast.innerHTML).not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);

    await user.click(screen.getByRole('button', { name: COPY.en.dismissNotification }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('validates timezone, 1-2 rest days, dailyGoalMin and dismisses SettingsModal on click-outside & Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSave = vi.fn();

    render(
      <div>
        <button type="button">Backdrop Target</button>
        <SettingsModal
          t={COPY.en}
          isOpen
          initialTab="schedule"
          initialSettings={{ timezone: 'UTC', restDays: [6], dailyGoalMin: 20, fatigueCapMin: 90 }}
          onClose={onClose}
          onSave={onSave}
        />
      </div>,
    );

    expect(screen.getByRole('dialog', { name: /App and training settings/i })).toBeInTheDocument();

    // Attempting to unselect the only rest day shows validation alert
    await user.click(screen.getByRole('button', { name: 'Sunday' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Keep at least 1 weekly rest day/i);

    // Select a 2nd rest day (Wednesday), then try a 3rd (Monday) -> max alert
    await user.click(screen.getByRole('button', { name: 'Wednesday' }));
    await user.click(screen.getByRole('button', { name: 'Monday' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at most 2 weekly rest days/i);

    // Change timezone and daily goal preset, then submit
    await user.selectOptions(screen.getByLabelText(/Local Timezone/i), 'Europe/Kyiv');
    await user.click(screen.getByRole('button', { name: '30m' }));
    await user.click(screen.getByRole('button', { name: /Save Schedule/i }));

    expect(onSave).toHaveBeenCalledWith({
      timezone: 'Europe/Kyiv',
      restDays: [2, 6],
      dailyGoalMin: 30,
      fatigueCapMin: 90,
    });

    // Escape closes modal
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    // Click outside closes modal
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Backdrop Target' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders all 32 badges in BadgeCabinetView, filters by family & rank, and switches EN/UK parity', async () => {
    const user = userEvent.setup();
    const summary = buildRichSummary();
    const onChangeFilters = vi.fn();

    const { rerender } = render(
      <BadgeCabinetView
        t={COPY.en}
        lang="en"
        family="ALL"
        rank="ALL"
        summary={summary}
        onChangeFilters={onChangeFilters}
        onRefresh={vi.fn()}
        onOpenSettings={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    expect(screen.getByText(/Showing 32 of 32 badges/i)).toBeInTheDocument();
    expect(screen.getByText('Healthy Rest & Recovery')).toBeInTheDocument();

    const iconBoxes = document.querySelectorAll('.editorial-badge-icon-box');
    expect(iconBoxes).toHaveLength(32);
    const renderedIconClasses = new Set<string>();
    for (const box of iconBoxes) {
      expect(box.querySelector('svg')).toBeNull();
      const iconEl = box.querySelector('.ui-icon');
      expect(iconEl).not.toBeNull();
      const iconName = iconEl?.getAttribute('data-uicon');
      expect(iconName).toBeTruthy();
      renderedIconClasses.add(iconName!);
    }
    expect(renderedIconClasses.size).toBe(32);

    // Filter by family STREAK_CADENCE
    await user.click(screen.getByRole('button', { name: 'Streak & Cadence' }));
    expect(onChangeFilters).toHaveBeenCalledWith({ family: 'STREAK_CADENCE', rank: 'ALL' });

    // Re-render filtered to STREAK_CADENCE + BRONZE in Ukrainian
    rerender(
      <BadgeCabinetView
        t={COPY.uk}
        lang="uk"
        family="STREAK_CADENCE"
        rank="BRONZE"
        summary={summary}
        onChangeFilters={onChangeFilters}
        onRefresh={vi.fn()}
        onOpenSettings={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    expect(screen.getByText(/Показано 3 із 32 відзнак/i)).toBeInTheDocument();
    expect(screen.getByText('Здоровий відпочинок і відновлення')).toBeInTheDocument();
    expect(screen.queryByText('Zero-Hang Graduate')).not.toBeInTheDocument();
  });

  it('silences unlock toast when saving SettingsModal unlocks ACH-ST-08 via PATCH /api/me (REQ-UX-021)', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/profile/badges');

    let currentSettings: UserSettings = {
      timezone: 'UTC',
      restDays: [6],
      dailyGoalMin: 20,
      fatigueCapMin: 90,
    };
    let restBadgeUnlocked = false;

    const api: ApiPort = {
      getMe: vi.fn(async () => ({
        uid: 'dev-local-player',
        email: 'player@jodachess.local',
        displayName: 'Local Tester',
        isAdmin: true,
        settings: currentSettings,
      })),
      patchMe: vi.fn(async (payload) => {
        if (payload.settings) {
          currentSettings = {
            timezone: payload.settings.timezone ?? currentSettings.timezone,
            restDays: payload.settings.restDays ?? currentSettings.restDays,
            dailyGoalMin: payload.settings.dailyGoalMin ?? currentSettings.dailyGoalMin,
            fatigueCapMin: payload.settings.fatigueCapMin ?? currentSettings.fatigueCapMin,
          };
          restBadgeUnlocked = true;
        }
        return {
          uid: 'dev-local-player',
          email: 'player@jodachess.local',
          displayName: 'Local Tester',
          isAdmin: true,
          settings: currentSettings,
        };
      }),
      getGamificationSummary: vi.fn(async () =>
        buildDemoGamificationSummary(currentSettings, restBadgeUnlocked ? ['ACH-ST-08'] : []),
      ),
      saveGame: vi.fn(),
      getGame: vi.fn(),
      getAdminFeedback: vi.fn(),
      requestCoachComment: vi.fn(),
      submitFeedbackReaction: vi.fn(),
      submitFeedbackPulse: vi.fn(),
      getCurriculumPhases: vi.fn(),
      getCurriculumModule: vi.fn(),
      getMistakeVault: vi.fn(),
      submitCurriculumSession: vi.fn(),
    };

    render(<App api={api} auth={createMockAuth()} />);

    await waitFor(() => {
      expect(screen.getByText(/Showing 32 of 32 badges/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Account Menu/i }));
    await user.click(screen.getByRole('button', { name: /Settings/i }));
    await user.click(screen.getByRole('tab', { name: COPY.en.gamification.settingsTabSchedule }));
    await user.selectOptions(screen.getByLabelText(/Local Timezone/i), 'Europe/Kyiv');
    await user.click(screen.getByRole('button', { name: /Save Schedule/i }));

    await waitFor(() => {
      expect(api.patchMe).toHaveBeenCalledTimes(1);
    });
    // REQ-UX-021: Save/unlock confirmation toasts are silenced.
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // Verify real save failures still surface an error toast.
    vi.mocked(api.patchMe).mockRejectedValueOnce(new Error('Network down'));
    await user.click(screen.getByRole('button', { name: /Account Menu/i }));
    await user.click(screen.getByRole('button', { name: /Settings/i }));
    await user.click(screen.getByRole('tab', { name: COPY.en.gamification.settingsTabSchedule }));
    await user.click(screen.getByRole('button', { name: /Save Schedule/i }));

    const errorToast = await screen.findByRole('status');
    expect(errorToast).toHaveClass('editorial-toast--error');
    expect(errorToast).toHaveTextContent(COPY.en.toasts.settingsSaveError);
  });

  it('canonicalizes legacy browser/initial Europe/Kiev timezone in SettingsModal (#86)', async () => {
    const user = userEvent.setup();
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      locale: 'en-US',
      calendar: 'gregory',
      numberingSystem: 'latn',
      timeZone: 'Europe/Kiev',
    });

    const onSave = vi.fn();
    render(
      <SettingsModal
        t={COPY.en}
        isOpen
        initialTab="schedule"
        initialSettings={{ timezone: 'UTC', restDays: [6], dailyGoalMin: 20, fatigueCapMin: 90 }}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    const select = screen.getByLabelText(/Local Timezone/i) as HTMLSelectElement;
    const optionValues = Array.from(select.options).map((opt) => opt.value);
    expect(optionValues).not.toContain('Europe/Kiev');
    expect(optionValues.filter((val) => val === 'Europe/Kyiv')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /Use browser \(Europe\/Kyiv\)/i }));
    expect(select.value).toBe('Europe/Kyiv');

    await user.click(screen.getByRole('button', { name: /Save Schedule/i }));
    expect(onSave).toHaveBeenCalledWith({
      timezone: 'Europe/Kyiv',
      restDays: [6],
      dailyGoalMin: 20,
      fatigueCapMin: 90,
    });
  });

  it('normalizes legacy initialSettings.timezone Europe/Kiev to Europe/Kyiv (#86)', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <SettingsModal
        t={COPY.en}
        isOpen
        initialTab="schedule"
        initialSettings={{
          timezone: 'Europe/Kiev',
          restDays: [6],
          dailyGoalMin: 20,
          fatigueCapMin: 90,
        }}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    const select = screen.getByLabelText(/Local Timezone/i) as HTMLSelectElement;
    expect(select.value).toBe('Europe/Kyiv');
    await user.click(screen.getByRole('button', { name: /Save Schedule/i }));
    expect(onSave).toHaveBeenCalledWith({
      timezone: 'Europe/Kyiv',
      restDays: [6],
      dailyGoalMin: 20,
      fatigueCapMin: 90,
    });
  });

  it('HttpApiAdapter.patchMe normalizes legacy timezone and surfaces FastAPI 422 detail messages (#86)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            uid: 'dev-local-player',
            email: 'player@jodachess.local',
            displayName: 'Local Tester',
            isAdmin: true,
            settings: {
              timezone: 'Europe/Kyiv',
              restDays: [6],
              dailyGoalMin: 20,
              fatigueCapMin: 90,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            detail: [{ msg: "Value error, Invalid IANA timezone 'Mars/Olympus'." }],
          }),
          { status: 422, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new HttpApiAdapter('player@jodachess.local');
    const updated = await adapter.patchMe({ settings: { timezone: 'Europe/Kiev' } });
    expect(updated.settings?.timezone).toBe('Europe/Kyiv');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      settings: { timezone: 'Europe/Kyiv' },
    });

    await expect(adapter.patchMe({ settings: { timezone: 'Mars/Olympus' } })).rejects.toThrow(
      "Invalid IANA timezone 'Mars/Olympus'.",
    );
  });

  it('renders 9 board themes and tray/slab frame controls with EN/UK parity (#93)', () => {
    const { container, rerender } = render(
      <SettingsModal
        t={COPY.en}
        isOpen
        initialSettings={{ timezone: 'UTC', restDays: [6], dailyGoalMin: 20, fatigueCapMin: 90 }}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    const themeButtons = container.querySelectorAll('[data-board-theme-option]');
    const frameButtons = container.querySelectorAll('[data-board-frame-option]');
    expect(themeButtons).toHaveLength(BOARD_THEME_IDS.length);
    expect(frameButtons).toHaveLength(2);
    expect(container.querySelector('[data-board-theme-option="forest"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(container.querySelector('[data-board-frame-option="tray"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText('Board Style')).toBeInTheDocument();
    expect(screen.getByText('Botanical Forest')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3D Tray' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Slab' })).toBeInTheDocument();

    rerender(
      <SettingsModal
        t={COPY.uk}
        isOpen
        initialSettings={{ timezone: 'UTC', restDays: [6], dailyGoalMin: 20, fatigueCapMin: 90 }}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByText('Стиль дошки')).toBeInTheDocument();
    expect(screen.getByText('Ботанічний ліс')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3D-лоток' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Плита' })).toBeInTheDocument();
  });

  it('applies theme and frame immediately to ChessBoard, persists localStorage, and restores on remount without calling onSave (#93)', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const tacticalSummary = analyzePosition(fen);
    const arrows = resolveActiveBoardArrows({
      pendingBlunder: null,
      hintArrows: [],
      tacticalSummary,
      lastAiMove: null,
      inspectedControl: null,
      showInspectionArrows: DEFAULT_VISUAL_AIDS.ad,
    });

    const { container, unmount } = render(
      <div>
        <ChessBoard
          t={COPY.en}
          tacticalSummary={tacticalSummary}
          selectedSquare={null}
          legalTargets={[]}
          lastMove={null}
          pendingBlunder={null}
          arrows={arrows}
          visualAids={DEFAULT_VISUAL_AIDS}
          onTapSquare={vi.fn()}
          onClearSelection={vi.fn()}
        />
        <SettingsModal
          t={COPY.en}
          isOpen
          initialSettings={{ timezone: 'UTC', restDays: [6], dailyGoalMin: 20, fatigueCapMin: 90 }}
          onClose={vi.fn()}
          onSave={onSave}
        />
      </div>,
    );

    const board = container.querySelector(`#${ANCHORS.playArenaBoard}`);
    expect(board).toHaveAttribute('data-board-theme', 'forest');
    expect(board).toHaveAttribute('data-board-frame', 'tray');

    await user.click(container.querySelector('[data-board-theme-option="obsidian"]') as HTMLElement);
    await user.click(container.querySelector('[data-board-frame-option="slab"]') as HTMLElement);

    expect(container.querySelector('[data-board-theme-option="obsidian"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(container.querySelector('[data-board-frame-option="slab"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(window.localStorage.getItem(BOARD_THEME_STORAGE_KEY)).toBe('obsidian');
    expect(window.localStorage.getItem(BOARD_FRAME_STORAGE_KEY)).toBe('slab');
    expect(document.documentElement.dataset.boardTheme).toBe('obsidian');
    expect(document.documentElement.dataset.boardFrame).toBe('slab');
    expect(board).toHaveAttribute('data-board-theme', 'obsidian');
    expect(board).toHaveAttribute('data-board-frame', 'slab');
    expect(onSave).not.toHaveBeenCalled();

    unmount();

    const remount = render(
      <SettingsModal
        t={COPY.en}
        isOpen
        initialSettings={{ timezone: 'UTC', restDays: [6], dailyGoalMin: 20, fatigueCapMin: 90 }}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(remount.container.querySelector('[data-board-theme-option="obsidian"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(remount.container.querySelector('[data-board-frame-option="slab"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('uses EditorialPageShell, editorial-hub topbar, bottom nav, dual-polarity rank badges, and zero dev IDs in BadgeCabinetView (#107, #159)', () => {
    const summary = buildRichSummary();
    const { container } = render(
      <BadgeCabinetView
        t={COPY.en}
        lang="en"
        family="ALL"
        rank="ALL"
        summary={summary}
        onChangeFilters={vi.fn()}
        onRefresh={vi.fn()}
        onOpenSettings={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    const main = container.querySelector(`#${ANCHORS.badgeCabinet}`);
    expect(main).toHaveClass('arena-shell', 'editorial-shell', 'editorial-page-shell');
    expect(main).toHaveAttribute('data-editorial-shell', 'page');
    expect(main?.querySelector('header')).toHaveAttribute('data-topbar-variant', 'editorial-hub');
    expect(main?.querySelector(`#${ANCHORS.editorialBottomNav}`)).toBeInTheDocument();
    expect(main?.querySelector('.editorial-badges-grid')).toBeInTheDocument();
    expect(container.querySelector('.arena-rank--bronze')).toBeInTheDocument();
    expect(container.querySelector('.arena-rank--silver')).toBeInTheDocument();
    expect(container.querySelector('.arena-rank--gold')).toBeInTheDocument();
    expect(container.querySelector('.arena-rank--master')).toBeInTheDocument();
    expect(main?.textContent ?? '').not.toMatch(
      /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/,
    );
    expect(main?.innerHTML ?? '').not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);
  });
});
