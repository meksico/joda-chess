import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { BOARD_THEMES } from '../src/shared/boardThemes';

const PORTRAIT_VIEWPORTS = [
  { name: 'SE Portrait', width: 320, height: 568 },
  { name: 'Phone Portrait 375', width: 375, height: 667 },
  { name: 'Phone Portrait 390', width: 390, height: 844 },
] as const;

const LANDSCAPE_VIEWPORTS = [
  { name: 'SE Landscape', width: 568, height: 320 },
  { name: 'Phone Landscape 667', width: 667, height: 375 },
  { name: 'Phone Landscape 844', width: 844, height: 390 },
  { name: 'Phone Landscape 915', width: 915, height: 412 },
  { name: 'Tablet Landscape', width: 1024, height: 768 },
  { name: 'Desktop', width: 1280, height: 800 },
] as const;

function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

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

function toLinear(channel: number): number {
  return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function relativeLuminance(color: string): number {
  const [r, g, b] = parseColorChannels(color);
  if (r < 0) {
    return -1;
  }
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function wcagContrast(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

async function seedAdminFeedbackData(request: APIRequestContext): Promise<string> {
  const headers = { Authorization: 'Bearer dev:player@jodachess.local' };
  const gameRes = await request.post('/api/games', {
    headers,
    data: {
      mode: 'rapid_training',
      level: 4,
      timeControl: '15+10',
      result: 'win',
      movesCount: 28,
      pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6',
      scores5d: { material: 88, tactics: 84, calculation: 80, kingSafety: 86, tempo: 82 },
      highlightMove: '3. Bb5',
      turningPoint: '2... Nc6',
      selfReview: {
        unassistedNotes: 'Pressured e5 cleanly after Nc6.',
        turningPoints: ['opening_transition'],
        move12Imbalances: ['minor_pieces'],
        variationCount: 2,
        completedBeforeEngine: true,
      },
      durationSec: 480,
    },
  });
  expect(gameRes.status()).toBe(201);
  const { gameId } = (await gameRes.json()) as { gameId: string };

  const rx1 = await request.post('/api/feedback/reaction', {
    headers,
    data: {
      gameId,
      fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
      moveSan: 'Bb5',
      persona: 'academy',
      lang: 'en',
      coachText: 'Pin pressure against e5 defender.',
      reaction: 'helpful',
    },
  });
  expect(rx1.status()).toBe(201);

  const rx2 = await request.post('/api/feedback/reaction', {
    headers,
    data: {
      gameId,
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      moveSan: 'Nc6',
      persona: 'hustler',
      lang: 'en',
      coachText: 'Defender jumps in.',
      reaction: 'confusing',
    },
  });
  expect(rx2.status()).toBe(201);

  const pulseRes = await request.post('/api/feedback/pulse', {
    headers,
    data: {
      gameId,
      rating: 'just_right',
      note: 'Great pace across all themes!',
    },
  });
  expect(pulseRes.status()).toBe(201);
  return gameId;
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

test.describe('Full-App 9-Theme & 9-Viewport Global Theme Audit (#108)', () => {
  test('morphs AdminFeedbackShell live across light and dark moods with exact accents', async ({
    page,
    request,
  }) => {
    await seedAdminFeedbackData(request);
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'forest');
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/feedback?filter=all');

    const root = page.locator(`#${ANCHORS.adminFeedback}`);
    await expect(root).toBeVisible();
    await expect(page.getByTestId('kpi-total-events')).toBeVisible();
    await page.waitForTimeout(260);

    const light = await page.evaluate(
      ({ mainId }) => {
        const el = document.getElementById(mainId);
        const header = el?.querySelector('header');
        const panel = el?.querySelector('.arena-hub-panel');
        const input = el?.querySelector('.arena-input');
        const primary = el?.querySelector('.arena-btn--primary');
        return {
          theme: document.documentElement.dataset.boardTheme,
          mood: document.documentElement.dataset.boardMood,
          mainBg: el ? window.getComputedStyle(el).backgroundColor : '',
          topbarBg: header ? window.getComputedStyle(header).backgroundColor : '',
          panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
          inputBg: input ? window.getComputedStyle(input).backgroundColor : '',
          primaryBg: primary ? window.getComputedStyle(primary).backgroundColor : '',
          primaryFg: primary ? window.getComputedStyle(primary).color : '',
        };
      },
      { mainId: ANCHORS.adminFeedback },
    );

    expect(light.theme).toBe('forest');
    expect(light.mood).toBe('light');
    expect(light.mainBg).toBe('rgb(216, 230, 217)');
    expect(light.topbarBg).toBe('rgb(11, 14, 20)');
    expect(relativeLuminance(light.panelBg)).toBeGreaterThan(0.6);
    expect(relativeLuminance(light.inputBg)).toBeGreaterThan(0.6);
    expect(light.primaryBg).toBe('rgb(47, 107, 63)');
    expect(wcagContrast(light.primaryFg, light.primaryBg)).toBeGreaterThanOrEqual(4.5);

    await page.getByRole('button', { name: 'Settings' }).click();
    const modal = page.locator(`#${ANCHORS.settingsModal}`);
    await expect(modal).toBeVisible();

    for (const check of [
      { id: 'obsidian', moodBg: 'rgb(18, 18, 18)', accent: 'rgb(203, 213, 225)' },
      { id: 'sand', moodBg: 'rgb(66, 119, 111)', accent: 'rgb(227, 194, 107)' },
    ] as const) {
      await modal.locator(`[data-board-theme-option="${check.id}"]`).click();
      await page.waitForTimeout(260);
      const dark = await page.evaluate(
        ({ mainId }) => {
          const el = document.getElementById(mainId);
          const panel = el?.querySelector('.arena-hub-panel');
          const input = el?.querySelector('.arena-input');
          const primary = el?.querySelector('.arena-btn--primary');
          return {
            mood: document.documentElement.dataset.boardMood,
            mainBg: el ? window.getComputedStyle(el).backgroundColor : '',
            panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
            inputBg: input ? window.getComputedStyle(input).backgroundColor : '',
            primaryBg: primary ? window.getComputedStyle(primary).backgroundColor : '',
            primaryFg: primary ? window.getComputedStyle(primary).color : '',
          };
        },
        { mainId: ANCHORS.adminFeedback },
      );

      expect(dark.mood).toBe('dark');
      expect(dark.mainBg).toBe(check.moodBg);
      expect(relativeLuminance(dark.panelBg)).toBeLessThan(0.35);
      expect(relativeLuminance(dark.inputBg)).toBeLessThan(0.35);
      expect(dark.primaryBg).toBe(check.accent);
      expect(wcagContrast(dark.primaryFg, dark.primaryBg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('verifies all 9 board themes for mood polarity, exact accents, and WCAG AA contrast', async ({
    page,
    request,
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

    const gameId = await seedAdminFeedbackData(request);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Cycle all 9 themes live on /play via SettingsModal and check exact accent + WCAG AA contrast
    await page.goto('/play?mode=sparring&level=1');
    await expect(page.locator(`#${ANCHORS.playArena}`)).toBeVisible();
    const modal = page.locator(`#${ANCHORS.settingsModal}`);

    for (const meta of BOARD_THEMES) {
      await page.getByRole('button', { name: /account menu/i }).click();
      await page.getByRole('button', { name: /training settings/i }).click();
      await expect(modal).toBeVisible();
      await modal.locator(`[data-board-theme-option="${meta.id}"]`).click();
      await page.keyboard.press('Escape');
      await expect(modal).toBeHidden();
      await page.waitForTimeout(420);

      const state = await page.evaluate(() => {
        const shell = document.querySelector('.arena-shell');
        const panel = document.querySelector('.arena-panel-card');
        const primary = document.querySelector('.arena-btn--primary');
        return {
          theme: document.documentElement.dataset.boardTheme,
          mood: document.documentElement.dataset.boardMood,
          shellBg: shell ? window.getComputedStyle(shell).backgroundColor : '',
          panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
          primaryBg: primary ? window.getComputedStyle(primary).backgroundColor : '',
          primaryFg: primary ? window.getComputedStyle(primary).color : '',
        };
      });

      expect(state.theme, `theme=${meta.id}`).toBe(meta.id);
      expect(state.mood, `mood=${meta.id}`).toBe(meta.moodSurface);
      expect(state.shellBg, `shellBg=${meta.id}`).toBe(hexToRgbString(meta.moodBg));
      const panelLum = relativeLuminance(state.panelBg);
      expect(panelLum, `panelBg parse=${meta.id} raw=${state.panelBg}`).toBeGreaterThanOrEqual(0);
      if (meta.moodSurface === 'light') {
        expect(panelLum, `light panel=${meta.id} raw=${state.panelBg}`).toBeGreaterThan(0.6);
      } else {
        expect(panelLum, `dark panel=${meta.id} raw=${state.panelBg}`).toBeLessThan(0.35);
      }
      expect(state.primaryBg, `primaryBg=${meta.id}`).toBe(hexToRgbString(meta.accent.solid));
      expect(
        wcagContrast(state.primaryFg, state.primaryBg),
        `WCAG contrast=${meta.id}`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    // Spot-check all remaining screen groups under representative themes (lavender light, sand dark)
    const crossRoutes = [
      { path: '/learn/mg_1_1_1?tab=lesson', anchor: ANCHORS.learnArena },
      { path: '/roadmap?phase=phase_1', anchor: ANCHORS.roadmapDrawer },
      { path: '/roadmap?phase=phase_5&cycle=6', anchor: ANCHORS.roadmapDrawer },
      { path: `/scorecard/${gameId}`, anchor: ANCHORS.scorecardView },
      { path: '/profile/badges', anchor: ANCHORS.badgeCabinet },
      { path: '/profile/diary', anchor: ANCHORS.annotatedDiary },
      { path: '/admin/feedback?filter=all', anchor: ANCHORS.adminFeedback },
    ] as const;

    for (const meta of [BOARD_THEMES[3], BOARD_THEMES[0]]) {
      await page.addInitScript((themeId) => {
        window.localStorage.setItem('jodachess.boardTheme', themeId);
      }, meta.id);

      for (const route of crossRoutes) {
        await page.goto(route.path);
        await expect(page.locator(`#${route.anchor}`)).toBeVisible();
        await page.waitForTimeout(220);

        const snap = await page.evaluate(
          ({ anchorId }) => {
            const el = document.getElementById(anchorId);
            const header = el?.querySelector('header');
            const primary = el?.querySelector('.arena-btn--primary');
            return {
              theme: document.documentElement.dataset.boardTheme,
              mood: document.documentElement.dataset.boardMood,
              mainBg: el ? window.getComputedStyle(el).backgroundColor : '',
              topbarBg: header ? window.getComputedStyle(header).backgroundColor : '',
              primaryBg: primary ? window.getComputedStyle(primary).backgroundColor : '',
              primaryFg: primary ? window.getComputedStyle(primary).color : '',
            };
          },
          { anchorId: route.anchor },
        );

        expect(snap.theme, `${route.path} theme`).toBe(meta.id);
        expect(snap.mood, `${route.path} mood`).toBe(meta.moodSurface);
        expect(snap.mainBg, `${route.path} mainBg`).toBe(hexToRgbString(meta.moodBg));
        expect(snap.topbarBg, `${route.path} topbarBg`).toBe('rgb(11, 14, 20)');
        if (snap.primaryBg) {
          expect(snap.primaryBg, `${route.path} primaryBg`).toBe(hexToRgbString(meta.accent.solid));
          expect(
            wcagContrast(snap.primaryFg, snap.primaryBg),
            `${route.path} contrast`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('audits 9 viewports (3 portrait + 6 landscape) with zero overflow in light and dark moods', async ({
    page,
    request,
  }) => {
    const gameId = await seedAdminFeedbackData(request);
    const landscapeRoutes = [
      { path: '/admin/feedback?filter=all', anchor: ANCHORS.adminFeedback },
      { path: '/play?mode=sparring&level=1', anchor: ANCHORS.playArena },
      { path: '/learn/mg_1_1_1?tab=lesson', anchor: ANCHORS.learnArena },
      { path: '/roadmap?phase=phase_1', anchor: ANCHORS.roadmapDrawer },
      { path: `/scorecard/${gameId}`, anchor: ANCHORS.scorecardView },
      { path: '/profile/badges', anchor: ANCHORS.badgeCabinet },
      { path: '/profile/diary', anchor: ANCHORS.annotatedDiary },
    ] as const;

    for (const meta of [BOARD_THEMES[1], BOARD_THEMES[8]]) {
      await page.addInitScript((themeId) => {
        window.localStorage.setItem('jodachess.boardTheme', themeId);
      }, meta.id);

      // 3 Portrait Guard viewports
      for (const vp of PORTRAIT_VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/play?mode=sparring&level=1');
        const guard = page.locator(`#${ANCHORS.portraitGuard}`);
        await expect(guard).toBeVisible();
        await page.waitForTimeout(220);
        const bg = await guard.evaluate((el) => window.getComputedStyle(el).backgroundColor);
        expect(bg, `portrait ${meta.id} ${vp.name}`).toBe(hexToRgbString(meta.moodBg));
        await assertZeroOverflow(page);
      }

      // 6 Landscape/Desktop viewports across key app screens
      for (const route of landscapeRoutes) {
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
