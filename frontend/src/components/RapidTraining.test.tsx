import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import type { ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { ANCHORS } from '../shared/anchors';
import type {
  CoachCommentRequest,
  CoachCommentResponse,
  GameCreateRequest,
  GameSessionCreateRequest,
} from '../shared/types';

function setLandscapeViewport() {
  act(() => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 844,
    });
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: 390,
    });
    window.dispatchEvent(new Event('resize'));
  });
}

function createMockApi(overrides?: Partial<ApiPort>): ApiPort {
  return {
    getMe: vi.fn(async () => ({
      uid: 'dev-local-player',
      email: 'player@jodachess.local',
      displayName: 'Local Tester',
      isAdmin: true,
    })),
    patchMe: vi.fn(),
    getGamificationSummary: vi.fn(async () => ({
      uid: 'dev-local-player',
      logicalDate: '2026-12-06',
      timezone: 'UTC',
      restDays: [],
      dailyGoalMin: 20,
      fatigueCapMin: 90,
      streak: {
        uid: 'dev-local-player',
        currentDailyStreak: 3,
        longestDailyStreak: 5,
        totalActiveDays: 10,
        streakShieldsAvailable: 1,
        shieldsConsumedInRun: 0,
        shieldEarnedDates: [],
        pausedPeakStreak: 0,
        reboundWeekActive: false,
        reboundQualifiedDays: 0,
        reboundRestoredCount: 0,
        weeklyCadenceStreak: 1,
        weeklyLoopRatio: {
          curriculumPct: 50,
          rapidPct: 30,
          reviewPct: 20,
          balanced: true,
          phase1GraceActive: false,
          totalActiveMinutes7d: 90,
        },
        dailyActiveMinutesToday: 15,
        fatigueWarningActive: false,
        fatigueCapReachedToday: false,
        distinctPhasesTouched: ['phase_1'],
        zeroHangPuzzleStreak: 0,
        bestZeroHangPuzzleStreak: 0,
        totalCalibratedPuzzlesSolved: 0,
        totalCalibratedPuzzlesCorrect: 0,
        validRapidGamesCount: 0,
        validSelfReviewsCount: 0,
        updatedAt: '2026-12-06T12:00:00Z',
      },
      achievements: [],
      unlockedCount: 0,
      totalBadges: 32,
    })),
    createGameSession: vi.fn(async (payload?: GameSessionCreateRequest) => ({
      gameId: 'game-abcdef123456',
      uid: 'dev-local-player',
      mode: payload?.mode ?? 'rapid_training',
      etudeId: payload?.etudeId ?? null,
      level: payload?.level ?? 4,
      timeControl: payload?.timeControl ?? '15+10',
      issuedAt: '2026-12-06T13:00:00Z',
    })),
    saveGame: vi.fn(async (payload: GameCreateRequest) => ({
      gameId: payload.gameId ?? 'game-abcdef123456',
      savedAt: '2026-12-06T13:10:00Z',
    })),
    getGame: vi.fn(async (gameId: string) => ({
      gameId,
      mode: 'rapid_training' as const,
      etudeId: null,
      level: 4 as const,
      timeControl: '15+10',
      result: 'loss' as const,
      movesCount: 1,
      resignedAtMove: 1,
      minClockRemainingSec: 899,
      scores5d: {
        material: 100,
        tactics: 65,
        calculation: 50,
        kingSafety: 80,
        tempo: 65,
      },
      highlightMove: '1. e4 (Solid move)',
      turningPoint: 'Steady game with no sharp swings',
    })),
    getAdminFeedback: vi.fn(),
    requestCoachComment: vi.fn(
      async (payload: CoachCommentRequest): Promise<CoachCommentResponse> => ({
        text: `Note for ${payload.moveSan}`,
        simplerText: `Simple ${payload.moveSan}`,
        mode: 'fallback',
        arrows: [],
        latencyMs: 2,
        triggered: true,
        skipReason: null,
        fallbackReason: 'provider_deterministic',
      }),
    ),
    submitFeedbackReaction: vi.fn(async () => ({ eventId: 'evt-1' })),
    submitFeedbackPulse: vi.fn(async () => ({ pulseId: 'pls-1' })),
    getCurriculumPhases: vi.fn(),
    getCurriculumModule: vi.fn(),
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(),
    ...overrides,
  };
}

