import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';

const LANDSCAPE_VIEWPORTS = [
  { name: 'SE Landscape', width: 568, height: 320 },
  { name: 'Phone Landscape 667', width: 667, height: 375 },
  { name: 'Phone Landscape 844', width: 844, height: 390 },
  { name: 'Tablet Landscape', width: 1024, height: 768 },
  { name: 'Desktop', width: 1280, height: 800 },
] as const;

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

async function assertZeroOverflow(page: Page): Promise<void> {
  const audit = await page.evaluate(() => {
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
    audit.scrollWidth,
    `scrollWidth=${audit.scrollWidth} > clientWidth=${audit.clientWidth}`,
  ).toBeLessThanOrEqual(audit.clientWidth);
  expect(audit.outOfBounds, JSON.stringify(audit.outOfBounds)).toEqual([]);
}

test.describe('Global Board-Driven Theme Overlays & Gate Screens (#105)', () => {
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
      await page.waitForTimeout(260);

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

  test('adapts visual aids, account menu, and streak popovers to active light/dark mood with zero overflow', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'nordic');
    });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    // Light mood popovers
    await page.getByRole('button', { name: /visual aids/i }).click();
    const aidsPopover = page.locator(`#${ANCHORS.visualAidsPopover}`);
    await expect(aidsPopover).toBeVisible();
    await page.waitForTimeout(260);
    const aidsLightBg = await aidsPopover.evaluate(
      (el) => window.getComputedStyle(el).backgroundColor,
    );
    expect(relativeLuminance(aidsLightBg)).toBeGreaterThan(0.6);
    await assertZeroOverflow(page);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /account menu/i }).click();
    const accountPopover = page.locator(`#${ANCHORS.accountMenuPopover}`);
    await expect(accountPopover).toBeVisible();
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

  test('renders SignInView and PortraitGuard on the active board mood canvas with zero overflow', async ({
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

    for (const vp of LANDSCAPE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await expect(page.locator(`#${ANCHORS.signinViewCard}`)).toBeVisible();
      await assertZeroOverflow(page);
    }

    await page.setViewportSize({ width: 320, height: 568 });
    await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toBeVisible();
    const guardBg = await page
      .locator(`#${ANCHORS.portraitGuard}`)
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(guardBg).toBe('rgb(243, 217, 228)');
    await assertZeroOverflow(page);

    // Persisted dark theme propagates to PortraitGuard too
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'obsidian');
    });
    await page.reload();
    await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toBeVisible();
    await page.waitForTimeout(260);
    const guardDarkBg = await page
      .locator(`#${ANCHORS.portraitGuard}`)
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(guardDarkBg).toBe('rgb(18, 18, 18)');
    await assertZeroOverflow(page);
  });
});
