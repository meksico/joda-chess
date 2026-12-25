import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { resetDevProfilePrefs } from './resetDevPrefs';

interface ViewportAuditSpec {
  name: string;
  width: number;
  height: number;
  expectPortraitGuard: boolean;
}

const NINE_VIEWPORTS: readonly ViewportAuditSpec[] = [
  { name: 'SE Portrait', width: 320, height: 568, expectPortraitGuard: true },
  { name: 'Phone Portrait 375', width: 375, height: 667, expectPortraitGuard: true },
  { name: 'Phone Portrait 390', width: 390, height: 844, expectPortraitGuard: true },
  { name: 'Tablet Portrait', width: 768, height: 1024, expectPortraitGuard: true },
  { name: 'SE Landscape', width: 568, height: 320, expectPortraitGuard: false },
  { name: 'Phone Landscape 667', width: 667, height: 375, expectPortraitGuard: false },
  { name: 'Phone Landscape 844', width: 844, height: 390, expectPortraitGuard: false },
  { name: 'Tablet Landscape', width: 1024, height: 768, expectPortraitGuard: false },
  { name: 'Desktop', width: 1280, height: 800, expectPortraitGuard: false },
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

test.describe('Phase 3 Endgames: Lesson -> Practice -> Draw-Hold -> Streak Gate -> Mistake Vault (#59)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('walks Roadmap -> EG-3.1.1 Lesson micro-check -> Hybrid Practice and EG-3.3.4 Philidor Draw-Hold with UK parity', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // 1. Roadmap Phase 3 -> open EG-3.1.1 Lesson
    await page.goto('/roadmap?phase=phase_3');
    await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerModuleCard}`)).toContainText(/EG-3\.1\.1/);
    await page
      .locator(`#${ANCHORS.roadmapDrawerModuleCard}`)
      .getByRole('button', { name: /Lesson/i })
      .click();

    // 2. Interactive Lesson Card & Micro-check (a5 -> a6)
    await expect(page).toHaveURL(/\/learn\/eg_3_1_1\?tab=lesson/);
    await expect(page.locator(`#${ANCHORS.learnArenaLesson}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toBeVisible();
    await page.getByRole('button', { name: 'a5', exact: true }).click();
    await page.getByRole('button', { name: 'a6', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();

    // 3. Switch to Practice tab -> Hybrid Endgame Arena (#learn-arena__endgame)
    await page.getByRole('tab', { name: /Practice/i }).click();
    await expect(page).toHaveURL(/\/learn\/eg_3_1_1\?tab=practice/);
    await expect(page.locator(`#${ANCHORS.learnArenaEndgame}`)).toBeVisible();
    await expect(page.getByText(/Drill 1\/14/i)).toBeVisible();

    // Solve Item 1 (Square Rule diagnostic puzzle a5 -> a6) and advance to Drill 2/14
    await page.getByRole('button', { name: 'a5', exact: true }).click();
    await page.getByRole('button', { name: 'a6', exact: true }).click();
    await page.getByRole('button', { name: /Next Drill/i }).click();
    await expect(page.getByText(/Drill 2\/14/i)).toBeVisible();

    // 4. Draw-Hold arena (EG-3.3.4 Philidor 3rd-Rank Defense vs Lv 7) + UK bilingual parity
    await page.goto('/learn/eg_3_3_4?tab=practice');
    await expect(page.locator(`#${ANCHORS.learnArenaEndgame}`)).toBeVisible();
    await expect(page.locator('[data-hold-draw-band]')).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaSandboxStatus}`)).toContainText(/Hold Draw 0\/20/);
    await expect(page.locator(`#${ANCHORS.learnArenaSandboxStatus}`)).toContainText(/Lv7/);

    await page.getByRole('button', { name: /switch language/i }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaSandboxStatus}`)).toContainText(/Нічия 0\/20/);
    await page.getByRole('button', { name: /змінити мову/i }).click();
  });

  test('enforces EG-3.3.6 6-round zero-hint Streak HUD, instant reset-on-failure, restart & ACH-PH-05 unlock toast', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // First verify the real seeded EG-3.3.6 catalog bundle & bilingual UK copy
    await page.goto('/learn/eg_3_3_6?tab=practice');
    await expect(page.locator(`#${ANCHORS.learnArenaEndgame}`)).toBeVisible();
    await expect(page.getByText(/Drill 1\/6/i)).toBeVisible();
    await expect(page.locator('[data-streak-current="0"][data-streak-target="6"]')).toBeVisible();
    await expect(page.getByText(/Streak 0\/6 · 0 hints/i)).toBeVisible();
    await expect(page.getByText(/Lucena 0\/3 · Philidor 0\/3/i)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(/Clock 12:00|Clock 11:5/);
    await expect(page.getByRole('button', { name: /Hint/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Rewind/i })).toHaveCount(0);

    // Switch to UK and confirm Streak HUD parity
    await page.getByRole('button', { name: /switch language/i }).click();
    await expect(page.getByText(/Серія 0\/6 · 0 підказок/i)).toBeVisible();
    await expect(page.getByText(/Луцена 0\/3 · Філідор 0\/3/i)).toBeVisible();
    await page.getByRole('button', { name: /змінити мову/i }).click();

    // Now test the full interactive Streak Reset -> Restart -> 6/6 Pass -> ACH-PH-05 toast flow
    await page.route('**/api/curriculum/modules/eg_3_3_6', async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as {
        exercises: Array<Record<string, unknown>>;
        progress: Record<string, unknown>;
      };
      const fastExercises = json.exercises.map((ex, idx) => {
        const isLucena = idx % 2 === 0;
        const cfg = (ex.sandboxConfig as Record<string, unknown>) ?? {};
        return {
          ...ex,
          fen: isLucena ? '8/4P3/4K3/8/8/8/8/7k w - - 0 1' : '8/8/4k3/4P3/8/8/8/4K3 b - - 0 1',
          playerColor: isLucena ? 'w' : 'b',
          sandboxConfig: {
            ...cfg,
            winCondition: isLucena ? 'promotion' : 'hold_draw',
            maxMovesLimit: idx === 1 ? 1 : null,
            randomizeOrientation: false,
          },
        };
      });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...json,
          progress: { ...json.progress, status: 'unlocked' },
          exercises: fastExercises,
        }),
      });
    });

    await page.route('**/api/curriculum/sessions', async (route) => {
      const reqBody = route.request().postDataJSON() as {
        sessionId: string;
        moduleId: string;
        attempts: Array<{ solved: boolean }>;
      };
      const allSixSolved =
        reqBody.attempts.length === 6 && reqBody.attempts.every((item) => item.solved);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: reqBody.sessionId,
          moduleId: reqBody.moduleId,
          phaseId: 'phase_3',
          idempotentReplay: false,
          score100: allSixSolved ? 100 : 50,
          stars: allSixSolved ? 3 : 0,
          accuracyPct: allSixSolved ? 100 : 50,
          passedGate: allSixSolved,
          gateReason: allSixSolved
            ? 'Cleared 6/6 consecutive rounds.'
            : 'Streak reset after failed round (best 1/6).',
          progress: {
            uid: 'dev-local-player',
            moduleId: 'eg_3_3_6',
            phaseId: 'phase_3',
            status: allSixSolved ? 'mastered' : 'in_progress',
            bestScore100: allSixSolved ? 100 : 50,
            stars: allSixSolved ? 3 : 0,
            currentStreak: allSixSolved ? 6 : 0,
            bestStreak: allSixSolved ? 6 : 1,
            attemptsCount: 1,
            updatedAt: '2026-12-07T09:55:00Z',
          },
          unlockedModuleIds: allSixSolved ? ['eg_3_4_1'] : [],
          unlockedPhaseIds: [],
          mistakeVaultUpdated: [],
          remedialModuleIds: [],
          newlyUnlockedBadges: allSixSolved
            ? [
                {
                  badgeId: 'ACH-PH-05',
                  family: 'PHASE_GATE',
                  tierRank: 'GOLD',
                  title: { en: 'Lucena & Philidor Master', uk: 'Майстер Луцени й Філідора' },
                  description: { en: '6-round streak', uk: '6 раундів поспіль' },
                  iconKey: 'rook_gold',
                  unlockedAt: '2026-12-07T09:55:00Z',
                },
              ]
            : [],
          recordedAt: '2026-12-07T09:55:00Z',
        }),
      });
    });

    await page.goto('/learn/eg_3_3_6?tab=practice');
    await expect(page.getByText(/Streak 0\/6 · 0 hints/i)).toBeVisible();

    // Round 1 (Lucena e7->e8) -> Streak 1/6
    await page.getByRole('button', { name: 'e7', exact: true }).click();
    await page.getByRole('button', { name: 'e8', exact: true }).click();
    await expect(page.getByText(/Streak 1\/6 · 0 hints/i)).toBeVisible();
    await expect(page.getByText(/Lucena 1\/3 · Philidor 0\/3/i)).toBeVisible();
    await page.getByRole('button', { name: /Next Drill/i }).click();

    // Round 2 (fail via e6->d7 exceeding maxMovesLimit: 1) -> instant Streak Reset to 0/6!
    await page.getByRole('button', { name: 'e6', exact: true }).click();
    await page.getByRole('button', { name: 'd7', exact: true }).click();
    await expect(page.locator('[data-streak-current="0"][data-streak-broken="true"]')).toBeVisible();
    await expect(page.getByText(/Streak broken at 1\/6 — reset to 0\/6/i)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/Streak reset to 0\/6/i);

    // Restart from Round 1 and clear all 6 consecutive alternating rounds -> ACH-PH-05 toast!
    await page.getByRole('button', { name: /Restart Trial \(0\/6\)/i }).click();
    await expect(page.getByText(/Drill 1\/6/i)).toBeVisible();

    for (let round = 0; round < 6; round += 1) {
      if (round % 2 === 0) {
        await page.getByRole('button', { name: 'e7', exact: true }).click();
        await page.getByRole('button', { name: 'e8', exact: true }).click();
      } else {
        await page.getByRole('button', { name: 'e6', exact: true }).click();
        await page.getByRole('button', { name: 'e5', exact: true }).click();
      }
      const nextBtn = round === 5 ? /Finish & Score/i : /Next Drill/i;
      await page.getByRole('button', { name: nextBtn }).click();
    }

    await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/Lucena & Philidor Master/i);
  });

  test('verifies EG-3.4.6 15:00 mixed Boss Gauntlet (8 diagnostic + 4 sparring) and Mistake Vault deep-link history', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/learn/eg_3_4_6?tab=practice');

    await expect(page.locator(`#${ANCHORS.learnArenaEndgame}`)).toBeVisible();
    await expect(page.getByText(/Drill 1\/12/i)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(/Clock 15:00|Clock 14:5/);
    await expect(page.locator('[data-boss-mix="true"]')).toContainText(/Boss Mix: 0\/8 Diag · 0\/4 Spar/);
    await expect(page.getByText(/Unlabeled Mix Diagnostic/i)).toBeVisible();
    await expect(page.locator('[data-theme-tag]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Hint/i })).toHaveCount(0);

    // Solve Boss Item 1/12 (a5 -> a6) -> Boss Mix updates to 1/8 Diag
    await page.getByRole('button', { name: 'a5', exact: true }).click();
    await page.getByRole('button', { name: 'a6', exact: true }).click();
    await expect(page.locator('[data-boss-mix="true"]')).toContainText(/Boss Mix: 1\/8 Diag · 0\/4 Spar/);

    // Navigate to Mistake Vault and assert Back/Forward history parity
    await page.getByRole('button', { name: /Mistake Vault/i }).click();
    await expect(page).toHaveURL(/\/mistake-vault\?moduleId=eg_3_4_6/);
    await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/learn\/eg_3_4_6\?tab=practice/);
    await expect(page.locator(`#${ANCHORS.learnArenaEndgame}`)).toBeVisible();

    await page.goForward();
    await expect(page).toHaveURL(/\/mistake-vault\?moduleId=eg_3_4_6/);
    await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport layout audit for Phase 3 Endgames (Roadmap, Lesson, EG-3.3.6, EG-3.4.6 & Vault) at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });

      await page.setViewportSize({ width: vp.width, height: vp.height });

      const routes: ReadonlyArray<{ path: string; anchor: string }> = [
        { path: '/roadmap?phase=phase_3', anchor: ANCHORS.roadmapDrawer },
        { path: '/learn/eg_3_1_1?tab=lesson', anchor: ANCHORS.learnArenaLesson },
        { path: '/learn/eg_3_3_6?tab=practice', anchor: ANCHORS.learnArenaEndgame },
        { path: '/learn/eg_3_4_6?tab=practice', anchor: ANCHORS.learnArenaEndgame },
        { path: '/mistake-vault?moduleId=eg_3_3_6', anchor: ANCHORS.mistakeVault },
      ];

      for (const item of routes) {
        await page.goto(item.path);
        if (vp.expectPortraitGuard) {
          await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toBeVisible();
        } else {
          await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toHaveCount(0);
          await expect(page.locator(`#${item.anchor}`)).toBeVisible();
        }
        await assertZeroOverflowAndBounds(page);

        if (vp.width === 568 && vp.height === 320) {
          const verticalOverflow = await page.evaluate(
            () => document.documentElement.scrollHeight > document.documentElement.clientHeight,
          );
          expect(verticalOverflow, `Vertical overflow on ${item.path} at 568x320`).toBe(false);
        }
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }
});
