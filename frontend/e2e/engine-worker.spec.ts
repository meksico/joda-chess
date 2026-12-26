import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';

test.describe('Stockfish 19 WASM Web Worker & Tactical Analyzer E2E', () => {
  test('computes real A/D math and Stockfish WASM best move on Street Sparring', async ({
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

    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    await page.getByRole('button', { name: 'e2' }).click();
    const adPill = page.locator(`#${ANCHORS.playArenaAdPill}`);
    await expect(adPill).toBeVisible();
    await expect(adPill).toContainText(/e2:\s*0A vs 4D/i);

    await page.getByRole('button', { name: /^hint$/i }).click();
    const toast = page.locator(`#${ANCHORS.toastBanner}`);
    await expect(toast).toBeVisible({ timeout: 15000 });
    await expect(toast).toContainText(/Hint:/i);

    await page.getByRole('button', { name: /dismiss notification/i }).click();

    await page.getByTestId('play-mode-switcher-btn').click();
    await page.getByLabel(/select game mode/i).selectOption('rapid:15+10');
    await expect(page).toHaveURL(/mode=rapid_training&tc=15%2B10/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('redirects legacy ?mode=etude links silently to Phase 1 Roadmap', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=etude&id=etude-4');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
    await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
  });
});
