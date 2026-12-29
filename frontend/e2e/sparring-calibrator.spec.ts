import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';

test.describe('Street Sparring Calibrator & Blunder Takeback E2E', () => {
  test('plays a Street Sparring move loop with Stockfish WASM and preserves board when cycling Lv1->Lv2->Lv3', async ({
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
    await page.getByRole('button', { name: 'e4' }).click();

    await expect(page.getByRole('button', { name: 'e4' })).toHaveAttribute('data-piece', 'P');
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(/Coach played .* \(Lv1\)/i, {
      timeout: 15000,
    });

    await page.getByTestId('play-mode-switcher-btn').click();
    const levelButton = page.getByRole('button', { name: /cycle difficulty/i });
    await levelButton.click();
    await expect(page).toHaveURL(/mode=sparring&level=2/);
    await expect(levelButton).toHaveText('Lv2');

    await levelButton.click();
    await expect(page).toHaveURL(/mode=sparring&level=3/);
    await expect(levelButton).toHaveText('Lv3');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'e4' })).toHaveAttribute('data-piece', 'P');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('triggers Blunder Alert on Ba6 and restores exact prior FEN on 1-tap Rewind', async ({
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
    await page.goto('/play?mode=sparring&level=3');

    await page.getByRole('button', { name: 'e2' }).click();
    await page.getByRole('button', { name: 'e4' }).click();
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(/Coach played .* \(Lv3\)/i, {
      timeout: 15000,
    });

    await page.getByRole('button', { name: 'f1' }).click();
    await page.getByRole('button', { name: 'a6' }).click();

    const blunderAlert = page.locator(`#${ANCHORS.coachCornerBlunderAlert}`);
    await expect(blunderAlert).toBeVisible({ timeout: 15000 });
    await expect(blunderAlert).toContainText(/Ba6/i);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toHaveCount(0);

    await page.getByRole('button', { name: /^back$/i }).click();
    await expect(blunderAlert).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'f1' })).toHaveAttribute('data-piece', 'B');
    await expect(page.getByRole('button', { name: 'a6' })).not.toHaveAttribute('data-piece', 'B');

    await page.getByRole('button', { name: 'g1' }).click();
    await page.getByRole('button', { name: 'f3' }).click();
    await expect(page.getByRole('button', { name: 'f3' })).toHaveAttribute('data-piece', 'N');
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(/Coach played/i, {
      timeout: 15000,
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('keeps zero horizontal and vertical overflow at 568x320 while Blunder Alert is active', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto('/play?mode=sparring&level=3');

    await page.getByRole('button', { name: 'e2' }).click();
    await page.getByRole('button', { name: 'e4' }).click();
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(/Coach played .* \(Lv3\)/i, {
      timeout: 15000,
    });

    await page.getByRole('button', { name: 'f1' }).click();
    await page.getByRole('button', { name: 'a6' }).click();
    await expect(page.locator(`#${ANCHORS.coachCornerBlunderAlert}`)).toBeVisible({
      timeout: 15000,
    });

    const layout = await page.evaluate(() => {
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
        scrollHeight: document.documentElement.scrollHeight,
        clientHeight: document.documentElement.clientHeight,
        outOfBounds,
      };
    });

    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
    expect(layout.scrollHeight).toBeLessThanOrEqual(layout.clientHeight);
    expect(layout.outOfBounds).toEqual([]);
  });
});
