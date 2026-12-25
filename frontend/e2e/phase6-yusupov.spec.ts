import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';

interface ViewportAuditSpec {
  name: string;
  width: number;
  height: number;
  isPortrait: boolean;
}

const NINE_VIEWPORTS: readonly ViewportAuditSpec[] = [
  { name: 'SE Portrait', width: 320, height: 568, isPortrait: true },
  { name: 'Phone Portrait 375', width: 375, height: 667, isPortrait: true },
  { name: 'Phone Portrait 390', width: 390, height: 844, isPortrait: true },
  { name: 'Tablet Portrait', width: 768, height: 1024, isPortrait: true },
  { name: 'SE Landscape', width: 568, height: 320, isPortrait: false },
  { name: 'Phone Landscape 667', width: 667, height: 375, isPortrait: false },
  { name: 'Phone Landscape 844', width: 844, height: 390, isPortrait: false },
  { name: 'Tablet Landscape', width: 1024, height: 768, isPortrait: false },
  { name: 'Desktop', width: 1280, height: 800, isPortrait: false },
];

async function assertZeroOverflowAndBounds(page: Page) {
  const audit = await page.evaluate(() => {
    const docOverflow =
      document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const vw = window.innerWidth;
    const outOfBounds: Array<{ tag: string; id: string; left: number; right: number }> = [];

    for (const el of document.querySelectorAll('*')) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        continue;
      }
      if (rect.right > vw + 0.5 || rect.left < -0.5) {
        outOfBounds.push({
          tag: el.tagName.toLowerCase(),
          id: el.id,
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        });
      }
    }

    return {
      docOverflow,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      outOfBounds,
    };
  });

  expect(
    audit.docOverflow,
    `Horizontal overflow: scrollWidth=${audit.scrollWidth} > clientWidth=${audit.clientWidth}`,
  ).toBe(false);
  expect(audit.outOfBounds, JSON.stringify(audit.outOfBounds)).toEqual([]);
}

