import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import type { ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { COPY } from '../shared/i18n';
import type {
  FeedbackPulseRequest,
  GameCreateRequest,
  GameSummary,
  NewlyUnlockedBadge,
} from '../shared/types';
import { ScorecardViewShell } from './ScorecardViewShell';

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

const SAMPLE_GAME: GameSummary = {
  gameId: 'game-test-42',
  mode: 'sparring',
  etudeId: null,
  level: 2,
  pgn: '1. e4 e5 2. Nf3 Nc6',
  scores5d: {
    material: 92,
    tactics: 80,
    calculation: 60,
    kingSafety: 95,
    tempo: 70,
  },
  highlightMove: '4. Nxe5 (+5)',
  turningPoint: '5. Qh5 (-260 cp · try d4)',
};

function createMockApi(overrides?: Partial<ApiPort>): ApiPort {
  const savedGames = new Map<string, GameSummary>([[SAMPLE_GAME.gameId, SAMPLE_GAME]]);
  return {
    getMe: vi.fn(async () => ({
      uid: 'dev-local-player',
      email: 'player@jodachess.local',
      displayName: 'Local Tester',
      isAdmin: true,
    })),
    patchMe: vi.fn(),
    getGamificationSummary: vi.fn(),
    saveGame: vi.fn(async (payload: GameCreateRequest) => {
      const gameId = 'game-persisted-1';
      const savedAt = '2026-11-30T18:00:00Z';
      savedGames.set(gameId, {
        gameId,
        mode: payload.mode,
        etudeId: payload.etudeId,
        level: payload.level,
        pgn: payload.pgn,
        scores5d: payload.scores5d,
        highlightMove: payload.highlightMove,
        turningPoint: payload.turningPoint,
        savedAt,
      });
      return { gameId, savedAt };
    }),
    getGame: vi.fn(async (gameId: string) => savedGames.get(gameId) ?? null),
    getAdminFeedback: vi.fn(async () => ({
      kpis: { totalEvents: 0, helpfulRate: 0, justRightCount: 0, confusingCount: 0, totalGames: 0 },
      reactionCounts: { helpful: 0, simpler: 0, arrows: 0, harder: 0, confusing: 0 },
      pulseDistribution: { tooEasy: 0, justRight: 0, brainFried: 0 },
      events: [],
      games: [],
    })),
    requestCoachComment: vi.fn(async () => ({
      text: 'Coach note.',
      simplerText: 'Simple note.',
      mode: 'fallback' as const,
      arrows: [],
      latencyMs: 2,
      triggered: true,
      skipReason: null,
      fallbackReason: 'provider_deterministic',
    })),
    submitFeedbackReaction: vi.fn(async () => ({ eventId: 'evt-1' })),
    submitFeedbackPulse: vi.fn(async () => ({ pulseId: 'pls-1' })),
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
      depth: 5,
      bestMove: 'e7e5',
      ponderMove: null,
      elapsedMs: 4,
      lines: [
        {
          multipv: 1,
          depth: 5,
          scoreCp: 20,
          whiteScoreCp: 20,
          mateIn: null,
          pv: ['e7e5'],
          bestMove: 'e7e5',
        },
      ],
    })),
    stop: vi.fn(),
    terminate: vi.fn(),
  };
}

