import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import {
  DEFAULT_VISUAL_AIDS,
  type CurriculumPhaseSpec,
  type CurriculumSessionCreateRequest,
  type CurriculumSessionResponse,
  type ModuleSpec,
  type Phase2ExerciseSpec,
  type UserModuleProgress,
} from '../shared/types';
import { PuzzleArena } from './PuzzleArena';

const DEFAULT_RUBRIC = { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 } as const;

const PHASE_2_SPEC: CurriculumPhaseSpec = {
  phaseId: 'phase_2',
  order: 2,
  pedagogySystem: 'STEPS',
  title: { en: 'Phase 2: Steps Method', uk: 'Етап 2: Метод Кроків' },
  summary: { en: 'Steps Method tactics', uk: 'Тактика Методу Кроків' },
  targetEloBand: { min: 800, max: 1200 },
  playableInRelease: 'v0.2.0',
  unlockGate: { ruleType: 'none', starRubric: DEFAULT_RUBRIC },
};

const GUIDED_MODULE: ModuleSpec = {
  moduleId: 'st_2_1_5',
  code: 'ST-2.1.5',
  phaseId: 'phase_2',
  tierCode: '2.1',
  order: 5,
  title: { en: 'Back-Rank Mates', uk: 'Мат по останній горизонталі' },
  objective: { en: 'Master back-rank checkmates.', uk: 'Опануйте мати по 8-й лінії.' },
  subTier: 'Core',
  playableInRelease: 'v0.2.0',
  primaryMode: 'PUZZLE_GUIDED',
  isDiagnosticMix: false,
  hintsEnabled: true,
  sessionDrawCount: 2,
  poolSize: 4,
  skillWeights: { material: 0.15, tactics: 0.4, calculation: 0.25, kingSafety: 0.1, tempo: 0.1 },
  exitGate: { ruleType: 'min_score', minScore100: 75, starRubric: DEFAULT_RUBRIC },
};

const DIAGNOSTIC_MODULE: ModuleSpec = {
  moduleId: 'st_2_4_6',
  code: 'ST-2.4.6',
  phaseId: 'phase_2',
  tierCode: '2.4',
  order: 24,
  title: { en: 'Phase 2 Gate: Unlabeled Mix', uk: 'Ворота етапу 2: Діагностика' },
  objective: { en: 'Pass >=80% unlabeled tactics in 15m.', uk: 'Пройдіть >=80% за 15 хв.' },
  subTier: 'Gate',
  playableInRelease: 'v0.2.0',
  primaryMode: 'PUZZLE_DIAGNOSTIC',
  isDiagnosticMix: true,
  hintsEnabled: false,
  sessionDrawCount: 2,
  poolSize: 6,
  skillWeights: { material: 0.15, tactics: 0.35, calculation: 0.3, kingSafety: 0.1, tempo: 0.1 },
  exitGate: {
    ruleType: 'diagnostic_accuracy',
    minAccuracyPct: 80,
    maxHintsAllowed: 0,
    timeLimitSec: 900,
    starRubric: DEFAULT_RUBRIC,
  },
};

const BASE_PROGRESS: UserModuleProgress = {
  uid: 'dev-local-player',
  moduleId: 'st_2_1_5',
  phaseId: 'phase_2',
  status: 'unlocked',
  bestScore100: 0,
  stars: 0,
  currentStreak: 0,
  bestStreak: 0,
  attemptsCount: 0,
  updatedAt: '',
};

const GUIDED_EXERCISES: Phase2ExerciseSpec[] = [
  {
    exerciseId: 'ex_st_2_1_5_002',
    moduleId: 'st_2_1_5',
    phaseId: 'phase_2',
    mode: 'PUZZLE_GUIDED',
    source: 'jodachess_original',
    sourcePuzzleId: null,
    fen: '2rr2k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1',
    playerColor: 'w',
    themeTags: ['backRankMate'],
    ratingBand: 855,
    prompt: { en: 'Overpower the back rank.', uk: 'Пробийте 8-му горизонталь.' },
    hintText: { en: 'Trade rooks on d8 first.', uk: 'Почніть із d8.' },
    timeLimitSec: 60,
    solutionTree: {
      uciMoves: ['d1d8', 'c8d8', 'e1e8'],
      altWinningMoves: [],
      maxPoints: 10,
      remedialModuleId: null,
    },
  },
  {
    exerciseId: 'ex_st_2_1_5_004',
    moduleId: 'st_2_1_5',
    phaseId: 'phase_2',
    mode: 'PUZZLE_GUIDED',
    source: 'jodachess_original',
    sourcePuzzleId: null,
    fen: '6k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1',
    playerColor: 'w',
    themeTags: ['mateIn1'],
    ratingBand: 810,
    prompt: { en: 'Deliver mate in 1.', uk: 'Поставте мат в 1 хід.' },
    hintText: { en: 'Push a rook to the 8th rank.', uk: 'Поставте туру на 8-му лінію.' },
    timeLimitSec: 60,
    solutionTree: {
      uciMoves: ['e1e8'],
      altWinningMoves: ['d1d8'],
      maxPoints: 10,
      remedialModuleId: null,
    },
  },
];

