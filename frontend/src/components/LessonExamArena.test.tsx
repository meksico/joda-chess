import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import {
  DEFAULT_VISUAL_AIDS,
  type CurriculumPhaseSpec,
  type CurriculumSessionResponse,
  type ExamExerciseSpec,
  type ExamSessionResponse,
  type ModuleSpec,
  type UserModuleProgress,
} from '../shared/types';
import { LessonExamArena } from './LessonExamArena';

const PHASE_6: CurriculumPhaseSpec = {
  phaseId: 'phase_6',
  order: 6,
  pedagogySystem: 'YUSUPOV',
  title: { en: 'Phase 6: Mastery School Exams', uk: 'Етап 6: Іспити школи майстерності' },
  summary: { en: '54-module 24-pt mastery exams.', uk: '54 модулі 24-бальних іспитів.' },
  targetEloBand: { min: 1700, max: 2200 },
  playableInRelease: 'v0.4.0',
  unlockGate: {
    ruleType: 'woodpecker_sprint',
    requiredModuleId: 'wp_5_4_6',
    minAccuracyPct: 85,
    maxHintsAllowed: 0,
    starRubric: { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 },
  },
};

function makeExamModule(overrides: Partial<ModuleSpec> = {}): ModuleSpec {
  return {
    moduleId: 'yu_6_1_6',
    code: 'YU-6.1.6',
    phaseId: 'phase_6',
    tierCode: '6.1',
    order: 6,
    title: { en: 'Book 1 Synthesis Exam', uk: 'Синтез-іспит Книги 1' },
    objective: { en: 'Pass >=17/24.', uk: 'Складіть >=17/24.' },
    subTier: 'Orange',
    playableInRelease: 'v0.4.0',
    primaryMode: 'LESSON_EXAM',
    isDiagnosticMix: true,
    hintsEnabled: false,
    sessionDrawCount: 12,
    poolSize: 12,
    skillWeights: { material: 0.2, tactics: 0.25, calculation: 0.25, kingSafety: 0.15, tempo: 0.15 },
    exitGate: {
      ruleType: 'exam_points',
      minScore100: 71,
      maxHintsAllowed: 0,
      timeLimitSec: 5400,
      cooldownDaysOnPartial: 21,
      minExamPoints: 17,
      partialMinExamPoints: 13,
      resetBlockModuleIds: ['yu_6_1_1', 'yu_6_1_2', 'yu_6_1_3', 'yu_6_1_4', 'yu_6_1_5', 'yu_6_1_6'],
      starRubric: { oneStarMin: 54, twoStarMin: 71, threeStarMin: 88 },
    },
    ...overrides,
  };
}

function makeExamExercises(count = 12, maxPoints: 1 | 2 = 2): ExamExerciseSpec[] {
  return Array.from({ length: count }, (_, idx) => ({
    exerciseId: `ex_yu_6_1_6_${String(idx + 1).padStart(2, '0')}`,
    moduleId: 'yu_6_1_6',
    phaseId: 'phase_6',
    mode: 'LESSON_EXAM',
    source: 'jodachess_original',
    sourcePuzzleId: null,
    colorTier: 'Orange',
    bookNumber: 1,
    examSlot: idx + 1,
    fen: 'r5k1/1p3ppp/p7/8/8/7P/P2R1PP1/3R2K1 w - - 0 31',
    playerColor: 'w',
    themeTags: ['deflection'],
    ratingBand: 1620,
    maxPoints,
    prompt: { en: 'Calculate the concrete forcing line.', uk: 'Порахуйте точний форсований варіант.' },
    timeLimitSec: 300,
    solutionTree: {
      uciMoves: ['d2d8', 'a8d8', 'd1d8'],
      altWinningMoves: [],
      maxPoints,
      remedialModuleId: 'yu_6_1_2',
    },
    partialCreditLines:
      maxPoints === 2
        ? [
            {
              uciMoves: ['h3h4'],
              awardedPoints: 1,
              note: {
                en: 'Practical move earning 1/2 pt; look for the sharper sacrifice.',
                uk: 'Практичний хід на 1/2 бала; шукайте гострішу жертву.',
              },
            },
          ]
        : [],
  }));
}

