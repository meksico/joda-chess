import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import {
  navigateViaMenu,
  openAccountMenu,
  openSettingsFromMenu,
  resetDevProfilePrefs,
  switchMenuLanguage,
} from './navHelpers';

const NINE_VIEWPORTS = [
  { name: 'SE Portrait', width: 320, height: 568, isPortrait: true },
  { name: 'Phone Portrait 375', width: 375, height: 667, isPortrait: true },
  { name: 'Phone Portrait 390', width: 390, height: 844, isPortrait: true },
  { name: 'Tablet Portrait', width: 768, height: 1024, isPortrait: true },
  { name: 'SE Landscape', width: 568, height: 320, isPortrait: false },
  { name: 'Phone Landscape 667', width: 667, height: 375, isPortrait: false },
  { name: 'Phone Landscape 844', width: 844, height: 390, isPortrait: false },
  { name: 'Tablet Landscape', width: 1024, height: 768, isPortrait: false },
  { name: 'Desktop', width: 1280, height: 800, isPortrait: false },
] as const;

async function assertZeroOverflow(page: Page, checkVertical = false): Promise<void> {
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

  expect(
    layout.scrollWidth,
    `scrollWidth=${layout.scrollWidth} > clientWidth=${layout.clientWidth}`,
  ).toBeLessThanOrEqual(layout.clientWidth);
  if (layout.verifyVertical) {
    expect(
      layout.scrollHeight,
      `scrollHeight=${layout.scrollHeight} > clientHeight=${layout.clientHeight}`,
    ).toBeLessThanOrEqual(layout.clientHeight);
  }
  expect(layout.outOfBounds, JSON.stringify(layout.outOfBounds)).toEqual([]);
}

const COLORED_EMOJI_RE =
  /(?:[\u{1F000}-\u{1FFFF}\u{231A}-\u{23FA}\u{2600}-\u{2604}\u{2607}-\u{262F}\u{2631}-\u{2653}\u{2660}-\u{2712}\u{2714}\u{2716}-\u{2738}\u{273A}-\u{27BF}\u{2B50}-\u{2B55}]|\uFE0F)/u;

async function assertNoColoredEmojisInDom(page: Page, contextLabel: string): Promise<void> {
  const hit = await page.evaluate((source) => {
    const re = new RegExp(source, 'u');
    const text = document.body.innerText;
    const match = re.exec(text);
    return match ? { char: match[0], code: `U+${match[0].codePointAt(0)?.toString(16).toUpperCase()}` } : null;
  }, COLORED_EMOJI_RE.source);
  expect(hit, `Unexpected colored emoji in DOM [${contextLabel}]: ${JSON.stringify(hit)}`).toBeNull();
}

async function assertUiConsLoadedOffline(page: Page, contextLabel: string): Promise<void> {
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('16px "uicons-thin-straight"');
  });
  expect(loaded, `uicons-thin-straight font did not load offline [${contextLabel}]`).toBe(true);
}

