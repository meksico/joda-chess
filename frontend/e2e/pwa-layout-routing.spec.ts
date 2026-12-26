import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { resetDevProfilePrefs, switchMenuLanguage } from './navHelpers';

interface ViewportSpec {
  name: string;
  width: number;
  height: number;
}

const PORTRAIT_VIEWPORTS: readonly ViewportSpec[] = [
  { name: 'SE Portrait', width: 320, height: 568 },
  { name: 'Phone Portrait 375', width: 375, height: 667 },
  { name: 'Phone Portrait 390', width: 390, height: 844 },
  { name: 'Phone Portrait Safari 393', width: 393, height: 660 },
  { name: 'Tablet Portrait', width: 768, height: 1024 },
];

const LANDSCAPE_VIEWPORTS: readonly ViewportSpec[] = [
  { name: 'SE Landscape', width: 568, height: 320 },
  { name: 'Phone Landscape 667', width: 667, height: 375 },
  { name: 'Phone Landscape 844', width: 844, height: 390 },
  { name: 'Tablet Landscape', width: 1024, height: 768 },
  { name: 'Desktop', width: 1280, height: 800 },
];

async function assertZeroHorizontalOverflow(page: Page) {
  const result = await page.evaluate(() => {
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

  expect(result.docOverflow, `scrollWidth=${result.scrollWidth} > clientWidth=${result.clientWidth}`).toBe(
    false,
  );
  expect(result.outOfBounds, JSON.stringify(result.outOfBounds)).toEqual([]);
}

test.describe('JodaChess PWA, Layout Guard, Routing & Overlay E2E', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('serves PWA manifest with orientation: any', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const manifest = (await res.json()) as {
      display: string;
      orientation: string;
      start_url: string;
    };
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('any');
    expect(manifest.start_url).toBe('/play?mode=sparring&level=1');
  });

  for (const vp of PORTRAIT_VIEWPORTS) {
    test(`renders 2-part portrait arena cleanly with zero overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/play?mode=sparring&level=1');

      await expect(page.locator('#portrait-guard')).toHaveCount(0);
      await expect(page.locator(`#${ANCHORS.playArena}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.coachCorner}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.playArenaBoard}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.playArenaBoardBar}`)).toBeVisible();

      const geometry = await page.evaluate(
        ({ coachId, boardId, barId }) => {
          const coach = document.getElementById(coachId)?.getBoundingClientRect();
          const board = document.getElementById(boardId)?.getBoundingClientRect();
          const bar = document.getElementById(barId)?.getBoundingClientRect();
          return {
            coachBottom: coach?.bottom ?? -1,
            coachHeight: coach?.height ?? 0,
            boardTop: board?.top ?? -1,
            boardWidth: board?.width ?? 0,
            boardHeight: board?.height ?? 0,
            barBottom: bar?.bottom ?? -1,
            scrollHeight: document.documentElement.scrollHeight,
            clientHeight: document.documentElement.clientHeight,
          };
        },
        {
          coachId: ANCHORS.coachCorner,
          boardId: ANCHORS.playArenaBoard,
          barId: ANCHORS.playArenaBoardBar,
        },
      );

      expect(geometry.coachHeight).toBeGreaterThanOrEqual(170);
      if (vp.width === 320) {
        expect(geometry.boardWidth).toBeGreaterThanOrEqual(285);
      } else if (vp.width <= 480) {
        expect(geometry.boardWidth).toBeGreaterThanOrEqual(vp.width - 12);
      } else {
        expect(geometry.boardWidth).toBeGreaterThanOrEqual(200);
      }
      expect(geometry.boardHeight).toBeGreaterThanOrEqual(200);
      expect(geometry.coachBottom).toBeLessThanOrEqual(geometry.barBottom + 1);
      expect(geometry.barBottom).toBeLessThanOrEqual(geometry.boardTop + 1);
      expect(geometry.scrollHeight).toBeLessThanOrEqual(geometry.clientHeight);
      await assertZeroHorizontalOverflow(page);
    });
  }

  test('renders near full-bleed slab board at iOS Safari 393x660 with zero overflow (#130)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 393, height: 660 });
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardFrame', 'slab');
    });
    await page.goto('/play?mode=sparring&level=1');

    const board = page.locator(`#${ANCHORS.playArenaBoard}`);
    await expect(board).toBeVisible();
    await expect(board).toHaveAttribute('data-board-frame', 'slab');

    const geometry = await page.evaluate(
      ({ coachId, boardId, barId }) => {
        const coach = document.getElementById(coachId)?.getBoundingClientRect();
        const boardRect = document.getElementById(boardId)?.getBoundingClientRect();
        const bar = document.getElementById(barId)?.getBoundingClientRect();
        return {
          coachHeight: coach?.height ?? 0,
          boardWidth: boardRect?.width ?? 0,
          boardTop: boardRect?.top ?? -1,
          barBottom: bar?.bottom ?? -1,
          scrollHeight: document.documentElement.scrollHeight,
          clientHeight: document.documentElement.clientHeight,
        };
      },
      {
        coachId: ANCHORS.coachCorner,
        boardId: ANCHORS.playArenaBoard,
        barId: ANCHORS.playArenaBoardBar,
      },
    );

    expect(geometry.boardWidth).toBeGreaterThanOrEqual(381);
    expect(geometry.coachHeight).toBeGreaterThanOrEqual(170);
    expect(geometry.barBottom).toBeLessThanOrEqual(geometry.boardTop + 1);
    expect(geometry.scrollHeight).toBeLessThanOrEqual(geometry.clientHeight);
    await assertZeroHorizontalOverflow(page);
  });

  for (const vp of LANDSCAPE_VIEWPORTS) {
    test(`audits zero overflow across all routes at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const path of [
        '/signin',
        '/play?mode=sparring&level=1',
        '/play?mode=rapid_training&tc=15%2B10&level=4',
        '/scorecard/demo-game',
        '/admin/feedback?filter=all',
      ]) {
        await page.goto(path);
        await expect(page.locator('#portrait-guard')).toHaveCount(0);
        await assertZeroHorizontalOverflow(page);
      }

      if (vp.width === 568 && vp.height === 320) {
        await page.goto('/play?mode=sparring&level=1');
        const verticalOverflow = await page.evaluate(
          () => document.documentElement.scrollHeight > document.documentElement.clientHeight,
        );
        expect(verticalOverflow).toBe(false);
      }
    });
  }

  test('supports deep-link cold load, view-scoped params, popstate history, and missing game fallback', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=rapid_training&tc=15%2B10&level=4');

    const select = page.getByLabel(/select game mode/i);
    await expect(select).toHaveValue('rapid:15+10');

    await page.getByRole('button', { name: /account menu/i }).click();
    await page.getByRole('button', { name: /admin feedback dashboard/i }).click();

    await expect(page).toHaveURL(/\/admin\/feedback\?filter=all$/);
    expect(page.url()).not.toContain('mode=');
    expect(page.url()).not.toContain('id=');

    await page.getByRole('button', { name: 'Confusing' }).click();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=confusing$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=all$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/play\?mode=rapid_training&tc=15%2B10&level=4$/);
    await expect(page.getByLabel(/select game mode/i)).toHaveValue('rapid:15+10');

    await page.goForward();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=all$/);

    await page.goto('/play?mode=etude&id=etude-1');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);

    await page.goto('/scorecard/nonexistent-game');
    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();
  });

  test('dismisses Streak and Account Menu popovers on Escape and click-outside, and dismisses toast', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    const streakButton = page.locator(`#${ANCHORS.streakHudPill}`);
    await streakButton.click();
    const streakDialog = page.locator(`#${ANCHORS.streakHudPopover}`);
    await expect(streakDialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(streakDialog).toHaveCount(0);

    await streakButton.click();
    await expect(streakDialog).toBeVisible();
    await page.locator(`#${ANCHORS.playArenaBoard}`).click({ position: { x: 20, y: 20 } });
    await expect(streakDialog).toHaveCount(0);

    const accountButton = page.getByRole('button', { name: /account menu/i });
    await accountButton.click();
    const accountDialog = page.getByRole('dialog', { name: /account menu/i });
    await expect(accountDialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(accountDialog).toHaveCount(0);

    await accountButton.click();
    await expect(accountDialog).toBeVisible();
    await page.locator(`#${ANCHORS.playArenaBoard}`).click({ position: { x: 20, y: 20 } });
    await expect(accountDialog).toHaveCount(0);

    await switchMenuLanguage(page, 'uk');
    const toast = page.locator(`#${ANCHORS.toastBanner}`);
    await expect(toast).toBeVisible();
    await page.getByRole('button', { name: /закрити сповіщення/i }).click();
    await expect(toast).toHaveCount(0);
  });
});
