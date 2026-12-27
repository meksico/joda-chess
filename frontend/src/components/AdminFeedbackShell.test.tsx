import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpApiAdapter } from '../adapters/httpApiAdapter';
import { AdminForbiddenError, type ApiPort } from '../ports/apiPort';
import { COPY } from '../shared/i18n';
import type { AdminFilter } from '../shared/routes';
import type { AdminFeedbackData, Lang } from '../shared/types';
import { AdminFeedbackShell } from './AdminFeedbackShell';

const SAMPLE_DATA: AdminFeedbackData = {
  kpis: {
    totalEvents: 4,
    helpfulRate: 0.5,
    justRightCount: 1,
    confusingCount: 1,
    totalGames: 2,
  },
  reactionCounts: {
    helpful: 1,
    simpler: 0,
    arrows: 0,
    harder: 0,
    confusing: 1,
  },
  pulseDistribution: {
    tooEasy: 0,
    justRight: 1,
    brainFried: 1,
  },
  events: [
    {
      eventId: 'evt-1',
      kind: 'reaction',
      gameId: 'game-etude-1',
      userEmail: 'alex@jodachess.local',
      moveSan: 'Nxe5',
      fen: '6k1/5ppp/8/4r3/2N5/8/5PPP/6K1 w - - 0 1',
      label: 'Helpful',
      reaction: 'helpful',
      note: 'Free 5-point Rook on e5!',
      lang: 'en',
      persona: 'academy',
      createdAt: '2026-11-30T18:10:00Z',
    },
    {
      eventId: 'evt-2',
      kind: 'reaction',
      gameId: 'game-sparring-1',
      userEmail: 'marta@jodachess.local',
      moveSan: 'Qd2xd5',
      fen: '6k1/5ppp/2p1p3/3r4/6b1/4N3/3Q1PPP/6K1 w - - 0 1',
      label: 'Confusing',
      reaction: 'confusing',
      note: 'Незрозуміло, чому d5 захищено.',
      lang: 'uk',
      persona: 'hustler',
      createdAt: '2026-11-30T18:12:00Z',
    },
    {
      eventId: 'pls-1',
      kind: 'pulse',
      gameId: 'game-sparring-1',
      userEmail: 'marta@jodachess.local',
      moveSan: 'Game End',
      fen: '—',
      label: 'Just right',
      pulseRating: 'just_right',
      note: 'Loved the danger halos!',
      lang: 'en',
      persona: 'academy',
      createdAt: '2026-11-30T18:15:00Z',
    },
  ],
  games: [
    {
      gameId: 'game-sparring-1',
      uid: 'u-marta',
      userEmail: 'marta@jodachess.local',
      mode: 'sparring',
      etudeId: null,
      level: 2,
      pgn: '1. e4 e5 2. Nf3 Nc6',
      scores5d: { material: 82, tactics: 76, calculation: 68, kingSafety: 84, tempo: 70 },
      highlightMove: '2. Nf3',
      turningPoint: '2... Nc6',
      savedAt: '2026-11-30T18:14:00Z',
      reactionCount: 1,
      confusingCount: 1,
      pulseRating: 'just_right',
      pulseNote: 'Loved the danger halos!',
    },
    {
      gameId: 'game-etude-1',
      uid: 'u-alex',
      userEmail: 'alex@jodachess.local',
      mode: 'etude',
      etudeId: 'etude-1',
      level: 1,
      pgn: '1. Nxe5',
      scores5d: { material: 100, tactics: 100, calculation: 75, kingSafety: 80, tempo: 80 },
      highlightMove: '1. Nxe5',
      turningPoint: '1. Nxe5',
      savedAt: '2026-11-30T18:11:00Z',
      reactionCount: 1,
      confusingCount: 0,
      pulseRating: 'brain_fried',
      pulseNote: 'Fast warmup',
    },
  ],
};

