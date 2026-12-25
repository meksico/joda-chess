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

test.describe('Phase 4 Imbalances: ImbalanceTaggerArena, Zero-Hint Gates & IM-4.4.6 Boss (#64)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('walks Roadmap -> IM-4.1.1 Lesson -> Practice ImbalanceTaggerArena (hint, board move, tactical safety penalty & UK parity)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // 1. Roadmap Phase 4 -> open IM-4.1.1 Lesson
    await page.goto('/roadmap?phase=phase_4');
    await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerModuleCard}`)).toContainText(/IM-4\.1\.1/);
    await page
      .locator(`#${ANCHORS.roadmapDrawerModuleCard}`)
      .getByRole('button', { name: /Lesson/i })
      .click();

    await expect(page).toHaveURL(/\/learn\/im_4_1_1\?tab=lesson/);
    await expect(page.locator(`#${ANCHORS.learnArenaLesson}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toBeVisible();

    // 2. Switch to Practice tab -> ImbalanceTaggerArena (#learn-arena__imbalance)
    await page.getByRole('tab', { name: /Practice/i }).click();
    await expect(page).toHaveURL(/\/learn\/im_4_1_1\?tab=practice/);
    await expect(page.locator(`#${ANCHORS.learnArenaImbalance}`)).toBeVisible();
    await expect(page.getByText(/Position 1\/12/i)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(/Item 01:00|Item 00:5/);

    // 3. Reveal guided hint (-10 pts) & tag top 2 imbalances + favored side + board move g8 -> e7
    await page.getByRole('button', { name: /Hint \(-10 pts\)/i }).click();
    await expect(page.getByText(/Key squares:/i)).toBeVisible();

    const spaceChip = page.locator('[data-imbalance="space"]');
    const minorChip = page.locator('[data-imbalance="superior_minor_piece"]');
    await spaceChip.click();
    await minorChip.click();
    await expect(spaceChip).toHaveAttribute('aria-pressed', 'true');
    await expect(minorChip).toHaveAttribute('aria-pressed', 'true');

    await page.locator('[data-favored-side="w"]').click();
    await page.getByRole('button', { name: 'g8', exact: true }).click();
    await page.getByRole('button', { name: 'e7', exact: true }).click();
    await expect(page.getByText(/Board move: Ne7/i)).toBeVisible();

    await page.getByRole('button', { name: /Commit Plan/i }).click();
    await expect(
      page.getByText(/Score 90\/100 · Tags 40\/40 · Side 20\/20 · Plan 40\/40/i),
    ).toBeVisible();

    // 4. Advance to Position 2/12 and verify tactical safety penalty (-20 pts) on refuted plan
    await page.getByRole('button', { name: /Next Position/i }).click();
    await expect(page.getByText(/Position 2\/12/i)).toBeVisible();

    await page.locator('[data-imbalance="control_of_key_files_squares"]').click();
    await page.locator('[data-imbalance="pawn_structure"]').click();
    await page.locator('[data-favored-side="w"]').click();
    await page.locator('[data-plan-option="b"]').click();
    await page.getByRole('button', { name: /Commit Plan/i }).click();

    await expect(page.locator('[data-tactical-blunder="true"]')).toBeVisible();
    await expect(page.getByText(/Tactical safety penalty \(-20 pts\)/i)).toBeVisible();

    // 5. Switch to UK and verify bilingual chips & labels
    await page.getByRole('button', { name: /switch language/i }).click();
    await expect(page.locator('[data-imbalance="superior_minor_piece"]')).toHaveText('Легкі фігури');
    await expect(page.locator('[data-imbalance="pawn_structure"]')).toHaveText('Пішакова структура');
    await expect(page.getByText(/Штраф тактичної безпеки \(-20 б\.\)/i)).toBeVisible();
    await page.getByRole('button', { name: /змінити мову/i }).click();
  });

  test('enforces zero hints on IM-4.1.6/4.2.6/4.3.6/4.4.6, clears IM-4.4.6 Boss & verifies history parity', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // Verify zero-hint lockout across all four Phase 4 diagnostic/boss gates
    for (const gateMod of ['im_4_1_6', 'im_4_2_6', 'im_4_3_6', 'im_4_4_6']) {
      await page.goto(`/learn/${gateMod}?tab=practice`);
      await expect(page.locator(`#${ANCHORS.learnArenaImbalance}`)).toBeVisible();
      await expect(page.locator('[data-zero-hint-gate="true"]')).toBeVisible();
      await expect(page.getByRole('button', { name: /Hint/i })).toHaveCount(0);
    }

    // Verify seeded IM-4.4.6 15-item Boss HUD & 15:00 clock
    await expect(page.getByText(/Boss 1\/15 · 0 hints/i)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(/Clock 15:00|Clock 14:5/);
    await expect(page.getByText(/IM-4\.4\.6 Synthesis Boss/i)).toBeVisible();

    // Run a fast 3-item Boss completion & verify session payload + Boss Mastered celebration
    await page.route('**/api/curriculum/modules/im_4_4_6', async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as {
        exercises: Array<Record<string, unknown>>;
        progress: Record<string, unknown>;
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...json,
          progress: { ...json.progress, status: 'unlocked' },
          exercises: json.exercises.slice(0, 3),
        }),
      });
    });

    await page.route('**/api/curriculum/sessions', async (route) => {
      const reqBody = route.request().postDataJSON() as {
        sessionId: string;
        moduleId: string;
        attempts: Array<{ solved: boolean; pointsEarned?: number; maxPoints?: number }>;
      };
      const allSolved =
        reqBody.attempts.length === 3 &&
        reqBody.attempts.every((a) => a.solved && a.pointsEarned === 100 && a.maxPoints === 100);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: reqBody.sessionId,
          moduleId: reqBody.moduleId,
          phaseId: 'phase_4',
          idempotentReplay: false,
          score100: allSolved ? 100 : 50,
          stars: allSolved ? 3 : 0,
          accuracyPct: allSolved ? 100 : 50,
          passedGate: allSolved,
          gateReason: allSolved ? 'Exit gate mastered.' : 'Diagnostic accuracy below 80%.',
          progress: {
            uid: 'dev-local-player',
            moduleId: 'im_4_4_6',
            phaseId: 'phase_4',
            status: allSolved ? 'mastered' : 'in_progress',
            bestScore100: allSolved ? 100 : 50,
            stars: allSolved ? 3 : 0,
            currentStreak: allSolved ? 1 : 0,
            bestStreak: allSolved ? 1 : 0,
            attemptsCount: 1,
            updatedAt: '2026-12-07T12:15:00Z',
          },
          unlockedModuleIds: [],
          unlockedPhaseIds: [],
          mistakeVaultUpdated: [],
          remedialModuleIds: [],
          newlyUnlockedBadges: [],
          recordedAt: '2026-12-07T12:15:00Z',
        }),
      });
    });

    const bossResponsePromise = page.waitForResponse('**/api/curriculum/modules/im_4_4_6');
    await page.goto('/learn/im_4_4_6?tab=practice');
    const bossData = (await (await bossResponsePromise).json()) as {
      exercises: Array<{
        imbalanceConfig: {
          primaryImbalances: string[];
          favoredSide: string;
          planOptions: Array<{ optionId: string; isCorrect: boolean }>;
        };
      }>;
    };

    for (let i = 0; i < bossData.exercises.length; i += 1) {
      const cfg = bossData.exercises[i].imbalanceConfig;
      for (const imb of cfg.primaryImbalances) {
        await page.locator(`[data-imbalance="${imb}"]`).click();
      }
      await page.locator(`[data-favored-side="${cfg.favoredSide}"]`).click();
      const correctOpt = cfg.planOptions.find((o) => o.isCorrect);
      expect(correctOpt).toBeDefined();
      await page.locator(`[data-plan-option="${correctOpt!.optionId}"]`).click();
      await page.getByRole('button', { name: /Commit Plan/i }).click();
      const advanceBtn =
        i === bossData.exercises.length - 1 ? /Finish & Score/i : /Next Position/i;
      await page.getByRole('button', { name: advanceBtn }).click();
    }

    await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toBeVisible();
    await expect(page.getByText(/IM-4\.4\.6 Phase 4 Synthesis Boss Mastered!/i)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/IM-4\.4\.6 Phase 4 Boss mastered/i);

    // Verify Mistake Vault deep-link & Back/Forward history parity
    await page.getByRole('button', { name: /Mistake Vault/i }).click();
    await expect(page).toHaveURL(/\/mistake-vault\?moduleId=im_4_4_6/);
    await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/learn\/im_4_4_6\?tab=practice/);
    await expect(page.locator(`#${ANCHORS.learnArenaImbalance}`)).toBeVisible();

    await page.goForward();
    await expect(page).toHaveURL(/\/mistake-vault\?moduleId=im_4_4_6/);
    await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();
  });

  test('runs IM-4.4.5 Move-12 Rapid Check-In protocol (auto-pause, Escape/submit, clock resume & Self-Review pre-population, #65)', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 844, height: 390 });

    // 1. Launch from IM-4.4.5 lesson card -> deep-links to /play?mode=rapid_training&tc=15%2B10&level=4&checkin=move12
    await page.goto('/learn/im_4_4_5?tab=lesson');
    await expect(page.getByTestId('im445-rapid-launcher')).toBeVisible();
    await page.getByRole('button', { name: /Start Move-12 Rapid/i }).click();

    await expect(page).toHaveURL(/\/play\?mode=rapid_training&tc=15%2B10&level=4&checkin=move12/);
    await expect(page.locator(`#${ANCHORS.playArenaClock}`)).toBeVisible();

    // Reload parity preserves ?checkin=move12
    await page.reload();
    await expect(page).toHaveURL(/checkin=move12/);

    // Configure Move-12 trigger move to M10 and switch to Lv1 for fast live Stockfish replies
    const triggerSelect = page.locator(`#${ANCHORS.playArenaMove12Trigger}`);
    await expect(triggerSelect).toBeVisible();
    await triggerSelect.selectOption('10');

    const levelBtn = page.getByRole('button', { name: /cycle rapid opponent level/i });
    for (let step = 0; step < 5; step += 1) {
      await levelBtn.click();
    }
    await expect(levelBtn).toHaveText('Lv1');
    await expect(page).toHaveURL(/level=1.*checkin=move12/);

    // Play 10 legal moves cleanly against live Stockfish WASM
    const clock = page.locator(`#${ANCHORS.playArenaClock}`);
    const board = page.locator(`#${ANCHORS.playArenaBoard}`);

    for (let moveNum = 1; moveNum <= 10; moveNum += 1) {
      await expect(clock).toHaveAttribute('data-active-turn', 'w', { timeout: 15_000 });

      // Find any White piece with at least one legal target square
      const whitePieces = board.locator(
        'button[data-piece="P"], button[data-piece="N"], button[data-piece="B"], button[data-piece="R"], button[data-piece="Q"], button[data-piece="K"]',
      );
      const count = await whitePieces.count();
      let moved = false;
      for (let idx = 0; idx < count; idx += 1) {
        await whitePieces.nth(idx).click();
        const targets = board.locator('button[data-legal-target="true"]');
        if ((await targets.count()) > 0) {
          await targets.first().click();
          moved = true;
          break;
        }
      }
      expect(moved, `Expected a legal White move on move ${moveNum}`).toBe(true);

      // Handle any unexpected blunder alert if triggered
      const keepBtn = page.getByRole('button', { name: /Keep My Move/i });
      if (await keepBtn.isVisible({ timeout: 300 }).catch(() => false)) {
        await keepBtn.click();
      }

      // Wait for Black reply to finish and return turn to White with incremented move count
      await expect(clock).toHaveAttribute('data-active-turn', 'w', { timeout: 15_000 });
      await expect(page.locator(`#${ANCHORS.coachCornerEtudeBar}`)).toContainText(
        new RegExp(`M${moveNum}/30`),
        { timeout: 15_000 },
      );
    }

    // 2. Verify Move-12 Check-In modal auto-opens and Rapid clock auto-pauses
    const modal = page.locator(`#${ANCHORS.move12CheckinModal}`);
    await expect(modal).toBeVisible();
    await expect(clock).toHaveAttribute('data-running', 'false');
    await expect(page.getByTestId('move12-countdown')).toContainText(/60s|59s|58s/);
    await assertZeroOverflowAndBounds(page);

    // 3. Verify Escape dismisses cleanly and resumes Rapid clock (RULE-OVERLAY-DISMISS)
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(clock).toHaveAttribute('data-running', 'true');

    // 4. Re-open check-in, tag top 2 imbalances + strategic plan, and submit -> resumes clock
    await page.getByTestId('rapid-move12-reopen').click();
    await expect(modal).toBeVisible();
    await expect(clock).toHaveAttribute('data-running', 'false');

    await modal.locator('[data-move12-imbalance="minor_pieces"]').click();
    await modal.locator('[data-move12-imbalance="pawn_structure"]').click();
    await page
      .locator(`#${ANCHORS.move12CheckinPlan}`)
      .fill('Seize the d5 outpost and undermine Black pawn structure.');
    await modal.getByRole('button', { name: /Log Check-In & Resume/i }).click();

    await expect(modal).toHaveCount(0);
    await expect(clock).toHaveAttribute('data-running', 'true');
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/Move-12 check-in logged/i);

    // 5. Resign & open Scorecard -> pre-populates SelfReviewPanel & persists move12Imbalances
    await page.getByRole('button', { name: /resign current rapid game/i }).click();
    await page.getByRole('button', { name: /5D Scorecard/i }).click();

    await expect(page).toHaveURL(/\/scorecard\/game-[a-f0-9]+\?tab=review/);
    await expect(page.locator(`#${ANCHORS.scorecardViewSelfReview}`)).toBeVisible();
    await expect(page.getByTestId('self-review-move12-linked-banner')).toContainText(
      /Seize the d5 outpost/,
    );
    await expect(
      page
        .locator(`#${ANCHORS.scorecardViewSelfReview}`)
        .getByRole('button', { name: 'Minor pieces', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page
        .locator(`#${ANCHORS.scorecardViewSelfReview}`)
        .getByRole('button', { name: 'Pawn structure', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(`#${ANCHORS.scorecardViewSelfReviewNotes}`)).toHaveValue(
      /Seize the d5 outpost/,
    );

    const saveReviewReqPromise = page.waitForRequest(
      (req) => req.url().includes('/api/games') && req.method() === 'POST',
    );
    await page
      .locator(`#${ANCHORS.scorecardViewSelfReviewVariations}`)
      .fill('11. Nd5 Nxd5\n11. c4 e6\n11. Rac1 Rc8');
    await page.getByRole('button', { name: /Save Self-Review & Unlock Engine/i }).click();

    const saveReviewReq = await saveReviewReqPromise;
    expect(saveReviewReq.postDataJSON()).toMatchObject({
      selfReview: {
        completedBeforeEngine: true,
        variationCount: 3,
        move12Imbalances: ['minor_pieces', 'pawn_structure'],
      },
    });
    await expect(page.getByTestId('self-review-saved-card')).toBeVisible();
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport layout audit for Phase 4 Imbalances (Roadmap, Lesson, IM-4.1.1, IM-4.2.6, IM-4.4.6 & Move-12 Rapid) at ${vp.name} (${vp.width}x${vp.height})`, async ({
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
        { path: '/roadmap?phase=phase_4', anchor: ANCHORS.roadmapDrawer },
        { path: '/learn/im_4_1_1?tab=lesson', anchor: ANCHORS.learnArenaLesson },
        { path: '/learn/im_4_1_1?tab=practice', anchor: ANCHORS.learnArenaImbalance },
        { path: '/learn/im_4_2_6?tab=practice', anchor: ANCHORS.learnArenaImbalance },
        { path: '/learn/im_4_4_6?tab=practice', anchor: ANCHORS.learnArenaImbalance },
        {
          path: '/play?mode=rapid_training&tc=15+10&level=4&checkin=move12',
          anchor: ANCHORS.playArenaClock,
        },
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
