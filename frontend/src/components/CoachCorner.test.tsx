import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import type {
  CoachCommentCard,
  CoachCommentRequest,
  CoachCommentResponse,
  FeedbackReactionRequest,
} from '../shared/types';
import { STANDARD_START_FEN } from '../domain/tacticalFacts';
import { CoachCorner, type CoachCornerProps } from './CoachCorner';

function setViewport(width: number, height: number) {
  act(() => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: width,
    });
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: height,
    });
    window.dispatchEvent(new Event('resize'));
  });
}

function setLandscapeViewport() {
  setViewport(844, 390);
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

    // Quick-tap helpful icon toggles Helpful immediately
    const helpfulBtn = whyGroup.querySelector('button[aria-label="Helpful"]') as HTMLButtonElement;
    expect(helpfulBtn.querySelector('.fi-ts-social-network')).not.toBeNull();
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
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // Open tray via chevron button and pick Simpler
    const toggleBtn = whyGroup.querySelector(
      'button[data-reaction-tray-toggle="true"]',
    ) as HTMLButtonElement;
    await user.click(toggleBtn);
    const tray = document.querySelector('[data-reaction-tray="true"]') as HTMLElement;
    expect(tray).not.toBeNull();
    expect(tray).toHaveAttribute('role', 'dialog');
    expect(tray).toHaveAttribute('aria-modal', 'true');
    expect(tray.parentElement).toHaveAttribute('data-editorial-modal-backdrop', 'true');
    expect(tray.querySelectorAll('button[data-reaction-option]')).toHaveLength(5);
    expect(tray).toHaveTextContent(/Simpler/i);
    expect(tray).toHaveTextContent(/Show arrows/i);
    for (const iconName of ['social-network', 'sparkles', 'bullseye-arrow', 'flame', 'question']) {
      expect(tray.querySelector(`.fi-ts-${iconName}`)).not.toBeNull();
    }

    await user.click(tray.querySelector('button[data-reaction-option="simpler"]') as HTMLButtonElement);
    expect(document.querySelector('[data-reaction-tray="true"]')).toBeNull();
    expect(screen.getByText('Simple idea for Start.')).toBeInTheDocument();
    const simplerChip = whyGroup.querySelector('button[data-active-reaction="simpler"]');
    expect(simplerChip).toHaveAttribute('aria-pressed', 'true');
    expect(simplerChip?.querySelector('.fi-ts-sparkles')).not.toBeNull();

    // Backdrop click closes modal cleanly
    await user.click(toggleBtn);
    const backdropTray = document.querySelector('[data-reaction-tray="true"]') as HTMLElement;
    fireEvent.pointerDown(backdropTray.parentElement!);
    expect(document.querySelector('[data-reaction-tray="true"]')).toBeNull();

    // Escape closes tray cleanly
    await user.click(toggleBtn);
    expect(document.querySelector('[data-reaction-tray="true"]')).not.toBeNull();
    await user.keyboard('{Escape}');
    expect(document.querySelector('[data-reaction-tray="true"]')).toBeNull();

    // Long-press on helpful icon opens tray without toggling Helpful off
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

  it('renders always-open portrait EditorialMessageDeck with subbar in topSlot, hides bottom nav, and uses editorial-game header (#139, #225)', async () => {
    setViewport(390, 844);
    const user = userEvent.setup();
    render(<App api={createMockApi()} engine={createMockEngine()} />);

    expect(document.getElementById(ANCHORS.playArena)).toHaveAttribute('data-play-layout', 'portrait');
    expect(document.getElementById(ANCHORS.editorialBottomNav)).toBeNull();
    expect(document.getElementById(ANCHORS.playArenaHud)).toHaveAttribute(
      'data-topbar-variant',
      'editorial-game',
    );
    expect(screen.getByTestId('play-eval-badge')).toHaveTextContent('+0.0');

    expect(screen.queryByTestId('coach-note-toggle')).toBeNull();
    expect(document.getElementById(ANCHORS.coachCorner)).toHaveAttribute('data-coach-expanded', 'true');
    const deck = document.querySelector<HTMLElement>('[data-deck-mode="portrait-deck"]');
    expect(deck).not.toBeNull();
    const feed = document.getElementById(ANCHORS.coachCornerFeed);
    expect(feed).toBeInTheDocument();
    expect(feed).toHaveClass('editorial-msg-deck__viewport');
    expect(document.getElementById(ANCHORS.coachCornerEtudeBar)).toBeInTheDocument();
    expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/1');

    // Status strip & 4-col Sparring action bar
    const boardBar = document.getElementById(ANCHORS.playArenaBoardBar)!;
    expect(within(boardBar).getByText('White to move')).toBeInTheDocument();
    expect(within(boardBar).getByText('Mat: 0')).toBeInTheDocument();
    expect(within(boardBar).getByText('Move 1')).toBeInTheDocument();

    const footer = document.getElementById(ANCHORS.coachCornerFooter)!;
    expect(within(footer).getByRole('button', { name: 'Hint' })).toBeInTheDocument();
    expect(within(footer).getByRole('button', { name: 'Back' })).toBeInTheDocument();
    expect(within(footer).getByRole('button', { name: 'Reset' })).toBeInTheDocument();
    expect(within(footer).getByRole('button', { name: 'Finish' })).toHaveClass('arena-btn--primary');

    // Mode/level popover opens, exposes scenario select & Lv cycler, and closes on Escape
    await user.click(screen.getByTestId('play-mode-switcher-btn'));
    const popover = screen.getByTestId('play-mode-popover');
    expect(within(popover).getByLabelText(COPY.en.scenarioAria)).toHaveValue('sparring');
    expect(within(popover).getByRole('button', { name: COPY.en.cycleDifficultyAria })).toHaveTextContent('Lv1');
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('play-mode-popover')).toBeNull();

    // Back button returns to /hub
    await user.click(screen.getByRole('button', { name: COPY.en.editorial.backToHubAria }));
    expect(window.location.pathname).toBe('/hub');
  });

  it('prepends blunder alert at 1/N in always-open portrait EditorialMessageDeck (#139, #225)', () => {
    const baseState: CoachCornerProps['gameState'] = {
      mode: 'sparring',
      level: 3,
      timeControl: null,
      fen: STANDARD_START_FEN,
      status: 'idle',
      selectedSquare: null,
      legalTargets: [],
      lastMove: null,
      history: [],
      pendingBlunder: null,
      feed: [],
      blundersDetected: 0,
      blundersRewound: 0,
      blundersNotRewound: 0,
      resignedAtMove: null,
      gameOverReason: null,
      canRewind: false,
      errorMessage: null,
    };
    const welcomeCard: CoachCommentCard = {
      id: 'welcome',
      kind: 'welcome',
      moveSan: 'Start',
      fen: baseState.fen,
      level: 3,
      actor: 'ai',
      trigger: 'why',
      persona: 'academy',
      lang: 'en',
      mode: 'fallback',
      text: 'Welcome!',
      simplerText: 'Simple welcome.',
      arrows: [],
      simplerExpanded: false,
      reactions: {},
    };
    const makeProps = (gameState: CoachCornerProps['gameState']): CoachCornerProps => ({
      t: COPY.en,
      persona: 'academy',
      route: { name: 'play', mode: 'sparring', level: 3 },
      gameState,
      displayLevel: 3,
      objectiveText: 'Sparring',
      isBusy: false,
      isAnalyzingHint: false,
      isAskingWhy: false,
      deliveryMode: 'live',
      deferredDebriefCount: 0,
      timeline: [],
      aiCommentByFeedId: {},
      blunderCard: null,
      welcomeCard,
      onToggleDeliveryMode: vi.fn(),
      onHint: vi.fn(),
      onWhy: vi.fn(),
      onRewind: vi.fn(),
      onKeepBlunder: vi.fn(),
      onNewGame: vi.fn(),
      onFinishGame: vi.fn(),
      onReact: vi.fn(),
      collapsible: true,
      hideFooter: true,
    });

    const { rerender } = render(<CoachCorner {...makeProps(baseState)} />);
    expect(screen.queryByTestId('coach-note-toggle')).toBeNull();
    expect(document.querySelector('[data-deck-mode="portrait-deck"]')).not.toBeNull();
    expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/1');
    expect(document.getElementById(ANCHORS.coachCornerBlunderAlert)).toBeNull();

    rerender(
      <CoachCorner
        {...makeProps({
          ...baseState,
          status: 'blunder_alert',
          canRewind: true,
          pendingBlunder: {
            preBlunderFen: baseState.fen,
            blunderFen: baseState.fen,
            playedMoveSan: 'Ba6',
            playedMoveUci: 'f1a6',
            bestMoveUci: 'g1f3',
            bestMoveSan: 'Nf3',
            cpDelta: -320,
            reasons: ['hanging_piece'],
            hangingSquares: ['a6'],
            arrows: [],
          },
        })}
      />,
    );

    expect(document.getElementById(ANCHORS.coachCorner)).toHaveAttribute('data-coach-expanded', 'true');
    expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/2');
    const alert = document.getElementById(ANCHORS.coachCornerBlunderAlert);
    expect(alert).toBeInTheDocument();
    expect(within(alert!).getByRole('button', { name: COPY.en.rewindMoveBtn })).toBeInTheDocument();
    expect(within(alert!).getByRole('button', { name: COPY.en.keepMoveBtn })).toBeInTheDocument();
  });

  it('renders Rapid 4-col action bar + clock and supports bilingual UK copy + desktop-feed layout (#139, #225)', async () => {
    window.history.replaceState(null, '', '/play?mode=rapid_training&tc=15%2B10&level=4');
    setViewport(1280, 800);
    const user = userEvent.setup();
    render(<App api={createMockApi()} engine={createMockEngine()} />);

    expect(document.getElementById(ANCHORS.playArena)).toHaveAttribute('data-play-layout', 'desktop');
    expect(screen.queryByTestId('coach-note-toggle')).toBeNull();
    expect(document.getElementById(ANCHORS.coachCorner)).toHaveAttribute('data-coach-expanded', 'true');
    expect(document.querySelector('[data-deck-mode="desktop-feed"]')).not.toBeNull();
    expect(document.getElementById(ANCHORS.coachCornerFeed)).toHaveClass('editorial-msg-deck__desktop-list');
    expect(document.getElementById(ANCHORS.playArenaClock)).toBeInTheDocument();
    expect(document.getElementById(ANCHORS.editorialBottomNav)).toBeNull();

    const footer = document.getElementById(ANCHORS.coachCornerFooter)!;
    expect(within(footer).getByRole('button', { name: /pause/i })).toBeInTheDocument();
    expect(screen.getByTestId('rapid-move12-toggle')).toBeInTheDocument();
    expect(within(footer).getByRole('button', { name: /resign/i })).toBeInTheDocument();
    expect(within(footer).getByRole('button', { name: 'Finish' })).toHaveClass('arena-btn--primary');

    // Switch to UK and verify Play Arena editorial translations
    await user.click(screen.getByRole('button', { name: 'Account Menu' }));
    await user.click(screen.getByRole('button', { name: 'UK' }));
    await user.keyboard('{Escape}');

    const boardBar = document.getElementById(ANCHORS.playArenaBoardBar)!;
    expect(within(boardBar).getByText('Хід білих')).toBeInTheDocument();
    expect(within(boardBar).getByText('Мат: 0')).toBeInTheDocument();
    expect(within(boardBar).getByText('Хід 1')).toBeInTheDocument();
    expect(document.getElementById(ANCHORS.coachCornerHeader)).toHaveTextContent('НОТАТКА ТРЕНЕРА');

    // Restore English for subsequent tests
    await user.click(screen.getByRole('button', { name: /меню акаунта/i }));
    await user.click(screen.getByRole('button', { name: 'EN' }));
  });
});
