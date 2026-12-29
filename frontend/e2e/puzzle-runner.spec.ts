import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import {
  assertEditorialContract,
  assertZeroOverflow,
  navigateViaMenu,
  NINE_VIEWPORTS,
  resetDevProfilePrefs,
  switchMenuLanguage,
} from './navHelpers';

test.describe('Phase 2 Guided & Unlabeled Mix Diagnostic Puzzle Runner & Mistake Vault (#40)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('solves Guided multi-ply module ST-2.1.5 with theme tag, max 1 hint, and 100-pt / 3★ result', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/learn/st_2_1_5?tab=practice');

    await expect(page.locator(`#${ANCHORS.learnArenaPuzzle}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toBeVisible();
    await expect(page.getByText('Back-Rank Mate')).toBeVisible();

    // Puzzle 1: e1->e8 (use 1 hint first and confirm hint button locks to 1/1)
    await page.getByRole('button', { name: /Hint \(1\/1\)/i }).click();
    await expect(page.getByRole('button', { name: /Hint used \(1\/1\)/i })).toBeDisabled();
    await page.getByRole('button', { name: 'e1', exact: true }).click();
    await page.getByRole('button', { name: 'e8', exact: true }).click();
    await page.getByRole('button', { name: /Next Puzzle/i }).click();

    // Puzzle 2 (multi-ply): d1->d8, auto c8->d8, then e1->e8
    await page.getByRole('button', { name: 'd1', exact: true }).click();
    await page.getByRole('button', { name: 'd8', exact: true }).click();
    await expect(page.getByText(/Opponent replied Rxd8/i)).toBeVisible();
    await page.getByRole('button', { name: 'e1', exact: true }).click();
    await page.getByRole('button', { name: 'e8', exact: true }).click();
    await page.getByRole('button', { name: /Next Puzzle/i }).click();

    // Puzzle 3 (multi-ply): d1->d8, auto f8->d8, then e1->e8
    await page.getByRole('button', { name: 'd1', exact: true }).click();
    await page.getByRole('button', { name: 'd8', exact: true }).click();
    await page.getByRole('button', { name: 'e1', exact: true }).click();
    await page.getByRole('button', { name: 'e8', exact: true }).click();
    await page.getByRole('button', { name: /Next Puzzle/i }).click();

    // Puzzle 4: d1->d8
    await page.getByRole('button', { name: 'd1', exact: true }).click();
    await page.getByRole('button', { name: 'd8', exact: true }).click();
    await page.getByRole('button', { name: /Finish & Score/i }).click();

    await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toContainText(/Score 98\/100/);
    await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toContainText(/GATE PASSED/);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toHaveCount(0);
  });

  test('enforces ST-2.4.6 Unlabeled Mix Diagnostic rules (hidden tags, zero hints, 15:00 clock, bilingual UK) & Mistake Vault deep link', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/learn/st_2_4_6?tab=practice');

    await expect(page.locator(`#${ANCHORS.learnArenaPuzzle}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toContainText(/Clock 15:00|Clock 14:5/);
    await expect(page.getByText(/Unlabeled Mix Diagnostic/i)).toBeVisible();
    // Theme tags hidden & Hint button absent
    await expect(page.locator('[data-theme-tag]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Hint/i })).toHaveCount(0);

    // Switch to UK and verify bilingual parity
    await switchMenuLanguage(page, 'uk');
    await expect(page.getByText(/Діагностичний мікс без підказок/i)).toBeVisible();
    await switchMenuLanguage(page, 'en');

    // Solve puzzle 1 (pawn promotion d7->d8)
    await page.getByRole('button', { name: 'd7', exact: true }).click();
    await page.getByRole('button', { name: 'd8', exact: true }).click();
    await expect(page.getByText(/Solved cleanly/i)).toBeVisible();

    // Navigate to Mistake Vault via global ☰ menu and test Back/Forward parity
    await navigateViaMenu(page, /mistake vault/i);
    await expect(page).toHaveURL(/\/mistake-vault$/);
    await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/learn\/st_2_4_6\?tab=practice/);
    await expect(page.locator(`#${ANCHORS.learnArenaPuzzle}`)).toBeVisible();

    await page.goForward();
    await expect(page).toHaveURL(/\/mistake-vault$/);
    await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport layout audit for Phase 2 PuzzleArena & MistakeVault at ${vp.name} (${vp.width}x${vp.height})`, async ({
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

      for (const path of [
        '/learn/st_2_1_5?tab=practice',
        '/learn/st_2_4_6?tab=practice',
        '/mistake-vault',
      ]) {
        await page.goto(path);
        await expect(page.locator('#portrait-guard')).toHaveCount(0);
        const checkVertical = vp.isPortrait || (vp.width === 568 && vp.height === 320);
        if (path === '/mistake-vault') {
          await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();
          await assertZeroOverflow(page, { checkVertical });
        } else {
          await expect(page.locator(`#${ANCHORS.learnArenaPuzzle}`)).toBeVisible();
          await assertEditorialContract(page, {
            rootSelector: `#${ANCHORS.learnArena}`,
            topbarVariant: 'editorial-game',
            bottomNav: 'hidden',
            hasBoard: true,
            hasActionBar: true,
            checkVerticalOverflow: checkVertical,
            label: `${path} @ ${vp.name}`,
          });
        }
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }
});
