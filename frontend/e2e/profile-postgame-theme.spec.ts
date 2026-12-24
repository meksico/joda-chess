import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';

const LANDSCAPE_VIEWPORTS = [
  { name: 'SE Landscape', width: 568, height: 320 },
  { name: 'Phone Landscape 667', width: 667, height: 375 },
  { name: 'Phone Landscape 844', width: 844, height: 390 },
  { name: 'Tablet Landscape', width: 1024, height: 768 },
  { name: 'Desktop', width: 1280, height: 800 },
] as const;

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

async function seedAnnotatedGame(request: APIRequestContext): Promise<string> {
  const seedRes = await request.post('/api/games', {
    headers: {
      Authorization: 'Bearer dev:player@jodachess.local',
    },
    data: {
      mode: 'rapid_training',
      level: 4,
      timeControl: '15+10',
      result: 'win',
      movesCount: 36,
      pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6',
      scores5d: {
        material: 90,
        tactics: 85,
        calculation: 82,
        kingSafety: 84,
        tempo: 80,
      },
      highlightMove: '16. Nd5!',
      turningPoint: '20. f4!',
      selfReview: {
        unassistedNotes:
          '[Move 12 Check-In Plan] Secure the d5 outpost and prepare f4 kingside expansion.',
        turningPoints: ['endgame_transition'],
        move12Imbalances: ['minor_pieces', 'pawn_structure'],
        variationCount: 3,
        completedBeforeEngine: true,
      },
      durationSec: 600,
    },
  });
  expect(seedRes.status()).toBe(201);
  const seeded = (await seedRes.json()) as { gameId: string };
  return seeded.gameId;
}

async function assertZeroOverflow(page: Page): Promise<void> {
  const audit = await page.evaluate(() => {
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
      outOfBounds,
    };
  });

  expect(
    audit.scrollWidth,
    `scrollWidth=${audit.scrollWidth} > clientWidth=${audit.clientWidth}`,
  ).toBeLessThanOrEqual(audit.clientWidth);
  expect(audit.outOfBounds, JSON.stringify(audit.outOfBounds)).toEqual([]);
}

