import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import type { ApiPort } from '../ports/apiPort';
import type {
  CoachCommentRequest,
  CoachCommentResponse,
  FeedbackReactionRequest,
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
    getGamificationSummary: vi.fn(),
    saveGame: vi.fn(async () => ({
      gameId: 'game-mock-1',
      savedAt: '2026-11-30T17:00:00Z',
    })),
    getGame: vi.fn(async () => null),
    getAdminFeedback: vi.fn(async () => ({
      kpis: { totalEvents: 0, helpfulRate: 0, justRightCount: 0, confusingCount: 0, totalGames: 0 },
      reactionCounts: { helpful: 0, simpler: 0, arrows: 0, harder: 0, confusing: 0 },
      pulseDistribution: { tooEasy: 0, justRight: 0, brainFried: 0 },
      events: [],
      games: [],
    })),
    requestCoachComment: vi.fn(
      async (payload: CoachCommentRequest): Promise<CoachCommentResponse> => ({
        text:
          payload.lang === 'uk'
            ? `Коментар (${payload.persona}) для ${payload.moveSan}.`
            : `Grounded ${payload.persona} note for ${payload.moveSan}.`,
        simplerText:
          payload.lang === 'uk'
            ? `Простіше для ${payload.moveSan}.`
            : `Simple idea for ${payload.moveSan}.`,
        mode: 'fallback',
        arrows: [{ from: 'e2', to: 'e4', color: 'green' }],
        latencyMs: 4,
        triggered: true,
        skipReason: null,
        fallbackReason: 'provider_deterministic',
      }),
    ),
    submitFeedbackReaction: vi.fn(async () => ({ eventId: 'evt-mock-1' })),
    submitFeedbackPulse: vi.fn(async () => ({ pulseId: 'pls-mock-1' })),
    getCurriculumPhases: vi.fn(async () => ({
      schemaVersion: 'v1',
      catalogRevision: 'test',
      etag: '"test"',
      phases: [],
    })),
    getCurriculumModule: vi.fn(async () => null),
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(),
    ...overrides,
  };
}

function createMockEngine(): ChessEnginePort {
  return {
    init: vi.fn(async () => undefined),
    isReady: vi.fn(() => true),
    analyze: vi.fn(async ({ fen }) => ({
      fen,
      depth: 6,
      bestMove: 'e2e4',
      ponderMove: null,
      elapsedMs: 5,
      lines: [
        {
          multipv: 1,
          depth: 6,
          scoreCp: 35,
          whiteScoreCp: 35,
          mateIn: null,
          pv: ['e2e4'],
          bestMove: 'e2e4',
        },
      ],
    })),
    stop: vi.fn(),
    terminate: vi.fn(),
  };
}

