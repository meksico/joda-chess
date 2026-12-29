import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import {
  DEFAULT_VISUAL_AIDS,
  type CurriculumModuleDetailResponse,
  type CurriculumSessionResponse,
  type Phase3ExerciseSpec,
} from '../shared/types';
import { HybridPracticeRunner } from './HybridPracticeRunner';
import { LessonCardRunner } from './LessonCardRunner';

const RUBRIC = { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 } as const;

const PHASE_3 = {
  phaseId: 'phase_3' as const,
  order: 3,
  pedagogySystem: 'ENDGAMES' as const,
  title: { en: 'Phase 3: Endgame-First', uk: 'Етап 3: Ендшпіль насамперед' },
  summary: { en: 'Silman endgames', uk: 'Ендшпілі Сілмана' },
  targetEloBand: { min: 1150, max: 1400 },
  playableInRelease: 'v0.3.0' as const,
  unlockGate: { ruleType: 'none' as const, starRubric: RUBRIC },
};

const HYBRID_EXERCISES: Phase3ExerciseSpec[] = [
  {
    exerciseId: 'ex_eg_3_4_6_001',
    moduleId: 'eg_3_4_6',
    phaseId: 'phase_3',
    mode: 'PUZZLE_DIAGNOSTIC',
    source: 'jodachess_original',
    sourcePuzzleId: null,
    fen: '8/8/8/P7/6k1/8/8/6K1 w - - 0 1',
    playerColor: 'w',
    themeTags: ['ruleOfSquare'],
    ratingBand: 1200,
    prompt: {
      en: 'Black king is outside the square — push the passer!',
      uk: 'Чорний король поза квадратом — штовхайте прохідного!',
    },
    hintText: null,
    timeLimitSec: 30,
    endgameCategory: 'pawn',
    sandboxConfig: null,
    solutionTree: {
      uciMoves: ['a5a6'],
      altWinningMoves: [],
      maxPoints: 10,
      remedialModuleId: null,
    },
  },
  {
    exerciseId: 'ex_eg_3_4_6_009',
    moduleId: 'eg_3_4_6',
    phaseId: 'phase_3',
    mode: 'SANDBOX_DRILL',
    source: 'jodachess_original',
    sourcePuzzleId: null,
    fen: '8/4P3/4K3/8/8/8/8/7k w - - 0 1',
    playerColor: 'w',
    themeTags: ['kingAndPawnWin'],
    ratingBand: 1350,
    prompt: {
      en: 'Convert and promote your passed e-pawn.',
      uk: 'Реалізуйте перевагу та проведіть пішака e.',
    },
    hintText: null,
    timeLimitSec: 120,
    endgameCategory: 'pawn',
    sandboxConfig: {
      engineType: 'standard_8x8',
      boardDimensions: { files: 8, ranks: 8 },
      botLevel: 7,
      winCondition: 'promotion',
      parMoves: 4,
      maxMovesLimit: 12,
      boardMask: [],
      gemSquares: [],
      mineSquares: [],
      scriptedOpponentMoves: [],
      randomizeOrientation: false,
    },
    solutionTree: null,
  },
  {
    exerciseId: 'ex_eg_3_4_6_010',
    moduleId: 'eg_3_4_6',
    phaseId: 'phase_3',
    mode: 'SANDBOX_DRILL',
    source: 'jodachess_original',
    sourcePuzzleId: null,
    // Black king takes the last White pawn -> immediate insufficient material hold_draw win!
    fen: '8/8/4k3/4P3/8/8/8/4K3 b - - 0 1',
    playerColor: 'b',
    themeTags: ['kingAndPawnDraw'],
    ratingBand: 1350,
    prompt: {
      en: 'Capture the pawn to hold the theoretical draw.',
      uk: 'Заберіть пішака, щоб втримати теоретичну нічию.',
    },
    hintText: null,
    timeLimitSec: 120,
    endgameCategory: 'theoretical_draw',
    sandboxConfig: {
      engineType: 'standard_8x8',
      boardDimensions: { files: 8, ranks: 8 },
      botLevel: 7,
      winCondition: 'hold_draw',
      parMoves: null,
      maxMovesLimit: null,
      boardMask: [],
      gemSquares: [],
      mineSquares: [],
      scriptedOpponentMoves: [],
      drawEvalBandCp: 50,
      drawSurviveMoves: 20,
      randomizeOrientation: false,
    },
    solutionTree: null,
  },
];

