import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { BOARD_THEME_BY_ID, BOARD_THEMES } from '../src/shared/boardThemes';
import {
  assertEditorialContract,
  assertModalTouchContract,
  assertZeroOverflow,
  NINE_VIEWPORTS,
  openAccountMenu,
  openSettingsFromMenu,
  resetDevProfilePrefs,
} from './navHelpers';

function parseColorChannels(color: string): [number, number, number] {
  const rgbMatch = color.match(/rgba?\((\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)/);
  if (rgbMatch) {
    return [Number(rgbMatch[1]) / 255, Number(rgbMatch[2]) / 255, Number(rgbMatch[3]) / 255];
  }
  const srgbMatch = color.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (srgbMatch) {
    return [Number(srgbMatch[1]), Number(srgbMatch[2]), Number(srgbMatch[3])];
  }
  return [-1, -1, -1];
}

function toLinear(channel: number): number {
  return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function relativeLuminance(color: string): number {
  const [r, g, b] = parseColorChannels(color);
  if (r < 0) {
    return -1;
  }
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function wcagContrast(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

const COLORED_EMOJI_RE =
  /(?:[\u{1F000}-\u{1FFFF}\u{231A}-\u{23FA}\u{2600}-\u{2604}\u{2607}-\u{262F}\u{2631}-\u{2653}\u{2660}-\u{2712}\u{2714}\u{2716}-\u{2738}\u{273A}-\u{27BF}\u{2B50}-\u{2B55}]|\uFE0F)/u;

test.describe('Global Board-Driven Theme Overlays & Gate Screens (#105)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('morphs SettingsModal surface, accent, and mood live across light and dark themes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/play?mode=sparring&level=1&settings=open');

    const modal = page.locator(`#${ANCHORS.settingsModal}`);
    await expect(modal).toBeVisible();

    const cases = [
      { theme: 'forest', mood: 'light', accent: '#2f6b3f', expectLight: true },
      { theme: 'lavender', mood: 'light', accent: '#603294', expectLight: true },
      { theme: 'sand', mood: 'dark', accent: '#e3c26b', expectLight: false },
      { theme: 'obsidian', mood: 'dark', accent: '#cbd5e1', expectLight: false },
    ] as const;

    for (const item of cases) {
      await modal.locator(`[data-board-theme-option="${item.theme}"]`).click();
      await page.waitForTimeout(450);

      const state = await page.evaluate((modalId) => {
        const root = document.documentElement;
        const modalEl = document.getElementById(modalId);
        const modalBg = modalEl ? window.getComputedStyle(modalEl).backgroundColor : '';
        return {
          theme: root.dataset.boardTheme,
          mood: root.dataset.boardMood,
          accent: window.getComputedStyle(root).getPropertyValue('--theme-accent-solid').trim(),
          modalBg,
        };
      }, ANCHORS.settingsModal);

      expect(state.theme).toBe(item.theme);
      expect(state.mood).toBe(item.mood);
      expect(state.accent.toLowerCase()).toBe(item.accent);
      const lum = relativeLuminance(state.modalBg);
      expect(lum, `${item.theme} modalBg=${state.modalBg}`).toBeGreaterThanOrEqual(0);
      if (item.expectLight) {
        expect(lum, `${item.theme} should be light surface`).toBeGreaterThan(0.6);
      } else {
        expect(lum, `${item.theme} should be dark surface`).toBeLessThan(0.35);
      }
      await assertEditorialContract(page, {
        rootSelector: `#${ANCHORS.settingsModal}`,
        hasTopBar: false,
        label: `SettingsModal board ${item.theme}`,
      });
    }

    await modal.getByRole('tab', { name: /schedule/i }).click();
    await expect(modal.locator(`#${ANCHORS.settingsModalSchedulePanel}`)).toBeVisible();
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.settingsModal}`,
      hasTopBar: false,
      label: 'SettingsModal schedule tab',
    });

    // All 9 themes WCAG AA contrast + editorial contract on SettingsModal & ToastBanner
    await page.addStyleTag({
      content: '*, *::before, *::after { transition: none !important; }',
    });
    for (const meta of BOARD_THEMES) {
      await page.evaluate((themeId) => {
        window.localStorage.setItem('jodachess.boardTheme', themeId);
        document.documentElement.dataset.boardTheme = themeId;
        document.documentElement.dataset.boardMood =
          themeId === 'sand' || themeId === 'obsidian' ? 'dark' : 'light';
      }, meta.id);
      const contrastSnap = await page.evaluate((modalId) => {
        const el = document.getElementById(modalId);
        const s = el ? window.getComputedStyle(el) : null;
        return { bg: s?.backgroundColor ?? '', fg: s?.color ?? '' };
      }, ANCHORS.settingsModal);
      expect(
        wcagContrast(contrastSnap.fg, contrastSnap.bg),
        `SettingsModal contrast ${meta.id}`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);

    // Trigger promoted route error toast so we still audit WCAG AA contrast + 0px contract across all 9 themes.
    await page.goto('/scorecard/nonexistent-game');
    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);
    const toast = page.locator(`#${ANCHORS.toastBanner}`);
    await expect(toast).toBeVisible();
    await expect(toast).toHaveClass(/editorial-toast--error/);
    for (const meta of BOARD_THEMES) {
      await page.evaluate((themeId) => {
        document.documentElement.dataset.boardTheme = themeId;
        document.documentElement.dataset.boardMood =
          themeId === 'sand' || themeId === 'obsidian' ? 'dark' : 'light';
      }, meta.id);
      const toastSnap = await page.evaluate((toastId) => {
        const el = document.getElementById(toastId);
        const s = el ? window.getComputedStyle(el) : null;
        return { bg: s?.backgroundColor ?? '', fg: s?.color ?? '' };
      }, ANCHORS.toastBanner);
      expect(
        wcagContrast(toastSnap.fg, toastSnap.bg),
        `ToastBanner contrast ${meta.id}`,
      ).toBeGreaterThanOrEqual(4.5);
      await assertEditorialContract(page, {
        rootSelector: `#${ANCHORS.toastBanner}`,
        hasTopBar: false,
        requireDisplayFont: false,
        label: `ToastBanner ${meta.id}`,
      });
    }
  });

  test('aligns FatigueBanner warning and cap states to editorial 0px contract across light and dark moods', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    for (const level of ['warning', 'cap'] as const) {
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
        body.streak.dailyActiveMinutesToday = level === 'cap' ? 95 : 64;
        body.streak.fatigueWarningActive = true;
        body.streak.fatigueCapReachedToday = level === 'cap';
        await route.fulfill({ response, json: body });
      });

      await page.goto('/profile/badges');
      const banner = page.locator(`#${ANCHORS.fatigueBanner}`);
      await expect(banner).toBeVisible();
      await expect(banner).toHaveAttribute('data-fatigue-level', level);

      for (const themeId of ['forest', 'obsidian', 'sand'] as const) {
        await page.evaluate((id) => {
          document.documentElement.dataset.boardTheme = id;
          document.documentElement.dataset.boardMood =
            id === 'sand' || id === 'obsidian' ? 'dark' : 'light';
        }, themeId);
        await assertEditorialContract(page, {
          rootSelector: `#${ANCHORS.fatigueBanner}`,
          hasTopBar: false,
          label: `FatigueBanner ${level} ${themeId}`,
        });
      }
    }
  });

  test('adapts account menu and streak popovers to active light/dark mood with zero overflow', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'nordic');
    });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/hub');

    // Light mood popovers
    await page.getByRole('button', { name: /account menu/i }).click();
    const accountPopover = page.locator(`#${ANCHORS.accountMenuPopover}`);
    await expect(accountPopover).toBeVisible();
    await page.waitForTimeout(260);
    const accountLightBg = await accountPopover.evaluate(
      (el) => window.getComputedStyle(el).backgroundColor,
    );
    expect(relativeLuminance(accountLightBg)).toBeGreaterThan(0.6);
    await assertZeroOverflow(page);
    await page.keyboard.press('Escape');

    await page.locator(`#${ANCHORS.streakHudPill}`).click();
    const streakPopover = page.locator(`#${ANCHORS.streakHudPopover}`);
    await expect(streakPopover).toBeVisible();
    const streakLightBg = await streakPopover.evaluate(
      (el) => window.getComputedStyle(el).backgroundColor,
    );
    expect(relativeLuminance(streakLightBg)).toBeGreaterThan(0.6);
    await assertZeroOverflow(page);
    await page.keyboard.press('Escape');

    // Switch to dark mood (obsidian) and verify popover polarity flips
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'obsidian');
    });
    await page.reload();
    await page.locator(`#${ANCHORS.streakHudPill}`).click();
    await expect(page.locator(`#${ANCHORS.streakHudPopover}`)).toBeVisible();
    await page.waitForTimeout(260);
    const streakDarkBg = await page
      .locator(`#${ANCHORS.streakHudPopover}`)
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(relativeLuminance(streakDarkBg)).toBeLessThan(0.35);
    await assertZeroOverflow(page);
  });

  test('renders SignInView across all 9 viewports and overlays in portrait with zero overflow', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'berry');
    });
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto('/signin');
    await expect(page.locator(`#${ANCHORS.signinView}`)).toBeVisible();
    await page.waitForTimeout(260);
    const signinBg = await page
      .locator(`#${ANCHORS.signinView}`)
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(signinBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.berry.editorial.bg));
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.signinView}`,
      bottomNav: 'hidden',
      label: '/signin berry 568x320',
    });

    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await expect(page.locator('#portrait-guard')).toHaveCount(0);
      await expect(page.locator(`#${ANCHORS.signinViewCard}`)).toBeVisible();
      await assertEditorialContract(page, {
        rootSelector: `#${ANCHORS.signinView}`,
        bottomNav: 'hidden',
        checkVerticalOverflow: vp.isPortrait || (vp.width === 568 && vp.height === 320),
        label: `/signin berry ${vp.name}`,
      });
    }

    await page.setViewportSize({ width: 320, height: 568 });
    const portraitBg = await page
      .locator(`#${ANCHORS.signinView}`)
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(portraitBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.berry.editorial.bg));
    await assertZeroOverflow(page, { checkVertical: true });

    // Persisted dark theme propagates on portrait SignInView too
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'obsidian');
    });
    await page.reload();
    await expect(page.locator('#portrait-guard')).toHaveCount(0);
    await expect(page.locator(`#${ANCHORS.signinView}`)).toBeVisible();
    await page.waitForTimeout(260);
    const portraitDarkBg = await page
      .locator(`#${ANCHORS.signinView}`)
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(portraitDarkBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.obsidian.editorial.bg));
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.signinView}`,
      bottomNav: 'hidden',
      checkVerticalOverflow: true,
      label: '/signin obsidian 320x568',
    });

    // Portrait (375x667) & SE (320x568) overlays: account menu, streak modal, and SettingsModal
    const flaticonRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('flaticon.com')) {
        flaticonRequests.push(req.url());
      }
    });
    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/hub');
      const menu = await openAccountMenu(page);
      await expect(menu.locator('a.editorial-menu-attribution')).toBeVisible();
      const fontReady = await page.evaluate(async () => {
        await document.fonts.ready;
        return document.fonts.check('16px "uicons-thin-straight"');
      });
      expect(fontReady, `uicons font loaded at ${vp.width}x${vp.height}`).toBe(true);
      const menuEmoji = await page.evaluate(
        (src) => new RegExp(src, 'u').exec(document.body.innerText)?.[0] ?? null,
        COLORED_EMOJI_RE.source,
      );
      expect(menuEmoji, `no emoji in AccountMenu at ${vp.width}x${vp.height}`).toBeNull();
      await assertModalTouchContract(page, `#${ANCHORS.accountMenuPopover}`, {
        label: `AccountMenu ${vp.width}x${vp.height}`,
      });
      await page.mouse.click(4, 4);
      await expect(menu).toHaveCount(0);

      await page.locator(`#${ANCHORS.streakHudPill}`).click();
      await expect(page.locator(`#${ANCHORS.streakHudPopover}`)).toBeVisible();
      await assertModalTouchContract(page, `#${ANCHORS.streakHudPopover}`, {
        label: `StreakModal ${vp.width}x${vp.height}`,
      });
      await page.keyboard.press('Escape');
      await expect(page.locator(`#${ANCHORS.streakHudPopover}`)).toHaveCount(0);

      const modal = await openSettingsFromMenu(page);
      await assertModalTouchContract(page, `#${ANCHORS.settingsModal}`, {
        label: `SettingsBoard ${vp.width}x${vp.height}`,
      });
      await modal.getByRole('tab', { name: /schedule/i }).click();
      await assertModalTouchContract(page, `#${ANCHORS.settingsModal}`, {
        label: `SettingsSchedule ${vp.width}x${vp.height}`,
      });
      await page.keyboard.press('Escape');
      await expect(modal).toHaveCount(0);
    }

    // Verify all 9 themes render Account Menu attribution and clean UIcons across overlays
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/profile/badges');
    for (const meta of BOARD_THEMES) {
      await page.evaluate((themeId) => {
        window.localStorage.setItem('jodachess.boardTheme', themeId);
        document.documentElement.dataset.boardTheme = themeId;
        document.documentElement.dataset.boardMood =
          themeId === 'sand' || themeId === 'obsidian' ? 'dark' : 'light';
      }, meta.id);
      const badgeEmoji = await page.evaluate(
        (src) => new RegExp(src, 'u').exec(document.body.innerText)?.[0] ?? null,
        COLORED_EMOJI_RE.source,
      );
      expect(badgeEmoji, `no emoji on badges ${meta.id}`).toBeNull();
      const menu = await openAccountMenu(page);
      await assertEditorialContract(page, {
        rootSelector: `#${ANCHORS.accountMenuPopover}`,
        hasTopBar: false,
        label: `AccountMenu ${meta.id}`,
      });
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
    }
    expect(flaticonRequests).toEqual([]);
  });
});
