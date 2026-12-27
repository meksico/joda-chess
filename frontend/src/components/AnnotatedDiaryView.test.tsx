import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import { buildRouteUrl, parseRoute } from '../shared/routes';
import type { AnnotatedDiaryResponse, GameSummary } from '../shared/types';
import { AnnotatedDiaryView } from './AnnotatedDiaryView';

const ANNOTATED_RAPID_GAME: GameSummary = {
  gameId: 'game-0000000000a1',
  mode: 'rapid_training',
  etudeId: null,
  level: 5,
  timeControl: '15+10',
  result: 'win',
  movesCount: 38,
  scores5d: {
    material: 92,
    tactics: 86,
    calculation: 84,
    kingSafety: 88,
    tempo: 80,
  },
  highlightMove: '19. Nd5!',
  turningPoint: '22. f4!',
  savedAt: '2026-12-09T08:00:00Z',
  selfReview: {
    unassistedNotes:
      '[Move 12 Check-In Plan] Control the d5 outpost with the knight before pushing f4 on the kingside. ' +
      'Calculated three concrete replies after Black challenged the center with c6 and e5, maintaining a crisp initiative into the rook endgame.',
    turningPoints: ['endgame_transition', 'missed_tactic'],
    move12Imbalances: ['minor_pieces', 'pawn_structure'],
    wordCount: 35,
    variationCount: 4,
    completedBeforeEngine: true,
  },
};

const SECOND_PAGE_GAME: GameSummary = {
  gameId: 'game-0000000000a2',
  mode: 'sparring',
  etudeId: null,
  level: 3,
  result: 'draw',
  movesCount: 28,
  scores5d: {
    material: 74,
    tactics: 72,
    calculation: 70,
    kingSafety: 76,
    tempo: 68,
  },
  highlightMove: '14. Bc4',
  turningPoint: '18. Qxe4',
  savedAt: '2026-12-08T14:30:00Z',
  selfReview: {
    unassistedNotes: 'Revealed engine early to inspect missed fork.',
    turningPoints: ['critical_blunder'],
    move12Imbalances: ['space'],
    wordCount: 8,
    variationCount: 1,
    completedBeforeEngine: false,
  },
};

function makeMockApi(
  handler: NonNullable<ApiPort['getAnnotatedDiary']>,
): ApiPort {
  return {
    getMe: vi.fn(),
    patchMe: vi.fn(),
    getGamificationSummary: vi.fn(),
    saveGame: vi.fn(),
    getGame: vi.fn(),
    getAnnotatedDiary: vi.fn(handler),
    getAdminFeedback: vi.fn(),
    requestCoachComment: vi.fn(),
    submitFeedbackReaction: vi.fn(),
    submitFeedbackPulse: vi.fn(),
    getCurriculumPhases: vi.fn(),
    getCurriculumModule: vi.fn(),
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(),
  };
}

