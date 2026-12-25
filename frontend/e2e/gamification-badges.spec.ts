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

test.describe('Streak HUD, Settings Modal, Fatigue Banner & /profile/badges Cabinet (#46)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('opens StreakHudPill, configures SettingsModal (timezone + restDays) unlocking ACH-ST-08 toast, and closes on click-outside & Escape', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    // Streak HUD pill is visible in landscape header
    const streakPill = page.locator(`#${ANCHORS.streakHudPill}`);
    await expect(streakPill).toBeVisible();

    // Open popover, verify cadence section, dismiss via click-outside
    await streakPill.click();
    await expect(page.locator(`#${ANCHORS.streakHudPopover}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.streakHudCadence}`)).toBeVisible();
    await page.locator(`#${ANCHORS.playArenaBoard}`).click({ position: { x: 20, y: 20 } });
    await expect(page.locator(`#${ANCHORS.streakHudPopover}`)).toHaveCount(0);

    // Reopen popover and dismiss via Escape
    await streakPill.click();
    await expect(page.locator(`#${ANCHORS.streakHudPopover}`)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator(`#${ANCHORS.streakHudPopover}`)).toHaveCount(0);

    // Open SettingsModal from popover
    await streakPill.click();
    await page
      .locator(`#${ANCHORS.streakHudPopover}`)
      .getByRole('button', { name: /Settings/i })
      .click();
    await expect(page.locator(`#${ANCHORS.settingsModal}`)).toBeVisible();
    await expect(page).toHaveURL(/settings=open/);

    // Escape closes SettingsModal
    await page.keyboard.press('Escape');
    await expect(page.locator(`#${ANCHORS.settingsModal}`)).toHaveCount(0);

    // Reopen SettingsModal via direct deep-link ?settings=open and close by clicking backdrop outside
    await page.goto('/play?mode=sparring&level=1&settings=open');
    await expect(page.locator(`#${ANCHORS.settingsModal}`)).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(page.locator(`#${ANCHORS.settingsModal}`)).toHaveCount(0);

    // Open SettingsModal again, update timezone + rest days + daily goal, and save via live PATCH /api/me
    await streakPill.click();
    await page
      .locator(`#${ANCHORS.streakHudPopover}`)
      .getByRole('button', { name: /Settings/i })
      .click();
    await expect(page.locator(`#${ANCHORS.settingsModal}`)).toBeVisible();

    await page.locator(`#${ANCHORS.settingsModalTimezone}`).selectOption('Europe/Kyiv');
    await page.locator(`#${ANCHORS.settingsModalRestDays}`).getByRole('button', { name: 'Saturday' }).click();
    await page.locator(`#${ANCHORS.settingsModalDailyGoal}`).fill('30');
    await page.locator(`#${ANCHORS.settingsModal}`).getByRole('button', { name: /Save Schedule/i }).click();

    await expect(page.locator(`#${ANCHORS.settingsModal}`)).toHaveCount(0);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();
  });

  test('switches board theme (9 swatches) & tray/slab frame live in SettingsModal and persists across reload (#93)', async ({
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
    await page.goto('/play?mode=sparring&level=1&settings=open');

    const styleSection = page.locator(`#${ANCHORS.settingsModalBoardStyle}`);
    await expect(styleSection).toBeVisible();
    await expect(styleSection.locator('[data-board-theme-option]')).toHaveCount(9);
    await expect(styleSection.locator('[data-board-frame-option]')).toHaveCount(2);
    await expect(styleSection.locator('[data-board-theme-option="forest"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(styleSection.locator('[data-board-frame-option="tray"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await styleSection.locator('[data-board-theme-option="nordic"]').click();
    await styleSection.locator('[data-board-frame-option="slab"]').click();

    const board = page.locator(`#${ANCHORS.playArenaBoard}`);
    await expect(board).toHaveAttribute('data-board-theme', 'nordic');
    await expect(board).toHaveAttribute('data-board-frame', 'slab');

    await page.keyboard.press('Escape');
    await expect(page.locator(`#${ANCHORS.settingsModal}`)).toHaveCount(0);

    const saved = await page.evaluate(() => ({
      theme: window.localStorage.getItem('jodachess.boardTheme'),
      frame: window.localStorage.getItem('jodachess.boardFrame'),
    }));
    expect(saved).toEqual({ theme: 'nordic', frame: 'slab' });

    await page.reload();
    await expect(board).toHaveAttribute('data-board-theme', 'nordic');
    await expect(board).toHaveAttribute('data-board-frame', 'slab');

    await page.goto('/play?mode=sparring&level=1&settings=open');
    await expect(styleSection).toBeVisible();
    await expect(styleSection.locator('[data-board-theme-option="nordic"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(styleSection.locator('[data-board-frame-option="slab"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await assertZeroOverflowAndBounds(page);

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Switch Language' }).click();
    await page.locator(`#${ANCHORS.streakHudPill}`).click();
    await page
      .locator(`#${ANCHORS.streakHudPopover}`)
      .getByRole('button', { name: /Налаштування/i })
      .click();
    await page.getByRole('tab', { name: /Дошка та гра/i }).click();
    await expect(styleSection.getByText('Стиль дошки')).toBeVisible();
    await expect(styleSection.getByText('Скандинавський сланець')).toBeVisible();
    await expect(styleSection.getByRole('button', { name: '3D-лоток' })).toBeVisible();
    await expect(styleSection.getByRole('button', { name: 'Плита' })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('canonicalizes legacy browser Europe/Kiev timezone and saves via live PATCH /api/me (#86)', async ({
    page,
    request,
  }) => {
    await page.addInitScript(() => {
      const orig = Intl.DateTimeFormat.prototype.resolvedOptions;
      Intl.DateTimeFormat.prototype.resolvedOptions = function () {
        const res = orig.call(this);
        return { ...res, timeZone: 'Europe/Kiev' };
      };
    });

    await page.setViewportSize({ width: 844, height: 390 });
    const meLoaded = page.waitForResponse(
      (res) => res.url().includes('/api/me') && res.request().method() === 'GET',
    );
    await page.goto('/profile/badges?settings=open');
    await meLoaded;
    await expect(page.locator(`#${ANCHORS.badgeCabinetSummary}`)).toBeVisible();

    const modal = page.locator(`#${ANCHORS.settingsModal}`);
    await expect(modal).toBeVisible();
    await modal.getByRole('tab', { name: /Schedule/i }).click();

    const tzSelect = page.locator(`#${ANCHORS.settingsModalTimezone}`);
    await expect(tzSelect.locator('option[value="Europe/Kiev"]')).toHaveCount(0);
    await expect(tzSelect.locator('option[value="Europe/Kyiv"]')).toHaveCount(1);

    if ((await tzSelect.inputValue()) !== 'UTC') {
      await tzSelect.selectOption('UTC');
    }

    const detectBtn = modal.getByRole('button', { name: /Use browser \(Europe\/Kyiv\)/i });
    await expect(detectBtn).toBeVisible();
    await detectBtn.click();
    await expect(tzSelect).toHaveValue('Europe/Kyiv');

    const patchPromise = page.waitForResponse(
      (res) => res.url().includes('/api/me') && res.request().method() === 'PATCH',
    );
    await modal.getByRole('button', { name: /Save Schedule/i }).click();
    const patchRes = await patchPromise;
    expect(patchRes.status()).toBe(200);
    const patchJson = (await patchRes.json()) as { settings: { timezone: string } };
    expect(patchJson.settings.timezone).toBe('Europe/Kyiv');

    await expect(modal).toHaveCount(0);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();

    const e2eHeaders = { Authorization: 'Bearer dev:tz-e2e@jodachess.local' };
    const apiOk = await request.patch('/api/me', {
      headers: e2eHeaders,
      data: { settings: { timezone: 'Europe/Kiev' } },
    });
    expect(apiOk.status()).toBe(200);
    const apiOkBody = (await apiOk.json()) as { settings: { timezone: string } };
    expect(apiOkBody.settings.timezone).toBe('Europe/Kyiv');

    const apiBad = await request.patch('/api/me', {
      headers: e2eHeaders,
      data: { settings: { timezone: 'Mars/Olympus' } },
    });
    expect(apiBad.status()).toBe(422);
  });

  test('renders /profile/badges with all 32 badges, filters by family & rank with URL history & EN/UK parity', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/profile/badges');

    await expect(page.locator(`#${ANCHORS.badgeCabinet}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.badgeCabinetSummary}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.badgeCabinetFilters}`)).toBeVisible();

    const cards = page.locator(`#${ANCHORS.badgeCabinetGrid} article[data-badge-id]`);
    await expect(cards).toHaveCount(32);

    // Filter by Family = STREAK_CADENCE (8 badges)
    await page
      .locator(`#${ANCHORS.badgeCabinetFilters}`)
      .getByRole('button', { name: 'Streak & Cadence' })
      .click();
    await expect(page).toHaveURL(/\/profile\/badges\?family=STREAK_CADENCE$/);
    await expect(cards).toHaveCount(8);

    // Filter by Rank = BRONZE (3 badges in STREAK_CADENCE: ACH-ST-01, ACH-ST-02, ACH-ST-08)
    await page
      .locator(`#${ANCHORS.badgeCabinetFilters}`)
      .getByRole('button', { name: 'Bronze' })
      .click();
    await expect(page).toHaveURL(/\/profile\/badges\?family=STREAK_CADENCE&rank=BRONZE$/);
    await expect(cards).toHaveCount(3);

    // Browser Back/Forward parity
    await page.goBack();
    await expect(page).toHaveURL(/\/profile\/badges\?family=STREAK_CADENCE$/);
    await expect(cards).toHaveCount(8);
    await page.goForward();
    await expect(page).toHaveURL(/\/profile\/badges\?family=STREAK_CADENCE&rank=BRONZE$/);
    await expect(cards).toHaveCount(3);

    // Switch to Ukrainian (EN/UK parity)
    await page.getByRole('button', { name: /Switch language/i }).click();
    await expect(page.locator(`#${ANCHORS.badgeCabinet}`)).toContainText('Кабінет відзнак');
    await expect(page.locator(`#${ANCHORS.badgeCabinetGrid}`)).toContainText(
      'Здоровий відпочинок і відновлення',
    );
  });

  test('renders 60-min warning and 90-min credit cap FatigueBanner cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // Intercept /api/gamification/summary to verify 60-min warning banner
    await page.route('**/api/gamification/summary', async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        streak: {
          dailyActiveMinutesToday: number;
          fatigueWarningActive: boolean;
          fatigueCapReachedToday: boolean;
        };
      };
      body.streak.dailyActiveMinutesToday = 64;
      body.streak.fatigueWarningActive = true;
      body.streak.fatigueCapReachedToday = false;
      await route.fulfill({ response, json: body });
    });

    await page.goto('/play?mode=sparring&level=1');
    const warningBanner = page.locator(`#${ANCHORS.fatigueBanner}`);
    await expect(warningBanner).toBeVisible();
    await expect(warningBanner).toHaveAttribute('data-fatigue-level', 'warning');
    await assertZeroOverflowAndBounds(page);

    // Switch interception to 90-min credit cap banner
    await page.unroute('**/api/gamification/summary');
    await page.route('**/api/gamification/summary', async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        streak: {
          dailyActiveMinutesToday: number;
          fatigueWarningActive: boolean;
          fatigueCapReachedToday: boolean;
        };
      };
      body.streak.dailyActiveMinutesToday = 95;
      body.streak.fatigueWarningActive = true;
      body.streak.fatigueCapReachedToday = true;
      await route.fulfill({ response, json: body });
    });

    await page.goto('/profile/badges');
    const capBanner = page.locator(`#${ANCHORS.fatigueBanner}`);
    await expect(capBanner).toBeVisible();
    await expect(capBanner).toHaveAttribute('data-fatigue-level', 'cap');
    await assertZeroOverflowAndBounds(page);
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport bounding-box audit on /profile/badges & Play Arena HUD at ${vp.name} (${vp.width}x${vp.height})`, async ({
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
      await page.goto('/profile/badges');

      if (vp.expectPortraitGuard) {
        await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);
      } else {
        await expect(page.locator(`#${ANCHORS.badgeCabinet}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);

        // Also check SettingsModal open on /profile/badges
        await page.locator(`#${ANCHORS.badgeCabinet}`).getByRole('button', { name: /Settings/i }).click();
        await expect(page.locator(`#${ANCHORS.settingsModal}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);
        await page.keyboard.press('Escape');

        // Also check Play Arena header with StreakHudPill & popover at this viewport
        await page.goto('/play?mode=sparring&level=1');
        await expect(page.locator(`#${ANCHORS.streakHudPill}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);
        await page.locator(`#${ANCHORS.streakHudPill}`).click();
        await expect(page.locator(`#${ANCHORS.streakHudPopover}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }
});
