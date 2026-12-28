import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_SETTINGS } from '../domain/gamification';
import { CHESS_PIECE_TYPES, type ClashPiecePair } from '../domain/clashPair';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { saveBoardStylePreference } from '../shared/boardThemes';
import { COPY } from '../shared/i18n';
import type { CurriculumPhasesResponse, GameSummary, UserSession } from '../shared/types';
import { AppChromeProvider } from './AppTopBar';
import { HubView } from './HubView';

const TEST_USER: UserSession = {
  uid: 'u1',
  email: 'player@jodachess.local',
  displayName: 'Eugene Garkavtsev',
  isAdmin: false,
  settings: DEFAULT_USER_SETTINGS,
};

function makePhase(order: number, phaseId: `phase_${1 | 2 | 3 | 4 | 5 | 6}`, nameEn: string) {
  return {
    phase: {
      phaseId,
      order,
      pedagogySystem: 'MINIGAMES' as const,
      title: { en: `Phase ${order}: ${nameEn}`, uk: `Етап ${order}: ${nameEn}` },
      summary: { en: `${nameEn} training summary.`, uk: `Опис ${nameEn}.` },
      targetEloBand: { min: (order - 1) * 300, max: order * 300 + 200 },
      playableInRelease: 'v0.2.0' as const,
      unlockGate: {
        ruleType: 'none' as const,
        requiredModuleId: null,
        minScore100: null,
        minAccuracyPct: null,
        consecutiveClears: null,
        maxHintsAllowed: null,
        timeLimitSec: null,
        cooldownDaysOnPartial: null,
        minExamPoints: null,
        partialMinExamPoints: null,
        resetBlockModuleIds: [],
        starRubric: { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 },
      },
    },
    unlocked: order === 1,
    totalModules: 24,
    playableModules: 24,
    masteredModules: order === 1 ? 12 : 0,
    earnedStars: order === 1 ? 30 : 0,
    maxStars: 72,
    modules: [],
  };
}

const SIX_PHASES: CurriculumPhasesResponse = {
  schemaVersion: 'v1',
  catalogRevision: 'test',
  etag: 'e1',
  phases: [
    makePhase(1, 'phase_1', 'Mini-Games'),
    makePhase(2, 'phase_2', 'Steps Method'),
    makePhase(3, 'phase_3', 'Endgames'),
    makePhase(4, 'phase_4', 'Imbalances'),
    makePhase(5, 'phase_5', 'Woodpecker'),
    makePhase(6, 'phase_6', 'Mastery Exams'),
  ],
};

const GAMES: GameSummary[] = [
  {
    gameId: 'g1',
    mode: 'sparring',
    etudeId: null,
    level: 1,
    result: 'win',
    scores5d: { material: 80, tactics: 70, calculation: 60, kingSafety: 90, tempo: 50 },
    highlightMove: '12. Qf7#',
    turningPoint: '10... Ke7',
  },
  {
    gameId: 'g2',
    mode: 'rapid_training',
    etudeId: null,
    level: 4,
    timeControl: '15+10',
    result: 'draw',
    scores5d: { material: 60, tactics: 50, calculation: 40, kingSafety: 70, tempo: 70 },
    highlightMove: '20. Be3',
    turningPoint: '18. d5',
  },
];

function renderHub(options?: {
  lang?: 'en' | 'uk';
  api?: ApiPort;
  initialClashPair?: ClashPiecePair;
  onOpenPhase?: (phase: string) => void;
  onOpenRoadmap?: () => void;
  onOpenPlay?: () => void;
}) {
  const lang = options?.lang ?? 'en';
  const api =
    options?.api ??
    ({
      getCurriculumPhases: vi.fn().mockResolvedValue(SIX_PHASES),
      listGames: vi.fn().mockResolvedValue([]),
    } as unknown as ApiPort);
  const onOpenPhase = options?.onOpenPhase ?? vi.fn<(phase: string) => void>();
  const onOpenRoadmap = options?.onOpenRoadmap ?? vi.fn<() => void>();
  const onOpenPlay = options?.onOpenPlay ?? vi.fn<() => void>();

  const rendered = render(
    <AppChromeProvider
      value={{
        t: COPY[lang],
        lang,
        route: { name: 'hub' },
        user: TEST_USER,
        gamificationSummary: null,
        lastPlayRoute: { name: 'play', mode: 'sparring', level: 1 },
        onNavigate: vi.fn(),
        onSelectLang: vi.fn(),
        onOpenSettings: vi.fn(),
        onSignOut: vi.fn(),
      }}
    >
      <HubView
        t={COPY[lang]}
        lang={lang}
        user={TEST_USER}
        api={api}
        gamificationSummary={null}
        initialClashPair={options?.initialClashPair}
        onOpenPhase={onOpenPhase}
        onOpenRoadmap={onOpenRoadmap}
        onOpenPlay={onOpenPlay}
      />
    </AppChromeProvider>,
  );

  return { ...rendered, onOpenPhase, onOpenRoadmap, onOpenPlay, api };
}

afterEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.boardTheme;
  delete document.documentElement.dataset.boardFrame;
  delete document.documentElement.dataset.boardMood;
});

describe('HubView (#137)', () => {
  it('renders empty-state safely before the first game and opens/dismisses the 5D Radar modal', async () => {
    renderHub();

    await waitFor(() => {
      expect(document.querySelector('[data-phase-id="phase_1"]')).toBeInTheDocument();
    });

    expect(document.getElementById(ANCHORS.hubView)).toHaveClass('arena-shell', 'editorial-shell');
    expect(screen.getByTestId('hub-skill-index')).toHaveTextContent('0');
    expect(screen.getByTestId('hub-stat-games')).toHaveTextContent('0');
    expect(screen.getByTestId('hub-stat-wins')).toHaveTextContent('0');
    expect(screen.getByTestId('hub-stat-draws')).toHaveTextContent('0');
    expect(screen.getByTestId('hub-stat-losses')).toHaveTextContent('0');

    // Open modal & verify empty note + radar + 5 dimensions
    const trigger = screen.getByRole('button', { name: /VIEW 5D RADAR/i });
    fireEvent.click(trigger);
    const modal = document.getElementById(ANCHORS.hubRadarModal)!;
    expect(modal).toBeInTheDocument();
    expect(within(modal).getByTestId('scorecard-radar-svg')).toBeInTheDocument();
    expect(within(modal).getByText(/Play your first game/i)).toBeInTheDocument();
    expect(within(modal).getByTestId('hub-radar-dim-material')).toBeInTheDocument();
    expect(within(modal).getByTestId('hub-radar-dim-tempo')).toBeInTheDocument();

    // Dismiss via Escape
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById(ANCHORS.hubRadarModal)).toBeNull();

    // Dismiss via Close button
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Close 5D Radar' }));
    expect(document.getElementById(ANCHORS.hubRadarModal)).toBeNull();

    // Dismiss via Backdrop pointerdown (handled by useDismissibleOverlay)
    fireEvent.click(trigger);
    fireEvent.pointerDown(document.getElementById(ANCHORS.hubRadarModal)!);
    expect(document.getElementById(ANCHORS.hubRadarModal)).toBeNull();
  });

  it('displays populated stats, navigates all 6 shield epics, sparring CTA, and bottom nav tabs', async () => {
    const api = {
      getCurriculumPhases: vi.fn().mockResolvedValue(SIX_PHASES),
      listGames: vi.fn().mockResolvedValue(GAMES),
    } as unknown as ApiPort;

    const onOpenPhase = vi.fn<(phase: string) => void>();
    const onOpenRoadmap = vi.fn<() => void>();
    const onOpenPlay = vi.fn<() => void>();
    renderHub({ api, onOpenPhase, onOpenRoadmap, onOpenPlay });

    await waitFor(() => {
      expect(screen.getByTestId('hub-stat-games')).toHaveTextContent('2');
    });

    expect(screen.getByTestId('hub-stat-wins')).toHaveTextContent('1');
    expect(screen.getByTestId('hub-stat-draws')).toHaveTextContent('1');
    expect(screen.getByTestId('hub-stat-losses')).toHaveTextContent('0');
    expect(screen.getByTestId('hub-skill-index')).toHaveTextContent('64');

    const track = document.querySelector('.editorial-epics-track');
    expect(track).toHaveAttribute('data-scroll-x', 'true');

    for (const id of ['phase_1', 'phase_2', 'phase_3', 'phase_4', 'phase_5', 'phase_6']) {
      const card = document.querySelector(`[data-phase-id="${id}"]`) as HTMLButtonElement;
      expect(card).toBeInTheDocument();
      fireEvent.click(card);
    }
    expect(onOpenPhase.mock.calls.map((c) => c[0])).toEqual([
      'phase_1',
      'phase_2',
      'phase_3',
      'phase_4',
      'phase_5',
      'phase_6',
    ]);
    // Ensure clean titles without redundant "Phase 1:" prefix or dev IDs
    expect(screen.getByText('Mini-Games')).toBeInTheDocument();
    expect(screen.queryByText(/Phase 1:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/MG-1\.1\.1/i)).not.toBeInTheDocument();

    fireEvent.click(document.getElementById(ANCHORS.hubSparringCta)!);
    expect(onOpenPlay).toHaveBeenCalledTimes(1);

    const nav = within(document.getElementById(ANCHORS.editorialBottomNav)!);
    fireEvent.click(nav.getByRole('button', { name: 'ROADMAP' }));
    expect(onOpenRoadmap).toHaveBeenCalledTimes(1);
    fireEvent.click(nav.getByRole('button', { name: 'PLAY' }));
    expect(onOpenPlay).toHaveBeenCalledTimes(2);
  });

  it('supports Ukrainian copy and recovers cleanly from load error via Retry', async () => {
    const getCurriculumPhases = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(SIX_PHASES);
    const api = {
      getCurriculumPhases,
      listGames: vi.fn().mockResolvedValue([]),
    } as unknown as ApiPort;

    renderHub({ lang: 'uk', api });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'ДАШБОРД' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Повторити' }));
    await waitFor(() => {
      expect(document.querySelector('[data-phase-id="phase_1"]')).toBeInTheDocument();
    });
  });

  it('mounts SkillIndexClashCard with valid pieces and shuffles/remounts on tap (#176)', async () => {
    renderHub({ initialClashPair: { whitePiece: 'knight', blackPiece: 'king' } });

    await waitFor(() => {
      expect(document.querySelector('[data-phase-id="phase_1"]')).toBeInTheDocument();
    });

    const firstStage = screen.getByTestId('hub-clash-stage');
    expect(firstStage).toHaveAttribute('data-white-piece', 'knight');
    expect(firstStage).toHaveAttribute('data-black-piece', 'king');

    const replayBtn = screen.getByTestId('hub-clash-replay-btn');
    fireEvent.click(replayBtn);

    const nextStage = screen.getByTestId('hub-clash-stage');
    expect(nextStage).not.toBe(firstStage);
    const nextWhite = nextStage.getAttribute('data-white-piece') ?? '';
    const nextBlack = nextStage.getAttribute('data-black-piece') ?? '';
    expect(CHESS_PIECE_TYPES).toContain(nextWhite);
    expect(CHESS_PIECE_TYPES).toContain(nextBlack);
    expect(nextWhite !== 'knight' || nextBlack !== 'king').toBe(true);
  });

  it('renders 6 illustrated epic crest WebPs and switches all 6 reactively with board theme (#186)', async () => {
    renderHub();

    await waitFor(() => {
      expect(document.querySelector('[data-phase-id="phase_6"]')).toBeInTheDocument();
    });

    const getCardSnapshot = () =>
      [1, 2, 3, 4, 5, 6].map((order) => {
        const card = document.querySelector<HTMLButtonElement>(`[data-phase-id="phase_${order}"]`);
        const img = card?.querySelector<HTMLImageElement>('img.editorial-shield-card__art');
        return {
          theme: card?.getAttribute('data-epic-theme'),
          src: img?.getAttribute('src'),
        };
      });

    expect(getCardSnapshot()).toEqual(
      [1, 2, 3, 4, 5, 6].map((order) => ({
        theme: 'forest',
        src: `/epic-tiles/forest/phase_${order}.webp`,
      })),
    );

    act(() => {
      saveBoardStylePreference({ theme: 'sand' });
    });
    expect(getCardSnapshot()).toEqual(
      [1, 2, 3, 4, 5, 6].map((order) => ({
        theme: 'sand',
        src: `/epic-tiles/sand/phase_${order}.webp`,
      })),
    );

    act(() => {
      document.documentElement.dataset.boardTheme = 'obsidian';
    });
    await waitFor(() => {
      expect(getCardSnapshot()).toEqual(
        [1, 2, 3, 4, 5, 6].map((order) => ({
          theme: 'obsidian',
          src: `/epic-tiles/obsidian/phase_${order}.webp`,
        })),
      );
    });
  });

  it('remounts without skeleton flash when returning with warm api cache (#190)', async () => {
    const getCurriculumPhases = vi
      .fn()
      .mockResolvedValueOnce(SIX_PHASES)
      .mockReturnValueOnce(new Promise<CurriculumPhasesResponse>(() => {}));
    const api = {
      getCurriculumPhases,
      listGames: vi.fn().mockResolvedValue(GAMES),
    } as unknown as ApiPort;

    const first = renderHub({ api });
    await waitFor(() => {
      expect(document.querySelector('[data-phase-id="phase_6"]')).toBeInTheDocument();
    });
    first.unmount();

    renderHub({ api });
    expect(screen.queryByTestId('hub-epics-skeleton')).toBeNull();
    for (const order of [1, 2, 3, 4, 5, 6]) {
      expect(document.querySelector(`[data-phase-id="phase_${order}"]`)).toBeInTheDocument();
    }
    expect(getCurriculumPhases).toHaveBeenCalledTimes(2);
  });
});
