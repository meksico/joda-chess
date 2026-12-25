import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { resetDevProfilePrefs } from './resetDevPrefs';

const NINE_VIEWPORTS = [
  { name: 'SE Portrait', width: 320, height: 568, expectPortraitGuard: true },
  { name: 'Phone Portrait 375', width: 375, height: 667, expectPortraitGuard: true },
  { name: 'Phone Portrait 390', width: 390, height: 844, expectPortraitGuard: true },
  { name: 'Tablet Portrait', width: 768, height: 1024, expectPortraitGuard: true },
  { name: 'SE Landscape', width: 568, height: 320, expectPortraitGuard: false },
  { name: 'Phone Landscape 667', width: 667, height: 375, expectPortraitGuard: false },
  { name: 'Phone Landscape 844', width: 844, height: 390, expectPortraitGuard: false },
  { name: 'Tablet Landscape', width: 1024, height: 768, expectPortraitGuard: false },
  { name: 'Desktop', width: 1280, height: 800, expectPortraitGuard: false },
] as const;

const LANDSCAPE_VIEWPORTS = NINE_VIEWPORTS.filter((vp) => !vp.expectPortraitGuard);

async function assertZeroHorizontalOverflow(page: Page) {
  const layout = await page.evaluate(() => {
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
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      outOfBounds,
    };
  });

  expect(
    layout.scrollWidth,
    `scrollWidth=${layout.scrollWidth} > clientWidth=${layout.clientWidth}`,
  ).toBeLessThanOrEqual(layout.clientWidth);
  expect(layout.outOfBounds, JSON.stringify(layout.outOfBounds)).toEqual([]);
}

