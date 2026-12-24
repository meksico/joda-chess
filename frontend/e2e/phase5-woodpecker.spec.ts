import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';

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

test.describe('Phase 5 Woodpecker: Unified Roadmap, WoodpeckerArena & STRK-06 (#72, #115)', () => {
  test('redirects /woodpecker?cycle=6 to unified Roadmap, verifies Cycles 1–7, Back/Forward, and STRK-06 sprint runner', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // 1. Cold-load legacy /woodpecker?cycle=6 -> silently canonicalizes to unified Phase 5 Roadmap
    await page.goto('/woodpecker?cycle=6');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5&cycle=6$/);
    await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerStrip}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerCycles}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerBottleneck}`)).toBeVisible();
    await expect(page.getByTestId('woodpecker-strk06-badge')).toBeVisible();

    // 2. Switch to Cycle 1 -> URL updates & Back/Forward restores Cycle 6
    await page.locator('[data-woodpecker-cycle="1"]').click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5&cycle=1$/);
    await expect(page.getByRole('button', { name: /WP-5\.1\.3/i }).first()).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5&cycle=6$/);
    await expect(page.getByTestId('woodpecker-strk06-badge')).toBeVisible();

    // 3. Launch Cycle 6 Sprint (WP-5.3.2) -> opens WoodpeckerArena with STRK-06 exemption
    await page.getByRole('button', { name: /Start Cycle 6|Resume Cycle 6|Restart Cycle 6/i }).click();
    await expect(page).toHaveURL(/\/learn\/wp_5_3_2\?tab=practice$/);
    await expect(page.locator(`#${ANCHORS.learnArenaWoodpecker}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaWoodpecker}`)).toHaveAttribute(
      'data-session-type',
      'woodpecker_sprint',
    );
    await expect(page.getByTestId('woodpecker-arena-strk06')).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaWoodpeckerBatchBar}`)).toBeVisible();

    // 4. Skip first puzzle to stage pending batch & checkpoint manually to live backend
    await page.getByRole('button', { name: /Reveal & Skip/i }).click();
    const checkpointBtn = page.getByRole('button', { name: /Checkpoint Batch/i });
    await expect(checkpointBtn).toBeEnabled();
    await checkpointBtn.click();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/checkpoint saved/i);

    // 5. Return to Unified Roadmap & verify Bottleneck Queue telemetry updated
    await page.getByRole('button', { name: /Roadmap/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5&cycle=6$/);
    await expect(page.getByTestId('bottleneck-522-count')).not.toContainText(': 0');

    // 6. Launch WP-5.2.2 Bottleneck Re-Drill -> live telemetry banner visible
    await page.getByRole('button', { name: /Launch WP-5\.2\.2/i }).click();
    await expect(page).toHaveURL(/\/learn\/wp_5_2_2\?tab=practice$/);
    await expect(page.getByTestId('woodpecker-bottleneck-banner')).toContainText(
      /Live telemetry queue/i,
    );
  });

  test('wires Tier 5.4 Practical Transfer inside unified Phase 5 Roadmap (#73, #115)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // 1. Legacy /woodpecker redirects to unified Phase 5 Roadmap exposing all Tier 5.4 cards & gate badge
    await page.goto('/woodpecker');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5$/);
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerStrip}`)).toBeVisible();
    await expect(page.getByTestId('woodpecker-transfer-gate-badge')).toBeVisible();

    // 2. Launch WP-5.4.2 (10 x 3:00 timed middlegame clock-economy segments, 0 hints)
    await page.goto('/learn/wp_5_4_2?tab=practice');
    await expect(page).toHaveURL(/\/learn\/wp_5_4_2\?tab=practice$/);
    await expect(page.locator(`#${ANCHORS.learnArenaEndgame}`)).toBeVisible();
    await expect(page.getByTestId('wp542-clock-economy-banner')).toContainText(/3:00/);
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(
      /Item 03:00|Item 02:5/,
    );
    await expect(page.getByRole('button', { name: /^Hint/i })).toHaveCount(0);

    // 3. Navigate to WP-5.4.4 (6 x Lv 7 ~1650 conversion sparring drills, 5:00 segment clock, 0 hints)
    await page.goto('/learn/wp_5_4_4?tab=practice');
    await expect(page.locator(`#${ANCHORS.learnArenaEndgame}`)).toBeVisible();
    await expect(page.getByTestId('wp544-conversion-sprint-banner')).toContainText(/Lv 7/i);
    await expect(page.locator(`#${ANCHORS.learnArenaSandboxStatus}`)).toContainText(/Lv7/i);
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(
      /Item 05:00|Item 04:5/,
    );
    await expect(page.getByRole('button', { name: /^Hint/i })).toHaveCount(0);

    // 4. Navigate to WP-5.4.5 Lesson & verify 8-game Rapid Speed-vs-Calculation Self-Review Audit launcher
    await page.goto('/learn/wp_5_4_5?tab=lesson');
    await expect(page.getByTestId('wp545-rapid-audit-launcher')).toBeVisible();
    await expect(page.getByTestId('wp545-rapid-audit-launcher')).toContainText(/\/8/);
    await page.getByRole('button', { name: /Start 10\+5 Rapid Audit/i }).click();
    await expect(page).toHaveURL(/\/play\?mode=rapid_training&tc=10(%2B|\+)5&level=6/);
    await expect(page.locator(`#${ANCHORS.playArenaClock}`)).toBeVisible();

    // Back/Forward history parity returns to WP-5.4.5 lesson cleanly
    await page.goBack();
    await expect(page).toHaveURL(/\/learn\/wp_5_4_5\?tab=lesson$/);
    await expect(page.getByTestId('wp545-rapid-audit-launcher')).toBeVisible();

    // Switch to Practice tab on WP-5.4.5 -> WoodpeckerArena with Rapid Audit telemetry banner
    await page.getByRole('tab', { name: /Practice/i }).click();
    await expect(page).toHaveURL(/\/learn\/wp_5_4_5\?tab=practice$/);
    await expect(page.locator(`#${ANCHORS.learnArenaWoodpecker}`)).toBeVisible();
    await expect(page.getByTestId('wp545-rapid-audit-banner')).toBeVisible();
  });

  test('verifies ACH-PH-06 (WP-5.1.6), WP-5.4.6 Cycle 6/7 gate, ACH-PH-07 toast & Phase 6 unlock (#73)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    let mockSingleDayVerified = false;

    // Single route handler for /api/woodpecker/cycles toggled cleanly between locked & verified states
    await page.route('**/api/woodpecker/cycles', async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...json, singleDaySprintVerified: mockSingleDayVerified }),
      });
    });

    // 1. Verify WP-5.4.6 shows Cycle 6/7 >=85% gate locked notice before verification
    await page.goto('/learn/wp_5_4_6?tab=practice');
    await expect(page.locator(`#${ANCHORS.learnArenaWoodpecker}`)).toBeVisible();
    await expect(page.getByTestId('wp546-cycle-gate-banner')).toHaveAttribute(
      'data-cycle-gate-verified',
      'false',
    );
    await expect(page.getByRole('button', { name: /Verify Cycle 6\/7/i })).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(
      /Boss 10:00|Boss 09:5/,
    );
    await expect(page.getByRole('button', { name: /^Hint/i })).toHaveCount(0);

    // 2. Verify ACH-PH-06 unlock toast when clearing WP-5.1.6 Cycle 1 Gate
    await page.route('**/api/curriculum/modules/wp_5_1_6', async (route) => {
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
          exercises: json.exercises.slice(0, 1),
        }),
      });
    });

    await page.route('**/api/curriculum/sessions', async (route) => {
      const reqBody = route.request().postDataJSON() as {
        sessionId: string;
        moduleId: string;
      };
      const isBoss = reqBody.moduleId === 'wp_5_4_6';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: reqBody.sessionId,
          moduleId: reqBody.moduleId,
          phaseId: 'phase_5',
          idempotentReplay: false,
          score100: 100,
          stars: 3,
          accuracyPct: 100,
          passedGate: true,
          gateReason: 'Exit gate mastered.',
          progress: {
            uid: 'dev-local-player',
            moduleId: reqBody.moduleId,
            phaseId: 'phase_5',
            status: 'mastered',
            bestScore100: 100,
            stars: 3,
            currentStreak: 1,
            bestStreak: 1,
            attemptsCount: 1,
            updatedAt: '2026-12-08T12:30:00Z',
          },
          unlockedModuleIds: isBoss ? ['yu_6_1_1'] : ['wp_5_2_1'],
          unlockedPhaseIds: isBoss ? ['phase_6'] : [],
          mistakeVaultUpdated: [],
          remedialModuleIds: [],
          newlyUnlockedBadges: [
            isBoss
              ? {
                  badgeId: 'ACH-PH-07',
                  family: 'PHASE_GATE',
                  tierRank: 'MASTER',
                  title: {
                    en: 'Single-Day Woodpecker Sprint',
                    uk: 'Одноденний спринт Вудпекера',
                  },
                  description: {
                    en: 'Pass WP-5.3.6 Single-Day Cycle 6/7 (>=85%) + WP-5.4.6 26/30 Transfer Boss.',
                    uk: 'Пройдіть WP-5.3.6 Цикл 6/7 за день (>=85%) та бос переносу WP-5.4.6 (26/30).',
                  },
                  iconKey: 'lightning_master',
                  unlockedAt: '2026-12-08T12:30:00Z',
                }
              : {
                  badgeId: 'ACH-PH-06',
                  family: 'PHASE_GATE',
                  tierRank: 'GOLD',
                  title: {
                    en: 'Woodpecker Initiated',
                    uk: 'Ініціація Вудпекера',
                  },
                  description: {
                    en: 'Pass WP-5.1.6 Cycle 1 Completion & Accuracy Baseline Gate (700-puzzle bank).',
                    uk: 'Пройдіть рубіж WP-5.1.6 завершення Циклу 1 (повний банк 700 задач).',
                  },
                  iconKey: 'bolt_gold',
                  unlockedAt: '2026-12-08T12:25:00Z',
                },
          ],
          recordedAt: '2026-12-08T12:30:00Z',
        }),
      });
    });

    const c1RespPromise = page.waitForResponse('**/api/curriculum/modules/wp_5_1_6');
    await page.goto('/learn/wp_5_1_6?tab=practice');
    const c1Data = (await (await c1RespPromise).json()) as {
      exercises: Array<{ solutionTree: { uciMoves: string[] } }>;
    };
    const c1Moves = c1Data.exercises[0]?.solutionTree.uciMoves ?? [];
    for (let ply = 0; ply < c1Moves.length; ply += 2) {
      const uci = c1Moves[ply];
      await page.getByRole('button', { name: uci.slice(0, 2), exact: true }).click();
      await page.getByRole('button', { name: uci.slice(2, 4), exact: true }).click();
    }
    await page.getByRole('button', { name: /Finish & Save/i }).click();

    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/Woodpecker Initiated/i);
    await expect(page.locator('[data-badge-unlocked="ACH-PH-06"]')).toBeVisible();

    // 3. Verify WP-5.4.6 Boss completion with Cycle 6/7 verified -> ACH-PH-07 toast + Phase 6 unlock!
    mockSingleDayVerified = true;

    await page.route('**/api/curriculum/modules/wp_5_4_6', async (route) => {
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
          exercises: json.exercises.slice(0, 2),
        }),
      });
    });

    const bossRespPromise = page.waitForResponse('**/api/curriculum/modules/wp_5_4_6');
    await page.goto('/learn/wp_5_4_6?tab=practice');
    const bossData = (await (await bossRespPromise).json()) as {
      exercises: Array<{ solutionTree: { uciMoves: string[] } }>;
    };

    await expect(page.getByTestId('wp546-cycle-gate-banner')).toHaveAttribute(
      'data-cycle-gate-verified',
      'true',
    );

    for (let idx = 0; idx < bossData.exercises.length; idx += 1) {
      const moves = bossData.exercises[idx].solutionTree.uciMoves;
      for (let ply = 0; ply < moves.length; ply += 2) {
        const uci = moves[ply];
        await page.getByRole('button', { name: uci.slice(0, 2), exact: true }).click();
        await page.getByRole('button', { name: uci.slice(2, 4), exact: true }).click();
      }
      const nextBtn = idx === bossData.exercises.length - 1 ? /Finish & Save/i : /Next Puzzle/i;
      await page.getByRole('button', { name: nextBtn }).click();
    }

    await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(
      /Single-Day Woodpecker Sprint/i,
    );
    await expect(page.locator('[data-badge-unlocked="ACH-PH-07"]')).toBeVisible();
    await expect(page.locator('[data-phase-unlocked="phase_6"]')).toBeVisible();

    await page.getByRole('button', { name: /Open Phase 6 Roadmap/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_6$/);
  });

  test('passes 9-viewport bounding-box & zero-overflow audit across unified Phase 5 Roadmap, Cycles & Tier 5.4 Transfer', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    for (const targetUrl of [
      '/roadmap?phase=phase_5&cycle=6',
      '/learn/wp_5_3_2?tab=practice',
      '/learn/wp_5_4_2?tab=practice',
      '/learn/wp_5_4_4?tab=practice',
      '/learn/wp_5_4_5?tab=lesson',
      '/learn/wp_5_4_6?tab=practice',
    ]) {
      await page.goto(targetUrl);
      for (const vp of NINE_VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        if (vp.expectPortraitGuard) {
          await expect(
            page.locator(`#${ANCHORS.portraitGuard}`),
            `${targetUrl} @ ${vp.name} should show PortraitGuard`,
          ).toBeVisible();
        } else {
          await expect(
            page.locator(`#${ANCHORS.portraitGuard}`),
            `${targetUrl} @ ${vp.name} should hide PortraitGuard`,
          ).toBeHidden();
          await assertZeroOverflowAndBounds(page);
        }
      }
    }
  });
});
