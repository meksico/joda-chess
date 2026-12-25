import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import {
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

function relativeLuminance(color: string): number {
  const [r, g, b] = parseColorChannels(color);
  if (r < 0) {
    return -1;
  }
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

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
      await assertZeroOverflow(page);
    }
  });

  test('adapts account menu and streak popovers to active light/dark mood with zero overflow', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'nordic');
    });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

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
    expect(signinBg).toBe('rgb(243, 217, 228)');
    await assertZeroOverflow(page);

    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await expect(page.locator('#portrait-guard')).toHaveCount(0);
      await expect(page.locator(`#${ANCHORS.signinViewCard}`)).toBeVisible();
      await assertZeroOverflow(page, { checkVertical: vp.isPortrait });
    }

    await page.setViewportSize({ width: 320, height: 568 });
    const portraitBg = await page
      .locator(`#${ANCHORS.signinView}`)
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(portraitBg).toBe('rgb(243, 217, 228)');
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
    expect(portraitDarkBg).toBe('rgb(18, 18, 18)');
    await assertZeroOverflow(page, { checkVertical: true });

    // Portrait (375x667) overlays: account menu, streak popover, and SettingsModal
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/play?mode=sparring&level=1');
    const menu = await openAccountMenu(page);
    await assertZeroOverflow(page, { checkVertical: true });
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    await page.locator(`#${ANCHORS.streakHudPill}`).click();
    await expect(page.locator(`#${ANCHORS.streakHudPopover}`)).toBeVisible();
    await assertZeroOverflow(page, { checkVertical: true });
    await page.keyboard.press('Escape');

    const modal = await openSettingsFromMenu(page);
    await assertZeroOverflow(page, { checkVertical: true });
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
  });
});
