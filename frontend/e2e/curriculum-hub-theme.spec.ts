import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { BOARD_THEME_BY_ID, type BoardThemeId } from '../src/shared/boardThemes';
import {
  assertModalTouchContract,
  assertZeroOverflow,
  NINE_VIEWPORTS,
  openSettingsFromMenu,
} from './navHelpers';

function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

async function readEditorialState(page: import('@playwright/test').Page) {
  return page.evaluate((mainId) => {
    const mainEl = document.getElementById(mainId);
    const headerEl = mainEl?.querySelector('header');
    const ctaEl = mainEl?.querySelector('.editorial-roadmap-cta');
    return {
      theme: document.documentElement.dataset.boardTheme,
      mood: document.documentElement.dataset.boardMood,
      mainBg: mainEl ? window.getComputedStyle(mainEl).backgroundColor : '',
      topbarBg: headerEl ? window.getComputedStyle(headerEl).backgroundColor : '',
      ctaBg: ctaEl ? window.getComputedStyle(ctaEl).backgroundColor : '',
      ctaRadius: ctaEl ? window.getComputedStyle(ctaEl).borderRadius : '',
    };
  }, ANCHORS.roadmapDrawer);
}

test.describe('Curriculum Hub Editorial 3D Roadmap Theme Morphing (#106, #138)', () => {
  test('morphs RoadmapView live across light and dark editorial themes including Phase 6 book tabs & graduation drawer', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'forest');
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/roadmap?phase=phase_1');

    await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapZigzagViewport}`)).toBeVisible();
    await page.waitForTimeout(260);

    const forestMeta = BOARD_THEME_BY_ID.forest;
    const lightState = await readEditorialState(page);
    expect(lightState.theme).toBe('forest');
    expect(lightState.mood).toBe('light');
    expect(lightState.mainBg).toBe(hexToRgbString(forestMeta.editorial.bg));
    expect(lightState.topbarBg).toBe(hexToRgbString(forestMeta.editorial.bg));
    expect(lightState.ctaBg).toBe(hexToRgbString(forestMeta.editorial.accent));
    expect(lightState.ctaRadius).toBe('0px');

    const modal = await openSettingsFromMenu(page);
    await expect(modal).toBeVisible();

    for (const themeId of ['obsidian', 'sand'] as readonly BoardThemeId[]) {
      const meta = BOARD_THEME_BY_ID[themeId];
      await modal.locator(`[data-board-theme-option="${themeId}"]`).click();
      await page.waitForTimeout(260);
      const state = await readEditorialState(page);
      expect(state.mood).toBe('dark');
      expect(state.mainBg).toBe(hexToRgbString(meta.editorial.bg));
      expect(state.topbarBg).toBe(hexToRgbString(meta.editorial.bg));
      expect(state.ctaBg).toBe(hexToRgbString(meta.editorial.accent));
      expect(state.ctaRadius).toBe('0px');
    }

    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    // Switch to Phase 6 via Phase Switcher modal and verify Orange/Blue/Green tabs + Graduation modal
    await page.getByTestId('roadmap-phase-switcher-btn').click();
    await assertModalTouchContract(page, `#${ANCHORS.roadmapDrawerPhaseList}`, {
      label: 'PhaseSwitcherModal',
    });
    await page.getByRole('button', { name: /Phase 6:/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_6$/);
    await expect(page.getByTestId('phase6-color-tier-strip')).toBeVisible();
    await page.getByTestId('yusupov-graduation-toggle').click();
    await assertModalTouchContract(page, `#${ANCHORS.roadmapGraduationDrawer}`, {
      label: 'GraduationModal',
    });
    await expect(page.locator('[data-color-tier-group="Orange"]')).toBeVisible();
    await expect(page.locator('[data-color-tier-group="Blue"]')).toBeVisible();
    await expect(page.locator('[data-color-tier-group="Green"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator(`#${ANCHORS.roadmapGraduationDrawer}`)).toHaveCount(0);
    await assertZeroOverflow(page);

    await openSettingsFromMenu(page);
    await modal.locator('[data-board-theme-option="lavender"]').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);
    const lavenderState = await readEditorialState(page);
    expect(lavenderState.mainBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.lavender.editorial.bg));
    await assertZeroOverflow(page);
  });

  test('redirects /woodpecker?cycle=6 to unified Phase 5 Roadmap and morphs strip & drawer across themes (#115, #138)', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'nordic');
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/woodpecker?cycle=6');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5&cycle=6$/);

    await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerStrip}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerCycles}`)).toBeVisible();
    await page.getByTestId('woodpecker-drawer-toggle').click();
    await expect(page.getByTestId('woodpecker-strk06-badge')).toBeVisible();
    await expect(page.locator('[data-compression-bar="6"]')).toBeVisible();
    await assertModalTouchContract(page, `#${ANCHORS.roadmapWoodpeckerDrawer}`, {
      label: 'WoodpeckerModal 1280x800',
    });
    await page.keyboard.press('Escape');
    await expect(page.locator(`#${ANCHORS.roadmapWoodpeckerDrawer}`)).toHaveCount(0);
    await page.waitForTimeout(260);

    const nordicState = await readEditorialState(page);
    expect(nordicState.mood).toBe('light');
    expect(nordicState.mainBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.nordic.editorial.bg));
    expect(nordicState.topbarBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.nordic.editorial.bg));

    const modal = await openSettingsFromMenu(page);
    await modal.locator('[data-board-theme-option="obsidian"]').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);

    const obsState = await readEditorialState(page);
    expect(obsState.mood).toBe('dark');
    expect(obsState.mainBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.obsidian.editorial.bg));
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
          await assertZeroOverflow(page, { checkVertical: vp.isPortrait });
        }
      }
    }
  });
});
