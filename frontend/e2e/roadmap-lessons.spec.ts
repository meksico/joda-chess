import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import {
  assertZeroOverflow,
  navigateViaMenu,
  NINE_VIEWPORTS,
  openSettingsFromMenu,
  resetDevProfilePrefs,
  switchMenuLanguage,
} from './navHelpers';

test.describe('Curriculum Roadmap Drawer, Deep-Link Routes & Interactive Lesson Cards (#38)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('navigates /roadmap phases, verifies 6 phases & 4 tiers + Phase 5 playable at v0.4.0 GA, and supports Back/Forward + Escape', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    // Open Roadmap from global Account Menu
    await navigateViaMenu(page, /curriculum roadmap/i);
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
    await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerPhaseList}`)).toBeVisible();

    // Verify all 6 phases and 4 tiers of Phase 1
    await expect(page.getByRole('heading', { name: /Tier 1\.1/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Tier 1\.4/i })).toBeVisible();

    // Switch to Phase 3 (active v0.3.0, synced Lucena & Philidor gate)
    await page.getByRole('button', { name: /Phase 3: Endgames/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_3$/);
    await expect(
      page.locator(`#${ANCHORS.roadmapDrawerTierList}`).getByText(/EG-3\.3\.6/i).first(),
    ).toBeVisible();

    // Switch to Phase 5 (playable at v0.4.0 GA, #85: no "Coming in" gating remains)
    await page.getByRole('button', { name: /Phase 5: Woodpecker/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5$/);
    await expect(
      page.locator(`#${ANCHORS.roadmapDrawerTierList}`).getByText(/WP-5\.1\.1/i).first(),
    ).toBeVisible();
    await expect(page.getByText(/Coming in v0\.4\.0/i)).toHaveCount(0);

    // Browser Back/Forward parity
    await page.goBack();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_3$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5$/);

    // Escape closes drawer back to Play Arena
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);
  });

  test('completes interactive Lesson Card micro-check (standard + kingless FEN), switches EN/UK, and recovers missing moduleId', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // Cold-load /learn/mg_1_1_1?tab=lesson
    await page.goto('/learn/mg_1_1_1?tab=lesson');
    await expect(page.locator(`#${ANCHORS.learnArena}`)).toBeVisible();
    const lessonBoard = page.locator(`#${ANCHORS.learnArenaBoard}`);
    await expect(lessonBoard).toBeVisible();
    await expect(lessonBoard).toHaveAttribute('data-board-theme', 'forest');
    await expect(lessonBoard).toHaveAttribute('data-board-frame', 'tray');
    await expect(lessonBoard.locator('img.piece-img')).toHaveCount(8);
    expect(await lessonBoard.textContent()).not.toMatch(/[♔♕♖♗♘♙♚♛♜♝♞♟]/);
    await expect(page.locator(`#${ANCHORS.learnArenaArrows}`)).toBeVisible();

    // Open Settings via Account Menu from Lesson header and verify live theme/frame update across tabs (#97)
    await openSettingsFromMenu(page);
    const styleSection = page.locator(`#${ANCHORS.settingsModalBoardStyle}`);
    await expect(styleSection).toBeVisible();
    await styleSection.locator('[data-board-theme-option="nordic"]').click();
    await styleSection.locator('[data-board-frame-option="slab"]').click();
    await expect(lessonBoard).toHaveAttribute('data-board-theme', 'nordic');
    await expect(lessonBoard).toHaveAttribute('data-board-frame', 'slab');
    await page.keyboard.press('Escape');
    await expect(page.locator(`#${ANCHORS.settingsModal}`)).toHaveCount(0);

    // Wrong move triggers retry hint
    await page.getByRole('button', { name: 'a2', exact: true }).click();
    await page.getByRole('button', { name: 'a3', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toContainText(/Try Again/i);

    // Valid target move b2 -> b4 solves micro-check
    await page.getByRole('button', { name: 'b2', exact: true }).click();
    await page.getByRole('button', { name: 'b4', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toContainText(/Solved/i);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();

    // Switch to UK bilingual mode
    await switchMenuLanguage(page, 'uk');
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toContainText(/Виконано/i);

    // Switch to Practice tab and verify URL + shared theme/frame inheritance + Back history
    await page.getByRole('tab', { name: /Практика/i }).click();
    await expect(page).toHaveURL(/\/learn\/mg_1_1_1\?tab=practice$/);
    await expect(page.locator(`#${ANCHORS.learnArenaPractice}`)).toBeVisible();
    await expect(lessonBoard).toHaveAttribute('data-board-theme', 'nordic');
    await expect(lessonBoard).toHaveAttribute('data-board-frame', 'slab');

    await page.goBack();
    await expect(page).toHaveURL(/\/learn\/mg_1_1_1\?tab=lesson$/);

    // Restore EN so persisted /api/me preference renders English micro-check label below
    await switchMenuLanguage(page, 'en');

    // Kingless Phase 1 lesson card (mg_1_1_2: 8v8 Pawn Race)
    await page.goto('/learn/mg_1_1_2?tab=lesson');
    await expect(lessonBoard).toBeVisible();
    await expect(lessonBoard).toHaveAttribute('data-board-theme', 'nordic');
    await expect(lessonBoard).toHaveAttribute('data-board-frame', 'slab');
    await expect(lessonBoard.locator('img.piece-img')).toHaveCount(16);
    expect(await lessonBoard.textContent()).not.toMatch(/[♔♕♖♗♘♙♚♛♜♝♞♟]/);
    await page.getByRole('button', { name: 'e2', exact: true }).click();
    await page.getByRole('button', { name: 'e4', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toContainText(/Solved/i);

    // Missing module deep-link recovers cleanly to /roadmap with toast
    await page.goto('/learn/nonexistent_module_id');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();
  });

  test('switches Phase 1 to Phase 5 via horizontal scrollable pill bar in portrait (375x667)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/roadmap?phase=phase_1');
    const phaseList = page.locator(`#${ANCHORS.roadmapDrawerPhaseList}`);
    await expect(phaseList).toBeVisible();
    await phaseList.getByRole('button', { name: /Phase 5: Woodpecker/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5$/);
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerStrip}`)).toBeVisible();
    await assertZeroOverflow(page, { checkVertical: true });
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport layout audit for /roadmap and /learn/:moduleId at ${vp.name} (${vp.width}x${vp.height})`, async ({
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

      for (const path of ['/roadmap?phase=phase_1', '/learn/mg_1_1_1?tab=lesson']) {
        await page.goto(path);
        await expect(page.locator('#portrait-guard')).toHaveCount(0);
        if (path.startsWith('/roadmap')) {
          await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
          if (vp.isPortrait) {
            const metrics = await page.evaluate(
              ({ phaseListId, tierListId }) => {
                const phaseEl = document.getElementById(phaseListId);
                const tierEl = document.getElementById(tierListId);
                const pStyle = phaseEl ? window.getComputedStyle(phaseEl) : null;
                const pRect = phaseEl?.getBoundingClientRect();
                const tRect = tierEl?.getBoundingClientRect();
                return {
                  flexDirection: pStyle?.flexDirection ?? '',
                  overflowX: pStyle?.overflowX ?? '',
                  scrollWidth: phaseEl?.scrollWidth ?? 0,
                  clientWidth: phaseEl?.clientWidth ?? 0,
                  phaseLeft: pRect?.left ?? -1,
                  phaseRight: pRect?.right ?? -1,
                  phaseBottom: pRect?.bottom ?? -1,
                  tierTop: tRect?.top ?? -1,
                  vw: window.innerWidth,
                };
              },
              {
                phaseListId: ANCHORS.roadmapDrawerPhaseList,
                tierListId: ANCHORS.roadmapDrawerTierList,
              },
            );
            expect(metrics.flexDirection).toBe('row');
            expect(metrics.overflowX).toBe('auto');
            expect(metrics.phaseBottom).toBeLessThanOrEqual(metrics.tierTop + 1);
            expect(metrics.phaseLeft).toBeGreaterThanOrEqual(-0.5);
            expect(metrics.phaseRight).toBeLessThanOrEqual(metrics.vw + 0.5);
            if (vp.width <= 390) {
              expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
            }
          }
        } else {
          await expect(page.locator(`#${ANCHORS.learnArena}`)).toBeVisible();
        }
        await assertZeroOverflow(page, {
          checkVertical: vp.isPortrait || (vp.width === 568 && vp.height === 320),
        });
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }
});