const DIAGNOSTIC_EXERCISES: Phase2ExerciseSpec[] = [
  {
    exerciseId: 'ex_st_2_4_6_001',
    moduleId: 'st_2_4_6',
    phaseId: 'phase_2',
    mode: 'PUZZLE_DIAGNOSTIC',
    source: 'jodachess_original',
    sourcePuzzleId: null,
    fen: '6k1/3P1ppp/8/8/8/8/5PPP/6K1 w - - 0 1',
    playerColor: 'w',
    themeTags: ['step3bGate'],
    ratingBand: 1120,
    prompt: { en: 'Find the winning move for White.', uk: 'Знайдіть виграшний хід за білих.' },
    hintText: null,
    timeLimitSec: 45,
    solutionTree: {
      uciMoves: ['d7d8q'],
      altWinningMoves: [],
      maxPoints: 10,
      remedialModuleId: 'st_2_4_4',
    },
  },
  {
    exerciseId: 'ex_st_2_4_6_003',
    moduleId: 'st_2_4_6',
    phaseId: 'phase_2',
    mode: 'PUZZLE_DIAGNOSTIC',
    source: 'jodachess_original',
    sourcePuzzleId: null,
    fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    playerColor: 'w',
    themeTags: ['step3bGate'],
    ratingBand: 1150,
    prompt: { en: 'Find the winning move for White.', uk: 'Знайдіть виграшний хід за білих.' },
    hintText: null,
    timeLimitSec: 45,
    solutionTree: {
      uciMoves: ['e1e8'],
      altWinningMoves: [],
      maxPoints: 10,
      remedialModuleId: 'st_2_4_2',
    },
  },
];

function createMockApi(submitImpl?: ApiPort['submitCurriculumSession']): ApiPort {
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
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(
      submitImpl ??
        (async (payload: CurriculumSessionCreateRequest): Promise<CurriculumSessionResponse> => {
          const solved = payload.attempts.filter((a) => a.solved && !a.timedOut).length;
          const acc = Math.round((10000 * solved) / payload.attempts.length) / 100;
          const score100 = Math.round(
            payload.attempts.reduce((sum, a) => {
              if (!a.solved || a.timedOut) {
                return sum;
              }
              return sum + Math.max(35, 100 - 15 * a.mistakesCount - 10 * a.hintsUsed);
            }, 0) / payload.attempts.length,
          );
          const stars = score100 >= 90 ? 3 : score100 >= 75 ? 2 : score100 >= 60 ? 1 : 0;
          const passedGate = acc >= 80 && score100 >= 60;
          return {
            sessionId: payload.sessionId,
            moduleId: payload.moduleId,
            phaseId: 'phase_2',
            idempotentReplay: false,
            score100,
            stars,
            accuracyPct: acc,
            passedGate,
            gateReason: passedGate ? 'Exit gate mastered.' : 'Diagnostic accuracy below 80.0%.',
            progress: {
              ...BASE_PROGRESS,
              moduleId: payload.moduleId,
              status: passedGate ? 'mastered' : 'in_progress',
              bestScore100: score100,
              stars,
              attemptsCount: 1,
            },
            unlockedModuleIds: passedGate ? ['st_2_1_6'] : [],
            unlockedPhaseIds: [],
            mistakeVaultUpdated: [],
            remedialModuleIds: passedGate ? [] : ['st_2_4_4'],
            recordedAt: '2026-12-06T08:30:00Z',
          };
        }),
    ),
  };
}

