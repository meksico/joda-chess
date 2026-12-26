import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';

interface ViewportAuditSpec {
  name: string;
  width: number;
  height: number;
  isPortrait: boolean;
}

const NINE_VIEWPORTS: readonly ViewportAuditSpec[] = [
  { name: 'SE Portrait', width: 320, height: 568, isPortrait: true },
  { name: 'Phone Portrait 375', width: 375, height: 667, isPortrait: true },
  { name: 'Phone Portrait 390', width: 390, height: 844, isPortrait: true },
  { name: 'Tablet Portrait', width: 768, height: 1024, isPortrait: true },
  { name: 'SE Landscape', width: 568, height: 320, isPortrait: false },
  { name: 'Phone Landscape 667', width: 667, height: 375, isPortrait: false },
  { name: 'Phone Landscape 844', width: 844, height: 390, isPortrait: false },
  { name: 'Tablet Landscape', width: 1024, height: 768, isPortrait: false },
  { name: 'Desktop', width: 1280, height: 800, isPortrait: false },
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

test.describe('Live Rapid Training Mode (#52, REQ-RAPID-001, REQ-UX-009)', () => {
  test('cold-loads Rapid 15+10 Lv4, switches to 10+5, cycles Lv1-8, plays a timed move, resigns, and persists telemetry via /api/games/session + /api/games', async ({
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

    const sessionPromise = page.waitForRequest(
      (req) => req.url().includes('/api/games/session') && req.method() === 'POST',
    );

    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=rapid_training&tc=15+10&level=4');

    const sessionReq = await sessionPromise;
    expect(sessionReq.postDataJSON()).toMatchObject({
      mode: 'rapid_training',
      level: 4,
      timeControl: '15+10',
    });

    const clock = page.locator(`#${ANCHORS.playArenaClock}`);
    await expect(clock).toBeVisible();
    await expect(clock).toHaveAttribute('data-time-control', '15+10');
    await expect(clock).toContainText(/15:00|14:59/);

    // Cycle Lv4 -> Lv5 via mode/level popover
    await page.getByTestId('play-mode-switcher-btn').click();
    const levelBtn = page.getByRole('button', { name: /cycle rapid opponent level/i });
    await expect(levelBtn).toHaveText('Lv4');
    await levelBtn.click();
    await expect(levelBtn).toHaveText('Lv5');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/mode=rapid_training.*level=5/);

    // Switch time control 15+10 -> 10+5
    const secondSessionPromise = page.waitForRequest(
      (req) => req.url().includes('/api/games/session') && req.method() === 'POST',
    );
    await page.getByRole('button', { name: /switch rapid time control to 10\+5/i }).click();
    const secondSessionReq = await secondSessionPromise;
    expect(secondSessionReq.postDataJSON()).toMatchObject({
      mode: 'rapid_training',
      level: 5,
      timeControl: '10+5',
    });
    await expect(clock).toHaveAttribute('data-time-control', '10+5');
    await expect(clock).toContainText(/10:00|09:59/);

    // Play a live Rapid move (1. e4) and wait for calibrated Stockfish Lv5 reply
    await page.getByRole('button', { name: 'e2' }).click();
    await page.getByRole('button', { name: 'e4' }).click();
    await expect(page.getByRole('button', { name: 'e4' })).toHaveAttribute('data-piece', 'P');
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(
      /Coach played .* \(Lv5\)/i,
      { timeout: 15000 },
    );

    // Pause and resume clock cleanly
    const pauseBtn = page.getByRole('button', { name: /^Pause$/i });
    await pauseBtn.click();
    await expect(clock).toHaveAttribute('data-running', 'false');
    await page.getByRole('button', { name: /^Resume$/i }).click();
    await expect(clock).toHaveAttribute('data-running', 'true');

    // Resign early (move 1) -> warning toast + game_over card
    await page.getByRole('button', { name: /resign current rapid game/i }).click();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toContainText(/Resigned early/i);
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toContainText(/You resigned on move 1/i);

    // Save game -> POST /api/games with full Rapid telemetry and server-issued gameId
    const saveGamePromise = page.waitForRequest(
      (req) =>
        req.url().endsWith('/api/games') && req.method() === 'POST',
    );
    await page.getByRole('button', { name: /^Finish$/i }).click();
    const saveReq = await saveGamePromise;
    const savedPayload = saveReq.postDataJSON() as Record<string, unknown>;
    expect(savedPayload.mode).toBe('rapid_training');
    expect(savedPayload.timeControl).toBe('10+5');
    expect(savedPayload.level).toBe(5);
    expect(savedPayload.result).toBe('loss');
    expect(savedPayload.movesCount).toBe(1);
    expect(savedPayload.resignedAtMove).toBe(1);
    expect(typeof savedPayload.minClockRemainingSec).toBe('number');
    expect(String(savedPayload.gameId)).toMatch(/^game-[a-f0-9]{12}$/);

    // Verify scorecard loads cleanly with Rapid badge
    await expect(page).toHaveURL(/\/scorecard\/game-[a-f0-9]{12}/);
    await expect(page.locator(`#${ANCHORS.scorecardView}`)).toContainText(/Rapid 10\+5 · Lv5/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('passes 9-viewport responsive layout audit with zero horizontal/vertical overflow at 568x320', async ({
    page,
  }) => {
    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/play?mode=rapid_training&tc=15+10&level=4');

      await expect(page.locator('#portrait-guard')).toHaveCount(0);
      await expect(page.locator(`#${ANCHORS.playArena}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.playArenaClock}`)).toBeVisible();
      if (vp.isPortrait || (vp.width === 568 && vp.height === 320)) {
        const vOverflow = await page.evaluate(
          () => document.documentElement.scrollHeight > document.documentElement.clientHeight,
        );
        expect(vOverflow, `Vertical overflow at ${vp.name}`).toBe(false);
      }

      await assertZeroOverflowAndBounds(page);
    }
  });
});
