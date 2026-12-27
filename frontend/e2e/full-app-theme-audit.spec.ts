import { expect, test, type APIRequestContext } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { BOARD_THEME_BY_ID, BOARD_THEMES, EDITORIAL_TOKEN_CSS_VARS } from '../src/shared/boardThemes';
import { assertZeroOverflow, openSettingsFromMenu } from './navHelpers';

const PORTRAIT_VIEWPORTS = [
  { name: 'SE Portrait', width: 320, height: 568 },
  { name: 'Phone Portrait 375', width: 375, height: 667 },
  { name: 'Phone Portrait 390', width: 390, height: 844 },
  { name: 'Tablet Portrait', width: 768, height: 1024 },
] as const;

const LANDSCAPE_VIEWPORTS = [
  { name: 'SE Landscape', width: 568, height: 320 },
  { name: 'Phone Landscape 667', width: 667, height: 375 },
  { name: 'Phone Landscape 844', width: 844, height: 390 },
  { name: 'Phone Landscape 915', width: 915, height: 412 },
  { name: 'Tablet Landscape', width: 1024, height: 768 },
  { name: 'Desktop', width: 1280, height: 800 },
] as const;

function normalizeHex(hex: string): string {
  const upper = hex.trim().toUpperCase();
  if (/^#[0-9A-F]{3}$/.test(upper)) {
    return `#${upper[1]}${upper[1]}${upper[2]}${upper[2]}${upper[3]}${upper[3]}`;
  }
  return upper;
}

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
        const panel = el?.querySelector('.editorial-admin-panel');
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
    expect(light.mainBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.forest.editorial.bg));
    expect(light.topbarBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.forest.editorial.bg));
    expect(relativeLuminance(light.panelBg)).toBeGreaterThan(0.6);
    expect(relativeLuminance(light.inputBg)).toBeGreaterThan(0.6);
    expect(light.primaryBg).toBe(hexToRgbString(BOARD_THEME_BY_ID.forest.editorial.accent));
    expect(wcagContrast(light.primaryFg, light.primaryBg)).toBeGreaterThanOrEqual(4.5);

    const modal = await openSettingsFromMenu(page);
    await expect(modal).toBeVisible();

    for (const check of [
      {
        id: 'obsidian',
        moodBg: hexToRgbString(BOARD_THEME_BY_ID.obsidian.editorial.bg),
        accent: hexToRgbString(BOARD_THEME_BY_ID.obsidian.editorial.accent),
      },
      {
        id: 'sand',
        moodBg: hexToRgbString(BOARD_THEME_BY_ID.sand.editorial.bg),
        accent: hexToRgbString(BOARD_THEME_BY_ID.sand.editorial.accent),
      },
    ] as const) {
      await modal.locator(`[data-board-theme-option="${check.id}"]`).click();
      await page.waitForTimeout(260);
      const dark = await page.evaluate(
        ({ mainId }) => {
          const el = document.getElementById(mainId);
          const panel = el?.querySelector('.editorial-admin-panel');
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
      await openSettingsFromMenu(page);
      await expect(modal).toBeVisible();
      await modal.locator(`[data-board-theme-option="${meta.id}"]`).click();
      await page.keyboard.press('Escape');
      await expect(modal).toBeHidden();
      await page.waitForTimeout(420);

      const state = await page.evaluate((cssVars) => {
        const rootStyle = window.getComputedStyle(document.documentElement);
        const shell = document.querySelector('.arena-shell');
        const panel = document.querySelector('.arena-panel-card');
        const primary = document.querySelector('.arena-btn--primary');
        const editorialTokens: Record<string, string> = {};
        for (const [key, cssVar] of Object.entries(cssVars)) {
          editorialTokens[key] = rootStyle.getPropertyValue(cssVar).trim().toUpperCase();
        }
        return {
          theme: document.documentElement.dataset.boardTheme,
          mood: document.documentElement.dataset.boardMood,
          shellBg: shell ? window.getComputedStyle(shell).backgroundColor : '',
          panelBg: panel ? window.getComputedStyle(panel).backgroundColor : '',
          primaryBg: primary ? window.getComputedStyle(primary).backgroundColor : '',
          primaryFg: primary ? window.getComputedStyle(primary).color : '',
          editorialTokens,
        };
      }, EDITORIAL_TOKEN_CSS_VARS);

      expect(state.theme, `theme=${meta.id}`).toBe(meta.id);
      expect(state.mood, `mood=${meta.id}`).toBe(meta.moodSurface);
      expect(state.shellBg, `shellBg=${meta.id}`).toBe(hexToRgbString(meta.editorial.bg));
      for (const [key, expectedHex] of Object.entries(meta.editorial)) {
        expect(normalizeHex(state.editorialTokens[key]), `editorial.${meta.id}.${key}`).toBe(
          normalizeHex(expectedHex),
        );
      }
      const panelLum = relativeLuminance(state.panelBg);
      expect(panelLum, `panelBg parse=${meta.id} raw=${state.panelBg}`).toBeGreaterThanOrEqual(0);
      if (meta.moodSurface === 'light') {
        expect(panelLum, `light panel=${meta.id} raw=${state.panelBg}`).toBeGreaterThan(0.6);
      } else {
        expect(panelLum, `dark panel=${meta.id} raw=${state.panelBg}`).toBeLessThan(0.35);
      }
      expect(state.primaryBg, `primaryBg=${meta.id}`).toBe(hexToRgbString(meta.editorial.accent));
      expect(
        wcagContrast(state.primaryFg, state.primaryBg),
        `WCAG contrast=${meta.id}`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    // Spot-check all remaining screen groups under representative themes (lavender light, sand dark)
    const crossRoutes: ReadonlyArray<{ path: string; anchor: string; isEditorial?: boolean }> = [
      { path: '/learn/mg_1_1_1?tab=lesson', anchor: ANCHORS.learnArena, isEditorial: true },
      { path: '/roadmap?phase=phase_1', anchor: ANCHORS.roadmapDrawer, isEditorial: true },
      { path: '/roadmap?phase=phase_5&cycle=6', anchor: ANCHORS.roadmapDrawer, isEditorial: true },
      { path: `/scorecard/${gameId}`, anchor: ANCHORS.scorecardView, isEditorial: true },
      { path: '/profile/badges', anchor: ANCHORS.badgeCabinet, isEditorial: true },
      { path: '/profile/diary', anchor: ANCHORS.annotatedDiary, isEditorial: true },
      { path: '/admin/feedback?filter=all', anchor: ANCHORS.adminFeedback, isEditorial: true },
    ];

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
        if (route.isEditorial) {
          expect(snap.mainBg, `${route.path} mainBg`).toBe(hexToRgbString(meta.editorial.bg));
          expect(snap.topbarBg, `${route.path} topbarBg`).toBe(hexToRgbString(meta.editorial.bg));
          if (snap.primaryBg) {
            expect(snap.primaryBg, `${route.path} primaryBg`).toBe(
              hexToRgbString(meta.editorial.accent),
            );
            expect(
              wcagContrast(snap.primaryFg, snap.primaryBg),
              `${route.path} contrast`,
            ).toBeGreaterThanOrEqual(4.5);
          }
        } else {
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
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('audits 10 viewports (4 portrait + 6 landscape) across all 7 routes in light and dark moods', async ({
    page,
    request,
  }) => {
    const gameId = await seedAdminFeedbackData(request);
    const routes = [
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

      for (const route of routes) {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(route.path);
        await expect(page.locator(`#${route.anchor}`)).toBeVisible();

        // 4 Portrait viewports
        for (const vp of PORTRAIT_VIEWPORTS) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.waitForTimeout(80);
          await expect(page.locator('#portrait-guard')).toHaveCount(0);
          const el = page.locator(`#${route.anchor}`);
          await expect(el).toBeVisible();
          if (route.path === '/play?mode=sparring&level=1') {
            await page.waitForTimeout(180);
            const bg = await el.evaluate((node) => window.getComputedStyle(node).backgroundColor);
            expect(bg, `portrait ${meta.id} ${vp.name}`).toBe(hexToRgbString(meta.editorial.bg));
          }
          await assertZeroOverflow(page, { checkVertical: true });
        }

        // 6 Landscape/Desktop viewports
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
