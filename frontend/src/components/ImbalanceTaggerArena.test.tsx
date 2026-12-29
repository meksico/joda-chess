import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import type {
  CurriculumExerciseItem,
  CurriculumModuleDetailResponse,
  CurriculumPhaseSpec,
  CurriculumSessionCreateRequest,
  CurriculumSessionResponse,
  ImbalanceExerciseSpec,
  ModuleSpec,
  Phase4ExerciseSpec,
  UserModuleProgress,
} from '../shared/types';
import { ImbalanceTaggerArena } from './ImbalanceTaggerArena';
import { LessonCardRunner } from './LessonCardRunner';

const PHASE_4: CurriculumPhaseSpec = {
  phaseId: 'phase_4',
  order: 4,
  pedagogySystem: 'IMBALANCES',
  title: { en: 'Phase 4: Imbalance-Based Thinking', uk: 'Етап 4: Мислення дисбалансами' },
  summary: { en: 'Silman 7 imbalances', uk: '7 дисбалансів Сільмана' },
  targetEloBand: { min: 1350, max: 1550 },
  playableInRelease: 'v0.3.0',
  unlockGate: {
    ruleType: 'none',
    starRubric: { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 },
  },
};

const GUIDED_MODULE: ModuleSpec = {
  moduleId: 'im_4_1_1',
  code: 'IM-4.1.1',
  phaseId: 'phase_4',
  tierCode: '4.1',
  order: 1,
  title: { en: 'The 7 Imbalances Inventory', uk: 'Інвентаризація 7 дисбалансів' },
  objective: { en: 'Identify top 2 imbalances and plan.', uk: 'Визначте 2 дисбаланси та план.' },
  subTier: 'Intro',
  playableInRelease: 'v0.3.0',
  primaryMode: 'IMBALANCE_TAGGER',
  secondaryModes: [],
  isDiagnosticMix: false,
  hintsEnabled: true,
  sessionDrawCount: 1,
  poolSize: 1,
  skillWeights: { material: 0.2, tactics: 0.2, calculation: 0.2, kingSafety: 0.2, tempo: 0.2 },
  exitGate: {
    ruleType: 'min_score',
    minScore100: 75,
    minAccuracyPct: 80,
    maxHintsAllowed: 1,
    timeLimitSec: 540,
    starRubric: { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 },
  },
};

const BOSS_MODULE: ModuleSpec = {
  ...GUIDED_MODULE,
  moduleId: 'im_4_4_6',
  code: 'IM-4.4.6',
  tierCode: '4.4',
  order: 24,
  title: { en: 'Phase 4 Synthesis Boss', uk: 'Фінальний іспит Етапу 4' },
  subTier: 'Gate',
  isDiagnosticMix: true,
  hintsEnabled: false,
  sessionDrawCount: 15,
  poolSize: 15,
  exitGate: {
    ruleType: 'diagnostic_accuracy',
    minScore100: 80,
    minAccuracyPct: 80,
    maxHintsAllowed: 0,
    timeLimitSec: 900,
    starRubric: { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 },
  },
};

const DEFAULT_PROGRESS: UserModuleProgress = {
  uid: 'dev-local-player',
  moduleId: 'im_4_1_1',
  phaseId: 'phase_4',
  status: 'unlocked',
  bestScore100: 0,
  stars: 0,
  currentStreak: 0,
  bestStreak: 0,
  attemptsCount: 0,
  updatedAt: '2026-12-07T12:00:00Z',
};