function createMockApi(overrides?: Partial<ApiPort>): ApiPort {
  return {
    getMe: vi.fn(async () => ({
      uid: 'admin-1',
      email: 'admin@jodachess.local',
      displayName: 'Admin',
      isAdmin: true,
    })),
    patchMe: vi.fn(),
    getGamificationSummary: vi.fn(),
    saveGame: vi.fn(async () => ({ gameId: 'g1', savedAt: '2026-11-30T18:00:00Z' })),
    getGame: vi.fn(async () => null),
    getAdminFeedback: vi.fn(async (filter: AdminFilter) => {
      if (filter === 'confusing') {
        return {
          ...SAMPLE_DATA,
          events: SAMPLE_DATA.events.filter((e) => e.reaction === 'confusing'),
        };
      }
      if (filter === 'pulse') {
        return {
          ...SAMPLE_DATA,
          events: SAMPLE_DATA.events.filter((e) => e.kind === 'pulse'),
        };
      }
      return SAMPLE_DATA;
    }),
    requestCoachComment: vi.fn(async () => ({
      text: 'ok',
      simplerText: 'ok',
      mode: 'fallback' as const,
      arrows: [],
      latencyMs: 1,
      triggered: true,
    })),
    submitFeedbackReaction: vi.fn(async () => ({ eventId: 'evt-x' })),
    submitFeedbackPulse: vi.fn(async () => ({ pulseId: 'pls-x' })),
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

describe('AdminFeedbackShell', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders KPIs, pulse distribution, reaction breakdown, feedback items, and game transcripts', async () => {
    const api = createMockApi();
    const onOpenScorecard = vi.fn();
    const onChangeFilter = vi.fn();

    render(
      <AdminFeedbackShell
        t={COPY.en}
        lang="en"
        filter="all"
        api={api}
        onChangeFilter={onChangeFilter}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenScorecard={onOpenScorecard}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('kpi-total-events')).toHaveTextContent('4');
    });

    expect(screen.getByTestId('kpi-helpful-rate')).toHaveTextContent('50%');
    expect(screen.getByTestId('kpi-just-right')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-confusing-count')).toHaveTextContent('1');

    expect(screen.getByTestId('admin-pulse-distribution')).toHaveTextContent('Just right');
    expect(screen.getByTestId('admin-pulse-distribution')).toHaveTextContent('1 (50%)');
    expect(screen.getByTestId('admin-reaction-breakdown')).toHaveTextContent('Helpful');
    expect(screen.getByTestId('admin-reaction-breakdown')).toHaveTextContent('Confusing');

    expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(3);
    expect(screen.getByTestId('admin-pgn-move-list')).toHaveTextContent('1. e4 e5');
    expect(screen.getByTestId('admin-pgn-move-list')).toHaveTextContent('2. Nf3 Nc6');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Confusing' }));
    expect(onChangeFilter).toHaveBeenCalledWith('confusing');

    // Filter events down to selected game transcript (game-sparring-1 has 2 events)
    await user.click(screen.getByRole('button', { name: /filter events/i }));
    expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(2);

    // Clear game filter -> back to all 3 events
    await user.click(screen.getByRole('button', { name: /✕ clear/i }));
    expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(3);

    // Select second game transcript via game pill and open its 5D scorecard
    await user.click(screen.getByRole('button', { name: /Etude 1: Free Lunch/i }));
    expect(screen.getByTestId('admin-pgn-move-list')).toHaveTextContent('1. Nxe5');
    await user.click(screen.getByRole('button', { name: /5d scorecard/i }));
    expect(onOpenScorecard).toHaveBeenCalledWith('game-etude-1');
  });

  it('renders localized Ukrainian chrome and badges when lang is uk', async () => {
    const api = createMockApi();
    const lang: Lang = 'uk';

    render(
      <AdminFeedbackShell
        t={COPY[lang]}
        lang={lang}
        filter="all"
        api={api}
        onChangeFilter={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenScorecard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/розподіл 5-секундного пульсу/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/статистика реакцій/i)).toBeInTheDocument();
    expect(screen.getByText(/транскрипти партій/i)).toBeInTheDocument();
  });

  it('renders 403 Forbidden guard without leaking demo data when AdminForbiddenError is thrown', async () => {
    const api = createMockApi({
      getAdminFeedback: vi.fn(async () => {
        throw new AdminForbiddenError();
      }),
    });
    const onBackToBoard = vi.fn();

    render(
      <AdminFeedbackShell
        t={COPY.en}
        lang="en"
        filter="all"
        api={api}
        onChangeFilter={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={onBackToBoard}
        onOpenScorecard={vi.fn()}
      />,
    );

    const alert = await screen.findByTestId('admin-forbidden-alert');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent(/admin access required \(403\)/i);
    expect(screen.queryByTestId('admin-feedback-item')).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /← back/i }));
    expect(onBackToBoard).toHaveBeenCalledTimes(1);
  });

  it('HttpApiAdapter.getAdminFeedback throws AdminForbiddenError on HTTP 403', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ error: 'ForbiddenError' }), { status: 403 }));
    const adapter = new HttpApiAdapter('nonadmin@jodachess.local');

    await expect(adapter.getAdminFeedback('all')).rejects.toBeInstanceOf(AdminForbiddenError);
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/admin/feedback?filter=all',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer dev:nonadmin@jodachess.local',
        }),
      }),
    );
  });

  it('steps across cursor pages (Next -> Prev) and forwards limit/fromDate options', async () => {
    const getAdminFeedback = vi.fn(
      async (
        _filter: AdminFilter,
        options?: { limit?: number; cursor?: string | null; fromDate?: string | null },
      ) => {
        if (options?.cursor === 'cursor-page-2') {
          return {
            ...SAMPLE_DATA,
            events: [SAMPLE_DATA.events[2]],
            nextCursor: null,
            limit: options.limit ?? 25,
            fromDate: options.fromDate ?? null,
          };
        }
        return {
          ...SAMPLE_DATA,
          events: SAMPLE_DATA.events.slice(0, 2),
          nextCursor: 'cursor-page-2',
          limit: options?.limit ?? 25,
          fromDate: options?.fromDate ?? null,
        };
      },
    );
    const api = createMockApi({ getAdminFeedback });
    const onChangeQuery = vi.fn();

    render(
      <AdminFeedbackShell
        t={COPY.en}
        lang="en"
        filter="all"
        limit={10}
        fromDate="2026-11-30"
        api={api}
        onChangeFilter={vi.fn()}
        onChangeQuery={onChangeQuery}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenScorecard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('admin-page-indicator')).toHaveTextContent('Page 1');
    });
    expect(getAdminFeedback).toHaveBeenLastCalledWith('all', {
      limit: 10,
      fromDate: '2026-11-30',
    });
    expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(2);

    const prevBtn = screen.getByRole('button', { name: /prev/i });
    const nextBtn = screen.getByRole('button', { name: /next/i });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    const user = userEvent.setup();
    await user.click(nextBtn);

    await waitFor(() => {
      expect(screen.getByTestId('admin-page-indicator')).toHaveTextContent('Page 2 · End of list');
    });
    expect(getAdminFeedback).toHaveBeenLastCalledWith('all', {
      limit: 10,
      cursor: 'cursor-page-2',
      fromDate: '2026-11-30',
    });
    expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(1);
    expect(prevBtn).toBeEnabled();
    expect(nextBtn).toBeDisabled();

    await user.click(prevBtn);
    await waitFor(() => {
      expect(screen.getByTestId('admin-page-indicator')).toHaveTextContent('Page 1');
    });
    expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(2);

    // Changing page size invokes onChangeQuery
    await user.selectOptions(screen.getByLabelText(/page size/i), '50');
    expect(onChangeQuery).toHaveBeenCalledWith({
      filter: 'all',
      fromDate: '2026-11-30',
      limit: 50,
    });
  });

  it('HttpApiAdapter.getAdminFeedback serializes limit, cursor, and fromDate and maps nextCursor', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          kpis: {
            totalEvents: 5,
            helpfulRate: 0.5,
            justRightCount: 1,
            confusingCount: 2,
            totalGames: 1,
          },
          reactionCounts: { helpful: 2, simpler: 0, arrows: 0, harder: 0, confusing: 2 },
          pulseDistribution: { tooEasy: 0, justRight: 1, brainFried: 0 },
          events: [],
          pulses: [],
          games: [],
          nextCursor: 'tok-abc',
          limit: 10,
          fromDate: '2026-12-01T00:00:00.000000Z',
        }),
        { status: 200 },
      ),
    );
    const adapter = new HttpApiAdapter('admin@jodachess.local');
    const result = await adapter.getAdminFeedback('confusing', {
      limit: 10,
      cursor: 'tok-prev',
      fromDate: '2026-12-01',
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/admin/feedback?filter=confusing&limit=10&cursor=tok-prev&fromDate=2026-12-01',
      expect.any(Object),
    );
    expect(result.nextCursor).toBe('tok-abc');
    expect(result.limit).toBe(10);
    expect(result.fromDate).toBe('2026-12-01T00:00:00.000000Z');
  });

  it('aligns AdminFeedbackShell onto arena-shell, AppPageTopBar with Settings, theme surfaces, and zero dark-slate classes (#108)', async () => {
    const api = createMockApi();
    const onOpenSettings = vi.fn();

    const { container } = render(
      <AdminFeedbackShell
        t={COPY.en}
        lang="en"
        filter="all"
        api={api}
        onChangeFilter={vi.fn()}
        onToggleLang={vi.fn()}
        onOpenSettings={onOpenSettings}
        onBackToBoard={vi.fn()}
        onOpenScorecard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('kpi-total-events')).toHaveTextContent('4');
    });

    const mainEl = container.querySelector('main#admin-feedback');
    expect(mainEl).toHaveClass('arena-shell', 'editorial-shell', 'editorial-page-shell');
    expect(mainEl).toHaveAttribute('data-editorial-shell', 'page');
    expect(container.querySelector('header')).toHaveAttribute(
      'data-topbar-variant',
      'editorial-roadmap',
    );
    expect(container.querySelector('#editorial-bottom-nav')).toBeInTheDocument();
    expect(container.querySelectorAll('.editorial-kpi-strip').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('.editorial-admin-panel').length).toBeGreaterThanOrEqual(4);
    expect(container.querySelectorAll('.arena-input').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('.arena-btn--primary').length).toBeGreaterThanOrEqual(1);
    expect(container.querySelectorAll('.arena-code-block').length).toBeGreaterThanOrEqual(2);
    expect(container.innerHTML).not.toMatch(/\bbg-slate-(?:950|900|800)\b/);
    expect(mainEl?.innerHTML ?? '').not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);
    expect(mainEl?.textContent ?? '').not.toMatch(
      /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Account Menu/i }));
    await user.click(screen.getByRole('button', { name: COPY.en.gamification.navSettings }));
    expect(onOpenSettings).toHaveBeenCalledWith('board');
  });
});