describe('/profile/diary deep-link routing & AnnotatedDiaryView (#84)', () => {
  it('parses and builds canonical /profile/diary URLs with view-scoped filters', () => {
    expect(parseRoute('/profile/diary', '')).toEqual({
      route: { name: 'diary', mode: 'all' },
      canonicalUrl: '/profile/diary',
    });

    const filteredUrl = buildRouteUrl({
      name: 'diary',
      mode: 'rapid_training',
      imbalance: 'pawn_structure',
      qualifiedOnly: true,
      settings: 'open',
    });
    expect(filteredUrl).toBe(
      '/profile/diary?mode=rapid_training&imbalance=pawn_structure&qualified=true&settings=open',
    );
    expect(parseRoute('/profile/diary', filteredUrl.split('?')[1] ?? '')).toEqual({
      route: {
        name: 'diary',
        mode: 'rapid_training',
        imbalance: 'pawn_structure',
        qualifiedOnly: true,
        settings: 'open',
      },
      canonicalUrl: filteredUrl,
    });
  });

  it('renders annotated games, Move-12 tags, turning points, notes expand, pagination, and 5D Scorecard links', async () => {
    const getDiary = vi.fn(async (opts): Promise<AnnotatedDiaryResponse> => {
      if (opts?.cursor === 'cursor-page-2') {
        return {
          items: [SECOND_PAGE_GAME],
          total: 2,
          qualifiedCount: 1,
          move12Count: 1,
          limit: 10,
          nextCursor: null,
          hasMore: false,
        };
      }
      return {
        items: [ANNOTATED_RAPID_GAME],
        total: 2,
        qualifiedCount: 1,
        move12Count: 1,
        limit: 10,
        nextCursor: 'cursor-page-2',
        hasMore: true,
      };
    });
    const api = makeMockApi(getDiary);
    const onOpenScorecard = vi.fn();
    const onChangeFilters = vi.fn();

    render(
      <AnnotatedDiaryView
        t={COPY.en}
        lang="en"
        mode="all"
        api={api}
        onChangeFilters={onChangeFilters}
        onOpenScorecard={onOpenScorecard}
        onStartRapidMove12={vi.fn()}
        onOpenBadges={vi.fn()}
        onOpenSettings={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    expect(document.getElementById(ANCHORS.annotatedDiary)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/1\/10 qualified/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/1\/10 audited/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Minor pieces/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Pawn structure/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Endgame transition/i)).toBeInTheDocument();
    expect(screen.getByText(/19\. Nd5!/i)).toBeInTheDocument();

    // Expand long notes
    const expandBtn = screen.getByRole('button', { name: /Read full notes/i });
    fireEvent.click(expandBtn);
    expect(screen.getByRole('button', { name: /Show less/i })).toBeInTheDocument();

    // Open 5D Scorecard & Edit Review links
    fireEvent.click(screen.getByRole('button', { name: /5D Scorecard/i }));
    expect(onOpenScorecard).toHaveBeenCalledWith('game-0000000000a1', 'radar');

    fireEvent.click(screen.getByRole('button', { name: /Edit Review/i }));
    expect(onOpenScorecard).toHaveBeenCalledWith('game-0000000000a1', 'review');

    // Cursor pagination loads page 2 and appends second entry
    fireEvent.click(screen.getByRole('button', { name: /Load More Games/i }));
    await waitFor(() => {
      expect(screen.getByText(/Engine Revealed Early/i)).toBeInTheDocument();
    });
    expect(getDiary).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: 'cursor-page-2' }),
    );

    // Filter interactions invoke onChangeFilters
    fireEvent.click(screen.getByRole('button', { name: /Rapid Training/i }));
    expect(onChangeFilters).toHaveBeenCalledWith({
      mode: 'rapid_training',
      imbalance: undefined,
      qualifiedOnly: false,
    });

    fireEvent.change(screen.getByLabelText(/Move-12 Imbalance/i), {
      target: { value: 'pawn_structure' },
    });
    expect(onChangeFilters).toHaveBeenCalledWith({
      mode: 'all',
      imbalance: 'pawn_structure',
      qualifiedOnly: false,
    });
  });

  it('renders Ukrainian localization and empty-state CTA cleanly', async () => {
    const api = makeMockApi(async () => ({
      items: [],
      total: 0,
      qualifiedCount: 0,
      move12Count: 0,
      limit: 10,
      nextCursor: null,
      hasMore: false,
    }));
    const onStartRapidMove12 = vi.fn();

    render(
      <AnnotatedDiaryView
        t={COPY.uk}
        lang="uk"
        mode="all"
        api={api}
        onChangeFilters={vi.fn()}
        onOpenScorecard={vi.fn()}
        onStartRapidMove12={onStartRapidMove12}
        onOpenBadges={vi.fn()}
        onOpenSettings={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Ще немає анотованих партій/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: /Щоденник партій/i })).toBeInTheDocument();

    const ctaButtons = screen.getAllByRole('button', { name: /Грати рапід 15\+10/i });
    fireEvent.click(ctaButtons[ctaButtons.length - 1]);
    expect(onStartRapidMove12).toHaveBeenCalledTimes(1);
  });

  it('uses global board theme chrome, themed select input, and semantic W/D/L badges (#107)', async () => {
    const lossGame: GameSummary = {
      ...SECOND_PAGE_GAME,
      gameId: 'game-0000000000a3',
      result: 'loss',
    };
    const api = makeMockApi(async () => ({
      items: [ANNOTATED_RAPID_GAME, SECOND_PAGE_GAME, lossGame],
      total: 3,
      qualifiedCount: 1,
      move12Count: 1,
      limit: 10,
      nextCursor: null,
      hasMore: false,
    }));

    const { container } = render(
      <AnnotatedDiaryView
        t={COPY.en}
        lang="en"
        mode="all"
        api={api}
        onChangeFilters={vi.fn()}
        onOpenScorecard={vi.fn()}
        onStartRapidMove12={vi.fn()}
        onOpenBadges={vi.fn()}
        onOpenSettings={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    const main = container.querySelector(`#${ANCHORS.annotatedDiary}`);
    expect(main).toHaveClass('arena-shell', 'editorial-shell', 'editorial-page-shell');
    expect(main).toHaveAttribute('data-editorial-shell', 'page');
    expect(main?.querySelector('header')).toHaveAttribute(
      'data-topbar-variant',
      'editorial-roadmap',
    );
    expect(main?.querySelector(`#${ANCHORS.editorialBottomNav}`)).toBeInTheDocument();
    expect(main?.querySelector('.editorial-kpi-strip')).toBeInTheDocument();
    expect(screen.getByLabelText(/Move-12 Imbalance/i)).toHaveClass('arena-input');

    await waitFor(() => {
      expect(container.querySelector('[data-game-id="game-0000000000a1"]')).toBeInTheDocument();
    });
    expect(container.querySelector('[data-game-id="game-0000000000a1"]')).toHaveTextContent('Win');
    expect(
      container
        .querySelector('[data-game-id="game-0000000000a1"]')
        ?.querySelector('.arena-card--success'),
    ).toBeInTheDocument();
    expect(
      container
        .querySelector('[data-game-id="game-0000000000a2"]')
        ?.querySelector('.arena-card--warning'),
    ).toBeInTheDocument();
    expect(
      container
        .querySelector('[data-game-id="game-0000000000a3"]')
        ?.querySelector('.arena-card--danger'),
    ).toBeInTheDocument();
    expect(main?.textContent ?? '').not.toMatch(
      /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/,
    );
    expect(main?.innerHTML ?? '').not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);
  });
});