function makeProgress(overrides: Partial<UserModuleProgress> = {}): UserModuleProgress {
  return {
    uid: 'dev-local-player',
    moduleId: 'yu_6_1_6',
    phaseId: 'phase_6',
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

function makeMockApi(overrides: Partial<ApiPort> = {}): ApiPort {
  const defaultExamSession: ExamSessionResponse = {
    moduleId: 'yu_6_1_6',
    phaseId: 'phase_6',
    exists: false,
    totalLimitSec: 5400,
    cooldownActive: false,
    cooldownUntil: null,
    cooldownRemainingSec: 0,
    resetBlockModuleIds: ['yu_6_1_1', 'yu_6_1_2', 'yu_6_1_3', 'yu_6_1_4', 'yu_6_1_5', 'yu_6_1_6'],
    session: null,
  };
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
    submitCurriculumSession: vi.fn(),
    getExamSession: vi.fn(async () => defaultExamSession),
    putExamSession: vi.fn(async (_moduleId, payload): Promise<ExamSessionResponse> => ({
      ...defaultExamSession,
      exists: true,
      session: {
        id: 'dev__yu_6_1_6',
        uid: 'dev',
        moduleId: 'yu_6_1_6',
        phaseId: 'phase_6',
        status: 'in_progress',
        totalLimitSec: 5400,
        remainingSec: payload.remainingSec,
        answersByExerciseId: payload.answersByExerciseId,
        startedAt: '2026-12-09T07:00:00Z',
        updatedAt: '2026-12-09T07:05:00Z',
      },
    })),
    deleteExamSession: vi.fn(async () => ({ moduleId: 'yu_6_1_6', deleted: true })),
    ...overrides,
  };
}

describe('LessonExamArena (#81, REQ-YUS-003)', () => {
  it('enforces zero hints, hydrates resumable checkpoint clock, syncs PUT, and displays 24-pt breakdown', async () => {
    const user = userEvent.setup();
    const exercises = makeExamExercises(12, 2);
    const savedSessionRes: ExamSessionResponse = {
      moduleId: 'yu_6_1_6',
      phaseId: 'phase_6',
      exists: true,
      totalLimitSec: 5400,
      cooldownActive: false,
      cooldownUntil: null,
      cooldownRemainingSec: 0,
      resetBlockModuleIds: ['yu_6_1_1', 'yu_6_1_2', 'yu_6_1_3', 'yu_6_1_4', 'yu_6_1_5', 'yu_6_1_6'],
      session: {
        id: 'dev__yu_6_1_6',
        uid: 'dev',
        moduleId: 'yu_6_1_6',
        phaseId: 'phase_6',
        status: 'in_progress',
        totalLimitSec: 5400,
        remainingSec: 4800, // 01:20:00
        answersByExerciseId: {
          [exercises[0].exerciseId]: {
            uciMoves: ['d2d8', 'a8d8', 'd1d8'],
            partialPoints: 2,
            timeSpentSec: 30,
            submittedAt: '2026-12-09T07:01:00Z',
          },
        },
        startedAt: '2026-12-09T07:00:00Z',
        updatedAt: '2026-12-09T07:01:00Z',
      },
    };

    const sessionResp: CurriculumSessionResponse = {
      sessionId: 'yexam-1',
      moduleId: 'yu_6_1_6',
      phaseId: 'phase_6',
      idempotentReplay: false,
      score100: 75,
      stars: 2,
      accuracyPct: 75,
      examPointsEarned: 18,
      examPointsMax: 24,
      passedGate: true,
      gateReason: 'Exam passed (18/24 pts).',
      progress: makeProgress({ status: 'mastered', bestScore100: 75, stars: 2 }),
      unlockedModuleIds: ['yu_6_1_7'],
      unlockedPhaseIds: [],
      mistakeVaultUpdated: [],
      remedialModuleIds: ['yu_6_1_2'],
      newlyUnlockedBadges: [
        {
          badgeId: 'ACH-PH-08',
          family: 'PHASE_GATE',
          tierRank: 'MASTER',
          title: { en: 'Mastery School Graduate', uk: 'Випускник школи майстерності' },
          description: { en: 'Graduated Phase 6.', uk: 'Завершено Етап 6.' },
          iconKey: 'crown_master',
          unlockedAt: '2026-12-09T07:10:00Z',
        },
      ],
      recordedAt: '2026-12-09T07:10:00Z',
    };

    const api = makeMockApi({
      getExamSession: vi.fn(async () => savedSessionRes),
      submitCurriculumSession: vi.fn(async () => sessionResp),
    });
    const onBadgesUnlocked = vi.fn();
    const onOpenModule = vi.fn();

    render(
      <LessonExamArena
        t={COPY.en}
        lang="en"
        phase={PHASE_6}
        module={makeExamModule()}
        progress={makeProgress()}
        exercises={exercises}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenModule={onOpenModule}
        onProgressUpdated={vi.fn()}
        onBadgesUnlocked={onBadgesUnlocked}
        onNotify={vi.fn()}
      />,
    );

    // Wait for resumable session hydration (jumped to Question 2, 01:20:00 clock)
    await waitFor(() => {
      expect(screen.getByTestId('exam-resumed-badge')).toBeInTheDocument();
    });
    expect(document.getElementById(ANCHORS.learnArenaExam)).not.toBeNull();
    expect(document.getElementById(ANCHORS.learnArenaTimer)?.textContent).toContain('01:20:00');
    expect(screen.queryByRole('button', { name: /^Hint/i })).toBeNull();

    // Navigator shows all 12 slots
    const nav = document.getElementById(ANCHORS.learnArenaExamNav);
    expect(nav?.querySelectorAll('button')).toHaveLength(12);

    // Play partial credit move h3h4 on Question 2 -> triggers PUT checkpoint
    await user.click(screen.getByRole('button', { name: 'h3' }));
    await user.click(screen.getByRole('button', { name: 'h4' }));
    await waitFor(() => {
      expect(api.putExamSession).toHaveBeenCalled();
    });
    expect(screen.getByTestId('exam-answer-recorded')).toHaveTextContent('h3h4');

    // Submit Exam -> renders 24-pt breakdown + partial-credit note + ACH-PH-08 celebration
    await user.click(screen.getByRole('button', { name: /Submit Exam \(2\/12\)/i }));
    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaExamBreakdown)).not.toBeNull();
    });
    expect(screen.getByTestId('exam-points-headline')).toHaveTextContent('18 / 24 pts');
    expect(screen.getByText(/Practical move earning 1\/2 pt/i)).toBeInTheDocument();
    expect(onBadgesUnlocked).toHaveBeenCalledWith(sessionResp.newlyUnlockedBadges);

    // Remedial link clickable
    const studyButtons = screen.getAllByRole('button', { name: /Study Book 1 · Ch\. 2/i });
    await user.click(studyButtons[0]);
    expect(onOpenModule).toHaveBeenCalledWith('yu_6_1_2', 'lesson');
  });

  it('renders active 21d cooldown banner with countdown and clickable remedial links', async () => {
    const user = userEvent.setup();
    const futureIso = new Date(Date.now() + 21 * 86400 * 1000).toISOString();
    const cooldownSessionRes: ExamSessionResponse = {
      moduleId: 'yu_6_1_6',
      phaseId: 'phase_6',
      exists: false,
      totalLimitSec: 5400,
      cooldownActive: true,
      cooldownUntil: futureIso,
      cooldownRemainingSec: 21 * 86400,
      resetBlockModuleIds: ['yu_6_1_1', 'yu_6_1_2'],
      session: null,
    };
    const api = makeMockApi({ getExamSession: vi.fn(async () => cooldownSessionRes) });
    const onOpenModule = vi.fn();

    render(
      <LessonExamArena
        t={COPY.en}
        lang="en"
        phase={PHASE_6}
        module={makeExamModule()}
        progress={makeProgress({ status: 'cooldown', cooldownUntil: futureIso })}
        exercises={makeExamExercises(12, 2)}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenModule={onOpenModule}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.examCooldownBanner)).not.toBeNull();
    });
    expect(screen.getByText(/21-Day Lockout/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Submit Exam/i })).toBeNull();

    await user.click(screen.getByRole('button', { name: /Study Book 1 · Ch\. 2/i }));
    expect(onOpenModule).toHaveBeenCalledWith('yu_6_1_2', 'lesson');
  });

  it('renders mandatory 4-chapter / block reset notice in Ukrainian (UK) on <=12/24 score', async () => {
    const user = userEvent.setup();
    const resetResp: CurriculumSessionResponse = {
      sessionId: 'yexam-reset',
      moduleId: 'yu_6_1_6',
      phaseId: 'phase_6',
      idempotentReplay: false,
      score100: 42,
      stars: 0,
      accuracyPct: 41.67,
      examPointsEarned: 10,
      examPointsMax: 24,
      passedGate: false,
      gateReason: 'Exam score 10/24 pts below partial threshold (13/24); mandatory reset applied.',
      progress: makeProgress({ status: 'locked', bestScore100: 0, stars: 0 }),
      resetModuleIds: ['yu_6_1_1', 'yu_6_1_2', 'yu_6_1_3', 'yu_6_1_4', 'yu_6_1_5', 'yu_6_1_6'],
      unlockedModuleIds: [],
      unlockedPhaseIds: [],
      mistakeVaultUpdated: [],
      remedialModuleIds: ['yu_6_1_2'],
      recordedAt: '2026-12-09T07:10:00Z',
    };
    const api = makeMockApi({ submitCurriculumSession: vi.fn(async () => resetResp) });
    const onOpenModule = vi.fn();

    render(
      <LessonExamArena
        t={COPY.uk}
        lang="uk"
        phase={PHASE_6}
        module={makeExamModule()}
        progress={makeProgress()}
        exercises={makeExamExercises(12, 2)}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenModule={onOpenModule}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Здати іспит/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Здати іспит/i }));

    await waitFor(() => {
      expect(screen.getByTestId('exam-reset-notice')).toBeInTheDocument();
    });
    expect(screen.getByTestId('exam-reset-notice')).toHaveTextContent(/обовʼязкове скидання блоку/i);
    await user.click(screen.getByRole('button', { name: /Почати заново з Кн\. 1 · Розд\. 1/i }));
    expect(onOpenModule).toHaveBeenCalledWith('yu_6_1_1', 'lesson');
  });

  it('renders on EditorialArenaShell with inverted clock, preserved attrs, hidden bottom nav & zero visible dev IDs (#156)', async () => {
    const devIdRe = /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/;
    const api = makeMockApi();

    render(
      <LessonExamArena
        t={COPY.en}
        lang="en"
        phase={PHASE_6}
        module={makeExamModule()}
        progress={makeProgress()}
        exercises={makeExamExercises(12, 2)}
        visualAids={DEFAULT_VISUAL_AIDS}
        api={api}
        onChangeTab={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToRoadmap={vi.fn()}
        onBackToBoard={vi.fn()}
        onOpenModule={vi.fn()}
        onProgressUpdated={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.learnArenaExam)).not.toBeNull();
    });

    const root = document.getElementById(ANCHORS.learnArenaExam)!;
    expect(root).toHaveAttribute('data-editorial-shell', 'arena');
    expect(root).toHaveAttribute('data-color-tier', 'Orange');
    expect(root).toHaveAttribute('data-book-number', '1');
    expect(root).toHaveAttribute('data-module-id', 'yu_6_1_6');
    expect(root).toHaveAttribute('data-module-code', 'YU-6.1.6');
    expect(document.getElementById(ANCHORS.editorialBottomNav)).toBeNull();
    expect(document.getElementById(ANCHORS.learnArenaTimer)).toHaveClass(
      'editorial-topbar-badge--inverted',
    );
    expect(root.textContent ?? '').not.toMatch(devIdRe);
  });

  it('uses portrait EditorialMessageDeck with single-row horizontal exam nav in topSlot (#225)', async () => {
    const origW = window.innerWidth;
    const origH = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
    try {
      const api = makeMockApi();
      render(
        <LessonExamArena
          t={COPY.en}
          lang="en"
          phase={PHASE_6}
          module={makeExamModule()}
          progress={makeProgress()}
          exercises={makeExamExercises(12, 2)}
          visualAids={DEFAULT_VISUAL_AIDS}
          api={api}
          onChangeTab={vi.fn()}
          onToggleLang={vi.fn()}
          onBackToRoadmap={vi.fn()}
          onBackToBoard={vi.fn()}
          onOpenModule={vi.fn()}
          onProgressUpdated={vi.fn()}
          onNotify={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(document.getElementById(ANCHORS.learnArenaExam)).not.toBeNull();
      });
      const deck = document.querySelector('[data-deck-mode="portrait-deck"]')!;
      expect(deck).not.toBeNull();
      expect(document.querySelector('.editorial-drill-strip')).toBeNull();
      const nav = document.getElementById(ANCHORS.learnArenaExamNav)!;
      expect(nav).toHaveClass('editorial-exam-nav-strip');
      expect(nav).toHaveAttribute('data-scroll-x', 'true');
      expect(deck.querySelector('.editorial-msg-deck__top-slot')?.contains(nav)).toBe(true);
      expect(nav.querySelectorAll('button')).toHaveLength(12);
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: origW, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: origH, configurable: true });
    }
  });
});
