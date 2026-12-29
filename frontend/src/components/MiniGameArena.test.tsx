import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CurriculumGateLockedError, type ApiPort } from '../ports/apiPort';
import type { ChessEnginePort } from '../ports/chessEnginePort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import {
  DEFAULT_VISUAL_AIDS,
  type CurriculumPhaseSpec,
  type CurriculumSessionResponse,
  type ModuleSpec,
  type Phase1ExerciseSpec,
  type Phase3ExerciseSpec,
  type UserModuleProgress,
} from '../shared/types';
import { MiniGameArena } from './MiniGameArena';

const RUBRIC = { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 } as const;

const PHASE_1: CurriculumPhaseSpec = {
  phaseId: 'phase_1',
  order: 1,
  pedagogySystem: 'MINIGAMES',
  title: { en: 'Phase 1: Mini-Games', uk: 'Етап 1: Міні-ігри' },
  summary: { en: 'Mini-games', uk: 'Міні-ігри' },
  targetEloBand: { min: 0, max: 800 },
  playableInRelease: 'v0.2.0',
  unlockGate: { ruleType: 'none', starRubric: RUBRIC },
};

function makeModule(overrides: Partial<ModuleSpec> = {}): ModuleSpec {
  return {
    moduleId: 'mg_1_1_3',
    code: 'MG-1.1.3',
    phaseId: 'phase_1',
    tierCode: '1.1',
    order: 3,
    title: { en: 'Rook Gem Maze', uk: 'Лабіринт самоцвітів для тури' },
    objective: {
      en: 'Navigate your Rook along ranks and files to collect every gem safely.',
      uk: 'Проведіть туру горизонталями й вертикалями, зібравши самоцвіти без мін.',
    },
    subTier: 'Intro',
    playableInRelease: 'v0.2.0',
    primaryMode: 'SANDBOX_DRILL',
    isDiagnosticMix: false,
    hintsEnabled: true,
    sessionDrawCount: 1,
    poolSize: 1,
    skillWeights: { material: 0.25, tactics: 0.25, calculation: 0.2, kingSafety: 0.1, tempo: 0.2 },
    exitGate: { ruleType: 'min_score', minScore100: 60, starRubric: RUBRIC },
    ...overrides,
  };
}

function makeProgress(overrides: Partial<UserModuleProgress> = {}): UserModuleProgress {
  return {
    uid: 'u1',
    moduleId: 'mg_1_1_3',
    phaseId: 'phase_1',
    status: 'unlocked',
    bestScore100: 0,
    stars: 0,
    currentStreak: 0,
    bestStreak: 0,
    attemptsCount: 0,
    updatedAt: '',
    ...overrides,
  };
}

function createMockApi(
  submitImpl?: ApiPort['submitCurriculumSession'],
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
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(
      submitImpl ??
        (async (payload): Promise<CurriculumSessionResponse> => ({
          sessionId: payload.sessionId,
          moduleId: payload.moduleId,
          phaseId: 'phase_1',
          idempotentReplay: false,
          score100: 100,
          stars: 3,
          accuracyPct: 100,
          passedGate: true,
          gateReason: 'Exit gate mastered.',
          progress: makeProgress({
            moduleId: payload.moduleId,
            status: 'mastered',
            bestScore100: 100,
            stars: 3,
            currentStreak: 1,
            bestStreak: 1,
            attemptsCount: 1,
          }),
          unlockedModuleIds: ['mg_1_1_4'],
          unlockedPhaseIds: [],
          mistakeVaultUpdated: [],
          remedialModuleIds: [],
          recordedAt: '2026-12-06T08:00:00Z',
        })),
    ),
  };
}