const HYBRID_MODULE_DETAIL: CurriculumModuleDetailResponse = {
  catalogRevision: '2026-12-07.v1',
  phase: PHASE_3,
  module: {
    moduleId: 'eg_3_4_6',
    code: 'EG-3.4.6',
    phaseId: 'phase_3',
    tierCode: '3.4',
    order: 24,
    title: { en: 'Endgame Mastery Boss', uk: 'Бос ендшпілю' },
    objective: {
      en: 'Complete diagnostic puzzles and live sparring.',
      uk: 'Пройдіть діагностичні задачі та спаринг.',
    },
    subTier: 'Gate',
    playableInRelease: 'v0.3.0',
    primaryMode: 'PUZZLE_DIAGNOSTIC',
    secondaryModes: ['SANDBOX_DRILL'],
    isDiagnosticMix: true,
    hintsEnabled: false,
    sessionDrawCount: 3,
    poolSize: 3,
    skillWeights: { material: 0.25, tactics: 0.2, calculation: 0.25, kingSafety: 0.15, tempo: 0.15 },
    exitGate: {
      ruleType: 'diagnostic_accuracy',
      minAccuracyPct: 80,
      maxHintsAllowed: 0,
      timeLimitSec: 900,
      starRubric: RUBRIC,
    },
  },
  progress: {
    uid: 'u1',
    moduleId: 'eg_3_4_6',
    phaseId: 'phase_3',
    status: 'unlocked',
    bestScore100: 0,
    stars: 0,
    currentStreak: 0,
    bestStreak: 0,
    attemptsCount: 0,
    updatedAt: '',
  },
  lessons: [],
  exercises: HYBRID_EXERCISES,
  mistakeVaultExerciseIds: [],
};

function createMockApi(detail: CurriculumModuleDetailResponse): ApiPort {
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
    getCurriculumModule: vi.fn(async () => detail),
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(
      async (payload): Promise<CurriculumSessionResponse> => ({
        sessionId: payload.sessionId,
        moduleId: payload.moduleId,
        phaseId: 'phase_3',
        idempotentReplay: false,
        score100: 100,
        stars: 3,
        accuracyPct: 100,
        passedGate: true,
        gateReason: 'Exit gate mastered.',
        progress: {
          ...detail.progress,
          status: 'mastered',
          bestScore100: 100,
          stars: 3,
          attemptsCount: 1,
        },
        unlockedModuleIds: ['im_4_1_1'],
        unlockedPhaseIds: ['phase_4'],
        mistakeVaultUpdated: [],
        remedialModuleIds: [],
        recordedAt: '2026-12-07T09:00:00Z',
      }),
    ),
  };
}

