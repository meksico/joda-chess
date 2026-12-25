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

test.describe('Phase 1 Mini-Games Dual-Rule Sandbox Engine (#39)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('solves Rook Gem Maze (MG-1.1.3) around mines, collects all 4 gems, and shows result + toast', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/learn/mg_1_1_3?tab=practice');

    await expect(page.locator(`#${ANCHORS.learnArenaSandbox}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaTimer}`)).toBeVisible();

    // Verify gems and mines rendered on the 8x8 board
    await expect(page.getByRole('button', { name: 'a4', exact: true })).toHaveAttribute(
      'data-mine',
      'true',
    );
    await expect(page.getByRole('button', { name: 'a8', exact: true })).toHaveAttribute(
      'data-gem',
      'true',
    );

    // Selecting Rook on a1 should NOT mark a4 or a8 as legal targets (mine on a4 blocks)
    await page.getByRole('button', { name: 'a1', exact: true }).click();
    await expect(page.getByRole('button', { name: 'a3', exact: true })).toHaveAttribute(
      'data-legal-target',
      'true',
    );
    await expect(page.getByRole('button', { name: 'a4', exact: true })).not.toHaveAttribute(
      'data-legal-target',
      'true',
    );
    await expect(page.getByRole('button', { name: 'a8', exact: true })).not.toHaveAttribute(
      'data-legal-target',
      'true',
    );

    // Optimal 8-move route around mines: a1 -> h1 -> h3 -> c3 -> c8 -> a8 -> a7 -> h7 -> h8
    const route = ['h1', 'h3', 'c3', 'c8', 'a8', 'a7', 'h7', 'h8'] as const;
    // a1 is already selected; click first target then pair clicks
    await page.getByRole('button', { name: route[0], exact: true }).click();
    for (let i = 1; i < route.length; i += 1) {
      await page.getByRole('button', { name: route[i - 1], exact: true }).click();
      await page.getByRole('button', { name: route[i], exact: true }).click();
    }

    await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toContainText(/90\/100/);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();
  });

  test('plays 6x6 micro-chess (MG-1.4.1), 4x8 half-board (MG-1.4.3), scripted pawns (MG-1.1.4), and 8x8 Zero-Hang Boss (MG-1.4.6)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // 1. 6x6 Micro-Chess (MG-1.4.1)
    await page.goto('/learn/mg_1_4_1?tab=practice');
    const board6 = page.locator(`#${ANCHORS.learnArenaBoard}`);
    await expect(board6).toHaveAttribute('data-board-cols', '6');
    await expect(board6).toHaveAttribute('data-board-rows', '6');
    await expect(board6.locator('button')).toHaveCount(36);

    // Los Alamos 6x6 pawn advances 1 step only (b2 -> b3) and receives bot reply
    await page.getByRole('button', { name: 'b2', exact: true }).click();
    await expect(page.getByRole('button', { name: 'b3', exact: true })).toHaveAttribute(
      'data-legal-target',
      'true',
    );
    await expect(page.getByRole('button', { name: 'b4', exact: true })).not.toHaveAttribute(
      'data-legal-target',
      'true',
    );
    await page.getByRole('button', { name: 'b3', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaSandboxStatus}`)).toContainText(/Moves 1/);

    // 2. 4x8 Half-Board (MG-1.4.3, files e..h)
    await page.goto('/learn/mg_1_4_3?tab=practice');
    const board4 = page.locator(`#${ANCHORS.learnArenaBoard}`);
    await expect(board4).toHaveAttribute('data-board-cols', '4');
    await expect(board4).toHaveAttribute('data-board-rows', '8');
    await expect(board4.locator('button')).toHaveCount(32);

    await page.getByRole('button', { name: 'e2', exact: true }).click();
    await page.getByRole('button', { name: 'e4', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaSandboxStatus}`)).toContainText(/Moves 1/);

    // 3. Scripted Advancing Pawns (MG-1.1.4)
    await page.goto('/learn/mg_1_1_4?tab=practice');
    await expect(page.locator(`#${ANCHORS.learnArenaSandbox}`)).toBeVisible();
    await page.getByRole('button', { name: 'd1', exact: true }).click();
    await page.getByRole('button', { name: 'd5', exact: true }).click();
    // Scripted opponent plays a7->a6
    await expect(page.getByRole('button', { name: 'a6', exact: true })).toHaveAttribute(
      'data-piece',
      'p',
    );

    // 4. 8x8 Zero-Hang Boss Gate (MG-1.4.6) + UK bilingual parity
    await page.goto('/learn/mg_1_4_6?tab=practice');
    await expect(page.locator(`#${ANCHORS.learnArenaSandboxStatus}`)).toContainText(/Gauntlet 0\/30/);
    await expect(page.getByText(/Streak 0\/3/i)).toBeVisible();
    await page.getByRole('button', { name: /switch language/i }).click();
    await expect(page.getByText(/Серія 0\/3/i)).toBeVisible();
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport layout audit for 8x8, 6x6 & 4x8 sandboxes at ${vp.name} (${vp.width}x${vp.height})`, async ({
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
        '/learn/mg_1_1_3?tab=practice',
        '/learn/mg_1_4_1?tab=practice',
        '/learn/mg_1_4_3?tab=practice',
      ]) {
        await page.goto(path);
        if (vp.expectPortraitGuard) {
          await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toBeVisible();
        } else {
          await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toHaveCount(0);
          await expect(page.locator(`#${ANCHORS.learnArenaSandbox}`)).toBeVisible();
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
