import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  type UserModuleProgress,
  type WoodpeckerBatchCreateRequest,
  type WoodpeckerBatchResponse,
  type WoodpeckerCyclesListResponse,
  type WoodpeckerPuzzleExerciseSpec,
} from '../shared/types';
import { WOODPECKER_WINDOW_SPECS } from '../domain/woodpeckerRunner';
import { WoodpeckerArena } from './WoodpeckerArena';

const PHASE_5: CurriculumPhaseSpec = {
  phaseId: 'phase_5',
  order: 5,
  pedagogySystem: 'WOODPECKER',
  title: { en: 'Phase 5: Woodpecker', uk: 'Етап 5: Вудпекер' },
  summary: { en: '7-cycle tactical compression.', uk: '7-циклове стиснення тактики.' },
  targetEloBand: { min: 1750, max: 2000 },
  playableInRelease: 'v0.4.0',
  unlockGate: {
    ruleType: 'woodpecker_sprint',
    minAccuracyPct: 85,
    starRubric: { oneStarMin: 65, twoStarMin: 80, threeStarMin: 90 },
  },
};

function makeModule(
  moduleId: string,
  code: string,
  primaryMode: ModuleSpec['primaryMode'] = 'WOODPECKER_ITEM',
  ruleType: ModuleSpec['exitGate']['ruleType'] = 'woodpecker_sprint',
): ModuleSpec {
  return {
    moduleId,
    code,
    phaseId: 'phase_5',
    tierCode: '5.3',
    order: 1,
    title: { en: `${code} Sprint`, uk: `${code} Спринт` },
    objective: { en: 'Solve cleanly.', uk: 'Розвʼязати чисто.' },
    subTier: 'Core',
    playableInRelease: 'v0.4.0',
    primaryMode,
    isDiagnosticMix: primaryMode === 'PUZZLE_DIAGNOSTIC',
    hintsEnabled: false,
    sessionDrawCount: 10,
    poolSize: 10,
    skillWeights: { material: 0.2, tactics: 0.4, calculation: 0.2, kingSafety: 0.1, tempo: 0.1 },
    exitGate: {
      ruleType,
      minAccuracyPct: 85,
      maxHintsAllowed: 0,
      starRubric: { oneStarMin: 65, twoStarMin: 80, threeStarMin: 90 },
    },
  };
}

function makeProgress(moduleId: string): UserModuleProgress {
  return {
    uid: 'u1',
    moduleId,
    phaseId: 'phase_5',
    status: 'unlocked',
    bestScore100: 0,
    stars: 0,
    currentStreak: 0,
    bestStreak: 0,
    attemptsCount: 0,
    updatedAt: '2026-12-08T10:00:00Z',
  };
}

function makeExercise(
  exerciseId: string,
  deckIndex: number,
  moduleId = 'wp_5_3_2',
  mode: WoodpeckerPuzzleExerciseSpec['mode'] = 'WOODPECKER_ITEM',
): WoodpeckerPuzzleExerciseSpec {
  return {
    exerciseId,
    moduleId,
    phaseId: 'phase_5',
    mode,
    source: 'jodachess_original',
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    playerColor: 'w',
    themeTags: ['backRankMate'],
    ratingBand: 1550,
    batch: 'A',
    deckIndex,
    parTimeSec: 20,
    prompt: { en: `Back-rank mate #${deckIndex}`, uk: `Мат по 8-й #${deckIndex}` },
    solutionTree: { uciMoves: ['a1a8'], altWinningMoves: [], maxPoints: 10 },
  };
}