test.describe('Post-Game 5D Scorecard, Highlight Move & 5s Feedback Pulse E2E', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('plays a Street Sparring move, persists deterministic 5D scorecard to backend, survives cold reload, and logs 5s pulse', async ({
    page,
    request,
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

    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    // Play 1. e4 and wait for AI reply
    await page.getByRole('button', { name: 'e2' }).click();
    await page.getByRole('button', { name: 'e4' }).click();
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(/Coach played/i, {
      timeout: 20_000,
    });

    // Finish session -> POST /api/games -> navigate to /scorecard/<real-id>
    const saveGamePromise = page.waitForResponse(
      (res) => res.url().includes('/api/games') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /^finish$/i }).click();
    const saveGameRes = await saveGamePromise;
    expect(saveGameRes.status()).toBe(201);
    const savedJson = (await saveGameRes.json()) as { gameId: string; savedAt: string };
    expect(savedJson.gameId).toMatch(/^game-/);

    await expect(page).toHaveURL(new RegExp(`/scorecard/${savedJson.gameId}$`));
    await expect(page.locator(`#${ANCHORS.scorecardView}`)).toBeVisible();
    await expect(page.getByTestId('scorecard-radar-svg')).toBeVisible();
    await expect(page.getByTestId('scorecard-best-move')).toContainText('1. e4');
    await expect(page.getByTestId('scorecard-turning-point')).toBeVisible();

    // Verify backend persisted latestScores5d onto player profile (/api/me)
    const meRes = await request.get('/api/me', {
      headers: { Authorization: 'Bearer dev:player@jodachess.local' },
    });
    expect(meRes.status()).toBe(200);
    const meJson = (await meRes.json()) as {
      latestScores5d: { material: number; tactics: number };
    };
    expect(meJson.latestScores5d).toBeTruthy();

    // Cold reload /scorecard/<gameId> to verify GET /api/games/<gameId> persistence
    await page.reload();
    await expect(page.getByTestId('scorecard-radar-svg')).toBeVisible();
    await expect(page.getByTestId('scorecard-best-move')).toContainText('1. e4');

    // Toggle EN -> UK on scorecard and verify Ukrainian labels
    await page.getByRole('button', { name: /switch language/i }).click();
    await expect(
      page.getByRole('heading', { name: /післяматчева 5d-картка навичок/i }),
    ).toBeVisible();
    await page.getByRole('button', { name: /змінити мову/i }).click();
    await expect(
      page.getByRole('heading', { name: /post-game 5d skill scorecard/i }),
    ).toBeVisible();

    // Submit 5-second pulse with note -> POST /api/feedback/pulse
    await page.getByRole('button', { name: /just right/i }).click();
    await page
      .locator(`#${ANCHORS.scorecardViewPulseNote}`)
      .fill('Clear 5D radar and free rook visual!');

    const pulsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/feedback/pulse') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /save pulse & continue/i }).click();
    const pulseRes = await pulsePromise;
    expect(pulseRes.status()).toBe(201);

    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/pulse saved/i);

    // Confirm pulse is persisted in backend admin feedback API
    const adminRes = await request.get('/api/admin/feedback?filter=pulse', {
      headers: { Authorization: 'Bearer dev:player@jodachess.local' },
    });
    expect(adminRes.status()).toBe(200);
    const adminJson = (await adminRes.json()) as {
      pulses: Array<{ gameId: string; rating: string; note: string }>;
    };
    expect(
      adminJson.pulses.some(
        (pulse) =>
          pulse.gameId === savedJson.gameId &&
          pulse.rating === 'just_right' &&
          pulse.note === 'Clear 5D radar and free rook visual!',
      ),
    ).toBe(true);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('plays a Street Sparring move in Debrief mode and renders Debrief Coach Recap on scorecard', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    // Switch Coach to Debrief mode
    await page.getByRole('button', { name: /toggle live or debrief/i }).click();

    // Play e2 -> e4 and wait for AI reply
    await page.getByRole('button', { name: 'e2' }).click();
    await page.getByRole('button', { name: 'e4' }).click();
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(/Coach played/i, {
      timeout: 20_000,
    });

    // Finish game -> verify scorecard + debrief recap
    const savePromise = page.waitForResponse(
      (res) => res.url().includes('/api/games') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /^finish$/i }).click();
    expect((await savePromise).status()).toBe(201);

    await expect(page.getByTestId('scorecard-radar-svg')).toBeVisible();
    await expect(page.getByTestId('scorecard-best-move')).toContainText('1. e4');
    await expect(page.getByTestId('scorecard-debrief-recap')).toContainText(/Coach played/i);
  });

  for (const vp of LANDSCAPE_VIEWPORTS) {
    test(`audits 5D Scorecard zero horizontal overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/scorecard/demo-game');

      await expect(page.locator(`#${ANCHORS.scorecardView}`)).toBeVisible();
      await expect(page.getByTestId('scorecard-radar-svg')).toBeVisible();
      await expect(page.locator(`#${ANCHORS.scorecardViewPulse}`)).toBeVisible();
      await assertZeroHorizontalOverflow(page);
    });
  }

  test('completes Unassisted Self-Review (?tab=review), attaches selfReview without duplicating game, unlocks ACH-PR-02 & Engine Debrief, and survives reload', async ({
    page,
    request,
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

    const authHeaders = { Authorization: 'Bearer dev:player@jodachess.local' };
    const gamesBeforeRes = await request.get('/api/games', { headers: authHeaders });
    expect(gamesBeforeRes.status()).toBe(200);
    const gamesBeforeCount = ((await gamesBeforeRes.json()) as unknown[]).length;

    // Seed a real game via POST /api/games so we can cold-load /scorecard/<id>?tab=review
    const createRes = await request.post('/api/games', {
      headers: authHeaders,
      data: {
        mode: 'rapid_training',
        level: 4,
        timeControl: '15+10',
        result: 'win',
        movesCount: 32,
        minClockRemainingSec: 210,
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6',
        scores5d: {
          material: 88,
          tactics: 84,
          calculation: 76,
          kingSafety: 82,
          tempo: 78,
        },
        highlightMove: '12. Nd5 (+3)',
        turningPoint: '18. Qh5 (+180 cp)',
      },
    });
    expect(createRes.status()).toBe(201);
    const { gameId } = (await createRes.json()) as { gameId: string };

    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(`/scorecard/${gameId}?tab=review`);

    // Verify locked unassisted Self-Review panel renders before engine reveal
    const panel = page.locator(`#${ANCHORS.scorecardViewSelfReview}`);
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('data-engine-locked', 'true');
    await expect(page.getByTestId('self-review-engine-gate')).toHaveAttribute(
      'data-engine-locked',
      'true',
    );
    await expect(page.getByText('12. Nd5 (+3)')).toHaveCount(0);

    // Fill notes, 3 candidate variation lines, turning-point tag & Move-12 imbalance
    await page
      .locator(`#${ANCHORS.scorecardViewSelfReviewNotes}`)
      .fill('Controlled the d5 outpost and spotted kingside attacking chances without engine.');
    await page
      .locator(`#${ANCHORS.scorecardViewSelfReviewVariations}`)
      .fill('12. Nd5 Nxd5 13. exd5\n15. Bxf6 gxf6 16. Qh5\n19. Re1+ Kf8 20. Qh6+');
    await expect(page.getByTestId('self-review-variation-counter')).toContainText('3/3 lines');
    await expect(page.getByTestId('self-review-strk08-status')).toContainText(/STRK-08 Ready/i);

    await page.locator(`#${ANCHORS.scorecardViewSelfReviewTurningPoint}`).fill('12. Nd5');
    await page.getByRole('button', { name: /^Add$/i }).click();
    await page.getByRole('button', { name: /Pawn structure/i }).click();

    // Persist selfReview to POST /api/games
    const attachPromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/games') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /save self-review & unlock engine/i }).click();
    const attachRes = await attachPromise;
    expect(attachRes.status()).toBe(201);
    const attachJson = (await attachRes.json()) as {
      gameId: string;
      streakDelta?: { selfReviewValid?: boolean };
      newlyUnlockedBadges?: Array<{ badgeId: string }>;
    };
    expect(attachJson.gameId).toBe(gameId);
    expect(attachJson.streakDelta?.selfReviewValid).toBe(true);

    // Confirm zero game duplication in backend
    const gamesAfterRes = await request.get('/api/games', { headers: authHeaders });
    expect(gamesAfterRes.status()).toBe(200);
    const gamesAfterCount = ((await gamesAfterRes.json()) as unknown[]).length;
    expect(gamesAfterCount).toBe(gamesBeforeCount + 1);

    // Confirm Engine Debrief unlocked & toast displayed
    await expect(page.getByTestId('self-review-engine-gate')).toHaveAttribute(
      'data-engine-locked',
      'false',
    );
    await expect(page.getByTestId('self-review-engine-gate')).toContainText('12. Nd5 (+3)');
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();

    // Cold reload /scorecard/<gameId>?tab=review and verify saved review persists
    await page.reload();
    await expect(page.getByTestId('self-review-saved-card')).toContainText(
      'Controlled the d5 outpost',
    );
    await expect(page.getByTestId('self-review-lock-banner')).toContainText(/STRK-08 Verified/i);

    // Switch to 5D Radar tab (?tab=radar) and verify Back/Forward history parity
    await page.getByRole('tab', { name: /5d radar/i }).click();
    await expect(page).toHaveURL(new RegExp(`/scorecard/${gameId}\\?tab=radar$`));
    await expect(page.getByTestId('scorecard-radar-svg')).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/scorecard/${gameId}\\?tab=review$`));
    await expect(page.locator(`#${ANCHORS.scorecardViewSelfReview}`)).toBeVisible();

    // Verify bilingual UK copy on Self-Review tab
    await page.getByRole('button', { name: /switch language/i }).click();
    await expect(page.getByRole('tab', { name: /самоаналіз/i })).toBeVisible();
    await expect(page.getByTestId('self-review-lock-banner')).toContainText(
      /STRK-08 підтверджено/i,
    );

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('passes 9-viewport responsive layout audit on /scorecard/demo-game?tab=review', async ({
    page,
  }) => {
    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/scorecard/demo-game?tab=review');

      if (vp.expectPortraitGuard) {
        await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toBeVisible();
      } else {
        await expect(page.locator(`#${ANCHORS.scorecardView}`)).toBeVisible();
        await expect(page.locator(`#${ANCHORS.scorecardViewSelfReview}`)).toBeVisible();
        await expect(page.locator(`#${ANCHORS.scorecardViewPulse}`)).toBeVisible();
      }

      await assertZeroHorizontalOverflow(page);
    }
  });
});
