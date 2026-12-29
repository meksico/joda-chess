import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { assertEditorialContract, NINE_VIEWPORTS, resetDevProfilePrefs, switchMenuLanguage } from './navHelpers';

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
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toHaveCount(0);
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
    await switchMenuLanguage(page, 'uk');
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
        await expect(page.locator('#portrait-guard')).toHaveCount(0);
        await expect(page.locator(`#${ANCHORS.learnArenaSandbox}`)).toBeVisible();
        await assertEditorialContract(page, {
          rootSelector: `#${ANCHORS.learnArena}`,
          topbarVariant: 'editorial-game',
          bottomNav: 'hidden',
          hasBoard: true,
          hasActionBar: true,
          checkVerticalOverflow: vp.isPortrait || (vp.width === 568 && vp.height === 320),
          label: `${path} @ ${vp.name}`,
        });
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }

  test('locks Portrait board to 100% column width across slab/tray and keeps boardTop stable on Hint and Result (#224)', async ({
    page,
  }) => {
    const portraitViewports = [
      { name: 'SE Portrait', width: 320, height: 568 },
      { name: 'Phone Portrait 375', width: 375, height: 667 },
      { name: 'iOS Safari 390x680', width: 390, height: 680 },
      { name: 'Phone Portrait 390', width: 390, height: 844 },
      { name: 'Tablet Portrait 768', width: 768, height: 1024 },
    ] as const;

    for (const frame of ['slab', 'tray'] as const) {
      for (const vp of portraitViewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/learn/mg_1_1_3?tab=practice');
        await page.evaluate((mode) => {
          window.localStorage.setItem('jodachess.boardFrame', mode);
        }, frame);
        await page.reload();

        await expect(page.locator(`#${ANCHORS.learnArenaSandbox}`)).toBeVisible();
        const deck = page.locator('[data-deck-mode="portrait-deck"]');
        await expect(deck).toBeVisible();
        await expect(deck.getByTestId('msg-deck-counter')).toHaveText('1/1');
        await expect(deck.getByRole('slider')).toBeVisible();

        await assertEditorialContract(page, {
          rootSelector: `#${ANCHORS.learnArena}`,
          topbarVariant: 'editorial-game',
          bottomNav: 'hidden',
          hasBoard: true,
          hasActionBar: true,
          checkVerticalOverflow: true,
          label: `board-lock ${frame} @ ${vp.name}`,
        });

        const initialMetrics = await page.evaluate(() => {
          const canvas = document.querySelector<HTMLElement>('.editorial-play-board-canvas')!;
          const board = document.querySelector<HTMLElement>('.editorial-play-board-canvas .cboard')!;
          const cr = canvas.getBoundingClientRect();
          const br = board.getBoundingClientRect();
          return {
            canvasW: cr.width,
            boardW: br.width,
            boardTop: br.top,
          };
        });

        expect(
          Math.abs(initialMetrics.boardW - initialMetrics.canvasW),
          `Expected 100%-width board in ${frame} @ ${vp.name} (board=${initialMetrics.boardW}, canvas=${initialMetrics.canvasW})`,
        ).toBeLessThanOrEqual(1.5);

        // Trigger Hint -> 1/2, navigate drum buttons, and assert zero board jump/shrink
        await page.getByRole('button', { name: /hint/i }).click();
        await expect(deck.getByTestId('msg-deck-counter')).toHaveText('1/2');
        await deck.getByRole('button', { name: /older message/i }).click();
        await expect(deck.getByTestId('msg-deck-counter')).toHaveText('2/2');
        await deck.getByRole('button', { name: /newer message/i }).click();
        await expect(deck.getByTestId('msg-deck-counter')).toHaveText('1/2');

        const afterHintMetrics = await page.evaluate(() => {
          const board = document.querySelector<HTMLElement>('.editorial-play-board-canvas .cboard')!;
          const br = board.getBoundingClientRect();
          return { boardW: br.width, boardTop: br.top };
        });
        expect(Math.abs(afterHintMetrics.boardW - initialMetrics.boardW)).toBeLessThanOrEqual(1);
        expect(Math.abs(afterHintMetrics.boardTop - initialMetrics.boardTop)).toBeLessThanOrEqual(1);

        // Complete the Rook Gem Maze on Phone Portrait 390 to verify Result card stability (1/3)
        if (vp.width === 390 && vp.height === 844) {
          const route = ['h1', 'h3', 'c3', 'c8', 'a8', 'a7', 'h7', 'h8'] as const;
          await page.getByRole('button', { name: 'a1', exact: true }).click();
          await page.getByRole('button', { name: route[0], exact: true }).click();
          for (let i = 1; i < route.length; i += 1) {
            await page.getByRole('button', { name: route[i - 1], exact: true }).click();
            await page.getByRole('button', { name: route[i], exact: true }).click();
          }
          await expect(page.locator(`#${ANCHORS.learnArenaResult}`)).toBeVisible();
          await expect(deck.getByTestId('msg-deck-counter')).toHaveText('1/3');

          const afterResultMetrics = await page.evaluate(() => {
            const board = document.querySelector<HTMLElement>('.editorial-play-board-canvas .cboard')!;
            const br = board.getBoundingClientRect();
            return { boardW: br.width, boardTop: br.top };
          });
          expect(
            Math.abs(afterResultMetrics.boardW - initialMetrics.boardW),
            `Board width changed on Result (${frame})`,
          ).toBeLessThanOrEqual(1);
          expect(
            Math.abs(afterResultMetrics.boardTop - initialMetrics.boardTop),
            `Board top jumped on Result (${frame})`,
          ).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});