describe('PuzzleArena component (#40)', () => {
  it('renders PUZZLE_GUIDED with visible theme tags, max 1 hint, multi-ply auto-reply, altWinningMoves, and submits 100-pt 3★ result', async () => {
    const api = createMockApi();
    const onNotify = vi.fn();
    const onProgressUpdated = vi.fn();

    render(
      <PuzzleArena
        t={COPY.en}
        lang="en"
        phase={PHASE_2_SPEC}
        module={GUIDED_MODULE}
        progress={BASE_PROGRESS}
        exercises={GUIDED_EXERCISES}
        mistakeVaultExerciseIds={['ex_st_2_1_5_002']}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenModule={vi.fn()}
        onOpenMistakeVault={vi.fn()}
        onProgressUpdated={onProgressUpdated}
        onNotify={onNotify}
      />,
    );

    // Theme tag & Mistake Vault priority badge visible in PUZZLE_GUIDED
    expect(screen.getByText('Back-Rank Mate')).toBeInTheDocument();
    expect(screen.getByText('Mistake Vault Priority')).toBeInTheDocument();

    // Hint button available (1/1) -> reveals hintText & disables after 1 hint
    const hintBtn = screen.getByRole('button', { name: /Hint \(1\/1\)/i });
    fireEvent.click(hintBtn);
    expect(screen.getByText('Trade rooks on d8 first.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hint used \(1\/1\)/i })).toBeDisabled();

    // Solve puzzle 1 (multi-ply: d1->d8, auto c8->d8, then e1->e8)
    fireEvent.click(screen.getByRole('button', { name: 'd1' }));
    fireEvent.click(screen.getByRole('button', { name: 'd8' }));
    expect(screen.getByText(/Opponent replied Rxd8/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'e1' }));
    fireEvent.click(screen.getByRole('button', { name: 'e8' }));
    expect(screen.getByText(/Solved cleanly with Re8\+/i)).toBeInTheDocument();

    // Advance to puzzle 2 and solve with altWinningMoves (d1->d8)
    fireEvent.click(screen.getByRole('button', { name: /Next Puzzle/i }));
    expect(screen.getByText('Mate in 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'd1' }));
    fireEvent.click(screen.getByRole('button', { name: 'd8' }));
    expect(screen.getByText(/Exact alternate winning move Rd8#/i)).toBeInTheDocument();

    // Finish & Score -> submits to POST /api/curriculum/sessions
    fireEvent.click(screen.getByRole('button', { name: /Finish & Score/i }));

    await waitFor(() => {
      expect(api.submitCurriculumSession).toHaveBeenCalledTimes(1);
    });
    const submitted = vi.mocked(api.submitCurriculumSession).mock.calls[0][0];
    expect(submitted.moduleId).toBe('st_2_1_5');
    expect(submitted.hintsUsed).toBe(1);
    expect(submitted.attempts).toHaveLength(2);
    expect(submitted.attempts[0].solved).toBe(true);
    expect(submitted.attempts[1].solved).toBe(true);

    // 95/100 (3★) and GATE PASSED
    const resultEl = document.getElementById(ANCHORS.learnArenaResult);
    expect(resultEl).not.toBeNull();
    expect(resultEl).toHaveTextContent(/GATE PASSED/);
    expect(resultEl).toHaveTextContent(/Score 95\/100/);
    expect(onProgressUpdated).toHaveBeenCalledTimes(1);
  });

  it('enforces PUZZLE_DIAGNOSTIC blind rules (hidden tags, no hints, 15:00 clock, 1-try miss -> GATE RESET & remedial link)', async () => {
    const api = createMockApi();
    const onOpenModule = vi.fn();
    const onOpenMistakeVault = vi.fn();

    render(
      <PuzzleArena
        t={COPY.en}
        lang="en"
        phase={PHASE_2_SPEC}
        module={DIAGNOSTIC_MODULE}
        progress={{ ...BASE_PROGRESS, moduleId: 'st_2_4_6' }}
        exercises={DIAGNOSTIC_EXERCISES}
        mistakeVaultExerciseIds={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenModule={onOpenModule}
        onOpenMistakeVault={onOpenMistakeVault}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    // Diagnostic mode MUST hide theme tags and disable/omit Hint button
    expect(screen.queryByText('Phase 2 Gate Mix')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hint/i })).not.toBeInTheDocument();
    expect(document.getElementById(ANCHORS.learnArenaTimer)).toHaveTextContent(/Clock 15:00/);

    // Miss puzzle 1 (1-try immediate fail -> saved to Mistake Vault)
    fireEvent.click(screen.getByRole('button', { name: 'g1' }));
    fireEvent.click(screen.getByRole('button', { name: 'h1' }));
    expect(screen.getByText(/Missed \(Kh1\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next Puzzle/i }));

    // Solve puzzle 2 cleanly (e1 -> e8) -> 50% accuracy (<80% gate -> GATE RESET)
    fireEvent.click(screen.getByRole('button', { name: 'e1' }));
    fireEvent.click(screen.getByRole('button', { name: 'e8' }));
    fireEvent.click(screen.getByRole('button', { name: /Finish & Score/i }));

    await waitFor(() => {
      expect(api.submitCurriculumSession).toHaveBeenCalledTimes(1);
    });

    const resultEl = document.getElementById(ANCHORS.learnArenaResult);
    expect(resultEl).toHaveTextContent(/GATE RESET/);
    expect(resultEl).toHaveTextContent(/1 puzzle\(s\) queued in your Mistake Vault/i);

    // Remedial module link + Open Mistake Vault CTA work
    fireEvent.click(screen.getByRole('button', { name: /ST_2_4_4/i }));
    expect(onOpenModule).toHaveBeenCalledWith('st_2_4_4', 'lesson');

    fireEvent.click(screen.getByRole('button', { name: /Open Mistake Vault/i }));
    expect(onOpenMistakeVault).toHaveBeenCalledWith('st_2_4_6');
  });

  it('renders on EditorialArenaShell with progressbar, hidden bottom nav, preserved module data attrs & zero visible dev IDs (#155)', () => {
    const devIdRe = /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/;
    render(
      <PuzzleArena
        t={COPY.en}
        lang="en"
        phase={PHASE_2_SPEC}
        module={GUIDED_MODULE}
        progress={BASE_PROGRESS}
        exercises={GUIDED_EXERCISES}
        mistakeVaultExerciseIds={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={createMockApi()}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    const root = document.getElementById(ANCHORS.learnArena)!;
    expect(root).toHaveAttribute('data-editorial-shell', 'arena');
    expect(document.getElementById(ANCHORS.editorialBottomNav)).toBeNull();
    expect(screen.getByRole('progressbar', { name: COPY.en.curriculum.puzzleArenaAria })).toBeInTheDocument();
    const practice = document.getElementById(ANCHORS.learnArenaPractice)!;
    expect(practice).toHaveAttribute('data-module-id', 'st_2_1_5');
    expect(practice).toHaveAttribute('data-module-code', 'ST-2.1.5');
    expect(root.textContent ?? '').not.toMatch(devIdRe);
  });

  it('uses portrait EditorialMessageDeck, omits .editorial-drill-strip, and prepends Hint at 1/2 (#225)', async () => {
    const user = userEvent.setup();
    const origW = window.innerWidth;
    const origH = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
    try {
      render(
        <PuzzleArena
          t={COPY.en}
          lang="en"
          phase={PHASE_2_SPEC}
          module={GUIDED_MODULE}
          progress={BASE_PROGRESS}
          exercises={GUIDED_EXERCISES}
          mistakeVaultExerciseIds={[]}
          visualAids={DEFAULT_VISUAL_AIDS}
          api={createMockApi()}
          onChangeTab={vi.fn()}
          onToggleLang={vi.fn()}
          onBackToRoadmap={vi.fn()}
          onBackToBoard={vi.fn()}
          onProgressUpdated={vi.fn()}
          onNotify={vi.fn()}
        />,
      );

      const deck = document.querySelector<HTMLElement>('[data-deck-mode="portrait-deck"]');
      expect(deck).not.toBeNull();
      expect(document.querySelector('.editorial-drill-strip')).toBeNull();
      expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/1');

      await user.click(screen.getByRole('button', { name: /hint/i }));
      await waitFor(() => {
        expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/2');
      });
      const cardIds = Array.from(deck!.querySelectorAll<HTMLElement>('[data-deck-card-id]')).map(
        (el) => el.dataset.deckCardId,
      );
      expect(cardIds[0]).toMatch(/^hint-/);
      expect(cardIds[1]).toBe('prompt');
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: origW, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: origH, configurable: true });
    }
  });
});