test.describe('Phase 6 Yusupov Mastery Exams: LessonExamArena, Cooldown & Color-Tier UX (#81)', () => {
  test('hydrates resumable 60m clock, syncs PUT checkpoints, enforces 0 hints & renders 24-pt partial-credit breakdown', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    let putCalls = 0;

    // Unlock YU-6.1.1 on module detail fetch while using real backend exercises
    await page.route('**/api/curriculum/modules/yu_6_1_1', async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as {
        progress: Record<string, unknown>;
        exercises: Array<{
          exerciseId: string;
          solutionTree: { uciMoves: string[]; remedialModuleId?: string | null };
          partialCreditLines: Array<{ uciMoves: string[] }>;
        }>;
      };
      // Attach a remedial link on slot 3 so post-exam breakdown renders a clickable study link
      const patchedExercises = json.exercises.map((ex, idx) =>
        idx === 2
          ? { ...ex, solutionTree: { ...ex.solutionTree, remedialModuleId: 'yu_6_1_2' } }
          : ex,
      );
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...json,
          progress: { ...json.progress, status: 'unlocked' },
          exercises: patchedExercises,
        }),
      });
    });

    // Mock GET/PUT /api/curriculum/exams/yu_6_1_1/session with a saved checkpoint on Question 1
    await page.route('**/api/curriculum/exams/yu_6_1_1/session', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            moduleId: 'yu_6_1_1',
            phaseId: 'phase_6',
            exists: true,
            totalLimitSec: 3600,
            cooldownActive: false,
            cooldownUntil: null,
            cooldownRemainingSec: 0,
            resetBlockModuleIds: ['yu_6_1_1'],
            session: {
              id: 'dev-local-player__yu_6_1_1',
              uid: 'dev-local-player',
              moduleId: 'yu_6_1_1',
              phaseId: 'phase_6',
              status: 'in_progress',
              totalLimitSec: 3600,
              remainingSec: 3100, // 00:51:40
              answersByExerciseId: {
                ex_yu_6_1_1_01: {
                  uciMoves: ['d2d8', 'a8d8', 'd1d8'],
                  partialPoints: 2,
                  timeSpentSec: 45,
                  submittedAt: '2026-12-09T07:01:00Z',
                },
              },
              startedAt: '2026-12-09T07:00:00Z',
              updatedAt: '2026-12-09T07:01:00Z',
            },
          }),
        });
        return;
      }
      if (route.request().method() === 'PUT') {
        putCalls += 1;
        const body = route.request().postDataJSON() as {
          remainingSec: number;
          answersByExerciseId: Record<string, unknown>;
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            moduleId: 'yu_6_1_1',
            phaseId: 'phase_6',
            exists: true,
            totalLimitSec: 3600,
            cooldownActive: false,
            cooldownUntil: null,
            cooldownRemainingSec: 0,
            resetBlockModuleIds: ['yu_6_1_1'],
            session: {
              id: 'dev-local-player__yu_6_1_1',
              uid: 'dev-local-player',
              moduleId: 'yu_6_1_1',
              phaseId: 'phase_6',
              status: 'in_progress',
              totalLimitSec: 3600,
              remainingSec: body.remainingSec,
              answersByExerciseId: body.answersByExerciseId,
              startedAt: '2026-12-09T07:00:00Z',
              updatedAt: '2026-12-09T07:05:00Z',
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ moduleId: 'yu_6_1_1', deleted: true }),
      });
    });

    await page.route('**/api/curriculum/sessions', async (route) => {
      const reqBody = route.request().postDataJSON() as {
        sessionId: string;
        moduleId: string;
        hintsUsed: number;
      };
      expect(reqBody.hintsUsed).toBe(0);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: reqBody.sessionId,
          moduleId: reqBody.moduleId,
          phaseId: 'phase_6',
          idempotentReplay: false,
          score100: 75,
          stars: 2,
          accuracyPct: 75,
          examPointsEarned: 18,
          examPointsMax: 24,
          passedGate: true,
          gateReason: 'Exam passed (18/24 pts; required 17/24).',
          progress: {
            uid: 'dev-local-player',
            moduleId: reqBody.moduleId,
            phaseId: 'phase_6',
            status: 'mastered',
            bestScore100: 75,
            stars: 2,
            currentStreak: 1,
            bestStreak: 1,
            attemptsCount: 1,
            updatedAt: '2026-12-09T07:10:00Z',
          },
          unlockedModuleIds: ['yu_6_1_2'],
          unlockedPhaseIds: [],
          mistakeVaultUpdated: [],
          remedialModuleIds: ['yu_6_1_2'],
          newlyUnlockedBadges: [],
          recordedAt: '2026-12-09T07:10:00Z',
        }),
      });
    });

    const modRespPromise = page.waitForResponse('**/api/curriculum/modules/yu_6_1_1');
    await page.goto('/learn/yu_6_1_1?tab=practice');
    const modData = (await (await modRespPromise).json()) as {
      exercises: Array<{
        solutionTree: { uciMoves: string[] };
        partialCreditLines: Array<{ uciMoves: string[] }>;
      }>;
    };

    // 1. Assert landmarks, 0-hint lockout, resumed 00:51:xx clock, and 1..12 navigator
    await expect(page.locator(`#${ANCHORS.learnArenaExam}`)).toBeVisible();
    await expect(page.getByTestId('exam-resumed-badge')).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(/00:51:40|00:51:3/);
    await expect(page.getByRole('button', { name: /^Hint/i })).toHaveCount(0);
    await expect(page.locator(`#${ANCHORS.learnArenaExamNav} button`)).toHaveCount(12);

    // 2. Play partial-credit move on Question 2 (resumed automatically onto Question 2)
    const q2Partial = modData.exercises[1].partialCreditLines[0].uciMoves[0];
    await page.getByRole('button', { name: q2Partial.slice(0, 2), exact: true }).click();
    await page.getByRole('button', { name: q2Partial.slice(2, 4), exact: true }).click();
    await expect(page.getByTestId('exam-answer-recorded')).toContainText(q2Partial);
    await expect.poll(() => putCalls).toBeGreaterThanOrEqual(1);

    // 3. Submit Exam -> 24-Pt Partial-Credit Breakdown & clickable remedial link
    await page.getByRole('button', { name: /Submit Exam \(2\/12\)/i }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaExamBreakdown}`)).toBeVisible();
    await expect(page.getByTestId('exam-points-headline')).toContainText('18 / 24 pts');
    await expect(page.locator('[data-exam-slot="1"]')).toHaveAttribute('data-exam-points', '2');
    await expect(page.locator('[data-exam-slot="2"]')).toHaveAttribute('data-exam-points', '1');
    await expect(page.locator('[data-exam-slot="3"]')).toHaveAttribute('data-exam-points', '0');

    // Click remedial lesson link from breakdown row #3
    await page.getByRole('button', { name: /Study YU-6\.1\.2/i }).first().click();
    await expect(page).toHaveURL(/\/learn\/yu_6_1_2\?tab=lesson$/);
  });

  test('renders 21d cooldown lockout banner with remedial links and 4-chapter/block reset notice on <=12/24', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const futureCooldown = new Date(Date.now() + 21 * 86400 * 1000).toISOString();
    let simulateCooldown = true;

    await page.route('**/api/curriculum/modules/yu_6_1_6', async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as { progress: Record<string, unknown> };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...json,
          progress: simulateCooldown
            ? { ...json.progress, status: 'cooldown', cooldownUntil: futureCooldown }
            : { ...json.progress, status: 'unlocked', cooldownUntil: null },
        }),
      });
    });

    await page.route('**/api/curriculum/exams/yu_6_1_6/session', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          moduleId: 'yu_6_1_6',
          phaseId: 'phase_6',
          exists: false,
          totalLimitSec: 5400,
          cooldownActive: simulateCooldown,
          cooldownUntil: simulateCooldown ? futureCooldown : null,
          cooldownRemainingSec: simulateCooldown ? 21 * 86400 : 0,
          resetBlockModuleIds: [
            'yu_6_1_1',
            'yu_6_1_2',
            'yu_6_1_3',
            'yu_6_1_4',
            'yu_6_1_5',
            'yu_6_1_6',
          ],
          session: null,
        }),
      });
    });

    await page.route('**/api/curriculum/sessions', async (route) => {
      const reqBody = route.request().postDataJSON() as { sessionId: string };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: reqBody.sessionId,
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
          progress: {
            uid: 'dev-local-player',
            moduleId: 'yu_6_1_6',
            phaseId: 'phase_6',
            status: 'locked',
            bestScore100: 0,
            stars: 0,
            currentStreak: 0,
            bestStreak: 0,
            attemptsCount: 1,
            updatedAt: '2026-12-09T07:15:00Z',
          },
          resetModuleIds: [
            'yu_6_1_1',
            'yu_6_1_2',
            'yu_6_1_3',
            'yu_6_1_4',
            'yu_6_1_5',
            'yu_6_1_6',
          ],
          unlockedModuleIds: [],
          unlockedPhaseIds: [],
          mistakeVaultUpdated: [],
          remedialModuleIds: ['yu_6_1_1'],
          newlyUnlockedBadges: [],
          recordedAt: '2026-12-09T07:15:00Z',
        }),
      });
    });

    // Part A: Cooldown lockout banner active on YU-6.1.6
    await page.goto('/learn/yu_6_1_6?tab=practice');
    await expect(page.locator(`#${ANCHORS.examCooldownBanner}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.examCooldownBanner}`)).toContainText(/21-Day Lockout/i);
    await expect(page.getByRole('button', { name: /Submit Exam/i })).toHaveCount(0);

    // Click remedial lesson link inside cooldown banner
    await page
      .locator(`#${ANCHORS.examCooldownBanner}`)
      .getByRole('button', { name: /Study YU-6\.1\./i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/learn\/yu_6_1_\d\?tab=lesson$/);

    // Part B: Unlocked YU-6.1.6 (24-item synthesis, 01:30:00 clock) -> <=12/24 triggers block reset notice
    simulateCooldown = false;
    await page.goto('/learn/yu_6_1_6?tab=practice');
    await expect(page.locator(`#${ANCHORS.learnArenaExamNav} button`)).toHaveCount(24);
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(/01:30:00|01:29:5/);

    await page.getByRole('button', { name: /Submit Exam \(0\/24\)/i }).click();
    await expect(page.getByTestId('exam-reset-notice')).toBeVisible();
    await expect(page.getByTestId('exam-reset-notice')).toContainText(/Block Reset Triggered/i);
    await page.getByRole('button', { name: /Restart from YU-6\.1\.1/i }).click();
    await expect(page).toHaveURL(/\/learn\/yu_6_1_1\?tab=lesson$/);
  });

  test('verifies Orange/Blue/Green Color-Tier Roadmap UX, YU-6.3.18 180m Grand Exam & ACH-PH-08 toast', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    await page.route('**/api/curriculum/phases*', async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as {
        phases: Array<{
          phase: { phaseId: string };
          unlocked: boolean;
          modules: Array<{ module: { moduleId: string }; progress: Record<string, unknown> }>;
        }>;
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...json,
          activeReleases: ['v0.2.0', 'v0.3.0', 'v0.4.0'],
          phases: json.phases.map((p) =>
            p.phase.phaseId === 'phase_6'
              ? {
                  ...p,
                  unlocked: true,
                  modules: p.modules.map((m) =>
                    m.module.moduleId === 'yu_6_3_18'
                      ? { ...m, progress: { ...m.progress, status: 'unlocked' } }
                      : m,
                  ),
                }
              : p,
          ),
        }),
      });
    });

    await page.route('**/api/curriculum/modules/yu_6_3_18', async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as { progress: Record<string, unknown> };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...json,
          progress: { ...json.progress, status: 'unlocked' },
        }),
      });
    });

    await page.route('**/api/curriculum/exams/yu_6_3_18/session', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          moduleId: 'yu_6_3_18',
          phaseId: 'phase_6',
          exists: false,
          totalLimitSec: 10800,
          cooldownActive: false,
          cooldownUntil: null,
          cooldownRemainingSec: 0,
          resetBlockModuleIds: [
            'yu_6_3_13',
            'yu_6_3_14',
            'yu_6_3_15',
            'yu_6_3_16',
            'yu_6_3_17',
            'yu_6_3_18',
          ],
          session: null,
        }),
      });
    });

    await page.route('**/api/curriculum/sessions', async (route) => {
      const reqBody = route.request().postDataJSON() as { sessionId: string };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: reqBody.sessionId,
          moduleId: 'yu_6_3_18',
          phaseId: 'phase_6',
          idempotentReplay: false,
          score100: 83,
          stars: 2,
          accuracyPct: 83.33,
          examPointsEarned: 20,
          examPointsMax: 24,
          passedGate: true,
          gateReason: 'Grand Graduation passed (20/24 pts and 10 annotated Rapid games).',
          progress: {
            uid: 'dev-local-player',
            moduleId: 'yu_6_3_18',
            phaseId: 'phase_6',
            status: 'mastered',
            bestScore100: 83,
            stars: 2,
            currentStreak: 1,
            bestStreak: 1,
            attemptsCount: 1,
            updatedAt: '2026-12-09T07:20:00Z',
          },
          unlockedModuleIds: [],
          unlockedPhaseIds: [],
          mistakeVaultUpdated: [],
          remedialModuleIds: [],
          newlyUnlockedBadges: [
            {
              badgeId: 'ACH-PH-08',
              family: 'PHASE_GATE',
              tierRank: 'MASTER',
              title: { en: 'Mastery School Graduate', uk: 'Випускник школи майстерності' },
              description: {
                en: 'Master all 54 Yusupov modules, pass YU-6.3.18 (>=18/24), and complete 10 annotated Rapid games.',
                uk: 'Опануйте всі 54 модулі Юсупова, складіть YU-6.3.18 (>=18/24) та 10 анотованих рапідів.',
              },
              iconKey: 'crown_master',
              unlockedAt: '2026-12-09T07:20:00Z',
            },
          ],
          recordedAt: '2026-12-09T07:20:00Z',
        }),
      });
    });

    // 1. Inspect Phase 6 Color-Tier Roadmap (Orange, Blue, Green + 9 Books + Graduation indicator)
    await page.goto('/roadmap?phase=phase_6');
    await expect(page.getByTestId('phase6-graduation-indicator')).toBeVisible();
    await expect(page.getByTestId('phase6-color-tier-strip')).toBeVisible();
    await expect(page.locator('[data-color-tier-group="Orange"]')).toBeVisible();
    await expect(page.locator('[data-color-tier-group="Blue"]')).toBeVisible();
    await expect(page.locator('[data-color-tier-group="Green"]')).toBeVisible();
    await expect(page.locator('[data-book-group]')).toHaveCount(9);

    // Filter to Green Tier -> 3 Green Books (Books 7-9)
    await page.locator('[data-color-tier-filter="Green"]').click();
    await expect(page.locator('[data-color-tier-group="Orange"]')).toHaveCount(0);
    await expect(page.locator('[data-book-group]')).toHaveCount(3);

    // Open YU-6.3.18 Grand Graduation lesson & verify dual-gate card
    await page.getByRole('button', { name: /YU-6\.3\.18.*Open Lesson/i }).click();
    await expect(page).toHaveURL(/\/learn\/yu_6_3_18\?tab=lesson$/);
    await expect(page.getByTestId('yu6318-grand-grad-card')).toBeVisible();

    // Switch to Practice -> 180-minute (03:00:00) clock, 24 navigator slots, submit -> ACH-PH-08 toast!
    await page.getByRole('tab', { name: /Practice/i }).click();
    await expect(page).toHaveURL(/\/learn\/yu_6_3_18\?tab=practice$/);
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(/03:00:00|02:59:5/);
    await expect(page.locator(`#${ANCHORS.learnArenaExamNav} button`)).toHaveCount(24);

    await page.getByRole('button', { name: /Submit Exam \(0\/24\)/i }).click();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/Mastery School Graduate/i);
    await expect(page.locator('[data-badge-unlocked="ACH-PH-08"]')).toBeVisible();
  });

  test('passes 9-viewport bounding-box & zero-overflow audit across Phase 6 Roadmap, Lesson & LessonExamArena', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    for (const targetUrl of [
      '/roadmap?phase=phase_6',
      '/learn/yu_6_1_1?tab=lesson',
      '/learn/yu_6_1_1?tab=practice',
      '/learn/yu_6_3_18?tab=practice',
    ]) {
      await page.goto(targetUrl);
      for (const vp of NINE_VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await expect(
          page.locator('#portrait-guard'),
          `${targetUrl} @ ${vp.name} should hide PortraitGuard`,
        ).toHaveCount(0);
        await assertZeroOverflowAndBounds(page);
      }
    }
  });
});