test.describe('Unified AppTopBar, Global ☰ Menu & 2-Tab Settings E2E (#120)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('renders unified AppTopBar (StreakHudPill + ☰) across all core routes and omits 5D Scorecard/demo-game', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const flaticonRequests: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('request', (req) => {
      if (req.url().includes('flaticon.com')) {
        flaticonRequests.push(req.url());
      }
    });

    await page.setViewportSize({ width: 844, height: 390 });

    const routes = [
      '/hub',
      '/play?mode=sparring&level=1',
      '/roadmap?phase=phase_1',
      '/learn/mg_1_1_1?tab=lesson',
      '/mistake-vault',
      '/profile/diary',
      '/profile/badges',
      '/scorecard/demo-game',
      '/admin/feedback?filter=all',
    ];

    for (const path of routes) {
      await page.goto(path);
      await expect(page.locator('header.arena-topbar')).toHaveCount(1);
      if (
        path !== '/roadmap?phase=phase_1' &&
        path !== '/play?mode=sparring&level=1' &&
        path !== '/learn/mg_1_1_1?tab=lesson' &&
        path !== '/mistake-vault' &&
        path !== '/scorecard/demo-game' &&
        path !== '/profile/diary' &&
        path !== '/admin/feedback?filter=all'
      ) {
        await expect(page.locator(`#${ANCHORS.streakHudPill}`)).toBeVisible();
      }
      await assertNoColoredEmojisInDom(page, path);
      const menu = await openAccountMenu(page);
      await assertUiConsLoadedOffline(page, `${path} menu`);
      await assertNoColoredEmojisInDom(page, `${path} menu`);
      const attribution = menu.locator('a.editorial-menu-attribution');
      await expect(attribution).toBeVisible();
      await expect(attribution).toHaveText('Uicons by Flaticon');
      await expect(attribution).toHaveAttribute('href', 'https://www.flaticon.com/uicons');
      await expect(menu.getByText(/5D Scorecard/i)).toHaveCount(0);
      await expect(menu.getByText(/demo-game/i)).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
    }

    expect(flaticonRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('switches EN/UK inline inside ☰ without closing menu, persists across reload, and routes Settings tabs', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/roadmap?phase=phase_1');

    // Switch EN -> UK inline and verify menu stays open
    const menu = await openAccountMenu(page);
    await menu.getByRole('button', { name: 'UK', exact: true }).click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: 'UK', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('heading', { name: /ЕТАП 1/i })).toBeVisible();

    // Reload and confirm backend hydration keeps Ukrainian
    await page.reload();
    await expect(page.getByRole('heading', { name: /ЕТАП 1/i })).toBeVisible();

    // Switch back to EN via helper
    await switchMenuLanguage(page, 'en');
    await expect(page.getByRole('heading', { name: /PHASE 1/i })).toBeVisible();

    // ☰ -> Settings opens Tab 1 (Board & Play)
    const boardModal = await openSettingsFromMenu(page);
    await expect(boardModal.locator(`#${ANCHORS.settingsModalBoardPanel}`)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(boardModal).toHaveCount(0);

    // StreakHudPill -> Schedule opens Tab 2 (Schedule) on /hub
    await page.goto('/hub');
    await page.locator(`#${ANCHORS.streakHudPill}`).click();
    await page
      .locator(`#${ANCHORS.streakHudPopover}`)
      .getByRole('button', { name: /Schedule/i })
      .click();
    await expect(page.locator(`#${ANCHORS.settingsModalSchedulePanel}`)).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('supports MistakeVault mobile filter clear, Scorecard smart Back, ?mode=etude redirect & universal ?settings=open', async ({
    page,
    request,
  }) => {
    // Seed a Rapid Training game to verify smart Back from Scorecard
    const seedRes = await request.post('/api/games', {
      headers: { Authorization: 'Bearer dev:player@jodachess.local' },
      data: {
        mode: 'rapid_training',
        level: 4,
        timeControl: '15+10',
        result: 'win',
        movesCount: 30,
        pgn: '1. e4 e5 2. Nf3 Nc6',
        scores5d: { material: 80, tactics: 78, calculation: 75, kingSafety: 82, tempo: 79 },
        highlightMove: '2. Nf3 (smartback)',
        turningPoint: '1. e4 (smartback)',
        selfReview: {
          unassistedNotes: 'Smart back verification game (smartback-marker-120).',
          turningPoints: ['opening_deviation'],
          move12Imbalances: ['minor_pieces'],
          variationCount: 1,
          completedBeforeEngine: true,
        },
        durationSec: 300,
      },
    });
    expect(seedRes.ok()).toBe(true);
    const seeded = (await seedRes.json()) as { gameId: string };

    // 1. MistakeVault at 568x320 SE Landscape shows conditional <- Module & visible filter clear chip
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto('/mistake-vault?moduleId=st_2_1_5');
    await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();
    await expect(page.getByRole('button', { name: /← Module/i })).toBeVisible();
    const clearChip = page.getByRole('button', { name: /st_2_1_5/i });
    await expect(clearChip).toBeVisible();
    await assertZeroOverflow(page, true);
    await clearChip.click();
    await expect(page).toHaveURL(/\/mistake-vault$/);
    await expect(page.getByRole('button', { name: /← Module/i })).toHaveCount(0);

    // 2. Scorecard smart <- Back: Diary -> Scorecard -> Back returns to Diary
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/profile/diary');
    await page
      .locator('article', { hasText: 'smartback-marker-120' })
      .getByRole('button', { name: /5D Scorecard/i })
      .click();
    await expect(page).toHaveURL(new RegExp(`/scorecard/${seeded.gameId}`));
    await page.getByRole('button', { name: /← Back/i }).click();
    await expect(page).toHaveURL(/\/profile\/diary/);

    // 3. Scorecard direct open -> Back returns to game's rapid_training mode & level
    await page.goto(`/scorecard/${seeded.gameId}`);
    await page.getByRole('button', { name: /← Back/i }).click();
    await expect(page).toHaveURL(/\/play\?mode=rapid_training&tc=15%2B10&level=4$/);

    // 4. Silent /play?mode=etude redirect to /roadmap?phase=phase_1 with no toast
    await page.goto('/play?mode=etude&id=etude-1');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toHaveCount(0);

    // 5. Universal ?settings=open across authenticated routes
    for (const path of [
      '/play?mode=sparring&level=1&settings=open',
      '/roadmap?phase=phase_1&settings=open',
      '/mistake-vault?settings=open',
      '/profile/diary?settings=open',
    ]) {
      await page.goto(path);
      await expect(page.locator(`#${ANCHORS.settingsModal}`)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator(`#${ANCHORS.settingsModal}`)).toHaveCount(0);
    }

    // 6. Verify navigation via global menu across hubs
    await navigateViaMenu(page, /trophy cabinet/i);
    await expect(page).toHaveURL(/\/profile\/badges/);
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport AppTopBar, ☰ menu & SettingsModal audit at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/play?mode=sparring&level=1');

      const checkVertical = vp.isPortrait || (vp.width === 568 && vp.height === 320);
      await expect(page.locator('#portrait-guard')).toHaveCount(0);
      await expect(page.locator(`#${ANCHORS.playArenaHud}`)).toBeVisible();
      await assertZeroOverflow(page, checkVertical);

      const menu = await openAccountMenu(page);
      await assertZeroOverflow(page, checkVertical);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);

      const modal = await openSettingsFromMenu(page);
      await assertZeroOverflow(page, checkVertical);
      await page.keyboard.press('Escape');
      await expect(modal).toHaveCount(0);
    });
  }
});
