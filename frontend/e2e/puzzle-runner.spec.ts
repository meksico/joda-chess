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
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();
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
    await page.getByRole('button', { name: /switch language/i }).click();
    await expect(page.getByText(/Діагностичний мікс без підказок/i)).toBeVisible();
    await page.getByRole('button', { name: /змінити мову/i }).click();

    // Solve puzzle 1 (pawn promotion d7->d8)
    await page.getByRole('button', { name: 'd7', exact: true }).click();
    await page.getByRole('button', { name: 'd8', exact: true }).click();
    await expect(page.getByText(/Solved cleanly/i)).toBeVisible();

    // Navigate to Mistake Vault deep link and test Back/Forward parity
    await page.getByRole('button', { name: /Mistake Vault/i }).click();
    await expect(page).toHaveURL(/\/mistake-vault\?moduleId=st_2_4_6/);
    await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/learn\/st_2_4_6\?tab=practice/);
    await expect(page.locator(`#${ANCHORS.learnArenaPuzzle}`)).toBeVisible();

    await page.goForward();
    await expect(page).toHaveURL(/\/mistake-vault\?moduleId=st_2_4_6/);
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
        if (vp.expectPortraitGuard) {
          await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toBeVisible();
        } else {
          await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toHaveCount(0);
          if (path === '/mistake-vault') {
            await expect(page.locator(`#${ANCHORS.mistakeVault}`)).toBeVisible();
          } else {
            await expect(page.locator(`#${ANCHORS.learnArenaPuzzle}`)).toBeVisible();
          }
        }
        await assertZeroOverflowAndBounds(page);

        if (vp.width === 568 && vp.height === 320) {
          const verticalOverflow = await page.evaluate(
            () => document.documentElement.scrollHeight > document.documentElement.clientHeight,
          );
          expect(verticalOverflow, `Vertical overflow on ${path} at 568x320`).toBe(false);
        }
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }
});
