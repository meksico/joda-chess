import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { resetDevProfilePrefs } from './resetDevPrefs';

const LANDSCAPE_VIEWPORTS = [
  { name: 'SE Landscape', width: 568, height: 320 },
  { name: 'Phone Landscape 667', width: 667, height: 375 },
  { name: 'Phone Landscape 844', width: 844, height: 390 },
  { name: 'Tablet Landscape', width: 1024, height: 768 },
  { name: 'Desktop', width: 1280, height: 800 },
] as const;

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

test.describe('Admin Feedback & Game Transcript Review Dashboard E2E', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('aggregates live reactions, pulses, distributions, and game transcripts with filter & EN/UK parity', async ({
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

    const headers = { Authorization: 'Bearer dev:player@jodachess.local' };

    // Seed a completed game + two reactions (Helpful & Confusing) + one 5s pulse
    const gameRes = await request.post('/api/games', {
      headers,
      data: {
        mode: 'sparring',
        etudeId: null,
        level: 2,
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4',
        scores5d: {
          material: 88,
          tactics: 82,
          calculation: 74,
          kingSafety: 85,
          tempo: 79,
        },
        highlightMove: '3. Bc4',
        turningPoint: '2... Nc6',
      },
    });
    expect(gameRes.status()).toBe(201);
    const { gameId } = (await gameRes.json()) as { gameId: string };

    const helpfulRes = await request.post('/api/feedback/reaction', {
      headers,
      data: {
        gameId,
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
        moveSan: 'Bc4',
        persona: 'academy',
        lang: 'en',
        coachText: 'Developing Bishop to c4 targets f7 cleanly.',
        reaction: 'helpful',
      },
    });
    expect(helpfulRes.status()).toBe(201);

    const confusingRes = await request.post('/api/feedback/reaction', {
      headers,
      data: {
        gameId,
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
        moveSan: 'Nc6',
        persona: 'hustler',
        lang: 'uk',
        coachText: 'Кінь на c6 захищає e5 — перевір лічильник!',
        reaction: 'confusing',
      },
    });
    expect(confusingRes.status()).toBe(201);

    const pulseRes = await request.post('/api/feedback/pulse', {
      headers,
      data: {
        gameId,
        rating: 'just_right',
        note: 'Bishop arrow made Bc4 super clear!',
      },
    });
    expect(pulseRes.status()).toBe(201);

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/play?mode=sparring&level=1');

    // Navigate via Account Menu -> Admin Feedback Dashboard
    await page.getByRole('button', { name: /account menu/i }).click();
    await page.getByRole('button', { name: /admin feedback dashboard/i }).click();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=all$/);

    await expect(page.locator(`#${ANCHORS.adminFeedback}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.adminFeedbackKpis}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.adminFeedbackDistributions}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.adminFeedbackList}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.adminFeedbackTranscript}`)).toBeVisible();

    // Verify distributions and transcript detail render seeded game data
    await expect(page.getByTestId('admin-pulse-distribution')).toContainText(/just right/i);
    await expect(page.getByTestId('admin-reaction-breakdown')).toContainText(/helpful/i);
    await expect(page.getByTestId('admin-reaction-breakdown')).toContainText(/confusing/i);

    await expect(page.getByTestId('admin-transcript-detail')).toContainText('3. Bc4');
    await expect(page.getByTestId('admin-pgn-move-list')).toContainText('1. e4 e5');
    await expect(page.getByTestId('admin-pgn-move-list')).toContainText('2. Nf3 Nc6');
    await expect(page.getByTestId('admin-transcript-detail')).toContainText(
      'Bishop arrow made Bc4 super clear!',
    );

    // Filter to Confusing only
    await page.getByRole('button', { name: 'Confusing' }).click();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=confusing$/);
    await expect(page.locator(`#${ANCHORS.adminFeedbackList}`)).toContainText('Nc6');
    await expect(page.locator(`#${ANCHORS.adminFeedbackList}`)).not.toContainText(
      'Bishop arrow made Bc4 super clear!',
    );

    // Filter to Pulses only
    await page.getByRole('button', { name: 'Pulses' }).click();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=pulse$/);
    await expect(page.locator(`#${ANCHORS.adminFeedbackList}`)).toContainText(
      'Bishop arrow made Bc4 super clear!',
    );

    // Switch back to All and test EN -> UK -> EN bilingual parity
    await page.getByRole('button', { name: 'All' }).click();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=all$/);

    await page.getByRole('button', { name: /switch language/i }).click();
    await expect(page.getByRole('heading', { name: /відгуки тестерів/i })).toBeVisible();
    await expect(page.locator(`#${ANCHORS.adminFeedbackDistributions}`)).toContainText(
      /розподіл 5-секундного пульсу/i,
    );
    await expect(page.locator(`#${ANCHORS.adminFeedbackTranscript}`)).toContainText(
      /транскрипти партій/i,
    );

    await page.getByRole('button', { name: /змінити мову/i }).click();
    await expect(
      page.getByRole('heading', { name: /tester feedback & transcript review/i }),
    ).toBeVisible();

    // Open 5D Scorecard from Game Transcript panel
    await page.getByRole('button', { name: /5d scorecard/i }).click();
    await expect(page).toHaveURL(new RegExp(`/scorecard/${gameId}$`));
    await expect(page.getByTestId('scorecard-best-move')).toContainText('3. Bc4');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('shows accessible 403 Forbidden guard when user is not in ADMIN_EMAILS', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.route('**/api/admin/feedback*', async (route) => {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'ForbiddenError',
          detail: 'Admin privileges required to inspect feedback.',
          timestamp: new Date().toISOString(),
        }),
      });
    });

    await page.goto('/admin/feedback?filter=all');
    const alert = page.getByTestId('admin-forbidden-alert');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveAttribute('role', 'alert');
    await expect(alert).toContainText(/admin access required \(403\)/i);
    await expect(page.getByTestId('admin-feedback-item')).toHaveCount(0);

    await alert.getByRole('button', { name: /back to board/i }).click();
    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);
  });

  test('paginates feedback via Next/Prev cursors and preserves fromDate/limit deep-link query', async ({
    page,
    request,
  }) => {
    const headers = { Authorization: 'Bearer dev:player@jodachess.local' };

    // Seed 3 distinct feedback reactions so limit=2 produces multiple cursor pages
    const gRes = await request.post('/api/games', {
      headers,
      data: {
        mode: 'sparring',
        etudeId: null,
        level: 1,
        pgn: '1. d4 d5 2. c4',
        scores5d: { material: 82, tactics: 80, calculation: 76, kingSafety: 84, tempo: 78 },
        highlightMove: '2. c4',
        turningPoint: '1... d5',
      },
    });
    expect(gRes.status()).toBe(201);
    const { gameId } = (await gRes.json()) as { gameId: string };

    for (const san of ['d4', 'd5', 'c4']) {
      const res = await request.post('/api/feedback/reaction', {
        headers,
        data: {
          gameId,
          fen: 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2',
          moveSan: san,
          persona: 'academy',
          lang: 'en',
          coachText: `Paginated feedback on ${san}`,
          reaction: 'helpful',
        },
      });
      expect(res.status()).toBe(201);
    }

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/admin/feedback?filter=all&limit=2');

    const paginationNav = page.locator(`#${ANCHORS.adminFeedbackPagination}`);
    await expect(paginationNav).toBeVisible();
    await expect(page.getByTestId('admin-feedback-item')).toHaveCount(2);
    await expect(page.getByTestId('admin-page-indicator')).toContainText('Page 1');

    const nextBtn = paginationNav.getByRole('button', { name: /next/i });
    const prevBtn = paginationNav.getByRole('button', { name: /prev/i });
    await expect(prevBtn).toBeDisabled();
    await expect(nextBtn).toBeEnabled();

    await nextBtn.click();
    await expect(page.getByTestId('admin-page-indicator')).toContainText('Page 2');
    await expect(prevBtn).toBeEnabled();

    await prevBtn.click();
    await expect(page.getByTestId('admin-page-indicator')).toContainText('Page 1');

    // Deep-linked future fromDate returns empty list while preserving URL and global KPIs
    await page.goto('/admin/feedback?filter=all&fromDate=2099-01-01&limit=10');
    await expect(page.locator(`#${ANCHORS.adminFeedbackFromDate}`)).toHaveValue('2099-01-01');
    await expect(page.getByTestId('admin-feedback-item')).toHaveCount(0);
    await expect(page.getByTestId('kpi-total-events')).not.toHaveText('0');
  });

  for (const vp of LANDSCAPE_VIEWPORTS) {
    test(`audits Admin Dashboard zero horizontal overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/admin/feedback?filter=all');

      await expect(page.locator(`#${ANCHORS.adminFeedback}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.adminFeedbackKpis}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.adminFeedbackDistributions}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.adminFeedbackList}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.adminFeedbackTranscript}`)).toBeVisible();
      await assertZeroHorizontalOverflow(page);
    });
  }
});