describe('WoodpeckerArena (#72, REQ-WP-003)', () => {
  it('emits sessionType="woodpecker_sprint" on Cycle 6 (WP-5.3.2), checkpoints batches, and flags <1.5s blind guessing', async () => {
    const submittedBatches: Array<{ cycle: number; payload: WoodpeckerBatchCreateRequest }> = [];
    const submittedSessions: CurriculumSessionCreateRequest[] = [];

    const cyclesRes: WoodpeckerCyclesListResponse = {
      cycles: [
        {
          id: 'u1__c1',
          uid: 'u1',
          cycleNumber: 1,
          status: 'completed',
          deckSize: 2,
          completedCount: 2,
          correctCount: 2,
          accuracyPct: 100,
          targetWindowHours: 672,
          activeElapsedSec: 40,
          batchCheckpointsCount: 1,
          bottleneckIds: [],
          startedAt: '2026-12-01T10:00:00Z',
          completedAt: '2026-12-02T10:00:00Z',
          updatedAt: '2026-12-02T10:00:00Z',
          processedBatchIds: ['c1-b1'],
          missedExerciseIds: [],
          exerciseTimingsMs: { wp_c6_1: 20_000, wp_c6_2: 20_000 },
          blindGuessCount: 0,
          avgSolveTimeSec: 20,
          speedCompressionRatio: 1,
          windowDeadlineAt: '2026-12-29T10:00:00Z',
          windowRemainingSec: 0,
        },
      ],
      activeCycleNumber: null,
      latestCompletedCycleNumber: 1,
      recommendedNextCycleNumber: 2,
      totalCycles: 7,
      targetWindows: [...WOODPECKER_WINDOW_SPECS],
      bottleneckQueueIds: [],
      cycle1BaselineAvgSec: 20,
      bestSpeedCompressionRatio: 1,
      singleDaySprintVerified: false,
    };

    const api = {
      getWoodpeckerCycles: vi.fn(async () => cyclesRes),
      submitWoodpeckerBatch: vi.fn(
        async (cycleNumber: number, payload: WoodpeckerBatchCreateRequest): Promise<WoodpeckerBatchResponse> => {
          submittedBatches.push({ cycle: cycleNumber, payload });
          return {
            cycle: {
              ...cyclesRes.cycles[0],
              cycleNumber,
              status: 'completed',
              completedCount: payload.attempts.length,
              correctCount: payload.attempts.filter((a) => a.solved).length,
              accuracyPct: 50,
              batchCheckpointsCount: 1,
            },
            batchId: payload.batchId,
            idempotentReplay: false,
            acceptedAttemptsCount: payload.attempts.length,
            duplicateExercisesSkipped: 0,
            batchCorrectCount: payload.attempts.filter((a) => a.solved).length,
            batchAccuracyPct: 50,
            blindGuessDetectedInBatch: payload.attempts.filter((a) => a.blindGuessFlagged).length,
            blindGuessWarning: false,
            cycleCompletedNow: true,
            cycleExpiredNow: false,
            windowCompressionFactor: 28,
            accuracyDeltaVsCycle1: -50,
            recordedAt: '2026-12-08T11:00:00Z',
          };
        },
      ),
      submitCurriculumSession: vi.fn(
        async (payload: CurriculumSessionCreateRequest): Promise<CurriculumSessionResponse> => {
          submittedSessions.push(payload);
          return {
            sessionId: payload.sessionId,
            moduleId: payload.moduleId,
            phaseId: 'phase_5',
            idempotentReplay: false,
            score100: 85,
            stars: 2,
            accuracyPct: 50,
            passedGate: false,
            gateReason: 'Recorded',
            progress: { ...makeProgress(payload.moduleId), status: 'in_progress' },
            unlockedModuleIds: [],
            unlockedPhaseIds: [],
            mistakeVaultUpdated: [],
            remedialModuleIds: [],
            streakDelta: {
              logicalDate: '2026-12-08',
              qualifiedToday: true,
              newlyQualifiedToday: false,
              currentDailyStreak: 5,
              longestDailyStreak: 5,
              streakShieldsAvailable: 1,
              shieldEarnedToday: false,
              shieldsConsumedOnGap: 0,
              softResetApplied: false,
              reboundWeekActive: false,
              reboundRestored: false,
              dailyActiveMinutesToday: 95,
              fatigueWarningActive: true,
              fatigueCapReachedToday: true,
              creditFrozenByFatigue: false,
              woodpeckerSprintExempt: true,
            },
            newlyUnlockedBadges: [],
            recordedAt: '2026-12-08T11:00:00Z',
          };
        },
      ),
    } as unknown as ApiPort;

    const mod = makeModule('wp_5_3_2', 'WP-5.3.2');
    const onNotify = vi.fn();
    const onBackToRoadmap = vi.fn();

    render(
      <WoodpeckerArena
        t={COPY.en}
        lang="en"
        phase={PHASE_5}
        module={mod}
        progress={makeProgress('wp_5_3_2')}
        exercises={[makeExercise('wp_c6_1', 1), makeExercise('wp_c6_2', 2)]}
        visualAids={{ ...DEFAULT_VISUAL_AIDS, sound: false }}
        api={api}
        batchSize={2}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={onBackToRoadmap}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={onNotify}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaWoodpecker)).not.toBeNull();
    });

    const arenaEl = document.getElementById(ANCHORS.learnArenaWoodpecker);
    expect(arenaEl).toHaveAttribute('data-session-type', 'woodpecker_sprint');
    expect(screen.getByTestId('woodpecker-arena-strk06')).toHaveTextContent(/Sprint Exempt/i);

    // Puzzle 1: Immediate wrong move (<1.5s) -> triggers Anti-Guessing alert & blindGuessFlagged
    fireEvent.click(screen.getByRole('button', { name: 'a1' }));
    fireEvent.click(screen.getByRole('button', { name: 'b1' }));

    expect(screen.getByTestId('woodpecker-anti-guess-alert')).toHaveTextContent(
      /Anti-Guessing Penalty/i,
    );

    // Advance to Puzzle 2 & solve cleanly (a1 -> a8#)
    fireEvent.click(screen.getByRole('button', { name: /Next Puzzle/i }));
    fireEvent.click(screen.getByRole('button', { name: 'a1' }));
    fireEvent.click(screen.getByRole('button', { name: 'a8' }));

    // Batch size 2 auto-checkpoints immediately
    await waitFor(() => {
      expect(submittedBatches).toHaveLength(1);
    });
    expect(submittedBatches[0]?.cycle).toBe(6);
    expect(submittedBatches[0]?.payload.attempts[0]?.blindGuessFlagged).toBe(true);
    expect(submittedBatches[0]?.payload.attempts[1]?.solved).toBe(true);

    // Finish run -> emits sessionType='woodpecker_sprint'
    fireEvent.click(screen.getByRole('button', { name: /Finish & Save/i }));
    await waitFor(() => {
      expect(submittedSessions).toHaveLength(1);
    });
    expect(submittedSessions[0]?.sessionType).toBe('woodpecker_sprint');
    expect(screen.getByTestId('woodpecker-result-strk06')).toBeInTheDocument();

    // Verify Roadmap back button passes ('phase_5', 6) (both topbar & result CTA)
    const roadmapBtns = screen.getAllByRole('button', {
      name: COPY.en.curriculum.learnBackRoadmap,
    });
    expect(roadmapBtns).toHaveLength(2);
    fireEvent.click(roadmapBtns[1]!);
    expect(onBackToRoadmap).toHaveBeenCalledWith('phase_5', 6);
  });

  it('dynamically assembles WP-5.3.3 (>15s outliers) Bottleneck Queue from live telemetry', async () => {
    const api = {
      getWoodpeckerCycles: vi.fn(
        async (): Promise<WoodpeckerCyclesListResponse> => ({
          cycles: [
            {
              id: 'u1__c5',
              uid: 'u1',
              cycleNumber: 5,
              status: 'completed',
              deckSize: 3,
              completedCount: 3,
              correctCount: 3,
              accuracyPct: 100,
              targetWindowHours: 48,
              activeElapsedSec: 30,
              batchCheckpointsCount: 1,
              bottleneckIds: ['wp_ex_slow'],
              startedAt: '2026-12-06T10:00:00Z',
              completedAt: '2026-12-07T10:00:00Z',
              updatedAt: '2026-12-07T10:00:00Z',
              processedBatchIds: ['c5-b1'],
              missedExerciseIds: [],
              exerciseTimingsMs: {
                wp_ex_fast: 3100,
                wp_ex_slow: 18_500,
              },
              blindGuessCount: 0,
              avgSolveTimeSec: 10,
              speedCompressionRatio: 2.0,
            },
          ],
          activeCycleNumber: null,
          latestCompletedCycleNumber: 5,
          recommendedNextCycleNumber: 6,
          totalCycles: 7,
          targetWindows: [...WOODPECKER_WINDOW_SPECS],
          bottleneckQueueIds: ['wp_ex_slow'],
          cycle1BaselineAvgSec: 20,
          bestSpeedCompressionRatio: 2.0,
          singleDaySprintVerified: false,
        }),
      ),
      submitCurriculumSession: vi.fn(),
    } as unknown as ApiPort;

    render(
      <WoodpeckerArena
        t={COPY.en}
        lang="en"
        phase={PHASE_5}
        module={makeModule('wp_5_3_3', 'WP-5.3.3', 'PUZZLE_DIAGNOSTIC', 'diagnostic_accuracy')}
        progress={makeProgress('wp_5_3_3')}
        exercises={[
          makeExercise('wp_ex_fast', 1, 'wp_5_3_3', 'PUZZLE_DIAGNOSTIC'),
          makeExercise('wp_ex_slow', 2, 'wp_5_3_3', 'PUZZLE_DIAGNOSTIC'),
        ]}
        visualAids={{ ...DEFAULT_VISUAL_AIDS, sound: false }}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('woodpecker-bottleneck-banner')).toHaveTextContent(
        /Live telemetry queue: 0 missed · 0 slowest-15% · 1 >15s outliers/i,
      );
    });

    // Prior solve time badge confirms wp_ex_slow (18.5s) was selected first over wp_ex_fast
    expect(screen.getByText(/Prior: 18\.5s/i)).toBeInTheDocument();
    expect(screen.getByText(/Back-rank mate #2/i)).toBeInTheDocument();
  });

  it('renders WP-5.4.6 Unseen Transfer Boss Cycle 6/7 gate, 10:00 clock, ACH-PH-07 badge & Phase 6 unlock (#73)', async () => {
    const onBadgesUnlocked = vi.fn();
    const onBackToRoadmap = vi.fn();

    const bossMod: ModuleSpec = {
      ...makeModule('wp_5_4_6', 'WP-5.4.6', 'PUZZLE_DIAGNOSTIC', 'woodpecker_sprint'),
      tierCode: '5.4',
      exitGate: {
        ruleType: 'woodpecker_sprint',
        minAccuracyPct: 85,
        maxHintsAllowed: 0,
        timeLimitSec: 600,
        starRubric: { oneStarMin: 70, twoStarMin: 85, threeStarMin: 90 },
      },
    };

    const api = {
      getWoodpeckerCycles: vi.fn(
        async (): Promise<WoodpeckerCyclesListResponse> => ({
          cycles: [],
          activeCycleNumber: null,
          latestCompletedCycleNumber: 6,
          recommendedNextCycleNumber: 7,
          totalCycles: 7,
          targetWindows: [...WOODPECKER_WINDOW_SPECS],
          bottleneckQueueIds: [],
          cycle1BaselineAvgSec: 18,
          bestSpeedCompressionRatio: 3.1,
          singleDaySprintVerified: true,
        }),
      ),
      submitCurriculumSession: vi.fn(
        async (payload: CurriculumSessionCreateRequest): Promise<CurriculumSessionResponse> => ({
          sessionId: payload.sessionId,
          moduleId: payload.moduleId,
          phaseId: 'phase_5',
          idempotentReplay: false,
          score100: 100,
          stars: 3,
          accuracyPct: 100,
          passedGate: true,
          gateReason: 'Exit gate mastered.',
          progress: { ...makeProgress('wp_5_4_6'), status: 'mastered', stars: 3, bestScore100: 100 },
          unlockedModuleIds: ['yu_6_1_1'],
          unlockedPhaseIds: ['phase_6'],
          mistakeVaultUpdated: [],
          remedialModuleIds: [],
          newlyUnlockedBadges: [
            {
              badgeId: 'ACH-PH-07',
              family: 'PHASE_GATE',
              tierRank: 'MASTER',
              title: { en: 'Single-Day Woodpecker Sprint', uk: 'Одноденний спринт Вудпекера' },
              description: { en: 'Pass WP-5.3.6 + WP-5.4.6', uk: 'Пройдіть WP-5.3.6 + WP-5.4.6' },
              iconKey: 'lightning_master',
              unlockedAt: '2026-12-08T12:00:00Z',
            },
          ],
          recordedAt: '2026-12-08T12:00:00Z',
        }),
      ),
    } as unknown as ApiPort;

    render(
      <WoodpeckerArena
        t={COPY.en}
        lang="en"
        phase={PHASE_5}
        module={bossMod}
        progress={makeProgress('wp_5_4_6')}
        exercises={[makeExercise('ex_wp_5_4_6_001', 1, 'wp_5_4_6', 'PUZZLE_DIAGNOSTIC')]}
        visualAids={{ ...DEFAULT_VISUAL_AIDS, sound: false }}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={onBackToRoadmap}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onBadgesUnlocked={onBadgesUnlocked}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('wp546-cycle-gate-banner')).toHaveAttribute(
        'data-cycle-gate-verified',
        'true',
      );
    });
    expect(document.getElementById(ANCHORS.learnArenaTimer)).toHaveTextContent(/Boss 10:00|Boss 09:5/);

    // Solve boss puzzle (a1 -> a8#) & finish
    fireEvent.click(screen.getByRole('button', { name: 'a1' }));
    fireEvent.click(screen.getByRole('button', { name: 'a8' }));
    fireEvent.click(screen.getByRole('button', { name: /Finish & Save/i }));

    await waitFor(() => {
      expect(onBadgesUnlocked).toHaveBeenCalledTimes(1);
    });
    expect(onBadgesUnlocked.mock.calls[0]?.[0]?.[0]?.badgeId).toBe('ACH-PH-07');
    expect(screen.getByText(/Phase 6 \(Yusupov Mastery School\) Unlocked/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open Phase 6 Roadmap/i }));
    expect(onBackToRoadmap).toHaveBeenCalledWith('phase_6');
  });

  it('renders on EditorialArenaShell with KPI strip, hidden bottom nav & zero visible dev IDs (#156)', async () => {
    const devIdRe = /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/;
    const cleanMod: ModuleSpec = {
      ...makeModule('wp_5_3_2', 'WP-5.3.2'),
      title: { en: 'Cycle 6 Sprint', uk: 'Спринт Циклу 6' },
    };
    const api = {
      getWoodpeckerCycles: vi.fn(
        async (): Promise<WoodpeckerCyclesListResponse> => ({
          cycles: [],
          activeCycleNumber: null,
          latestCompletedCycleNumber: 5,
          recommendedNextCycleNumber: 6,
          totalCycles: 7,
          targetWindows: [...WOODPECKER_WINDOW_SPECS],
          bottleneckQueueIds: [],
          cycle1BaselineAvgSec: 18,
          bestSpeedCompressionRatio: 2.0,
          singleDaySprintVerified: false,
        }),
      ),
      submitCurriculumSession: vi.fn(),
    } as unknown as ApiPort;

    render(
      <WoodpeckerArena
        t={COPY.en}
        lang="en"
        phase={PHASE_5}
        module={cleanMod}
        progress={makeProgress('wp_5_3_2')}
        exercises={[makeExercise('wp_c6_1', 1)]}
        visualAids={{ ...DEFAULT_VISUAL_AIDS, sound: false }}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaWoodpecker)).not.toBeNull();
    });

    const root = document.getElementById(ANCHORS.learnArena)!;
    expect(root).toHaveAttribute('data-editorial-shell', 'arena');
    expect(document.getElementById(ANCHORS.editorialBottomNav)).toBeNull();
    expect(root.querySelector('.editorial-kpi-strip')).not.toBeNull();
    const wpEl = document.getElementById(ANCHORS.learnArenaWoodpecker)!;
    expect(wpEl).toHaveAttribute('data-module-id', 'wp_5_3_2');
    expect(wpEl).toHaveAttribute('data-module-code', 'WP-5.3.2');
    expect(screen.getByTestId('woodpecker-arena-strk06')).toHaveTextContent('Sprint Exempt');
    expect(root.textContent ?? '').not.toMatch(devIdRe);
  });

  it('uses portrait EditorialMessageDeck with docked KPI strip and omits .editorial-drill-strip (#225)', async () => {
    const origW = window.innerWidth;
    const origH = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
    try {
      const api = {
        getWoodpeckerCycles: vi.fn(
          async (): Promise<WoodpeckerCyclesListResponse> => ({
            cycles: [],
            activeCycleNumber: null,
            latestCompletedCycleNumber: 5,
            recommendedNextCycleNumber: 6,
            totalCycles: 7,
            targetWindows: [...WOODPECKER_WINDOW_SPECS],
            bottleneckQueueIds: [],
            cycle1BaselineAvgSec: 18,
            bestSpeedCompressionRatio: 2.0,
            singleDaySprintVerified: false,
          }),
        ),
        submitCurriculumSession: vi.fn(),
      } as unknown as ApiPort;
      const cleanMod: ModuleSpec = {
        ...makeModule('wp_5_3_2', 'WP-5.3.2'),
        title: { en: 'Cycle 6 Sprint', uk: 'Спринт Циклу 6' },
      };
      render(
        <WoodpeckerArena
          t={COPY.en}
          lang="en"
          phase={PHASE_5}
          module={cleanMod}
          progress={makeProgress('wp_5_3_2')}
          exercises={[makeExercise('wp_c6_1', 1)]}
          visualAids={{ ...DEFAULT_VISUAL_AIDS, sound: false }}
          api={api}
          onChangeTab={vi.fn()}
          onToggleLang={vi.fn()}
          onBackToRoadmap={vi.fn()}
          onBackToBoard={vi.fn()}
          onProgressUpdated={vi.fn()}
          onNotify={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(document.getElementById(ANCHORS.learnArenaWoodpecker)).not.toBeNull();
      });
      const deck = document.querySelector('[data-deck-mode="portrait-deck"]')!;
      expect(deck).not.toBeNull();
      expect(document.querySelector('.editorial-drill-strip')).toBeNull();
      expect(document.querySelector('.editorial-kpi-strip')).not.toBeNull();
      expect(screen.getByTestId('msg-deck-counter')).toHaveTextContent('1/1');
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: origW, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: origH, configurable: true });
    }
  });
});