const TAGGER_EX: ImbalanceExerciseSpec = {
  exerciseId: 'ex_im_4_1_1_001',
  moduleId: 'im_4_1_1',
  phaseId: 'phase_4',
  mode: 'IMBALANCE_TAGGER',
  source: 'jodachess_original',
  sourcePuzzleId: null,
  fen: 'r3kbnr/pp1b1ppp/1q2p3/n2pP3/2pP4/P1P2N2/1P1NBPPP/R1BQ1RK1 b kq - 5 9',
  playerColor: 'b',
  themeTags: ['space', 'bad_bishop'],
  ratingBand: 1250,
  prompt: {
    en: 'French Advance structure. Identify the top 2 imbalances and choose Black plan.',
    uk: 'Структура французького захисту. Визначте 2 дисбаланси та план чорних.',
  },
  hintText: {
    en: 'Notice White e5 space wedge and hemmed-in d7 bishop.',
    uk: 'Зверніть увагу на клин e5 і обмеженого слона d7.',
  },
  timeLimitSec: 60,
  isDiagnostic: false,
  imbalanceConfig: {
    primaryImbalances: ['space', 'superior_minor_piece'],
    favoredSide: 'w',
    planOptions: [
      {
        optionId: 'a',
        label: { en: 'Reroute ...Ne7 flexibly', uk: 'Перевести коня ...Ne7 гнучко' },
        explanation: { en: 'Improves passive g8 knight.', uk: 'Покращує пасивного коня g8.' },
        isCorrect: true,
        candidateUci: 'g8e7',
        refutationUci: [],
      },
      {
        optionId: 'b',
        label: { en: 'Rip open with ...f6 immediately', uk: 'Одразу зіграти ...f6' },
        explanation: { en: 'Weakens e6 and invites exf6.', uk: 'Послаблює e6 після exf6.' },
        isCorrect: false,
        candidateUci: 'f7f6',
        refutationUci: ['e5f6'],
      },
      {
        optionId: 'c',
        label: { en: 'Jump ...Nb3 immediately', uk: 'Стрибнути ...Nb3 одразу' },
        explanation: { en: 'Drops c4 control after Nxb3.', uk: 'Послаблює c4 після Nxb3.' },
        isCorrect: false,
        candidateUci: 'a5b3',
        refutationUci: ['d2b3'],
      },
    ],
    keySquares: ['e5', 'c4', 'd7'],
    tacticalSafetyUci: ['g8e7'],
  },
  sandboxConfig: null,
  solutionTree: null,
};

const HYBRID_SANDBOX_EX: Phase4ExerciseSpec = {
  exerciseId: 'ex_im_4_1_5_008',
  moduleId: 'im_4_1_5',
  phaseId: 'phase_4',
  mode: 'SANDBOX_DRILL',
  source: 'jodachess_original',
  sourcePuzzleId: null,
  fen: '8/4P3/4K3/8/8/8/8/7k w - - 0 1',
  playerColor: 'w',
  themeTags: ['sparring'],
  ratingBand: 1380,
  prompt: {
    en: 'Convert the pawn promotion cleanly.',
    uk: 'Проведіть пішака у ферзі.',
  },
  hintText: null,
  timeLimitSec: null,
  isDiagnostic: false,
  imbalanceConfig: null,
  sandboxConfig: {
    engineType: 'standard_8x8',
    boardDimensions: { files: 8, ranks: 8 },
    botLevel: 4,
    winCondition: 'promotion',
    parMoves: 1,
    maxMovesLimit: 5,
    boardMask: [],
    gemSquares: [],
    mineSquares: [],
    scriptedOpponentMoves: [],
  },
  solutionTree: null,
};