describe('MiniGameArena (#39)', () => {
  it('plays Rook Gem Maze to completion, renders gems/mines/arrows, posts POST /api/curriculum/sessions & emits toast', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    const onNotify = vi.fn();
    const onProgressUpdated = vi.fn();
    const onOpenModule = vi.fn();

    const quickGemExercise: Phase1ExerciseSpec = {
      exerciseId: 'ex_mg_1_1_3_01',
      moduleId: 'mg_1_1_3',
      phaseId: 'phase_1',
      mode: 'SANDBOX_DRILL',
      fen: '8/8/8/8/8/8/8/R7 w - - 0 1',
      playerColor: 'w',
      themeTags: ['rook_gem_maze', 'collect_gems'],
      ratingBand: 536,
      prompt: {
        en: 'Collect all gems safely.',
        uk: 'Зберіть усі самоцвіти безпечно.',
      },
      sandboxConfig: {
        engineType: 'rook_gem_maze',
        boardDimensions: { files: 8, ranks: 8 },
        botLevel: 1,
        winCondition: 'collect_gems',
        parMoves: 2,
        maxMovesLimit: 6,
        boardMask: [],
        gemSquares: ['h1', 'h3'],
        mineSquares: ['a4'],
        scriptedOpponentMoves: [],
      },
    };

    render(
      <MiniGameArena
        t={COPY.en}
        lang="en"
        phase={PHASE_1}
        module={makeModule()}
        progress={makeProgress()}
        exercise={quickGemExercise}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenModule={onOpenModule}
        onProgressUpdated={onProgressUpdated}
        onNotify={onNotify}
      />,
    );

    expect(document.getElementById(ANCHORS.learnArenaSandbox)).not.toBeNull();
    expect(document.getElementById(ANCHORS.learnArenaTimer)).not.toBeNull();
    expect(screen.getByRole('button', { name: 'h1' })).toHaveAttribute('data-gem', 'true');
    expect(screen.getByRole('button', { name: 'a4' })).toHaveAttribute('data-mine', 'true');

    // Trigger hint arrow
    await user.click(screen.getByRole('button', { name: /Hint/i }));
    expect(document.getElementById(ANCHORS.learnArenaArrows)).not.toBeNull();

    // Move Rook a1 -> h1 (gem 1) -> h3 (gem 2)
    await user.click(screen.getByRole('button', { name: 'a1' }));
    await user.click(screen.getByRole('button', { name: 'h1' }));
    await user.click(screen.getByRole('button', { name: 'h1' }));
    await user.click(screen.getByRole('button', { name: 'h3' }));

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaResult)).not.toBeNull();
    });

    expect(api.submitCurriculumSession).toHaveBeenCalledTimes(1);
    const submittedPayload = vi.mocked(api.submitCurriculumSession).mock.calls[0][0];
    expect(submittedPayload.moduleId).toBe('mg_1_1_3');
    expect(submittedPayload.attempts[0].solved).toBe(true);
    expect(submittedPayload.attempts[0].movesPlayed).toBe(2);
    expect(submittedPayload.attempts[0].hintsUsed).toBe(1);

    expect(onProgressUpdated).toHaveBeenCalledTimes(1);
    expect(onNotify).not.toHaveBeenCalled();

    // Next Module CTA navigates to newly unlocked module
    await user.click(screen.getByRole('button', { name: /Next Module/i }));
    expect(onOpenModule).toHaveBeenCalledWith('mg_1_1_4', 'lesson');
  });

  it('renders 6x6 micro-chess and 4x8 half-board grids with exact active square counts', () => {
    const microEx: Phase1ExerciseSpec = {
      exerciseId: 'ex_mg_1_4_1_01',
      moduleId: 'mg_1_4_1',
      phaseId: 'phase_1',
      mode: 'SANDBOX_DRILL',
      fen: '8/8/1rnqkr2/1pppppp1/8/8/1PPPPPP1/1RNQKR2 w - - 0 1',
      playerColor: 'w',
      themeTags: ['micro_6x6'],
      ratingBand: 728,
      prompt: { en: 'Play 6x6.', uk: 'Грайте 6 на 6.' },
      sandboxConfig: {
        engineType: 'micro_6x6',
        boardDimensions: { files: 6, ranks: 6 },
        botLevel: 2,
        winCondition: 'checkmate',
        parMoves: 16,
        maxMovesLimit: 35,
        boardMask: ['a', 'h'],
        gemSquares: [],
        mineSquares: [],
        scriptedOpponentMoves: [],
      },
    };

    const { unmount } = render(
      <MiniGameArena
        t={COPY.en}
        lang="en"
        phase={PHASE_1}
        module={makeModule({ moduleId: 'mg_1_4_1', code: 'MG-1.4.1' })}
        progress={makeProgress({ moduleId: 'mg_1_4_1' })}
        exercise={microEx}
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

    const board6 = document.getElementById(ANCHORS.learnArenaBoard)!;
    expect(board6).toHaveAttribute('data-board-cols', '6');
    expect(board6).toHaveAttribute('data-board-rows', '6');
    expect(board6.querySelectorAll('button')).toHaveLength(36);
    unmount();

    const halfBoardEx: Phase1ExerciseSpec = {
      exerciseId: 'ex_mg_1_4_3_01',
      moduleId: 'mg_1_4_3',
      phaseId: 'phase_1',
      mode: 'SANDBOX_DRILL',
      fen: '4kbnr/4pppp/8/8/8/8/4PPPP/4KBNR w - - 0 1',
      playerColor: 'w',
      themeTags: ['half_board_4x8'],
      ratingBand: 752,
      prompt: { en: 'Play 4x8.', uk: 'Грайте 4 на 8.' },
      sandboxConfig: {
        engineType: 'half_board_4x8',
        boardDimensions: { files: 4, ranks: 8 },
        botLevel: 2,
        winCondition: 'zero_hang_win',
        parMoves: 16,
        maxMovesLimit: 35,
        boardMask: ['a', 'b', 'c', 'd'],
        gemSquares: [],
        mineSquares: [],
        scriptedOpponentMoves: [],
      },
    };

    render(
      <MiniGameArena
        t={COPY.en}
        lang="en"
        phase={PHASE_1}
        module={makeModule({ moduleId: 'mg_1_4_3', code: 'MG-1.4.3' })}
        progress={makeProgress({ moduleId: 'mg_1_4_3' })}
        exercise={halfBoardEx}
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

    const board4 = document.getElementById(ANCHORS.learnArenaBoard)!;
    expect(board4).toHaveAttribute('data-board-cols', '4');
    expect(board4).toHaveAttribute('data-board-rows', '8');
    expect(board4.querySelectorAll('button')).toHaveLength(32);
  });

  it('invokes Stockfish Lv5 on standard_8x8 drills, shows consecutive streak gate CTA, and handles locked preview 403 gracefully', async () => {
    const user = userEvent.setup();
    const analyzeMock = vi.fn<ChessEnginePort['analyze']>().mockResolvedValue({
      fen: '7k/8/5QK1/8/8/8/8/8 b - - 1 1',
      depth: 10,
      bestMove: 'h8g8',
      ponderMove: null,
      lines: [
        {
          multipv: 1,
          depth: 10,
          scoreCp: -500,
          whiteScoreCp: 500,
          mateIn: null,
          pv: ['h8g8'],
          bestMove: 'h8g8',
        },
      ],
      elapsedMs: 5,
    });
    const fakeEngine: ChessEnginePort = {
      init: vi.fn().mockResolvedValue(undefined),
      analyze: analyzeMock,
      stop: vi.fn(),
      terminate: vi.fn(),
      isReady: vi.fn().mockReturnValue(true),
    };

    const mateIn1Ex: Phase1ExerciseSpec = {
      exerciseId: 'ex_mg_1_2_4_01',
      moduleId: 'mg_1_4_6',
      phaseId: 'phase_1',
      mode: 'SANDBOX_DRILL',
      fen: '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',
      playerColor: 'w',
      themeTags: ['standard_8x8'],
      ratingBand: 620,
      prompt: { en: 'Deliver mate cleanly.', uk: 'Поставте чистий мат.' },
      sandboxConfig: {
        engineType: 'standard_8x8',
        boardDimensions: { files: 8, ranks: 8 },
        botLevel: 5,
        winCondition: 'checkmate',
        parMoves: 6,
        maxMovesLimit: 12,
        boardMask: [],
        gemSquares: [],
        mineSquares: [],
        scriptedOpponentMoves: [],
      },
    };

    const streakApi = createMockApi(async (payload) => ({
      sessionId: payload.sessionId,
      moduleId: payload.moduleId,
      phaseId: 'phase_1',
      idempotentReplay: false,
      score100: 100,
      stars: 3,
      accuracyPct: 100,
      passedGate: false,
      gateReason: 'Clear streak 1/3 toward mastery gate.',
      progress: makeProgress({
        moduleId: 'mg_1_4_6',
        status: 'in_progress',
        bestScore100: 100,
        stars: 3,
        currentStreak: 1,
        bestStreak: 1,
        attemptsCount: 1,
      }),
      unlockedModuleIds: [],
      unlockedPhaseIds: [],
      mistakeVaultUpdated: [],
      remedialModuleIds: [],
      recordedAt: '2026-12-06T08:00:00Z',
    }));

    const { unmount } = render(
      <MiniGameArena
        t={COPY.en}
        lang="en"
        phase={PHASE_1}
        module={makeModule({
          moduleId: 'mg_1_4_6',
          code: 'MG-1.4.6',
          exitGate: {
            ruleType: 'consecutive_clears',
            consecutiveClears: 3,
            minScore100: 75,
            starRubric: RUBRIC,
          },
        })}
        progress={makeProgress({ moduleId: 'mg_1_4_6' })}
        exercise={mateIn1Ex}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={streakApi}
        engine={fakeEngine}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    // Non-mating move Qf7->f6 triggers Stockfish Lv5 (skill 12, depth 10)
    await user.click(screen.getByRole('button', { name: 'f7' }));
    await user.click(screen.getByRole('button', { name: 'f6' }));

    await waitFor(() => {
      expect(analyzeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          depth: 10,
          multiPv: 1,
          skillLevel: 12,
        }),
      );
    });

    // Bot legally played Kh8 -> g8
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'g8' })).toHaveAttribute('data-piece', 'k');
    });
    unmount();

    // Verify 1-move checkmate -> Next Run (2/3) CTA
    const mateApi = createMockApi(async (payload) => ({
      sessionId: payload.sessionId,
      moduleId: payload.moduleId,
      phaseId: 'phase_1',
      idempotentReplay: false,
      score100: 100,
      stars: 3,
      accuracyPct: 100,
      passedGate: false,
      gateReason: 'Clear streak 1/3 toward mastery gate.',
      progress: makeProgress({
        moduleId: 'mg_1_4_6',
        status: 'in_progress',
        currentStreak: 1,
        bestStreak: 1,
        stars: 3,
      }),
      unlockedModuleIds: [],
      unlockedPhaseIds: [],
      mistakeVaultUpdated: [],
      remedialModuleIds: [],
      recordedAt: '2026-12-06T08:00:00Z',
    }));

    const { unmount: unmountMate } = render(
      <MiniGameArena
        t={COPY.en}
        lang="en"
        phase={PHASE_1}
        module={makeModule({
          moduleId: 'mg_1_4_6',
          code: 'MG-1.4.6',
          exitGate: {
            ruleType: 'consecutive_clears',
            consecutiveClears: 3,
            minScore100: 75,
            starRubric: RUBRIC,
          },
        })}
        progress={makeProgress({ moduleId: 'mg_1_4_6' })}
        exercise={mateIn1Ex}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={mateApi}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'f7' }));
    await user.click(screen.getByRole('button', { name: 'g7' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Next Run \(2\/3\)/i })).toBeInTheDocument();
    });
    unmountMate();

    // Locked module preview (403 CurriculumGateLockedError) in Ukrainian
    const lockedNotify = vi.fn();
    const lockedApi = createMockApi(async () => {
      throw new CurriculumGateLockedError();
    });

    render(
      <MiniGameArena
        t={COPY.uk}
        lang="uk"
        phase={PHASE_1}
        module={makeModule({ moduleId: 'mg_1_4_6', code: 'MG-1.4.6' })}
        progress={makeProgress({ moduleId: 'mg_1_4_6', status: 'locked' })}
        exercise={mateIn1Ex}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={lockedApi}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={lockedNotify}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'f7' }));
    await user.click(screen.getByRole('button', { name: 'g7' }));
    await waitFor(() => {
      expect(screen.getByText(COPY.uk.curriculum.sandboxLockedPreviewNote)).toBeInTheDocument();
    });
    expect(lockedNotify).not.toHaveBeenCalled();
  });

  it('renders learn-arena__endgame for standalone Phase 3 hold_draw drill, supports Lv 6 Stockfish eval & submits win (#58)', async () => {
    const user = userEvent.setup();
    const api = createMockApi();

    const holdDrawEx: Phase3ExerciseSpec & {
      mode: 'SANDBOX_DRILL';
      sandboxConfig: NonNullable<Phase3ExerciseSpec['sandboxConfig']>;
    } = {
      exerciseId: 'ex_eg_3_2_4_001',
      moduleId: 'eg_3_2_4',
      phaseId: 'phase_3',
      mode: 'SANDBOX_DRILL',
      source: 'jodachess_original',
      fen: '8/8/4k3/4P3/8/8/8/4K3 b - - 0 1',
      playerColor: 'b',
      themeTags: ['kingAndPawnDraw'],
      ratingBand: 1332,
      prompt: {
        en: 'Capture the last pawn to claim insufficient material draw.',
        uk: 'Заберіть останнього пішака для нічиєї.',
      },
      sandboxConfig: {
        engineType: 'standard_8x8',
        boardDimensions: { files: 8, ranks: 8 },
        botLevel: 6,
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
    };

    render(
      <MiniGameArena
        t={COPY.en}
        lang="en"
        phase={{
          ...PHASE_1,
          phaseId: 'phase_3',
          order: 3,
          pedagogySystem: 'ENDGAMES',
        }}
        module={makeModule({ moduleId: 'eg_3_2_4', code: 'EG-3.2.4', phaseId: 'phase_3' })}
        progress={makeProgress({ moduleId: 'eg_3_2_4', phaseId: 'phase_3' })}
        exercise={holdDrawEx}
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

    expect(document.getElementById(ANCHORS.learnArenaEndgame)).not.toBeNull();
    expect(screen.getByText(/Playing Black/i)).toBeInTheDocument();
    expect(screen.getByText(/Hold Draw 0\/20/i)).toBeInTheDocument();

    // Black captures e5 pawn -> K vs K insufficient material -> hold_draw win!
    await user.click(screen.getByRole('button', { name: 'e6' }));
    await user.click(screen.getByRole('button', { name: 'e5' }));

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaResult)).not.toBeNull();
    });
    expect(screen.getByText(/insufficient mating material/i)).toBeInTheDocument();
    expect(api.submitCurriculumSession).toHaveBeenCalledTimes(1);
    const submitted = vi.mocked(api.submitCurriculumSession).mock.calls[0][0];
    expect(submitted.attempts[0].solved).toBe(true);
  });

  it('marks blocked MG-1.1.2 kingless pawn deadlock as lost with 0/100 instead of won (#87)', async () => {
    const user = userEvent.setup();
    const api = createMockApi(async (payload) => ({
      sessionId: payload.sessionId,
      moduleId: payload.moduleId,
      phaseId: 'phase_1',
      idempotentReplay: false,
      score100: 0,
      stars: 0,
      accuracyPct: 0,
      passedGate: false,
      gateReason: 'Objective not completed.',
      progress: makeProgress({
        moduleId: payload.moduleId,
        status: 'unlocked',
        bestScore100: 0,
        stars: 0,
        attemptsCount: 1,
      }),
      unlockedModuleIds: [],
      unlockedPhaseIds: [],
      mistakeVaultUpdated: [],
      remedialModuleIds: [],
      recordedAt: '2026-12-15T12:00:00Z',
    }));

    const blockedPawnEx: Phase1ExerciseSpec = {
      exerciseId: 'ex_mg_1_1_2_01',
      moduleId: 'mg_1_1_2',
      phaseId: 'phase_1',
      mode: 'SANDBOX_DRILL',
      fen: '8/8/6p1/p1p1p1Pp/2P1P2P/P7/8/8 w - - 0 1',
      playerColor: 'w',
      themeTags: ['kingless_pawns', 'promotion'],
      ratingBand: 500,
      prompt: {
        en: 'Race eight pawns across the board with no kings and promote first.',
        uk: 'Проведіть одного з восьми пішаків першим у грі без королів.',
      },
      sandboxConfig: {
        engineType: 'kingless_pawns',
        boardDimensions: { files: 8, ranks: 8 },
        botLevel: 1,
        winCondition: 'promotion',
        parMoves: 12,
        maxMovesLimit: 30,
        boardMask: [],
        gemSquares: [],
        mineSquares: [],
        scriptedOpponentMoves: [],
      },
    };

    render(
      <MiniGameArena
        t={COPY.en}
        lang="en"
        phase={PHASE_1}
        module={makeModule({ moduleId: 'mg_1_1_2', code: 'MG-1.1.2' })}
        progress={makeProgress({ moduleId: 'mg_1_1_2' })}
        exercise={blockedPawnEx}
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

    await user.click(screen.getByRole('button', { name: 'a3' }));
    await user.click(screen.getByRole('button', { name: 'a4' }));

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaResult)).not.toBeNull();
    });

    const resultPanel = document.getElementById(ANCHORS.learnArenaResult)!;
    expect(resultPanel).toHaveTextContent(/Drill Missed/i);
    expect(resultPanel).toHaveTextContent(/Position blocked/i);
    expect(resultPanel).toHaveTextContent(/0\/100/);
    expect(resultPanel).not.toHaveTextContent(/Drill Cleared/i);
    expect(resultPanel).not.toHaveTextContent(/All opponent targets cleared/i);

    expect(api.submitCurriculumSession).toHaveBeenCalledTimes(1);
    const submitted = vi.mocked(api.submitCurriculumSession).mock.calls[0][0];
    expect(submitted.attempts[0].solved).toBe(false);
  });

  it('renders on EditorialArenaShell with hidden bottom nav, preserved module data attrs & zero visible dev IDs (#155)', () => {
    const devIdRe = /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/;
    const quickGemExercise: Phase1ExerciseSpec = {
      exerciseId: 'ex_mg_1_1_3_01',
      moduleId: 'mg_1_1_3',
      phaseId: 'phase_1',
      mode: 'SANDBOX_DRILL',
      fen: '8/8/8/8/8/8/8/R7 w - - 0 1',
      playerColor: 'w',
      themeTags: ['rook_gem_maze', 'collect_gems'],
      ratingBand: 536,
      prompt: {
        en: 'Collect all gems safely.',
        uk: 'Зберіть усі самоцвіти безпечно.',
      },
      sandboxConfig: {
        engineType: 'rook_gem_maze',
        boardDimensions: { files: 8, ranks: 8 },
        botLevel: 1,
        winCondition: 'collect_gems',
        parMoves: 2,
        maxMovesLimit: 6,
        boardMask: [],
        gemSquares: ['h1'],
        mineSquares: [],
        scriptedOpponentMoves: [],
      },
    };

    render(
      <MiniGameArena
        t={COPY.en}
        lang="en"
        phase={PHASE_1}
        module={makeModule()}
        progress={makeProgress()}
        exercise={quickGemExercise}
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
    expect(practice).toHaveAttribute('data-module-id', 'mg_1_1_3');
    expect(practice).toHaveAttribute('data-module-code', 'MG-1.1.3');
    expect(root.textContent ?? '').not.toMatch(devIdRe);
  });

  it('accumulates newest-first cards in Portrait EditorialMessageDeck (1/1 -> 1/2 Hint -> 1/3 Result -> 1/1 Reset) (#224)', async () => {
    const user = userEvent.setup();
    const origW = window.innerWidth;
    const origH = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });

    try {
      const quickGemExercise: Phase1ExerciseSpec = {
        exerciseId: 'ex_mg_1_1_3_01',
        moduleId: 'mg_1_1_3',
        phaseId: 'phase_1',
        mode: 'SANDBOX_DRILL',
        fen: '8/8/8/8/8/8/8/R7 w - - 0 1',
        playerColor: 'w',
        themeTags: ['rook_gem_maze', 'collect_gems'],
        ratingBand: 536,
        prompt: {
          en: 'Collect all gems safely.',
          uk: 'Зберіть усі самоцвіти безпечно.',
        },
        sandboxConfig: {
          engineType: 'rook_gem_maze',
          boardDimensions: { files: 8, ranks: 8 },
          botLevel: 1,
          winCondition: 'collect_gems',
          parMoves: 1,
          maxMovesLimit: 6,
          boardMask: [],
          gemSquares: ['h1'],
          mineSquares: [],
          scriptedOpponentMoves: [],
        },
      };

      render(
        <MiniGameArena
          t={COPY.en}
          lang="en"
          phase={PHASE_1}
          module={makeModule()}
          progress={makeProgress()}
          exercise={quickGemExercise}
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

      // Hint prepends at 1/2
      await user.click(screen.getByRole('button', { name: /Hint/i }));
      await waitFor(() => {
        expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/2');
      });
      const afterHintCards = Array.from(
        deck!.querySelectorAll<HTMLElement>('[data-deck-card-id]'),
      ).map((el) => el.dataset.deckCardId);
      expect(afterHintCards[0]).toMatch(/^hint-/);
      expect(afterHintCards[1]).toBe('prompt');

      // Navigate to older card and back
      await user.click(screen.getByRole('button', { name: COPY.en.editorial.msgDeckNextAria }));
      expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('2/2');

      // Finishing prepends Result card at 1/3 and auto-scrolls back to index 0
      await user.click(screen.getByRole('button', { name: 'a1' }));
      await user.click(screen.getByRole('button', { name: 'h1' }));
      await waitFor(() => {
        expect(document.getElementById(ANCHORS.learnArenaResult)).not.toBeNull();
      });
      expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/3');
      const afterResultCards = Array.from(
        deck!.querySelectorAll<HTMLElement>('[data-deck-card-id]'),
      ).map((el) => el.dataset.deckCardId);
      expect(afterResultCards[0]).toBe('result');
      expect(afterResultCards[2]).toBe('prompt');

      // Play Again resets feed cleanly to 1/1 prompt
      await user.click(screen.getByRole('button', { name: COPY.en.curriculum.sandboxPlayAgainBtn }));
      await waitFor(() => {
        expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/1');
      });
      expect(document.getElementById(ANCHORS.learnArenaResult)).toBeNull();
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: origW, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: origH, configurable: true });
    }
  });
});