describe("Coach's Corner UI", () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/play?mode=sparring&level=1');
    setLandscapeViewport();
  });

  it('switches EN/UK language and Academy/Hustler personas live', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const engine = createMockEngine();
    render(<App api={api} engine={engine} />);

    expect(screen.getAllByText('Academy Coach').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Welcome to the board!/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Account Menu' }));
    await user.click(screen.getByRole('button', { name: /settings/i }));
    await user.click(screen.getByRole('button', { name: /park hustler/i }));
    await user.keyboard('{Escape}');
    expect(screen.getAllByText('Park Hustler').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Alright rookie, eyes on the board/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Account Menu' }));
    await user.click(screen.getByRole('button', { name: 'UK' }));
    await user.keyboard('{Escape}');
    expect(screen.getAllByText('Парковий Майстер').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Ну що, новачку/i)).toBeInTheDocument();
  });

  it('requests grounded Why? commentary via ApiPort and updates when persona changes', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const engine = createMockEngine();
    render(<App api={api} engine={engine} />);

    await user.click(screen.getByRole('button', { name: /^why\?$/i }));

    await waitFor(() => {
      expect(api.requestCoachComment).toHaveBeenCalledWith(
        expect.objectContaining({
          trigger: 'why',
          persona: 'academy',
          lang: 'en',
        }),
      );
    });
    expect(screen.getByText('Grounded academy note for Start.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Account Menu' }));
    await user.click(screen.getByRole('button', { name: /settings/i }));
    await user.click(screen.getByRole('button', { name: /park hustler/i }));
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(api.requestCoachComment).toHaveBeenCalledWith(
        expect.objectContaining({
          trigger: 'why',
          persona: 'hustler',
          lang: 'en',
        }),
      );
    });
    expect(screen.getByText('Grounded hustler note for Start.')).toBeInTheDocument();
  });

  it('supports Facebook-style unified reaction trigger, chevron tray, long-press tray, Simpler, arrows, active badges & error toast', async () => {
    const user = userEvent.setup();
    const submitMock = vi.fn(async (req: FeedbackReactionRequest) => {
      if (req.reaction === 'confusing') {
        throw new Error('Network error');
      }
      return { eventId: `evt-${req.reaction}` };
    });
    const api = createMockApi({ submitFeedbackReaction: submitMock });
    const engine = createMockEngine();
    render(<App api={api} engine={engine} />);

    await user.click(screen.getByRole('button', { name: /^why\?$/i }));
    await waitFor(() => {
      expect(screen.getByText('Grounded academy note for Start.')).toBeInTheDocument();
    });

    const groups = screen.getAllByRole('group', { name: /coach comment feedback/i });
    const whyGroup = groups[0];

    // Quick-tap 👍 toggles Helpful immediately
    const helpfulBtn = whyGroup.querySelector('button[aria-label="Helpful"]') as HTMLButtonElement;
    await user.click(helpfulBtn);
    await waitFor(() => {
      expect(submitMock).toHaveBeenCalledWith(
        expect.objectContaining({
          reaction: 'helpful',
          persona: 'academy',
          lang: 'en',
          moveSan: 'Start',
          coachText: 'Grounded academy note for Start.',
        }),
      );
    });
    expect(helpfulBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent(/helpful/i);

    // Open tray via chevron button and pick Simpler
    const toggleBtn = whyGroup.querySelector(
      'button[data-reaction-tray-toggle="true"]',
    ) as HTMLButtonElement;
    await user.click(toggleBtn);
    const tray = document.querySelector('[data-reaction-tray="true"]') as HTMLElement;
    expect(tray).not.toBeNull();
    expect(tray.querySelectorAll('button[data-reaction-option]')).toHaveLength(5);

    await user.click(tray.querySelector('button[data-reaction-option="simpler"]') as HTMLButtonElement);
    expect(document.querySelector('[data-reaction-tray="true"]')).toBeNull();
    expect(screen.getByText('Simple idea for Start.')).toBeInTheDocument();
    expect(whyGroup.querySelector('button[data-active-reaction="simpler"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Escape closes tray cleanly
    await user.click(toggleBtn);
    expect(document.querySelector('[data-reaction-tray="true"]')).not.toBeNull();
    await user.keyboard('{Escape}');
    expect(document.querySelector('[data-reaction-tray="true"]')).toBeNull();

    // Long-press on 👍 opens tray without toggling Helpful off
    vi.useFakeTimers();
    fireEvent.pointerDown(helpfulBtn);
    act(() => {
      vi.advanceTimersByTime(360);
    });
    vi.useRealTimers();
    fireEvent.pointerUp(helpfulBtn);
    fireEvent.click(helpfulBtn);
    expect(helpfulBtn).toHaveAttribute('aria-pressed', 'true');
    const longPressTray = document.querySelector('[data-reaction-tray="true"]') as HTMLElement;
    expect(longPressTray).not.toBeNull();

    // Pick Show arrows from long-press tray
    await user.click(
      longPressTray.querySelector('button[data-reaction-option="arrows"]') as HTMLButtonElement,
    );
    await waitFor(() => {
      const arrowsSvg = document.getElementById('play-arena__arrows');
      expect(arrowsSvg?.querySelector('[data-arrow-from="e2"][data-arrow-to="e4"]')).not.toBeNull();
    });

    // Open tray and pick Harder
    await user.click(toggleBtn);
    await user.click(
      document.querySelector('button[data-reaction-option="harder"]') as HTMLButtonElement,
    );
    await waitFor(() => {
      expect(submitMock).toHaveBeenCalledWith(
        expect.objectContaining({ reaction: 'harder' }),
      );
    });

    // Open tray and pick Confusing -> error toast
    await user.click(toggleBtn);
    await user.click(
      document.querySelector('button[data-reaction-option="confusing"]') as HTMLButtonElement,
    );
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/could not save feedback/i);
    });
  });

  it('toggles Live vs Debrief coaching mode cleanly', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const engine = createMockEngine();
    render(<App api={api} engine={engine} />);

    const deliveryBtn = screen.getByRole('button', {
      name: /toggle live or debrief coaching mode/i,
    });
    expect(deliveryBtn).toHaveAttribute('aria-pressed', 'false');
    expect(deliveryBtn).toHaveTextContent('Live');

    await user.click(deliveryBtn);
    expect(deliveryBtn).toHaveAttribute('aria-pressed', 'true');
    expect(deliveryBtn).toHaveTextContent('Debrief');
    expect(screen.getByText(/debrief mode active/i)).toBeInTheDocument();
  });

  it('uses .arena-btn--primary on the primary Finish CTA (#108)', () => {
    const api = createMockApi();
    const engine = createMockEngine();
    render(<App api={api} engine={engine} />);

    const finishBtn = screen.getByRole('button', { name: /finish/i });
    expect(finishBtn).toHaveClass('arena-btn--primary');
  });
});