function createMockApi(
  onSubmit?: (payload: CurriculumSessionCreateRequest) => void,
  moduleDetail?: CurriculumModuleDetailResponse,
): ApiPort {
  const submitCurriculumSession = vi.fn(
    async (payload: CurriculumSessionCreateRequest): Promise<CurriculumSessionResponse> => {
      onSubmit?.(payload);
      const earned = payload.attempts.reduce((s, a) => s + (a.pointsEarned ?? 0), 0);
      const maxPts = payload.attempts.reduce((s, a) => s + (a.maxPoints ?? 100), 0);
      const score100 = maxPts > 0 ? Math.round((100 * earned) / maxPts) : 0;
      const solved = payload.attempts.filter((a) => a.solved && !a.timedOut).length;
      const accuracyPct = Math.round((10000 * solved) / payload.attempts.length) / 100;
      const passedGate = score100 >= 75 && accuracyPct >= 80;
      return {
        sessionId: payload.sessionId,
        moduleId: payload.moduleId,
        phaseId: 'phase_4',
        idempotentReplay: false,
        score100,
        stars: score100 >= 90 ? 3 : score100 >= 75 ? 2 : score100 >= 60 ? 1 : 0,
        accuracyPct,
        passedGate,
        gateReason: passedGate ? 'Exit gate mastered.' : 'Score below threshold.',
        progress: {
          ...DEFAULT_PROGRESS,
          moduleId: payload.moduleId,
          status: passedGate ? 'mastered' : 'in_progress',
          bestScore100: score100,
          stars: score100 >= 90 ? 3 : 2,
          attemptsCount: 1,
        },
        unlockedModuleIds: passedGate ? ['im_4_1_2'] : [],
        unlockedPhaseIds: [],
        mistakeVaultUpdated: [],
        remedialModuleIds: [],
        newlyUnlockedBadges: [],
        recordedAt: '2026-12-07T12:05:00Z',
      };
    },
  );

  return {
    getCurriculumModule: vi.fn(async () => moduleDetail ?? null),
    submitCurriculumSession,
  } as unknown as ApiPort;
}

const DEFAULT_VISUAL_AIDS = {
  values: true,
  halos: true,
  arrows: true,
  ad: true,
  sound: false,
};

afterEach(() => {
  vi.useRealTimers();
});