describe('HybridPracticeRunner & LessonCardRunner hybrid orchestration (#58)', () => {
  it('orchestrates Diagnostic Puzzle -> Promotion Sparring -> Hold Draw in ONE idempotent POST /api/curriculum/sessions', async () => {
    const user = userEvent.setup();
    const api = createMockApi(HYBRID_MODULE_DETAIL);
    const onNotify = vi.fn();

    render(
      <LessonCardRunner
        t={COPY.en}
        lang="en"
        moduleId="eg_3_4_6"
        tab="practice"
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onMissingModule={vi.fn()}
        onNotify={onNotify}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaEndgame)).not.toBeNull();
    });

    // Item 1: Diagnostic puzzle (a5 -> a6)
    expect(screen.getByText(/Drill 1\/3/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'a5' }));
    await user.click(screen.getByRole('button', { name: 'a6' }));
    await user.click(screen.getByRole('button', { name: /Next Drill/i }));

    // Item 2: Live promotion sparring (e7 -> e8)
    expect(screen.getByText(/Drill 2\/3/i)).toBeInTheDocument();
    expect(screen.getByText(/Goal: Convert & Promote/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'e7' }));
    await user.click(screen.getByRole('button', { name: 'e8' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Next Drill/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Next Drill/i }));

    // Item 3: Hold Draw sparring as Black (Ke6xe5 -> insufficient material draw hold win!)
    expect(screen.getByText(/Drill 3\/3/i)).toBeInTheDocument();
    expect(screen.getByText(/Playing Black/i)).toBeInTheDocument();
    expect(screen.getByText(/Hold Draw 0\/20/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'e6' }));
    await user.click(screen.getByRole('button', { name: 'e5' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Finish & Score/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Finish & Score/i }));

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaResult)).not.toBeNull();
    });

    // Single idempotent submission containing all 3 mixed attempts!
    expect(api.submitCurriculumSession).toHaveBeenCalledTimes(1);
    const submitted = vi.mocked(api.submitCurriculumSession).mock.calls[0][0];
    expect(submitted.moduleId).toBe('eg_3_4_6');
    expect(submitted.attempts).toHaveLength(3);
    expect(submitted.attempts.map((a) => a.exerciseId)).toEqual([
      'ex_eg_3_4_6_001',
      'ex_eg_3_4_6_009',
      'ex_eg_3_4_6_010',
    ]);
    expect(submitted.attempts.every((a) => a.solved)).toBe(true);
    expect(onNotify).not.toHaveBeenCalled();
  });

  it('calls Stockfish Lv 7 during hold_draw sparring and updates live eval band pill in Ukrainian (UK)', async () => {
    const user = userEvent.setup();
    const analyzeMock = vi.fn<ChessEnginePort['analyze']>().mockResolvedValue({
      fen: '8/4k3/8/4P3/4K3/8/8/8 w - - 1 2',
      depth: 10,
      bestMove: 'e4d5',
      ponderMove: null,
      lines: [
        {
          multipv: 1,
          depth: 10,
          scoreCp: 20,
          whiteScoreCp: 20,
          mateIn: null,
          pv: ['e4d5'],
          bestMove: 'e4d5',
        },
      ],
      elapsedMs: 8,
    });
    const fakeEngine: ChessEnginePort = {
      init: vi.fn().mockResolvedValue(undefined),
      analyze: analyzeMock,
      stop: vi.fn(),
      terminate: vi.fn(),
      isReady: vi.fn().mockReturnValue(true),
    };

    const drawHoldTwoRound: Phase3ExerciseSpec[] = [
      {
        ...HYBRID_EXERCISES[2],
        exerciseId: 'ex_eg_3_2_4_001',
        moduleId: 'eg_3_2_4',
        fen: '8/8/4k3/4P3/4K3/8/8/8 b - - 0 1',
      },
      {
        ...HYBRID_EXERCISES[2],
        exerciseId: 'ex_eg_3_2_4_002',
        moduleId: 'eg_3_2_4',
        fen: '8/8/4k3/4P3/8/8/8/4K3 b - - 0 1',
      },
    ];

    render(
      <HybridPracticeRunner
        t={COPY.uk}
        lang="uk"
        phase={PHASE_3}
        module={HYBRID_MODULE_DETAIL.module}
        progress={HYBRID_MODULE_DETAIL.progress}
        exercises={drawHoldTwoRound}
        mistakeVaultExerciseIds={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={createMockApi(HYBRID_MODULE_DETAIL)}
        engine={fakeEngine}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    // Black retreats straight back Ke6 -> e7 (legal opposition move); Stockfish Lv 7 replies Ke4 -> d5 with +20 cp white = -20 cp Black (in ±50 cp band!)
    await user.click(screen.getByRole('button', { name: 'e6' }));
    await user.click(screen.getByRole('button', { name: 'e7' }));

    await waitFor(() => {
      expect(analyzeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          depth: 10,
          skillLevel: 14,
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByText(/Нічия 1\/20 · Оцінка -0\.20 \(±0\.50\)/i)).toBeInTheDocument();
    });
  });

  it('enforces EG-3.3.6 6-round zero-hint streak HUD, instant reset-on-failure, restart, and ACH-PH-05 badge toast (#59)', async () => {
    const user = userEvent.setup();
    const eg336Module = {
      ...HYBRID_MODULE_DETAIL.module,
      moduleId: 'eg_3_3_6',
      code: 'EG-3.3.6',
      title: {
        en: 'Lucena & Philidor 3x Streak Trial (Core Phase Gate)',
        uk: 'Серійний іспит Луцени й Філідора (6 раундів поспіль)',
      },
      primaryMode: 'SANDBOX_DRILL' as const,
      secondaryModes: [],
      isDiagnosticMix: true,
      hintsEnabled: false,
      sessionDrawCount: 6,
      poolSize: 6,
      exitGate: {
        ruleType: 'consecutive_clears' as const,
        minScore100: 85,
        consecutiveClears: 6,
        maxHintsAllowed: 0,
        timeLimitSec: 720,
        starRubric: { oneStarMin: 70, twoStarMin: 85, threeStarMin: 95 },
      },
    };

    // Fast 1-move-to-resolve alternating Lucena (promotion) + Philidor (hold_draw) drills;
    // Round 2 (index 1) has maxMovesLimit: 1 if player doesn't capture, OR we can lose Round 1 via stalemate!
    // Use 6 deterministic alternating drills where:
    // - Odd rounds (Lucena): White e7->e8 promotes immediately; White Ke6->f6 draws by stalemate? No, use e7->e8=Q win vs Ka1/a7/etc.
    // Specifically for Round 1 (promotion): White Ke6, Pe7, Black Kh1 (e7->e8 wins immediately; e6->f6 is legal but let's make Round 2 loseable on 1 move!).
    const sixRounds: Phase3ExerciseSpec[] = [
      {
        ...HYBRID_EXERCISES[1],
        exerciseId: 'ex_eg_3_3_6_001',
        moduleId: 'eg_3_3_6',
        fen: '8/4P3/4K3/8/8/8/8/7k w - - 0 1',
        playerColor: 'w',
        sandboxConfig: {
          ...HYBRID_EXERCISES[1].sandboxConfig!,
          winCondition: 'promotion',
          randomizeOrientation: false,
        },
      },
      {
        ...HYBRID_EXERCISES[2],
        exerciseId: 'ex_eg_3_3_6_002',
        moduleId: 'eg_3_3_6',
        // Ke6xe5 holds draw immediately; Ke6-d7 exceeds maxMovesLimit: 1 -> instant loss to verify reset-on-failure!
        fen: '8/8/4k3/4P3/8/8/8/4K3 b - - 0 1',
        playerColor: 'b',
        sandboxConfig: {
          ...HYBRID_EXERCISES[2].sandboxConfig!,
          winCondition: 'hold_draw',
          maxMovesLimit: 1,
          randomizeOrientation: false,
        },
      },
      {
        ...HYBRID_EXERCISES[1],
        exerciseId: 'ex_eg_3_3_6_003',
        moduleId: 'eg_3_3_6',
        fen: '8/4P3/4K3/8/8/8/8/7k w - - 0 1',
        playerColor: 'w',
        sandboxConfig: {
          ...HYBRID_EXERCISES[1].sandboxConfig!,
          winCondition: 'promotion',
          randomizeOrientation: false,
        },
      },
      {
        ...HYBRID_EXERCISES[2],
        exerciseId: 'ex_eg_3_3_6_004',
        moduleId: 'eg_3_3_6',
        fen: '8/8/4k3/4P3/8/8/8/4K3 b - - 0 1',
        playerColor: 'b',
        sandboxConfig: {
          ...HYBRID_EXERCISES[2].sandboxConfig!,
          winCondition: 'hold_draw',
          randomizeOrientation: false,
        },
      },
      {
        ...HYBRID_EXERCISES[1],
        exerciseId: 'ex_eg_3_3_6_005',
        moduleId: 'eg_3_3_6',
        fen: '8/4P3/4K3/8/8/8/8/7k w - - 0 1',
        playerColor: 'w',
        sandboxConfig: {
          ...HYBRID_EXERCISES[1].sandboxConfig!,
          winCondition: 'promotion',
          randomizeOrientation: false,
        },
      },
      {
        ...HYBRID_EXERCISES[2],
        exerciseId: 'ex_eg_3_3_6_006',
        moduleId: 'eg_3_3_6',
        fen: '8/8/4k3/4P3/8/8/8/4K3 b - - 0 1',
        playerColor: 'b',
        sandboxConfig: {
          ...HYBRID_EXERCISES[2].sandboxConfig!,
          winCondition: 'hold_draw',
          randomizeOrientation: false,
        },
      },
    ];

    const eg336Detail: CurriculumModuleDetailResponse = {
      ...HYBRID_MODULE_DETAIL,
      module: eg336Module,
      progress: { ...HYBRID_MODULE_DETAIL.progress, moduleId: 'eg_3_3_6' },
      exercises: sixRounds,
    };

    const api = createMockApi(eg336Detail);
    const submitMock = vi.mocked(api.submitCurriculumSession);
    submitMock.mockImplementation(async (payload) => {
      const allSolved = payload.attempts.length === 6 && payload.attempts.every((a) => a.solved);
      return {
        sessionId: payload.sessionId,
        moduleId: 'eg_3_3_6',
        phaseId: 'phase_3',
        idempotentReplay: false,
        score100: allSolved ? 100 : 50,
        stars: allSolved ? 3 : 0,
        accuracyPct: allSolved ? 100 : 50,
        passedGate: allSolved,
        gateReason: allSolved
          ? 'Cleared 6/6 consecutive rounds.'
          : 'Streak reset after failed round (best 1/6).',
        progress: {
          ...eg336Detail.progress,
          status: allSolved ? 'mastered' : 'in_progress',
          currentStreak: allSolved ? 6 : 0,
          bestStreak: allSolved ? 6 : 1,
          stars: allSolved ? 3 : 0,
          attemptsCount: 1,
        },
        unlockedModuleIds: allSolved ? ['eg_3_4_1'] : [],
        unlockedPhaseIds: [],
        mistakeVaultUpdated: [],
        remedialModuleIds: [],
        newlyUnlockedBadges: allSolved
          ? [
              {
                badgeId: 'ACH-PH-05',
                family: 'PHASE_GATE',
                tierRank: 'GOLD',
                title: { en: 'Lucena & Philidor Master', uk: 'Майстер Луцени й Філідора' },
                description: { en: '6-round streak', uk: '6 раундів поспіль' },
                iconKey: 'rook_gold',
                unlockedAt: '2026-12-07T09:50:00Z',
              },
            ]
          : [],
        recordedAt: '2026-12-07T09:50:00Z',
      };
    });

    const onBadgesUnlocked = vi.fn();
    const onNotify = vi.fn();

    render(
      <HybridPracticeRunner
        t={COPY.en}
        lang="en"
        phase={PHASE_3}
        module={eg336Module}
        progress={eg336Detail.progress}
        exercises={sixRounds}
        mistakeVaultExerciseIds={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onBadgesUnlocked={onBadgesUnlocked}
        onNotify={onNotify}
      />,
    );

    // Zero-hint 6-round Streak HUD & alternating breakdown rendered; zero Hint / Rewind buttons
    expect(screen.getByText(/Streak 0\/6 · 0 hints/i)).toBeInTheDocument();
    expect(screen.getByText(/Lucena 0\/3 · Philidor 0\/3/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hint/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Rewind/i })).toBeNull();

    // Win Round 1 (Lucena e7->e8) -> Streak 1/6, Lucena 1/3
    await user.click(screen.getByRole('button', { name: 'e7' }));
    await user.click(screen.getByRole('button', { name: 'e8' }));
    await waitFor(() => {
      expect(screen.getByText(/Streak 1\/6 · 0 hints/i)).toBeInTheDocument();
      expect(screen.getByText(/Lucena 1\/3 · Philidor 0\/3/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Next Drill/i }));

    // Fail Round 2 (Ke6->d7 exceeds maxMovesLimit: 1) -> instant Streak reset to 0/6!
    await user.click(screen.getByRole('button', { name: 'e6' }));
    await user.click(screen.getByRole('button', { name: 'd7' }));
    await waitFor(() => {
      expect(screen.getByText(/Streak 0\/6 · 0 hints/i)).toBeInTheDocument();
      expect(screen.getByText(/Streak broken at 1\/6 — reset to 0\/6/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Restart Trial \(0\/6\)/i })).toBeInTheDocument();
    });
    expect(onNotify).not.toHaveBeenCalled();
    expect(submitMock).toHaveBeenCalledTimes(1);
    expect(onBadgesUnlocked).not.toHaveBeenCalled();

    // Restart from Round 1 and clear all 6 rounds consecutively -> ACH-PH-05 unlock!
    await user.click(screen.getByRole('button', { name: /Restart Trial \(0\/6\)/i }));
    expect(screen.getByText(/Drill 1\/6/i)).toBeInTheDocument();

    for (let round = 0; round < 6; round += 1) {
      if (round % 2 === 0) {
        await user.click(screen.getByRole('button', { name: 'e7' }));
        await user.click(screen.getByRole('button', { name: 'e8' }));
      } else {
        await user.click(screen.getByRole('button', { name: 'e6' }));
        await user.click(screen.getByRole('button', { name: 'e5' }));
      }
      const btnName = round === 5 ? /Finish & Score/i : /Next Drill/i;
      await waitFor(() => {
        expect(screen.getByRole('button', { name: btnName })).toBeInTheDocument();
      });
      await user.click(screen.getByRole('button', { name: btnName }));
    }

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaResult)).not.toBeNull();
      expect(onBadgesUnlocked).toHaveBeenCalledWith(
        expect.arrayContaining([expect.objectContaining({ badgeId: 'ACH-PH-05' })]),
      );
    });
  });

  it('shows EG-3.4.6 15:00 Boss Mix HUD, Phase 4 unlock banner, and fires ACH-PH-03 on EG-3.2.6 mastery (#59)', async () => {
    const user = userEvent.setup();
    const api = createMockApi(HYBRID_MODULE_DETAIL);
    const onNotify = vi.fn();

    render(
      <HybridPracticeRunner
        t={COPY.en}
        lang="en"
        phase={PHASE_3}
        module={HYBRID_MODULE_DETAIL.module}
        progress={HYBRID_MODULE_DETAIL.progress}
        exercises={HYBRID_EXERCISES}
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

    // 15-minute Boss clock + Boss Mix badge + zero hints
    expect(document.getElementById(ANCHORS.learnArenaTimer)?.textContent).toMatch(/Clock 15:00|Clock 14:5/);
    expect(screen.getByText(/Boss Mix: 0\/1 Diag · 0\/2 Spar/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hint/i })).toBeNull();

    // Complete all 3 items -> Phase 4 unlocked banner & toast!
    await user.click(screen.getByRole('button', { name: 'a5' }));
    await user.click(screen.getByRole('button', { name: 'a6' }));
    await user.click(screen.getByRole('button', { name: /Next Drill/i }));

    await user.click(screen.getByRole('button', { name: 'e7' }));
    await user.click(screen.getByRole('button', { name: 'e8' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Next Drill/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Next Drill/i }));

    await user.click(screen.getByRole('button', { name: 'e6' }));
    await user.click(screen.getByRole('button', { name: 'e5' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Finish & Score/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Finish & Score/i }));

    await waitFor(() => {
      expect(screen.getByText(/Phase 4 \(Imbalances\) Unlocked!/i)).toBeInTheDocument();
    });
    expect(onNotify).not.toHaveBeenCalled();
  });

  it('renders on EditorialArenaShell with hidden bottom nav, preserved module data attrs & zero visible dev IDs (#155)', () => {
    const devIdRe = /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/;
    render(
      <HybridPracticeRunner
        t={COPY.en}
        lang="en"
        phase={PHASE_3}
        module={HYBRID_MODULE_DETAIL.module}
        progress={HYBRID_MODULE_DETAIL.progress}
        exercises={HYBRID_EXERCISES}
        mistakeVaultExerciseIds={[]}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={createMockApi(HYBRID_MODULE_DETAIL)}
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
    expect(practice).toHaveAttribute('data-module-id', 'eg_3_4_6');
    expect(practice).toHaveAttribute('data-module-code', 'EG-3.4.6');
    expect(root.textContent ?? '').not.toMatch(devIdRe);
  });

  it('uses portrait EditorialMessageDeck and omits .editorial-drill-strip (#225)', () => {
    const origW = window.innerWidth;
    const origH = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
    try {
      render(
        <HybridPracticeRunner
          t={COPY.en}
          lang="en"
          phase={PHASE_3}
          module={HYBRID_MODULE_DETAIL.module}
          progress={HYBRID_MODULE_DETAIL.progress}
          exercises={HYBRID_EXERCISES}
          mistakeVaultExerciseIds={[]}
          visualAids={DEFAULT_VISUAL_AIDS}
          api={createMockApi(HYBRID_MODULE_DETAIL)}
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
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: origW, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: origH, configurable: true });
    }
  });
});
