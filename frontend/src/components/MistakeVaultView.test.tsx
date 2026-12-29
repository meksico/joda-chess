import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import {
  DEFAULT_VISUAL_AIDS,
  type CurriculumSessionResponse,
  type MistakeVaultResponse,
} from '../shared/types';
import { MistakeVaultView } from './MistakeVaultView';

const VAULT_RESPONSE: MistakeVaultResponse = {
  total: 1,
  limit: 50,
  items: [
    {
      state: {
        uid: 'dev-local-player',
        exerciseId: 'ex_st_2_1_1_001',
        moduleId: 'st_2_1_1',
        attemptsCount: 2,
        solvedCount: 1,
        blunderCount: 1,
        avgSolveTimeMs: 14200,
        streakCount: 1,
        inMistakeVault: true,
        lastAttemptAt: '2026-12-06T08:00:00Z',
        nextReviewAt: '2026-12-07T08:00:00Z',
      },
      exercise: {
        exerciseId: 'ex_st_2_1_1_001',
        moduleId: 'st_2_1_1',
        phaseId: 'phase_2',
        mode: 'PUZZLE_GUIDED',
        source: 'jodachess_original',
        sourcePuzzleId: null,
        fen: '6k1/5ppp/8/4r3/2N5/8/5PPP/6K1 w - - 0 1',
        playerColor: 'w',
        themeTags: ['hangingPiece'],
        ratingBand: 760,
        prompt: {
          en: 'Capture the undefended black rook.',
          uk: 'Заберіть незахищену чорну туру.',
        },
        hintText: {
          en: 'Check what your knight on c4 attacks.',
          uk: 'Перевірте, на що нападає ваш кінь із c4.',
        },
        timeLimitSec: 60,
        solutionTree: {
          uciMoves: ['c4e5'],
          altWinningMoves: [],
          maxPoints: 10,
          remedialModuleId: null,
        },
      },
      moduleTitle: { en: 'Double Attack & Forks', uk: 'Подвійний удар та вилки' },
    },
  ],
};

function createVaultApi(
  vaultResponse: MistakeVaultResponse = VAULT_RESPONSE,
): ApiPort {
  return {
    getMe: vi.fn(),
    patchMe: vi.fn(),
    getGamificationSummary: vi.fn(),
    saveGame: vi.fn(),
    getGame: vi.fn(),
    getAdminFeedback: vi.fn(),
    requestCoachComment: vi.fn(),
    submitFeedbackReaction: vi.fn(),
    submitFeedbackPulse: vi.fn(),
    getCurriculumPhases: vi.fn(),
    getCurriculumModule: vi.fn(),
    getMistakeVault: vi.fn(async () => vaultResponse),
    submitCurriculumSession: vi.fn(
      async (payload): Promise<CurriculumSessionResponse> => ({
        sessionId: payload.sessionId,
        moduleId: payload.moduleId,
        phaseId: 'phase_2',
        idempotentReplay: false,
        score100: 100,
        stars: 3,
        accuracyPct: 100,
        passedGate: true,
        gateReason: 'Exit gate mastered.',
        progress: {
          uid: 'dev-local-player',
          moduleId: payload.moduleId,
          phaseId: 'phase_2',
          status: 'mastered',
          bestScore100: 100,
          stars: 3,
          currentStreak: 1,
          bestStreak: 1,
          attemptsCount: 2,
          updatedAt: '2026-12-06T08:30:00Z',
        },
        unlockedModuleIds: [],
        unlockedPhaseIds: [],
        mistakeVaultUpdated: [
          {
            uid: 'dev-local-player',
            exerciseId: 'ex_st_2_1_1_001',
            moduleId: 'st_2_1_1',
            attemptsCount: 3,
            solvedCount: 2,
            blunderCount: 1,
            avgSolveTimeMs: 12000,
            streakCount: 2,
            inMistakeVault: false,
            lastAttemptAt: '2026-12-06T08:30:00Z',
            nextReviewAt: null,
          },
        ],
        remedialModuleIds: [],
        recordedAt: '2026-12-06T08:30:00Z',
      }),
    ),
  };
}

