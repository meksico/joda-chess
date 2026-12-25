import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import {
  openSettingsFromMenu,
  resetDevProfilePrefs,
  switchMenuLanguage,
} from './navHelpers';

const LANDSCAPE_VIEWPORTS = [
  { name: 'SE Landscape', width: 568, height: 320 },
  { name: 'Phone Landscape 667', width: 667, height: 375 },
  { name: 'Phone Landscape 844', width: 844, height: 390 },
  { name: 'Tablet Landscape', width: 1024, height: 768 },
  { name: 'Desktop', width: 1280, height: 800 },
] as const;

async function assertZeroOverflow(page: Page, checkVertical = false) {
  const layout = await page.evaluate((verifyVertical) => {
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
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
      verifyVertical,
      outOfBounds,
    };
  }, checkVertical);

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
  if (layout.verifyVertical) {
    expect(layout.scrollHeight).toBeLessThanOrEqual(layout.clientHeight);
  }
  expect(layout.outOfBounds).toEqual([]);
}

test.describe("Coach's Corner UI, EN/UK Toggle, 2 Personas & Micro-Feedback E2E", () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('switches EN/UK and Academy/Hustler live and fetches grounded /api/coach/comment', async ({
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

    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    const header = page.locator(`#${ANCHORS.coachCornerHeader}`);
    const feed = page.locator(`#${ANCHORS.coachCornerFeed}`);

    await expect(header).toContainText('Academy Coach');
    await expect(feed).toContainText(/Welcome to the board!/i);

    const commentResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/coach/comment') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /^why\?$/i }).click();
    const whyRes = await commentResponsePromise;
    expect(whyRes.status()).toBe(200);
    const whyJson = (await whyRes.json()) as { text: string; mode: string; triggered: boolean };
    expect(whyJson.triggered).toBe(true);
    expect(whyJson.text.length).toBeGreaterThan(5);
    await expect(feed).toContainText(whyJson.text);

    // Switch persona to Park Hustler via SettingsModal Board & Play tab
    const hustlerRefreshPromise = page.waitForResponse(
      (res) => res.url().includes('/api/coach/comment') && res.request().method() === 'POST',
    );
    const settingsModal = await openSettingsFromMenu(page);
    await settingsModal
      .locator(`#${ANCHORS.settingsModalPersona}`)
      .getByRole('button', { name: /Park Hustler/i })
      .click();
    const hustlerRes = await hustlerRefreshPromise;
    expect(hustlerRes.status()).toBe(200);
    await page.keyboard.press('Escape');
    await expect(settingsModal).toHaveCount(0);
    await expect(header).toContainText('Park Hustler');

    // Switch language to UK via inline segmented switcher in Account Menu
    const ukRefreshPromise = page.waitForResponse(
      (res) => res.url().includes('/api/coach/comment') && res.request().method() === 'POST',
    );
    await switchMenuLanguage(page, 'uk');
    const ukRes = await ukRefreshPromise;
    expect(ukRes.status()).toBe(200);
    const ukJson = (await ukRes.json()) as { text: string };
    await expect(header).toContainText('Парковий Майстер');
    await expect(feed).toContainText(ukJson.text);
    expect(ukJson.text).toMatch(/[\u0400-\u04FF]/);

    // Trigger Hint in UK mode
    const hintPromise = page.waitForResponse(
      (res) => res.url().includes('/api/coach/comment') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /^підказка$/i }).click();
    const hintRes = await hintPromise;
    expect(hintRes.status()).toBe(200);
    await expect(
      page.locator(`#${ANCHORS.playArenaArrows} [data-arrow-color="green"]`),
    ).toHaveCount(1);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('submits micro-feedback chips to /api/feedback/reaction with FEN context, shows Simpler & arrows, and logs to Admin Feedback', async ({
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

    // Trigger Hint to get a grounded coach card with arrows + simpler text
    const hintResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/coach/comment') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /^hint$/i }).click();
    const hintRes = await hintResPromise;
    expect(hintRes.status()).toBe(200);

    const hintCard = page.locator('[data-coach-kind="hint"]').first();
    await expect(hintCard).toBeVisible();

    // Tap "Simpler" chip and verify POST /api/feedback/reaction + inline simpler callout
    const simplerReqPromise = page.waitForRequest(
      (req) => req.url().includes('/api/feedback/reaction') && req.method() === 'POST',
    );
    const simplerResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/feedback/reaction') && res.request().method() === 'POST',
    );
    const simplerChip = hintCard.getByRole('button', { name: 'Simpler' });
    await simplerChip.click();

    const simplerReq = await simplerReqPromise;
    const simplerPayload = simplerReq.postDataJSON() as {
      gameId: string;
      fen: string;
      moveSan: string;
      persona: string;
      lang: string;
      coachText: string;
      reaction: string;
    };
    expect(simplerPayload.reaction).toBe('simpler');
    expect(simplerPayload.fen).toContain('RNBQKBNR');
    expect(simplerPayload.persona).toBe('academy');
    expect(simplerPayload.lang).toBe('en');
    expect((await simplerResPromise).status()).toBe(201);

    await expect(simplerChip).toHaveAttribute('aria-pressed', 'true');
    await expect(hintCard).toContainText(/Simpler:/i);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/Feedback saved/i);

    // Tap "Show arrows" and verify board arrows + reaction persistence
    const arrowsResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/feedback/reaction') && res.request().method() === 'POST',
    );
    await hintCard.getByRole('button', { name: 'Show arrows' }).click();
    expect((await arrowsResPromise).status()).toBe(201);
    await expect(page.locator(`#${ANCHORS.playArenaArrows}`)).toBeVisible();

    // Tap "Confusing" and verify it appears in /api/admin/feedback?filter=confusing
    const confusingResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/feedback/reaction') && res.request().method() === 'POST',
    );
    await hintCard.getByRole('button', { name: 'Confusing' }).click();
    expect((await confusingResPromise).status()).toBe(201);

    const adminRes = await request.get('/api/admin/feedback?filter=confusing', {
      headers: { Authorization: 'Bearer dev:player@jodachess.local' },
    });
    expect(adminRes.status()).toBe(200);
    const adminBody = (await adminRes.json()) as {
      kpis: { confusingCount: number };
      events: Array<{ reaction: string; fen: string }>;
    };
    expect(adminBody.kpis.confusingCount).toBeGreaterThanOrEqual(1);
    expect(adminBody.events.some((evt) => evt.reaction === 'confusing')).toBe(true);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('supports Live vs Debrief coaching toggle during Street Sparring', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    const toggleBtn = page.getByRole('button', {
      name: /toggle live or debrief coaching mode/i,
    });
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(
      /Debrief mode active/i,
    );

    await page.getByRole('button', { name: 'e2' }).click();
    await page.getByRole('button', { name: 'e4' }).click();

    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(
      /1 coaching note\(s\) saved for post-game review/i,
      { timeout: 15000 },
    );

    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
  });

  for (const vp of LANDSCAPE_VIEWPORTS) {
    test(`keeps zero bounding-box overflow with Coach cards and reaction chips at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/play?mode=sparring&level=1');

      const whyResPromise = page.waitForResponse(
        (res) => res.url().includes('/api/coach/comment') && res.request().method() === 'POST',
      );
      await page.getByRole('button', { name: /^why\?$/i }).click();
      await whyResPromise;

      await expect(page.locator('[data-coach-kind="why"]')).toBeVisible();
      await assertZeroOverflow(page, vp.width === 568 && vp.height === 320);
    });
  }
});