function createMockEngine(): ChessEnginePort {
  return {
    init: vi.fn(async () => undefined),
    isReady: vi.fn(() => true),
    analyze: vi.fn(async ({ fen }) => {
      const isBlackTurn = fen.split(' ')[1] === 'b';
      const move = isBlackTurn ? 'e7e5' : 'e2e4';
      return {
        fen,
        depth: 6,
        bestMove: move,
        ponderMove: null,
        elapsedMs: 4,
        lines: [
          {
            multipv: 1,
            depth: 6,
            scoreCp: 20,
            whiteScoreCp: 20,
            mateIn: null,
            pv: [move],
            bestMove: move,
          },
        ],
      };
    }),
    stop: vi.fn(),
    terminate: vi.fn(),
  };
}

describe('Live Rapid Training Mode (#52)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/play?mode=rapid_training&tc=15%2B10&level=4');
    setLandscapeViewport();
  });

  it('allocates server gameId via POST /api/games/session, renders Fischer clock, cycles Lv1-8, and toggles 15+10 / 10+5', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const engine = createMockEngine();
    render(<App api={api} engine={engine} />);

    // Server-issued game session called at match start
    await waitFor(() => {
      expect(api.createGameSession).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'rapid_training',
          level: 4,
          timeControl: '15+10',
        }),
      );
    });

    // Fischer clock landmark is mounted with 15:00
    const clock = document.getElementById(ANCHORS.playArenaClock);
    expect(clock).not.toBeNull();
    expect(clock).toHaveAttribute('data-time-control', '15+10');
    expect(clock).toHaveTextContent('15:00');

    // Cycle Lv4 -> Lv5 -> Lv6 -> Lv7 -> Lv8 -> Lv1 via mode/level popover (#139)
    await user.click(screen.getByTestId('play-mode-switcher-btn'));
    const levelBtn = screen.getByRole('button', { name: /cycle rapid opponent level/i });
    expect(levelBtn).toHaveTextContent('Lv4');
    for (const expected of ['Lv5', 'Lv6', 'Lv7', 'Lv8', 'Lv1']) {
      await user.click(levelBtn);
      expect(levelBtn).toHaveTextContent(expected);
    }
    await user.keyboard('{Escape}');
    expect(window.location.search).toContain('level=1');

    // Switch 15+10 -> 10+5 via time control button
    const tcBtn = screen.getByRole('button', { name: /switch rapid time control to 10\+5/i });
    await user.click(tcBtn);
    await waitFor(() => {
      expect(document.getElementById(ANCHORS.playArenaClock)).toHaveAttribute(
        'data-time-control',
        '10+5',
      );
    });
    expect(document.getElementById(ANCHORS.playArenaClock)).toHaveTextContent('10:00');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('commits Rapid moves with Fischer increment, handles early resign, persists full telemetry to POST /api/games, and supports UK parity', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const engine = createMockEngine();
    render(<App api={api} engine={engine} />);

    await waitFor(() => {
      expect(api.createGameSession).toHaveBeenCalled();
    });

    // Play 1. e4 and wait for calibrated Black reply 1...e5
    await user.click(screen.getByRole('button', { name: 'e2' }));
    await user.click(screen.getByRole('button', { name: 'e4' }));

    await waitFor(() => {
      expect(screen.getByText(/Coach played e5 \(Lv4\)/i)).toBeInTheDocument();
    });

    // White clock received +10s Fischer increment (> 15:00 -> 15:10)
    const clock = document.getElementById(ANCHORS.playArenaClock);
    expect(clock?.querySelector('[data-clock-side="w"]')?.textContent).toMatch(/15:(09|10)/);

    // Switch to UK via Account Menu inline toggle and verify Ukrainian Rapid copy & Resign button
    await user.click(screen.getByRole('button', { name: 'Account Menu' }));
    await user.click(screen.getByRole('button', { name: 'UK' }));
    await user.keyboard('{Escape}');
    const resignBtn = screen.getByRole('button', { name: /здатися в поточній партії рапіду/i });
    await user.click(resignBtn);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(resignBtn).toBeDisabled();

    // Click Finish to save Rapid telemetry to POST /api/games
    await user.click(screen.getByRole('button', { name: /фініш/i }));

    await waitFor(() => {
      expect(api.saveGame).toHaveBeenCalledWith(
        expect.objectContaining({
          gameId: 'game-abcdef123456',
          mode: 'rapid_training',
          level: 4,
          timeControl: '15+10',
          result: 'loss',
          movesCount: 1,
          resignedAtMove: 1,
          minClockRemainingSec: expect.any(Number),
        }),
      );
    });

    // Navigates cleanly to Scorecard with Rapid badge
    await waitFor(() => {
      expect(window.location.pathname).toBe('/scorecard/game-abcdef123456');
    });
    expect(screen.getByText(/Рапід 15\+10 · Lv4/)).toBeInTheDocument();
  });
});