test.describe('Profile & Post-Game Screens Global Board Theme (#107)', () => {
  test('morphs ScorecardViewShell, RadarChart5D, and SelfReviewPanel live across light and dark themes', async ({
    page,
    request,
  }) => {
    const gameId = await seedAnnotatedGame(request);
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'forest');
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/scorecard/${gameId}`);

    const mainEl = page.locator(`#${ANCHORS.scorecardView}`);
    await expect(mainEl).toBeVisible();
    await expect(page.getByTestId('scorecard-radar-svg')).toBeVisible();
    await page.waitForTimeout(260);

    const lightState = await page.evaluate(
      ({ mainId }) => {
        const root = document.getElementById(mainId);
        const header = root?.querySelector('header');
        const panel = root?.querySelector('.arena-hub-panel');
        const radarPoly = root?.querySelector('[data-testid="scorecard-radar-polygon"]');
        return {
          theme: document.documentElement.dataset.boardTheme,
          mood: document.documentElement.dataset.boardMood,
          mainBg: root ? window.getComputedStyle(root).backgroundColor : '',
          topbarBg: header ? window.getComputedStyle(header).backgroundColor : '',
          panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
          radarStroke: radarPoly ? window.getComputedStyle(radarPoly).stroke : '',
        };
      },
      { mainId: ANCHORS.scorecardView },
    );

    expect(lightState.theme).toBe('forest');
    expect(lightState.mood).toBe('light');
    expect(lightState.mainBg).toBe('rgb(216, 230, 217)');
    expect(lightState.topbarBg).toBe('rgb(11, 14, 20)');
    expect(relativeLuminance(lightState.panelBg)).toBeGreaterThan(0.6);
    expect(lightState.radarStroke).toBe('rgb(47, 107, 63)');

    // Switch live via topbar Settings to obsidian and sand dark themes
    await page.getByRole('button', { name: 'Settings' }).click();
    const modal = page.locator(`#${ANCHORS.settingsModal}`);
    await expect(modal).toBeVisible();

    for (const item of [
      { theme: 'obsidian', moodBg: 'rgb(18, 18, 18)', stroke: 'rgb(203, 213, 225)' },
      { theme: 'sand', moodBg: 'rgb(66, 119, 111)', stroke: 'rgb(227, 194, 107)' },
    ] as const) {
      await modal.locator(`[data-board-theme-option="${item.theme}"]`).click();
      await page.waitForTimeout(260);
      const darkState = await page.evaluate(
        ({ mainId }) => {
          const root = document.getElementById(mainId);
          const panel = root?.querySelector('.arena-hub-panel');
          const radarPoly = root?.querySelector('[data-testid="scorecard-radar-polygon"]');
          return {
            mood: document.documentElement.dataset.boardMood,
            mainBg: root ? window.getComputedStyle(root).backgroundColor : '',
            panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
            radarStroke: radarPoly ? window.getComputedStyle(radarPoly).stroke : '',
          };
        },
        { mainId: ANCHORS.scorecardView },
      );

      expect(darkState.mood).toBe('dark');
      expect(darkState.mainBg).toBe(item.moodBg);
      expect(relativeLuminance(darkState.panelBg)).toBeLessThan(0.35);
      expect(darkState.radarStroke).toBe(item.stroke);
    }

    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    // Switch to Self-Review tab (?tab=review) in dark (sand) and light (lavender) moods
    await page.getByRole('tab', { name: /Self-Review/i }).click();
    await expect(page).toHaveURL(new RegExp(`/scorecard/${gameId}\\?tab=review$`));
    await expect(page.locator(`#${ANCHORS.scorecardViewSelfReview}`)).toBeVisible();
    await page.waitForTimeout(260);
    const reviewDarkPanel = await page
      .locator(`#${ANCHORS.scorecardView} .arena-hub-panel`)
      .first()
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(relativeLuminance(reviewDarkPanel)).toBeLessThan(0.35);
    await assertZeroOverflow(page);

    await page.getByRole('button', { name: 'Settings' }).click();
    await modal.locator('[data-board-theme-option="lavender"]').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);
    const reviewLightPanel = await page
      .locator(`#${ANCHORS.scorecardView} .arena-hub-panel`)
      .first()
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(relativeLuminance(reviewLightPanel)).toBeGreaterThan(0.6);
    await assertZeroOverflow(page);
  });

  test('morphs BadgeCabinetView and AnnotatedDiaryView live across light and dark moods', async ({
    page,
    request,
  }) => {
    await seedAnnotatedGame(request);
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'nordic');
    });
    await page.setViewportSize({ width: 1280, height: 800 });

    // BadgeCabinetView
    await page.goto('/profile/badges');
    const badgesMain = page.locator(`#${ANCHORS.badgeCabinet}`);
    await expect(badgesMain).toBeVisible();
    await expect(page.locator(`#${ANCHORS.badgeCabinetGrid}`)).toBeVisible();
    await expect(page.locator('.arena-rank--bronze').first()).toBeVisible();
    await page.waitForTimeout(260);

    const badgesLight = await page.evaluate(
      ({ mainId }) => {
        const root = document.getElementById(mainId);
        const header = root?.querySelector('header');
        const panel = root?.querySelector('.arena-hub-panel');
        const bronze = root?.querySelector('.arena-rank--bronze');
        return {
          mood: document.documentElement.dataset.boardMood,
          mainBg: root ? window.getComputedStyle(root).backgroundColor : '',
          topbarBg: header ? window.getComputedStyle(header).backgroundColor : '',
          panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
          bronzeBg: bronze ? window.getComputedStyle(bronze).backgroundColor : '',
          bronzeColor: bronze ? window.getComputedStyle(bronze).color : '',
        };
      },
      { mainId: ANCHORS.badgeCabinet },
    );

    expect(badgesLight.mood).toBe('light');
    expect(badgesLight.mainBg).toBe('rgb(211, 227, 243)');
    expect(badgesLight.topbarBg).toBe('rgb(11, 14, 20)');
    expect(relativeLuminance(badgesLight.panelBg)).toBeGreaterThan(0.6);

    await page.getByRole('button', { name: 'Settings' }).click();
    const modal = page.locator(`#${ANCHORS.settingsModal}`);
    await expect(modal).toBeVisible();
    await modal.locator('[data-board-theme-option="obsidian"]').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);

    const badgesDark = await page.evaluate(
      ({ mainId }) => {
        const root = document.getElementById(mainId);
        const panel = root?.querySelector('.arena-hub-panel');
        const bronze = root?.querySelector('.arena-rank--bronze');
        return {
          mood: document.documentElement.dataset.boardMood,
          mainBg: root ? window.getComputedStyle(root).backgroundColor : '',
          panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
          bronzeBg: bronze ? window.getComputedStyle(bronze).backgroundColor : '',
          bronzeColor: bronze ? window.getComputedStyle(bronze).color : '',
        };
      },
      { mainId: ANCHORS.badgeCabinet },
    );

    expect(badgesDark.mood).toBe('dark');
    expect(badgesDark.mainBg).toBe('rgb(18, 18, 18)');
    expect(relativeLuminance(badgesDark.panelBg)).toBeLessThan(0.35);
    expect(badgesDark.bronzeBg).not.toBe(badgesLight.bronzeBg);
    expect(badgesDark.bronzeColor).not.toBe(badgesLight.bronzeColor);
    await assertZeroOverflow(page);

    // AnnotatedDiaryView (switch back to nordic light first, then obsidian dark)
    await page.goto('/profile/diary');
    const diaryMain = page.locator(`#${ANCHORS.annotatedDiary}`);
    await expect(diaryMain).toBeVisible();
    await expect(diaryMain.locator('article').first()).toBeVisible();

    await page.getByRole('button', { name: 'Settings' }).click();
    await modal.locator('[data-board-theme-option="nordic"]').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);

    const diaryLight = await page.evaluate(
      ({ mainId }) => {
        const root = document.getElementById(mainId);
        const header = root?.querySelector('header');
        const panel = root?.querySelector('.arena-hub-panel');
        const select = root?.querySelector('select');
        return {
          mood: document.documentElement.dataset.boardMood,
          mainBg: root ? window.getComputedStyle(root).backgroundColor : '',
          topbarBg: header ? window.getComputedStyle(header).backgroundColor : '',
          panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
          selectBg: select ? window.getComputedStyle(select).backgroundColor : '',
        };
      },
      { mainId: ANCHORS.annotatedDiary },
    );

    expect(diaryLight.mood).toBe('light');
    expect(diaryLight.mainBg).toBe('rgb(211, 227, 243)');
    expect(diaryLight.topbarBg).toBe('rgb(11, 14, 20)');
    expect(relativeLuminance(diaryLight.panelBg)).toBeGreaterThan(0.6);
    expect(relativeLuminance(diaryLight.selectBg)).toBeGreaterThan(0.6);
    await expect(diaryMain.locator('article .arena-card--success').first()).toBeVisible();

    await page.getByRole('button', { name: 'Settings' }).click();
    await modal.locator('[data-board-theme-option="obsidian"]').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);

    const diaryDark = await page.evaluate(
      ({ mainId }) => {
        const root = document.getElementById(mainId);
        const panel = root?.querySelector('.arena-hub-panel');
        const select = root?.querySelector('select');
        return {
          mood: document.documentElement.dataset.boardMood,
          mainBg: root ? window.getComputedStyle(root).backgroundColor : '',
          panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
          selectBg: select ? window.getComputedStyle(select).backgroundColor : '',
        };
      },
      { mainId: ANCHORS.annotatedDiary },
    );

    expect(diaryDark.mood).toBe('dark');
    expect(diaryDark.mainBg).toBe('rgb(18, 18, 18)');
    expect(relativeLuminance(diaryDark.panelBg)).toBeLessThan(0.35);
    expect(relativeLuminance(diaryDark.selectBg)).toBeLessThan(0.35);
    await assertZeroOverflow(page);
  });

  test('maintains zero horizontal overflow across 5 landscape viewports in light and dark moods', async ({
    page,
    request,
  }) => {
    const gameId = await seedAnnotatedGame(request);
    const routes = [
      { path: `/scorecard/${gameId}`, anchor: ANCHORS.scorecardView },
      { path: `/scorecard/${gameId}?tab=review`, anchor: ANCHORS.scorecardViewSelfReview },
      { path: '/profile/badges', anchor: ANCHORS.badgeCabinet },
      { path: '/profile/diary', anchor: ANCHORS.annotatedDiary },
    ] as const;

    for (const theme of ['forest', 'obsidian'] as const) {
      await page.addInitScript((selectedTheme) => {
        window.localStorage.setItem('jodachess.boardTheme', selectedTheme);
      }, theme);

      for (const route of routes) {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(route.path);
        await expect(page.locator(`#${route.anchor}`)).toBeVisible();

        for (const vp of LANDSCAPE_VIEWPORTS) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.waitForTimeout(80);
          await expect(page.locator(`#${route.anchor}`)).toBeVisible();
          await assertZeroOverflow(page);
        }
      }
    }
  });
});