describe('MistakeVaultView component (#40)', () => {
  it('loads Mistake Vault queue, solves an item cleanly, graduates it (2/2), and shows empty clear state', async () => {
    const api = createVaultApi();
    const onNotify = vi.fn();

    render(
      <MistakeVaultView
        t={COPY.en}
        lang="en"
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onClearModuleFilter={vi.fn()}
        onOpenModule={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onToggleLang={vi.fn()}
        onNotify={onNotify}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.mistakeVaultList)).not.toBeNull();
    });

    expect(screen.getByText('Graduation 1/2')).toBeInTheDocument();
    expect(screen.getAllByText('Hanging Piece').length).toBeGreaterThanOrEqual(1);

    // Solve c4 -> e5
    fireEvent.click(screen.getByRole('button', { name: 'c4' }));
    fireEvent.click(screen.getByRole('button', { name: 'e5' }));

    await waitFor(() => {
      expect(api.submitCurriculumSession).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(screen.getByText('Mistake Vault is Clear!')).toBeInTheDocument();
    });
    expect(onNotify).not.toHaveBeenCalled();
  });

  it('closes back to Roadmap on Escape when no square is selected', async () => {
    const api = createVaultApi({ total: 0, limit: 50, items: [] });
    const onBackToRoadmap = vi.fn();

    render(
      <MistakeVaultView
        t={COPY.en}
        lang="en"
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onClearModuleFilter={vi.fn()}
        onOpenModule={vi.fn()}
        onBackToRoadmap={onBackToRoadmap}
        onBackToBoard={vi.fn()}
        onToggleLang={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Mistake Vault is Clear!')).toBeInTheDocument();
    });

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onBackToRoadmap).toHaveBeenCalledWith('phase_2');
  });

  it('renders on EditorialArenaShell with horizontal queue strip, progress bar, hidden bottom nav & zero visible dev IDs (#156)', async () => {
    const devIdRe = /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/;
    const api = createVaultApi();

    render(
      <MistakeVaultView
        t={COPY.en}
        lang="en"
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onClearModuleFilter={vi.fn()}
        onOpenModule={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onToggleLang={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.mistakeVaultList)).not.toBeNull();
    });

    const root = document.getElementById(ANCHORS.mistakeVault)!;
    expect(root).toHaveAttribute('data-editorial-shell', 'arena');
    expect(document.getElementById(ANCHORS.editorialBottomNav)).toBeNull();
    const list = document.getElementById(ANCHORS.mistakeVaultList)!;
    expect(list).toHaveAttribute('data-scroll-x', 'true');
    expect(root.querySelector('.editorial-drill-progress-track')).not.toBeNull();
    expect(root.textContent ?? '').not.toMatch(devIdRe);
  });

  it('uses portrait EditorialMessageDeck, folds graduation bar inside prompt card, and prepends Hint (#225)', async () => {
    const user = userEvent.setup();
    const origW = window.innerWidth;
    const origH = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
    try {
      render(
        <MistakeVaultView
          t={COPY.en}
          lang="en"
          visualAids={DEFAULT_VISUAL_AIDS}
          api={createVaultApi()}
          onClearModuleFilter={vi.fn()}
          onOpenModule={vi.fn()}
          onBackToRoadmap={vi.fn()}
          onBackToBoard={vi.fn()}
          onToggleLang={vi.fn()}
          onNotify={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(document.getElementById(ANCHORS.mistakeVaultList)).not.toBeNull();
      });
      const deck = document.querySelector<HTMLElement>('[data-deck-mode="portrait-deck"]')!;
      expect(deck).not.toBeNull();
      expect(document.querySelector('.editorial-drill-strip')).toBeNull();
      expect(deck.querySelector('.editorial-vault-grad-bar--inline')).not.toBeNull();
      expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/1');

      await user.click(screen.getByRole('button', { name: COPY.en.curriculum.microCheckHintBtn }));
      await waitFor(() => {
        expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/2');
      });
      const cardIds = Array.from(deck.querySelectorAll<HTMLElement>('[data-deck-card-id]')).map(
        (el) => el.dataset.deckCardId,
      );
      expect(cardIds[0]).toMatch(/^vault-hint-/);
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: origW, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: origH, configurable: true });
    }
  });
});
