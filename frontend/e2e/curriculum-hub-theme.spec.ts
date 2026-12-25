import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { assertZeroOverflow, NINE_VIEWPORTS, openSettingsFromMenu } from './navHelpers';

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

test.describe('Curriculum Hub Screens Global Board Theme (#106)', () => {
  test('morphs RoadmapView live across light and dark themes including Phase 6 color tiers', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'forest');
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/roadmap?phase=phase_1');

    const rootMain = page.locator(`#${ANCHORS.roadmapDrawer}`);
    await expect(rootMain).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerPhaseList}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerTierList}`)).toBeVisible();
    await page.waitForTimeout(260);

    const lightState = await page.evaluate(
      ({ mainId, railId, tierId }) => {
        const mainEl = document.getElementById(mainId);
        const railEl = document.getElementById(railId);
        const tierEl = document.getElementById(tierId);
        const headerEl = mainEl?.querySelector('header');
        return {
          theme: document.documentElement.dataset.boardTheme,
          mood: document.documentElement.dataset.boardMood,
          mainBg: mainEl ? window.getComputedStyle(mainEl).backgroundColor : '',
          topbarBg: headerEl ? window.getComputedStyle(headerEl).backgroundColor : '',
          railBg: railEl ? window.getComputedStyle(railEl).backgroundColor : '',
          tierBg: tierEl ? window.getComputedStyle(tierEl).backgroundColor : '',
        };
      },
      {
        mainId: ANCHORS.roadmapDrawer,
        railId: ANCHORS.roadmapDrawerPhaseList,
        tierId: ANCHORS.roadmapDrawerTierList,
      },
    );

    expect(lightState.theme).toBe('forest');
    expect(lightState.mood).toBe('light');
    expect(lightState.mainBg).toBe('rgb(216, 230, 217)');
    expect(lightState.topbarBg).toBe('rgb(11, 14, 20)');
    expect(relativeLuminance(lightState.railBg)).toBeGreaterThan(0.6);
    expect(relativeLuminance(lightState.tierBg)).toBeGreaterThan(0.6);

    // Switch live via Account Menu -> Settings to obsidian & sand dark themes
    const modal = await openSettingsFromMenu(page);
    await expect(modal).toBeVisible();

    for (const item of [
      { theme: 'obsidian', moodBg: 'rgb(18, 18, 18)', accent: '#cbd5e1' },
      { theme: 'sand', moodBg: 'rgb(66, 119, 111)', accent: '#e3c26b' },
    ] as const) {
      await modal.locator(`[data-board-theme-option="${item.theme}"]`).click();
      await page.waitForTimeout(260);
      const darkState = await page.evaluate(
        ({ mainId, railId, tierId }) => {
          const mainEl = document.getElementById(mainId);
          const railEl = document.getElementById(railId);
          const tierEl = document.getElementById(tierId);
          return {
            mood: document.documentElement.dataset.boardMood,
            accent: window.getComputedStyle(document.documentElement).getPropertyValue('--theme-accent-solid').trim(),
            mainBg: mainEl ? window.getComputedStyle(mainEl).backgroundColor : '',
            railBg: railEl ? window.getComputedStyle(railEl).backgroundColor : '',
            tierBg: tierEl ? window.getComputedStyle(tierEl).backgroundColor : '',
          };
        },
        {
          mainId: ANCHORS.roadmapDrawer,
          railId: ANCHORS.roadmapDrawerPhaseList,
          tierId: ANCHORS.roadmapDrawerTierList,
        },
      );

      expect(darkState.mood).toBe('dark');
      expect(darkState.accent.toLowerCase()).toBe(item.accent);
      expect(darkState.mainBg).toBe(item.moodBg);
      expect(relativeLuminance(darkState.railBg)).toBeLessThan(0.35);
      expect(relativeLuminance(darkState.tierBg)).toBeLessThan(0.35);
    }

    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    // Verify Phase 6 Orange / Blue / Green color-tier groups in dark (sand) & light (lavender) moods
    await page.getByRole('button', { name: /Phase 6:/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_6$/);
    await expect(page.locator('[data-color-tier-group="Orange"]')).toBeVisible();
    await expect(page.locator('[data-color-tier-group="Blue"]')).toBeVisible();
    await expect(page.locator('[data-color-tier-group="Green"]')).toBeVisible();
    await assertZeroOverflow(page);

    await openSettingsFromMenu(page);
    await modal.locator('[data-board-theme-option="lavender"]').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);
    const p6LightBg = await page.locator(`#${ANCHORS.roadmapDrawerTierList}`).evaluate((el) =>
      window.getComputedStyle(el).backgroundColor,
    );
    expect(relativeLuminance(p6LightBg)).toBeGreaterThan(0.6);
    await assertZeroOverflow(page);
  });

  test('redirects /woodpecker?cycle=6 to unified Phase 5 Roadmap and morphs live across light and dark moods (#115)', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'nordic');
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/woodpecker?cycle=6');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5&cycle=6$/);

    const rootMain = page.locator(`#${ANCHORS.roadmapDrawer}`);
    await expect(rootMain).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerStrip}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerCycles}`)).toBeVisible();
    await expect(page.getByTestId('woodpecker-strk06-badge')).toBeVisible();
    await expect(page.locator('[data-compression-bar="6"]')).toBeVisible();
    await page.waitForTimeout(260);

    const lightState = await page.evaluate(
      ({ mainId, railId }) => {
        const mainEl = document.getElementById(mainId);
        const railEl = document.getElementById(railId);
        const headerEl = mainEl?.querySelector('header');
        return {
          mood: document.documentElement.dataset.boardMood,
          mainBg: mainEl ? window.getComputedStyle(mainEl).backgroundColor : '',
          topbarBg: headerEl ? window.getComputedStyle(headerEl).backgroundColor : '',
          railBg: railEl ? window.getComputedStyle(railEl).backgroundColor : '',
        };
      },
      {
        mainId: ANCHORS.roadmapDrawer,
        railId: ANCHORS.roadmapDrawerPhaseList,
      },
    );

    expect(lightState.mood).toBe('light');
    expect(lightState.mainBg).toBe('rgb(211, 227, 243)');
    expect(lightState.topbarBg).toBe('rgb(11, 14, 20)');
    expect(relativeLuminance(lightState.railBg)).toBeGreaterThan(0.6);

    const modal = await openSettingsFromMenu(page);
    await expect(modal).toBeVisible();
    await modal.locator('[data-board-theme-option="obsidian"]').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);

    const darkState = await page.evaluate(
      ({ mainId, railId }) => {
        const mainEl = document.getElementById(mainId);
        const railEl = document.getElementById(railId);
        return {
          mood: document.documentElement.dataset.boardMood,
          mainBg: mainEl ? window.getComputedStyle(mainEl).backgroundColor : '',
          railBg: railEl ? window.getComputedStyle(railEl).backgroundColor : '',
        };
      },
      {
        mainId: ANCHORS.roadmapDrawer,
        railId: ANCHORS.roadmapDrawerPhaseList,
      },
    );

    expect(darkState.mood).toBe('dark');
    expect(darkState.mainBg).toBe('rgb(18, 18, 18)');
    expect(relativeLuminance(darkState.railBg)).toBeLessThan(0.35);
    await assertZeroOverflow(page);
  });

  test('maintains zero horizontal overflow across all 9 viewports in light and dark moods', async ({
    page,
  }) => {
    const routes = [
      { path: '/roadmap?phase=phase_1', anchor: ANCHORS.roadmapDrawer },
      { path: '/roadmap?phase=phase_5&cycle=6', anchor: ANCHORS.roadmapDrawer },
      { path: '/roadmap?phase=phase_6', anchor: ANCHORS.roadmapDrawer },
    ] as const;

    for (const theme of ['forest', 'obsidian'] as const) {
      await page.addInitScript((selectedTheme) => {
        window.localStorage.setItem('jodachess.boardTheme', selectedTheme);
      }, theme);

      for (const route of routes) {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(route.path);
        await expect(page.locator(`#${route.anchor}`)).toBeVisible();

        for (const vp of NINE_VIEWPORTS) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.waitForTimeout(80);
          await expect(page.locator('#portrait-guard')).toHaveCount(0);
          await expect(page.locator(`#${route.anchor}`)).toBeVisible();
          if (vp.isPortrait) {
            const pillStyle = await page
              .locator(`#${ANCHORS.roadmapDrawerPhaseList}`)
              .evaluate((el) => {
                const s = window.getComputedStyle(el);
                return { flexDirection: s.flexDirection, overflowX: s.overflowX };
              });
            expect(pillStyle.flexDirection).toBe('row');
            expect(pillStyle.overflowX).toBe('auto');
          }
          await assertZeroOverflow(page, { checkVertical: vp.isPortrait });
        }
      }
    }
  });
});