describe('ScorecardViewShell & 5s Pulse (REQ-SCORE-001..003, REQ-FDBK-002)', () => {
  beforeEach(() => {
    setLandscapeViewport();
  });

  it('renders 5D SVG radar, dimension bars, highlight move, turning point, and debrief recap', async () => {
    const api = createMockApi();
    render(
      <ScorecardViewShell
        t={COPY.en}
        lang="en"
        gameId={SAMPLE_GAME.gameId}
        api={api}
        debriefNotes={[
          {
            id: 'd-1',
            moveSan: 'e5',
            kind: 'ai_move',
            summary: 'Coach played e5 (Lv2).',
          },
        ]}
        onToggleLang={vi.fn()}
        onPlayAgain={vi.fn()}
        onMissingGame={vi.fn()}
        onPulseSaved={vi.fn()}
      />,
    );

    const radar = await screen.findByTestId('scorecard-radar-svg');
    expect(radar).toBeInTheDocument();
    expect(screen.getByTestId('scorecard-radar-polygon')).toHaveAttribute('points');
    expect(screen.getByTestId('scorecard-overall-badge')).toHaveTextContent('79/100');

    const dimBars = screen.getByTestId('scorecard-dim-bars');
    expect(dimBars).toHaveTextContent('92/100');
    expect(dimBars).toHaveTextContent('80/100');
    expect(dimBars).toHaveTextContent('60/100');
    expect(dimBars).toHaveTextContent('95/100');
    expect(dimBars).toHaveTextContent('70/100');

    expect(screen.getByTestId('scorecard-best-move')).toHaveTextContent('4. Nxe5 (+5)');
    expect(screen.getByTestId('scorecard-turning-point')).toHaveTextContent('5. Qh5');
    expect(screen.getByTestId('scorecard-debrief-recap')).toHaveTextContent(
      'Coach played e5 (Lv2).',
    );
  });

  it('submits the 5-second session pulse rating and trimmed note to storage', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const onPulseSaved = vi.fn();

    render(
      <ScorecardViewShell
        t={COPY.en}
        lang="en"
        gameId={SAMPLE_GAME.gameId}
        api={api}
        onToggleLang={vi.fn()}
        onPlayAgain={vi.fn()}
        onMissingGame={vi.fn()}
        onPulseSaved={onPulseSaved}
      />,
    );

    await screen.findByTestId('scorecard-radar-svg');

    const brainFriedBtn = screen.getByRole('button', { name: /brain fried/i });
    await user.click(brainFriedBtn);
    expect(brainFriedBtn).toHaveAttribute('aria-pressed', 'true');

    const noteInput = screen.getByLabelText(/optional 1-line note/i);
    await user.type(noteInput, '  Knight forks were tricky!  ');

    await user.click(screen.getByRole('button', { name: /save pulse & continue/i }));

    await waitFor(() => {
      expect(api.submitFeedbackPulse).toHaveBeenCalledTimes(1);
    });
    const payload = (api.submitFeedbackPulse as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as FeedbackPulseRequest;
    expect(payload).toEqual({
      gameId: SAMPLE_GAME.gameId,
      rating: 'brain_fried',
      note: 'Knight forks were tricky!',
    });
    expect(onPulseSaved).toHaveBeenCalledTimes(1);
  });

  it('triggers onPulseError without navigating when pulse submission fails', async () => {
    const user = userEvent.setup();
    const onPulseSaved = vi.fn();
    const onPulseError = vi.fn();
    const api = createMockApi({
      submitFeedbackPulse: vi.fn(async () => {
        throw new Error('Network down');
      }),
    });

    render(
      <ScorecardViewShell
        t={COPY.en}
        lang="en"
        gameId={SAMPLE_GAME.gameId}
        api={api}
        onToggleLang={vi.fn()}
        onPlayAgain={vi.fn()}
        onMissingGame={vi.fn()}
        onPulseSaved={onPulseSaved}
        onPulseError={onPulseError}
      />,
    );

    await screen.findByTestId('scorecard-radar-svg');
    await user.click(screen.getByRole('button', { name: /save pulse & continue/i }));

    await waitFor(() => {
      expect(onPulseError).toHaveBeenCalledTimes(1);
    });
    expect(onPulseSaved).not.toHaveBeenCalled();
  });

  it('invokes onMissingGame when game lookup returns null', async () => {
    const api = createMockApi();
    const onMissingGame = vi.fn();

    render(
      <ScorecardViewShell
        t={COPY.uk}
        lang="uk"
        gameId="missing-999"
        api={api}
        onToggleLang={vi.fn()}
        onPlayAgain={vi.fn()}
        onMissingGame={onMissingGame}
        onPulseSaved={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(onMissingGame).toHaveBeenCalledTimes(1);
    });
  });

  it('finishes a Street Sparring game from PlayArena, persists via saveGame, and opens the deep-linked scorecard', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const engine = createMockEngine();
    window.history.replaceState(null, '', '/play?mode=sparring&level=1');

    render(<App api={api} engine={engine} />);

    // Play 1. e4 and wait for engine reply before finishing
    await user.click(screen.getByRole('button', { name: 'e2' }));
    await user.click(screen.getByRole('button', { name: 'e4' }));
    await screen.findByText(/Coach played/i);

    await user.click(screen.getByRole('button', { name: /^finish$/i }));

    await waitFor(() => {
      expect(api.saveGame).toHaveBeenCalledTimes(1);
      expect(window.location.pathname).toBe('/scorecard/game-persisted-1');
    });

    const savedPayload = (api.saveGame as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as GameCreateRequest;
    expect(savedPayload.mode).toBe('sparring');
    expect(savedPayload.etudeId).toBeNull();
    expect(savedPayload.highlightMove).toContain('1. e4');

    await screen.findByTestId('scorecard-radar-svg');
    expect(screen.getByTestId('scorecard-best-move')).toHaveTextContent('1. e4');

    // Toggle language to UK via Account Menu inline switcher on Scorecard view
    await user.click(screen.getByRole('button', { name: 'Account Menu' }));
    await user.click(screen.getByRole('button', { name: 'UK' }));
    await user.keyboard('{Escape}');
    expect(
      screen.getByRole('heading', { name: /післяматчева 5d-картка навичок/i }),
    ).toBeInTheDocument();
  });

  it('locks Engine Debrief before save, tracks live word & variation counters, persists selfReview, emits ACH-PR-02 toast, and unlocks debrief', async () => {
    const user = userEvent.setup();
    const achPr02Badge: NewlyUnlockedBadge = {
      badgeId: 'ACH-PR-02',
      family: 'CONTINUITY_PROCESS',
      tierRank: 'SILVER',
      title: { en: 'Honest Mirror', uk: 'Чесне дзеркало' },
      description: {
        en: 'Complete an unassisted post-game self-review before engine reveal.',
        uk: 'Завершіть самостійний аналіз партії до відкриття рушія.',
      },
      iconKey: 'journal',
      unlockedAt: '2026-12-07T07:00:00Z',
    };

    const api = createMockApi({
      saveGame: vi.fn(async (payload: GameCreateRequest) => ({
        gameId: payload.gameId ?? SAMPLE_GAME.gameId,
        savedAt: '2026-12-07T07:00:00Z',
        streakDelta: {
          logicalDate: '2026-12-07',
          qualifiedToday: true,
          newlyQualifiedToday: false,
          currentDailyStreak: 1,
          longestDailyStreak: 1,
          streakShieldsAvailable: 0,
          shieldEarnedToday: false,
          shieldsConsumedOnGap: 0,
          softResetApplied: false,
          reboundWeekActive: false,
          reboundRestored: false,
          dailyActiveMinutesToday: 15,
          fatigueWarningActive: false,
          fatigueCapReachedToday: false,
          creditFrozenByFatigue: false,
          woodpeckerSprintExempt: false,
          selfReviewValid: true,
        },
        newlyUnlockedBadges: [achPr02Badge],
      })),
    });

    window.history.replaceState(null, '', `/scorecard/${SAMPLE_GAME.gameId}?tab=review`);
    render(<App api={api} engine={createMockEngine()} />);

    const reviewPanel = await screen.findByRole('tabpanel', {
      name: /unassisted post-game self-review journal/i,
    });
    expect(reviewPanel).toHaveAttribute('id', 'scorecard-view__self-review');
    expect(reviewPanel).toHaveAttribute('data-engine-locked', 'true');
    expect(screen.getByTestId('self-review-engine-gate')).toHaveAttribute(
      'data-engine-locked',
      'true',
    );
    expect(screen.queryByText('4. Nxe5 (+5)')).not.toBeInTheDocument();

    // Enter notes + 3 variation lines + turning-point tag + Move-12 imbalance
    await user.type(
      screen.getByLabelText(/unassisted game notes/i),
      'Controlled the center early and spotted tactical pressure on e5.',
    );
    expect(screen.getByTestId('self-review-word-counter')).toHaveTextContent('10/200 words');
    expect(screen.getByTestId('self-review-strk08-status')).toHaveTextContent(/need 200\+ words/i);

    await user.type(
      screen.getByLabelText(/candidate variation lines/i),
      '4. Nxe5 Nxe5 5. d4{enter}5. Qh5 g6 6. Qxe5+{enter}6. Bc4 Nf6 7. O-O',
    );
    expect(screen.getByTestId('self-review-variation-counter')).toHaveTextContent('3/3 lines');
    expect(screen.getByTestId('self-review-strk08-status')).toHaveTextContent(/unassisted ready/i);

    await user.type(screen.getByLabelText(/turning-point tags/i), '4. Nxe5');
    await user.click(screen.getByRole('button', { name: /^add$/i }));
    await user.click(screen.getByRole('button', { name: /pawn structure/i }));

    await user.click(screen.getByRole('button', { name: /save self-review & unlock engine/i }));

    await waitFor(() => {
      expect(api.saveGame).toHaveBeenCalledTimes(1);
    });
    const savePayload = (api.saveGame as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as GameCreateRequest;
    expect(savePayload.gameId).toBe(SAMPLE_GAME.gameId);
    expect(savePayload.selfReview).toEqual({
      unassistedNotes: 'Controlled the center early and spotted tactical pressure on e5.',
      turningPoints: ['4. Nxe5'],
      move12Imbalances: ['pawn_structure'],
      wordCount: 10,
      variationCount: 3,
      completedBeforeEngine: true,
    });

    // Badge unlock toast for ACH-PR-02 + Engine Debrief unlocked immediately
    expect(screen.getByRole('status')).toHaveTextContent(/honest mirror/i);
    expect(screen.getByTestId('self-review-engine-gate')).toHaveAttribute(
      'data-engine-locked',
      'false',
    );
    expect(screen.getByText('4. Nxe5 (+5)')).toBeInTheDocument();
  });

  it('sets completedBeforeEngine=false when learner reveals Engine Debrief early and supports UK parity', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const onNotify = vi.fn();

    render(
      <ScorecardViewShell
        t={COPY.uk}
        lang="uk"
        gameId={SAMPLE_GAME.gameId}
        tab="review"
        api={api}
        onToggleLang={vi.fn()}
        onPlayAgain={vi.fn()}
        onMissingGame={vi.fn()}
        onPulseSaved={vi.fn()}
        onNotify={onNotify}
      />,
    );

    const panel = await screen.findByRole('tabpanel', {
      name: /щоденник самостійного післяматчевого аналізу/i,
    });
    expect(panel).toHaveAttribute('data-engine-locked', 'true');

    // Reveal engine debrief BEFORE saving notes
    await user.click(screen.getByRole('button', { name: /відкрити розбір рушія зараз/i }));
    expect(screen.getByTestId('self-review-engine-gate')).toHaveAttribute(
      'data-engine-locked',
      'false',
    );
    expect(screen.getByText('4. Nxe5 (+5)')).toBeInTheDocument();
    expect(onNotify).toHaveBeenCalledWith(COPY.uk.toasts.engineDebriefUnlockedEarly, 'warning');

    // Now type 205 words and save -> completedBeforeEngine MUST be false
    const longNotes = Array.from({ length: 205 }, (_, i) => `хід${i}`).join(' ');
    const notesBox = screen.getByLabelText(/самостійні нотатки до партії/i);
    await user.click(notesBox);
    await user.paste(longNotes);
    expect(screen.getByTestId('self-review-word-counter')).toHaveTextContent('205/200 слів');

    await user.click(screen.getByRole('button', { name: /зберегти самоаналіз/i }));

    await waitFor(() => {
      expect(api.saveGame).toHaveBeenCalledTimes(1);
    });
    const savePayload = (api.saveGame as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as GameCreateRequest;
    expect(savePayload.selfReview?.completedBeforeEngine).toBe(false);
    expect(savePayload.selfReview?.wordCount).toBe(205);
  });

  it('uses editorial page shell, CSS-var RadarChart5D, KPI strip, action bar, and adaptive inputs (#153)', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const onOpenSettings = vi.fn();

    const { container, rerender } = render(
      <ScorecardViewShell
        t={COPY.en}
        lang="en"
        gameId={SAMPLE_GAME.gameId}
        tab="radar"
        api={api}
        onToggleLang={vi.fn()}
        onOpenSettings={onOpenSettings}
        onPlayAgain={vi.fn()}
        onMissingGame={vi.fn()}
        onPulseSaved={vi.fn()}
      />,
    );

    const radar = await screen.findByTestId('scorecard-radar-svg');
    const main = container.querySelector('main');
    expect(main).toHaveClass('arena-shell', 'editorial-shell', 'editorial-page-shell');
    expect(main).toHaveAttribute('data-editorial-shell', 'page');
    expect(main?.querySelector('header')).toHaveAttribute('data-topbar-variant', 'editorial-game');
    expect(main?.textContent ?? '').not.toMatch(/\b(?:STRK|ACH)-[A-Z0-9-]+\b|\bIM-4\.4\.5\b/);
    expect(screen.getByRole('tablist', { name: COPY.en.selfReview.tablistAria })).toBeInTheDocument();
    expect(main?.querySelector('.editorial-kpi-strip')).not.toBeNull();
    expect(main?.querySelectorAll('.editorial-scorecard-bottom-bar .editorial-play-action-btn')).toHaveLength(2);
    expect(screen.getByTestId('scorecard-main-panel')).toBeInTheDocument();
    expect(screen.getByTestId('scorecard-dim-bars')).toBeInTheDocument();
    expect(container.querySelector('.editorial-scorecard-radar-card')).not.toBeNull();
    expect(container.querySelector('#scorecard-view__pulse-note')).toHaveClass('arena-input');

    const polygons = radar.querySelectorAll('polygon');
    expect(polygons[0]).toHaveAttribute('fill', 'var(--radar-bg)');
    expect(polygons[0]).toHaveAttribute('stroke', 'var(--radar-grid)');
    expect(polygons[1]).toHaveAttribute('stroke', 'var(--radar-grid)');
    expect(radar.querySelector('line')).toHaveAttribute('stroke', 'var(--radar-grid)');
    const dataPoly = screen.getByTestId('scorecard-radar-polygon');
    expect(dataPoly).toHaveAttribute('fill', 'var(--radar-fill)');
    expect(dataPoly).toHaveAttribute('stroke', 'var(--radar-stroke)');
    const dot = radar.querySelector('circle');
    expect(dot).toHaveAttribute('fill', 'var(--radar-dot)');
    expect(dot).toHaveAttribute('stroke', 'var(--radar-dot-stroke)');
    const texts = radar.querySelectorAll('text');
    expect(texts[0]).toHaveAttribute('fill', 'var(--radar-score-text)');
    expect(texts[1]).toHaveAttribute('fill', 'var(--radar-label-text)');

    await user.click(screen.getByRole('button', { name: 'Account Menu' }));
    await user.click(screen.getByRole('button', { name: /Settings/i }));
    expect(onOpenSettings).toHaveBeenCalledWith('board');

    rerender(
      <ScorecardViewShell
        t={COPY.en}
        lang="en"
        gameId={SAMPLE_GAME.gameId}
        tab="review"
        api={api}
        onToggleLang={vi.fn()}
        onOpenSettings={onOpenSettings}
        onPlayAgain={vi.fn()}
        onMissingGame={vi.fn()}
        onPulseSaved={vi.fn()}
      />,
    );

    expect(await screen.findByLabelText(/Unassisted game notes/i)).toHaveClass('arena-input');
    expect(screen.getByLabelText(/Candidate variation lines/i)).toHaveClass('arena-input');
    expect(screen.getByLabelText(/Turning-point tags/i)).toHaveClass('arena-input');
    expect(main?.textContent ?? '').not.toMatch(/\b(?:STRK|ACH)-[A-Z0-9-]+\b|\bIM-4\.4\.5\b/);
  });
});