describe('ImbalanceTaggerArena UI (#64, REQ-IMB-002, REQ-UX-009)', () => {
  it('renders 7 accessible aria-pressed imbalance chips, hint reveal, commit breakdown & session submission', async () => {
    const submitted: CurriculumSessionCreateRequest[] = [];
    const api = createMockApi((p) => submitted.push(p));
    const onNotify = vi.fn();

    render(
      <ImbalanceTaggerArena
        t={COPY.en}
        lang="en"
        phase={PHASE_4}
        module={GUIDED_MODULE}
        progress={DEFAULT_PROGRESS}
        exercises={[TAGGER_EX]}
        mistakeVaultExerciseIds={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={onNotify}
      />,
    );

    expect(document.getElementById(ANCHORS.learnArenaImbalance)).not.toBeNull();
    expect(document.getElementById(ANCHORS.learnArenaTimer)).not.toBeNull();

    // Commit button disabled before selecting tags, side & plan
    const commitBtn = screen.getByRole('button', { name: 'Commit Plan' });
    expect(commitBtn).toBeDisabled();

    // Reveal guided hint (-10 pts) & confirm key squares shown
    fireEvent.click(screen.getByRole('button', { name: 'Hint (-10 pts)' }));
    expect(screen.getByText(/Notice White e5 space wedge/i)).toBeInTheDocument();
    expect(screen.getByText(/Key squares: e5, c4, d7/i)).toBeInTheDocument();

    // Select 2 imbalance chips with aria-pressed
    const spaceChip = screen.getByRole('button', { name: 'Space' });
    const minorChip = screen.getByRole('button', { name: 'Minor Pieces' });
    expect(spaceChip).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(spaceChip);
    fireEvent.click(minorChip);
    expect(spaceChip).toHaveAttribute('aria-pressed', 'true');
    expect(minorChip).toHaveAttribute('aria-pressed', 'true');

    // Select Favored Side = White
    const whiteBtn = screen.getByRole('button', { name: 'White' });
    fireEvent.click(whiteBtn);
    expect(whiteBtn).toHaveAttribute('aria-pressed', 'true');

    // Select Plan A by tapping board move g8 -> e7
    fireEvent.click(screen.getByRole('button', { name: 'g8' }));
    fireEvent.click(screen.getByRole('button', { name: 'e7' }));
    expect(screen.getByText(/Board move: Ne7/i)).toBeInTheDocument();
    expect(commitBtn).toBeEnabled();

    // Commit Plan -> 90/100 (100 - 10 hint penalty)
    fireEvent.click(commitBtn);
    expect(
      screen.getByText(/Score 90\/100 · Tags 40\/40 · Side 20\/20 · Plan 40\/40/i),
    ).toBeInTheDocument();

    // Finish & submit idempotent session
    fireEvent.click(screen.getByRole('button', { name: /Finish & Score/i }));
    await waitFor(() => {
      expect(submitted).toHaveLength(1);
    });
    expect(submitted[0].moduleId).toBe('im_4_1_1');
    expect(submitted[0].hintsUsed).toBe(1);
    expect(submitted[0].attempts[0].pointsEarned).toBe(90);
    expect(submitted[0].attempts[0].maxPoints).toBe(100);
    expect(submitted[0].attempts[0].solved).toBe(true);
    expect(document.getElementById(ANCHORS.learnArenaResult)).not.toBeNull();
  });

  it('surfaces tactical safety penalty (-20 pts) when committing a refuted plan', () => {
    const api = createMockApi();
    render(
      <ImbalanceTaggerArena
        t={COPY.en}
        lang="en"
        phase={PHASE_4}
        module={GUIDED_MODULE}
        progress={DEFAULT_PROGRESS}
        exercises={[TAGGER_EX]}
        mistakeVaultExerciseIds={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Space' }));
    fireEvent.click(screen.getByRole('button', { name: 'Minor Pieces' }));
    fireEvent.click(screen.getByRole('button', { name: 'White' }));
    fireEvent.click(screen.getByRole('button', { name: /Rip open with \.\.\.f6/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Commit Plan' }));

    expect(
      screen.getByText(/Score 40\/100 · Tags 40\/40 · Side 20\/20 · Plan 0\/40/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Tactical safety penalty \(-20 pts\)/i)).toBeInTheDocument();
  });

  it('enforces zero hints on IM-4.4.6 Boss exam and supports Ukrainian bilingual parity', () => {
    const bossExercises: ImbalanceExerciseSpec[] = Array.from({ length: 15 }, (_, idx) => ({
      ...TAGGER_EX,
      exerciseId: `ex_im_4_4_6_${String(idx + 1).padStart(3, '0')}`,
      moduleId: 'im_4_4_6',
      hintText: null,
      isDiagnostic: true,
    }));

    const { rerender } = render(
      <ImbalanceTaggerArena
        t={COPY.en}
        lang="en"
        phase={PHASE_4}
        module={BOSS_MODULE}
        progress={{ ...DEFAULT_PROGRESS, moduleId: 'im_4_4_6' }}
        exercises={bossExercises}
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

    expect(screen.getByText(/Boss 1\/15 · 0 hints/i)).toBeInTheDocument();
    expect(screen.getByText(/Phase 4 Synthesis Boss: 15 unseen positions/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hint/i })).toBeNull();

    // Switch to UK and verify bilingual labels
    rerender(
      <ImbalanceTaggerArena
        t={COPY.uk}
        lang="uk"
        phase={PHASE_4}
        module={BOSS_MODULE}
        progress={{ ...DEFAULT_PROGRESS, moduleId: 'im_4_4_6' }}
        exercises={bossExercises}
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

    expect(screen.getByText(/Бос 1\/15 · 0 підказок/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Легкі фігури' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Підтвердити план' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Підказка/i })).toBeNull();
  });

  it('auto-expires an item when the 60s diagnostic timer reaches 00:00', () => {
    vi.useFakeTimers();
    const onNotify = vi.fn();

    render(
      <ImbalanceTaggerArena
        t={COPY.en}
        lang="en"
        phase={PHASE_4}
        module={GUIDED_MODULE}
        progress={DEFAULT_PROGRESS}
        exercises={[TAGGER_EX]}
        mistakeVaultExerciseIds={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={createMockApi()}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={onNotify}
      />,
    );

    expect(screen.getByText(/Item 01:00/i)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(61_000);
    });

    expect(screen.getByText(/60s diagnostic clock expired \(0\/100\)/i)).toBeInTheDocument();
    expect(onNotify).not.toHaveBeenCalled();
  });

  it('sequences hybrid IMBALANCE_TAGGER + inline SANDBOX_DRILL via LessonCardRunner in one session', async () => {
    const submitted: CurriculumSessionCreateRequest[] = [];
    const hybridExercises: CurriculumExerciseItem[] = [TAGGER_EX, HYBRID_SANDBOX_EX];
    const detail: CurriculumModuleDetailResponse = {
      catalogRevision: '2026-12-07.v2',
      phase: PHASE_4,
      module: {
        ...GUIDED_MODULE,
        moduleId: 'im_4_1_5',
        code: 'IM-4.1.5',
        secondaryModes: ['SANDBOX_DRILL'],
        sessionDrawCount: 2,
        poolSize: 2,
      },
      progress: { ...DEFAULT_PROGRESS, moduleId: 'im_4_1_5' },
      lessons: [],
      exercises: hybridExercises,
      mistakeVaultExerciseIds: [],
    };

    const api = createMockApi((p) => submitted.push(p), detail);

    render(
      <LessonCardRunner
        t={COPY.en}
        lang="en"
        moduleId="im_4_1_5"
        tab="practice"
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onMissingModule={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaImbalance)).not.toBeNull();
    });

    // Item 1/2: Imbalance Tagger
    fireEvent.click(screen.getByRole('button', { name: 'Space' }));
    fireEvent.click(screen.getByRole('button', { name: 'Minor Pieces' }));
    fireEvent.click(screen.getByRole('button', { name: 'White' }));
    fireEvent.click(screen.getByRole('button', { name: /Reroute \.\.\.Ne7/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Commit Plan' }));
    fireEvent.click(screen.getByRole('button', { name: /Next Position/i }));

    // Item 2/2: Inline SANDBOX_DRILL (promote e7 -> e8)
    expect(document.getElementById(ANCHORS.learnArenaSandboxStatus)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'e7' }));
    fireEvent.click(screen.getByRole('button', { name: 'e8' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Finish & Score/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Finish & Score/i }));

    await waitFor(() => {
      expect(submitted).toHaveLength(1);
    });
    expect(submitted[0].attempts).toHaveLength(2);
    expect(submitted[0].attempts[0].pointsEarned).toBe(100);
    expect(submitted[0].attempts[1].solved).toBe(true);
    expect(submitted[0].attempts[1].pointsEarned).toBe(100);
  });

  it('renders on EditorialArenaShell with hidden bottom nav, preserved module data attrs & zero visible dev IDs (#156)', () => {
    const devIdRe = /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/;
    const bossExercises: ImbalanceExerciseSpec[] = Array.from({ length: 15 }, (_, idx) => ({
      ...TAGGER_EX,
      exerciseId: `ex_im_4_4_6_${String(idx + 1).padStart(3, '0')}`,
      moduleId: 'im_4_4_6',
      hintText: null,
      isDiagnostic: true,
    }));

    render(
      <ImbalanceTaggerArena
        t={COPY.en}
        lang="en"
        phase={PHASE_4}
        module={BOSS_MODULE}
        progress={{ ...DEFAULT_PROGRESS, moduleId: 'im_4_4_6' }}
        exercises={bossExercises}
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
    const practice = document.getElementById(ANCHORS.learnArenaPractice)!;
    expect(practice).toHaveAttribute('data-module-id', 'im_4_4_6');
    expect(practice).toHaveAttribute('data-module-code', 'IM-4.4.6');
    expect(root.textContent ?? '').not.toMatch(devIdRe);
  });

  it('uses portrait EditorialMessageDeck and omits .editorial-drill-strip (#225)', () => {
    const origW = window.innerWidth;
    const origH = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
    try {
      render(
        <ImbalanceTaggerArena
          t={COPY.en}
          lang="en"
          phase={PHASE_4}
          module={BOSS_MODULE}
          progress={{ ...DEFAULT_PROGRESS, moduleId: 'im_4_4_6' }}
          exercises={[TAGGER_EX]}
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

      expect(document.querySelector('[data-deck-mode="portrait-deck"]')).not.toBeNull();
      expect(document.querySelector('.editorial-drill-strip')).toBeNull();
      expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/1');
      expect(screen.getByRole('group', { name: COPY.en.curriculum.imbalanceStep1Aria })).toBeInTheDocument();
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: origW, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: origH, configurable: true });
    }
  });
});
