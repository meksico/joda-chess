import { expect, test, type APIRequestContext } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { BOARD_THEMES } from '../src/shared/boardThemes';
import {
  assertZeroOverflow,
  NINE_VIEWPORTS,
  openSettingsFromMenu,
  resetDevProfilePrefs,
  switchMenuLanguage,
} from './navHelpers';

interface ViewportSpec {
  name: string;
  width: number;
  height: number;
}

const PORTRAIT_VIEWPORTS: readonly ViewportSpec[] = [
  { name: 'SE Portrait', width: 320, height: 568 },
  { name: 'Phone Portrait 375', width: 375, height: 667 },
  { name: 'Phone Portrait 390', width: 390, height: 844 },
  { name: 'Phone Portrait Safari 393', width: 393, height: 660 },
  { name: 'Tablet Portrait', width: 768, height: 1024 },
];

const LANDSCAPE_VIEWPORTS: readonly ViewportSpec[] = [
  { name: 'SE Landscape', width: 568, height: 320 },
  { name: 'Phone Landscape 667', width: 667, height: 375 },
  { name: 'Phone Landscape 844', width: 844, height: 390 },
  { name: 'Tablet Landscape', width: 1024, height: 768 },
  { name: 'Desktop', width: 1280, height: 800 },
];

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

async function seedHubGame(
  request: APIRequestContext,
  result: 'win' | 'draw' | 'loss',
  scores5d: { material: number; tactics: number; calculation: number; kingSafety: number; tempo: number },
): Promise<void> {
  const res = await request.post('/api/games', {
    headers: { Authorization: 'Bearer dev:player@jodachess.local' },
    data: {
      mode: 'sparring',
      level: 1,
      result,
      movesCount: 18,
      pgn: '1. e4 e5 2. Nf3 Nc6',
      scores5d,
      highlightMove: '2. Nf3',
      turningPoint: '1... e5',
      durationSec: 180,
    },
  });
  expect(res.status()).toBe(201);
}

test.describe('JodaChess PWA, Layout Guard, Routing & Overlay E2E', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('serves PWA manifest with orientation: any', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const manifest = (await res.json()) as {
      display: string;
      orientation: string;
      start_url: string;
    };
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('any');
    expect(manifest.start_url).toBe('/hub');
  });

  for (const vp of PORTRAIT_VIEWPORTS) {
    test(`renders 2-part portrait arena cleanly with zero overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/play?mode=sparring&level=1');

      await expect(page.locator('#portrait-guard')).toHaveCount(0);
      await expect(page.locator(`#${ANCHORS.playArena}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.coachCorner}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.playArenaBoard}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.playArenaBoardBar}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.editorialBottomNav}`)).toHaveCount(0);

      const geometry = await page.evaluate(
        ({ coachId, boardId, barId, footerId }) => {
          const coach = document.getElementById(coachId)?.getBoundingClientRect();
          const board = document.getElementById(boardId)?.getBoundingClientRect();
          const bar = document.getElementById(barId)?.getBoundingClientRect();
          const footer = document.getElementById(footerId)?.getBoundingClientRect();
          return {
            coachBottom: coach?.bottom ?? -1,
            coachHeight: coach?.height ?? 0,
            boardTop: board?.top ?? -1,
            boardBottom: board?.bottom ?? -1,
            boardWidth: board?.width ?? 0,
            boardHeight: board?.height ?? 0,
            barTop: bar?.top ?? -1,
            barBottom: bar?.bottom ?? -1,
            footerTop: footer?.top ?? -1,
            footerBottom: footer?.bottom ?? -1,
            scrollHeight: document.documentElement.scrollHeight,
            clientHeight: document.documentElement.clientHeight,
          };
        },
        {
          coachId: ANCHORS.coachCorner,
          boardId: ANCHORS.playArenaBoard,
          barId: ANCHORS.playArenaBoardBar,
          footerId: ANCHORS.coachCornerFooter,
        },
      );

      expect(geometry.coachHeight).toBeGreaterThanOrEqual(32);
      if (vp.width === 320) {
        expect(geometry.boardWidth).toBeGreaterThanOrEqual(285);
      } else if (vp.width <= 430) {
        expect(geometry.boardWidth).toBeGreaterThanOrEqual(vp.width - 12);
      } else {
        expect(geometry.boardWidth).toBeGreaterThanOrEqual(300);
      }
      expect(geometry.boardHeight).toBeGreaterThanOrEqual(200);
      // REQ-UX-022: Coach -> ActionBar -> StatusBar -> Board (bottom-anchored thumb zone).
      expect(geometry.coachBottom).toBeLessThanOrEqual(geometry.footerTop + 1);
      expect(geometry.footerBottom).toBeLessThanOrEqual(geometry.barTop + 1);
      expect(geometry.barBottom).toBeLessThanOrEqual(geometry.boardTop + 1);
      expect(geometry.clientHeight - geometry.boardBottom).toBeLessThanOrEqual(32);
      expect(geometry.scrollHeight).toBeLessThanOrEqual(geometry.clientHeight);
      await assertZeroOverflow(page);
    });
  }

  test('renders near full-bleed slab board at iOS Safari 393x660 with zero overflow (#130)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 393, height: 660 });
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardFrame', 'slab');
    });
    await page.goto('/play?mode=sparring&level=1');

    const board = page.locator(`#${ANCHORS.playArenaBoard}`);
    await expect(board).toBeVisible();
    await expect(board).toHaveAttribute('data-board-frame', 'slab');

    const geometry = await page.evaluate(
      ({ coachId, boardId, barId, footerId }) => {
        const coach = document.getElementById(coachId)?.getBoundingClientRect();
        const boardRect = document.getElementById(boardId)?.getBoundingClientRect();
        const bar = document.getElementById(barId)?.getBoundingClientRect();
        const footer = document.getElementById(footerId)?.getBoundingClientRect();
        return {
          coachBottom: coach?.bottom ?? -1,
          coachHeight: coach?.height ?? 0,
          boardWidth: boardRect?.width ?? 0,
          boardTop: boardRect?.top ?? -1,
          boardBottom: boardRect?.bottom ?? -1,
          barTop: bar?.top ?? -1,
          barBottom: bar?.bottom ?? -1,
          footerTop: footer?.top ?? -1,
          footerBottom: footer?.bottom ?? -1,
          scrollHeight: document.documentElement.scrollHeight,
          clientHeight: document.documentElement.clientHeight,
        };
      },
      {
        coachId: ANCHORS.coachCorner,
        boardId: ANCHORS.playArenaBoard,
        barId: ANCHORS.playArenaBoardBar,
        footerId: ANCHORS.coachCornerFooter,
      },
    );

    expect(geometry.boardWidth).toBeGreaterThanOrEqual(381);
    expect(geometry.coachHeight).toBeGreaterThanOrEqual(32);
    expect(geometry.coachBottom).toBeLessThanOrEqual(geometry.footerTop + 1);
    expect(geometry.footerBottom).toBeLessThanOrEqual(geometry.barTop + 1);
    expect(geometry.barBottom).toBeLessThanOrEqual(geometry.boardTop + 1);
    expect(geometry.clientHeight - geometry.boardBottom).toBeLessThanOrEqual(32);
    expect(geometry.scrollHeight).toBeLessThanOrEqual(geometry.clientHeight);
    await assertZeroOverflow(page);
  });

  for (const vp of LANDSCAPE_VIEWPORTS) {
    test(`audits zero overflow across all routes at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const path of [
        '/signin',
        '/hub',
        '/play?mode=sparring&level=1',
        '/play?mode=rapid_training&tc=15%2B10&level=4',
        '/scorecard/demo-game',
        '/admin/feedback?filter=all',
      ]) {
        await page.goto(path);
        await expect(page.locator('#portrait-guard')).toHaveCount(0);
        await assertZeroOverflow(page);
      }

      if (vp.width === 568 && vp.height === 320) {
        await page.goto('/play?mode=sparring&level=1');
        const verticalOverflow = await page.evaluate(
          () => document.documentElement.scrollHeight > document.documentElement.clientHeight,
        );
        expect(verticalOverflow).toBe(false);
      }
    });
  }

  test('supports deep-link cold load, view-scoped params, popstate history, and missing game fallback', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=rapid_training&tc=15%2B10&level=4');

    await page.getByTestId('play-mode-switcher-btn').click();
    const select = page.getByLabel(/select game mode/i);
    await expect(select).toHaveValue('rapid:15+10');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /account menu/i }).click();
    await page.getByRole('button', { name: /admin feedback dashboard/i }).click();

    await expect(page).toHaveURL(/\/admin\/feedback\?filter=all$/);
    expect(page.url()).not.toContain('mode=');
    expect(page.url()).not.toContain('id=');

    await page.getByRole('button', { name: 'Confusing' }).click();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=confusing$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=all$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/play\?mode=rapid_training&tc=15%2B10&level=4$/);
    await page.getByTestId('play-mode-switcher-btn').click();
    await expect(page.getByLabel(/select game mode/i)).toHaveValue('rapid:15+10');
    await page.keyboard.press('Escape');

    await page.goForward();
    await expect(page).toHaveURL(/\/admin\/feedback\?filter=all$/);

    await page.goto('/play?mode=etude&id=etude-1');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);

    await page.goto('/scorecard/nonexistent-game');
    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toHaveClass(/editorial-toast--error/);
  });

  test('dismisses Streak and Account Menu popovers on Escape and click-outside, and dismisses toast', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/hub');

    const streakButton = page.locator(`#${ANCHORS.streakHudPill}`);
    await streakButton.click();
    const streakDialog = page.locator(`#${ANCHORS.streakHudPopover}`);
    await expect(streakDialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(streakDialog).toHaveCount(0);

    await streakButton.click();
    await expect(streakDialog).toBeVisible();
    await page.mouse.click(4, 4);
    await expect(streakDialog).toHaveCount(0);

    await page.goto('/play?mode=sparring&level=1');
    const accountButton = page.getByRole('button', { name: /account menu/i });
    await accountButton.click();
    const accountDialog = page.getByRole('dialog', { name: /account menu/i });
    await expect(accountDialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(accountDialog).toHaveCount(0);

    await accountButton.click();
    await expect(accountDialog).toBeVisible();
    await page.mouse.click(4, 4);
    await expect(accountDialog).toHaveCount(0);

    await switchMenuLanguage(page, 'uk');
    const toast = page.locator(`#${ANCHORS.toastBanner}`);
    await expect(toast).toHaveCount(0);

    await page.goto('/scorecard/nonexistent-game');
    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);
    await expect(toast).toBeVisible();
    await expect(toast).toHaveClass(/editorial-toast--error/);
    await page.getByRole('button', { name: /закрити сповіщення/i }).click();
    await expect(toast).toHaveCount(0);
  });

  test('redirects / to /hub, renders empty-state & seeded stats, 5D Radar modal, 6 epics, and sparring CTA (#137)', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page).toHaveURL(/\/hub$/);
    await expect(page.locator(`#${ANCHORS.hubView}`)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'DASHBOARD' })).toBeVisible();
    await expect(page.getByTestId('hub-skill-index')).toBeVisible();
    const initialSkill = await page.getByTestId('hub-skill-index').textContent();
    expect(Number.isNaN(Number(initialSkill))).toBe(false);

    // SkillIndexClashCard renders valid pieces, shuffles on tap, and honors reduced motion (#176)
    const pieceNames = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];
    const clashStage = page.getByTestId('hub-clash-stage');
    await expect(clashStage).toBeVisible();
    const firstWhite = (await clashStage.getAttribute('data-white-piece')) ?? '';
    const firstBlack = (await clashStage.getAttribute('data-black-piece')) ?? '';
    expect(pieceNames).toContain(firstWhite);
    expect(pieceNames).toContain(firstBlack);

    await page.getByTestId('hub-clash-replay-btn').click();
    const nextWhite = (await page.getByTestId('hub-clash-stage').getAttribute('data-white-piece')) ?? '';
    const nextBlack = (await page.getByTestId('hub-clash-stage').getAttribute('data-black-piece')) ?? '';
    expect(pieceNames).toContain(nextWhite);
    expect(pieceNames).toContain(nextBlack);
    expect(nextWhite !== firstWhite || nextBlack !== firstBlack).toBe(true);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reducedStyles = await page.evaluate(() => {
      const white = document.querySelector('.editorial-clash-piece--white');
      const black = document.querySelector('.editorial-clash-piece--black');
      const bang = document.querySelector('.editorial-clash-bang');
      return [white, black, bang].map((el) => {
        if (!el) return null;
        const st = window.getComputedStyle(el);
        return { animationName: st.animationName, opacity: st.opacity };
      });
    });
    expect(reducedStyles).toEqual([
      { animationName: 'none', opacity: '1' },
      { animationName: 'none', opacity: '1' },
      { animationName: 'none', opacity: '1' },
    ]);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Seed games and reload to assert accurate W/D/L deltas (tolerant of prior memory state)
    const beforeGames = Number(await page.getByTestId('hub-stat-games').textContent());
    const beforeWins = Number(await page.getByTestId('hub-stat-wins').textContent());
    const beforeDraws = Number(await page.getByTestId('hub-stat-draws').textContent());
    const beforeLosses = Number(await page.getByTestId('hub-stat-losses').textContent());

    await seedHubGame(request, 'win', {
      material: 80,
      tactics: 80,
      calculation: 80,
      kingSafety: 80,
      tempo: 80,
    });
    await seedHubGame(request, 'draw', {
      material: 60,
      tactics: 60,
      calculation: 60,
      kingSafety: 60,
      tempo: 60,
    });
    await seedHubGame(request, 'loss', {
      material: 40,
      tactics: 40,
      calculation: 40,
      kingSafety: 40,
      tempo: 40,
    });

    await page.reload();
    await expect(page.getByTestId('hub-stat-games')).toHaveText(String(beforeGames + 3));
    await expect(page.getByTestId('hub-stat-wins')).toHaveText(String(beforeWins + 1));
    await expect(page.getByTestId('hub-stat-draws')).toHaveText(String(beforeDraws + 1));
    await expect(page.getByTestId('hub-stat-losses')).toHaveText(String(beforeLosses + 1));

    // 5D Radar modal opens & dismisses via Escape, close button, and backdrop
    const radarTrigger = page.getByRole('button', { name: /VIEW 5D RADAR/i });
    await radarTrigger.click();
    const modal = page.locator(`#${ANCHORS.hubRadarModal}`);
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId('scorecard-radar-svg')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);

    await radarTrigger.click();
    await expect(modal).toBeVisible();
    await page.getByRole('button', { name: /close 5d radar/i }).click();
    await expect(modal).toHaveCount(0);

    await radarTrigger.click();
    await expect(modal).toBeVisible();
    await modal.click({ position: { x: 4, y: 4 } });
    await expect(modal).toHaveCount(0);

    // All 6 Epic shield cards navigate to /roadmap?phase=phase_N
    for (const phaseId of ['phase_1', 'phase_2', 'phase_3', 'phase_4', 'phase_5', 'phase_6']) {
      await page.goto('/hub');
      const card = page.locator(`[data-phase-id="${phaseId}"]`);
      await expect(card).toBeVisible();
      await card.click();
      await expect(page).toHaveURL(new RegExp(`/roadmap\\?phase=${phaseId}$`));
    }

    // Live Settings modal theme switch updates epic crest WebP asset reactively (#186)
    await page.goto('/hub');
    const phase1Crest = page.locator('[data-phase-id="phase_1"] img.editorial-shield-card__art');
    await expect(phase1Crest).toHaveAttribute('src', '/epic-tiles/forest/phase_1.webp');
    await expect
      .poll(() =>
        phase1Crest.evaluate((el) => {
          const img = el as HTMLImageElement;
          return img.complete && img.naturalWidth === 472 && img.naturalHeight === 422;
        }),
      )
      .toBe(true);
    const settingsModal = await openSettingsFromMenu(page);
    await settingsModal.locator('[data-board-theme-option="sand"]').click();
    await expect(phase1Crest).toHaveAttribute('src', '/epic-tiles/sand/phase_1.webp');
    await expect
      .poll(() =>
        phase1Crest.evaluate((el) => {
          const img = el as HTMLImageElement;
          return img.complete && img.naturalWidth === 472 && img.naturalHeight === 422;
        }),
      )
      .toBe(true);
    await settingsModal.locator('[data-board-theme-option="forest"]').click();
    await expect(phase1Crest).toHaveAttribute('src', '/epic-tiles/forest/phase_1.webp');
    await page.keyboard.press('Escape');
    await expect(settingsModal).toBeHidden();

    // Bottom nav PLAY preserves lastPlayRoute; AI SPARRING -> Play navigates to lastPlayRoute
    await page.goto('/play?mode=rapid_training&tc=10%2B5&level=3');
    await page.getByRole('button', { name: /account menu/i }).click();
    await page.locator(`#${ANCHORS.accountMenuPopover}`).getByRole('button', { name: /hub/i }).click();
    await expect(page).toHaveURL(/\/hub$/);
    await page.locator(`#${ANCHORS.hubSparringCta}`).click();
    await expect(page).toHaveURL(/\/play\?mode=rapid_training&tc=10%2B5&level=3$/);

    await page.goto('/hub');
    await page
      .locator(`#${ANCHORS.editorialBottomNav}`)
      .getByRole('button', { name: 'ROADMAP' })
      .click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
  });

  test('audits HubView across all 9 viewports and all 9 themes with WCAG AA & 0px radius (#137, #186, #212)', async ({
    page,
  }) => {
    const assertCompactEpicShieldCards = async (label: string) => {
      const issues = await page.evaluate((epicsId) => {
        const epicsRoot = document.getElementById(epicsId);
        if (!epicsRoot) return ['missing #hub-view__epics'];
        const cards = Array.from(epicsRoot.querySelectorAll<HTMLElement>('.editorial-shield-card'));
        if (cards.length !== 6) return [`expected 6 epic cards, found ${cards.length}`];
        const problems: string[] = [];
        for (const card of cards) {
          const phaseId = card.getAttribute('data-phase-id') ?? 'unknown';
          if (card.querySelector('.editorial-shield-card__progress-row')) {
            problems.push(`${phaseId}: unexpected .editorial-shield-card__progress-row`);
          }
          const cardText = card.textContent ?? '';
          if (/\b(Progress|Прогрес)\b/i.test(cardText)) {
            problems.push(`${phaseId}: forbidden visible Progress label`);
          }
          const inner = card.querySelector<HTMLElement>('.editorial-shield-card__inner');
          const bar = card.querySelector<HTMLElement>('.editorial-shield-card__bar');
          const count = card.querySelector<HTMLElement>('.editorial-shield-card__progress-count');
          if (!inner || !bar || !count) {
            problems.push(`${phaseId}: missing inner/bar/count element`);
            continue;
          }
          const innerRect = inner.getBoundingClientRect();
          const barRect = bar.getBoundingClientRect();
          const countRect = count.getBoundingClientRect();
          if (barRect.width <= 0 || barRect.height <= 0 || countRect.width <= 0 || countRect.height <= 0) {
            problems.push(`${phaseId}: zero-sized bar or count`);
          }
          if (!/^\d+\/\d+$/.test((count.textContent ?? '').trim())) {
            problems.push(`${phaseId}: unexpected counter text '${count.textContent}'`);
          }
          if (barRect.bottom > countRect.top + 1) {
            problems.push(`${phaseId}: bar bottom (${barRect.bottom}) > count top (${countRect.top})`);
          }
          if (barRect.bottom > innerRect.bottom - 23 + 1) {
            problems.push(
              `${phaseId}: bar bottom (${barRect.bottom}) enters 23px V-shoulder (${innerRect.bottom - 23})`,
            );
          }
          const textAlign = window.getComputedStyle(count).textAlign;
          if (textAlign !== 'center') {
            problems.push(`${phaseId}: expected textAlign center, got ${textAlign}`);
          }
          const innerCenterX = (innerRect.left + innerRect.right) / 2;
          const countCenterX = (countRect.left + countRect.right) / 2;
          if (Math.abs(countCenterX - innerCenterX) > 1.5) {
            problems.push(
              `${phaseId}: counter center (${countCenterX}) misaligned vs inner (${innerCenterX})`,
            );
          }
          if (count.scrollWidth > count.clientWidth + 1) {
            problems.push(`${phaseId}: counter overflows horizontally`);
          }
          if (countRect.left < innerRect.left - 0.5 || countRect.right > innerRect.right + 0.5) {
            problems.push(`${phaseId}: counter escapes inner horizontal bounds`);
          }
          if (countRect.bottom > innerRect.bottom - 1) {
            problems.push(`${phaseId}: counter escapes inner bottom bound`);
          }
          const walker = document.createTreeWalker(count, NodeFilter.SHOW_TEXT);
          const textNode = walker.nextNode();
          if (textNode && textNode.textContent?.trim()) {
            const range = document.createRange();
            range.selectNodeContents(textNode);
            const textRect = range.getBoundingClientRect();
            const distFromTip = innerRect.bottom - countRect.bottom;
            const polygonWidthAtBottom =
              distFromTip < 23 ? innerRect.width * (distFromTip / 23) : innerRect.width;
            if (textRect.width > polygonWidthAtBottom - 4) {
              problems.push(
                `${phaseId}: textWidth (${textRect.width}) exceeds V-notch width (${polygonWidthAtBottom - 4})`,
              );
            }
          }
        }
        return problems;
      }, ANCHORS.hubEpicsCarousel);
      expect(issues, `compact epic shield cards (${label})`).toEqual([]);
    };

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

    await page.goto('/hub');
    await expect(page.locator(`#${ANCHORS.hubView}`)).toBeVisible();
    await expect(page.locator('[data-phase-id="phase_1"]')).toBeVisible();

    for (const meta of BOARD_THEMES) {
      await page.evaluate((themeId) => {
        window.localStorage.setItem('jodachess.boardTheme', themeId);
        document.documentElement.dataset.boardTheme = themeId;
        document.documentElement.dataset.boardMood =
          themeId === 'sand' || themeId === 'obsidian' ? 'dark' : 'light';
      }, meta.id);

      const vp = NINE_VIEWPORTS[BOARD_THEMES.indexOf(meta) % NINE_VIEWPORTS.length];
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(420);

      await expect
        .poll(
          () =>
            page.evaluate(
              ({ epicsId, themeId }) => {
                const container = document.getElementById(epicsId);
                if (!container) return false;
                const imgs = Array.from(
                  container.querySelectorAll<HTMLImageElement>('img.editorial-shield-card__art'),
                );
                if (imgs.length !== 6) return false;
                return imgs.every(
                  (img, idx) =>
                    img.getAttribute('src') === `/epic-tiles/${themeId}/phase_${idx + 1}.webp` &&
                    img.complete &&
                    img.naturalWidth === 472 &&
                    img.naturalHeight === 422,
                );
              },
              { epicsId: ANCHORS.hubEpicsCarousel, themeId: meta.id },
            ),
          { message: `Expected 6 loaded 472x422 epic crests for theme=${meta.id}` },
        )
        .toBe(true);

      const styles = await page.evaluate(
        ({ hubId, heroId, navId, epicsId }) => {
          const hub = document.getElementById(hubId);
          const hero = document.getElementById(heroId);
          const activeTab = document.querySelector(`#${navId} .editorial-bottom-nav__tab--active`);
          const epicsRoot = document.getElementById(epicsId);
          const cards = epicsRoot
            ? Array.from(epicsRoot.querySelectorAll<HTMLElement>('.editorial-shield-card'))
            : [];
          const ribbonPhase = epicsRoot?.querySelector<HTMLElement>(
            '.editorial-shield-card__ribbon-phase',
          );
          const ribbonElo = epicsRoot?.querySelector<HTMLElement>(
            '.editorial-shield-card__ribbon-elo',
          );
          const radiusSelectors = [
            '.editorial-shield-card',
            '.editorial-shield-card__ribbon-phase',
            '.editorial-shield-card__ribbon-elo',
            '.editorial-shield-card__body-frame',
            '.editorial-shield-card__inner',
            '.editorial-shield-card__bar',
            '.editorial-shield-card__bar-fill',
            '.editorial-shield-card__progress-count',
          ];
          const nonZeroEpicRadii: Array<{ selector: string; radius: string }> = [];
          if (epicsRoot) {
            for (const selector of radiusSelectors) {
              for (const el of epicsRoot.querySelectorAll<HTMLElement>(selector)) {
                const radius = window.getComputedStyle(el).borderRadius;
                if (radius !== '0px') {
                  nonZeroEpicRadii.push({ selector, radius });
                }
              }
            }
          }
          const hubStyle = hub ? window.getComputedStyle(hub) : null;
          const heroStyle = hero ? window.getComputedStyle(hero) : null;
          const tabStyle = activeTab ? window.getComputedStyle(activeTab) : null;
          const phaseStyle = ribbonPhase ? window.getComputedStyle(ribbonPhase) : null;
          const eloStyle = ribbonElo ? window.getComputedStyle(ribbonElo) : null;
          return {
            hubBg: hubStyle?.backgroundColor ?? '',
            hubInk: hubStyle?.color ?? '',
            heroBg: heroStyle?.backgroundColor ?? '',
            heroFg: heroStyle?.color ?? '',
            heroRadius: heroStyle?.borderRadius ?? '',
            tabBg: tabStyle?.backgroundColor ?? '',
            tabFg: tabStyle?.color ?? '',
            tabRadius: tabStyle?.borderRadius ?? '',
            cardThemes: cards.map((card) => card.getAttribute('data-epic-theme')),
            ribbonPhaseBg: phaseStyle?.backgroundColor ?? '',
            ribbonPhaseFg: phaseStyle?.color ?? '',
            ribbonEloBg: eloStyle?.backgroundColor ?? '',
            ribbonEloFg: eloStyle?.color ?? '',
            nonZeroEpicRadii,
          };
        },
        {
          hubId: ANCHORS.hubView,
          heroId: ANCHORS.hubHeroCard,
          navId: ANCHORS.editorialBottomNav,
          epicsId: ANCHORS.hubEpicsCarousel,
        },
      );

      expect(styles.hubBg, `hubBg=${meta.id}`).toBe(hexToRgbString(meta.editorial.bg));
      expect(styles.heroBg, `heroBg=${meta.id}`).toBe(hexToRgbString(meta.editorial.accent));
      expect(styles.heroFg, `heroFg=${meta.id}`).toBe(hexToRgbString(meta.editorial.accentInk));
      expect(styles.heroRadius, `heroRadius=${meta.id}`).toBe('0px');
      await assertCompactEpicShieldCards(`theme=${meta.id}, vp=${vp.width}x${vp.height}`);
      expect(styles.tabBg, `tabBg=${meta.id}`).toBe(hexToRgbString(meta.editorial.accent));
      expect(styles.tabFg, `tabFg=${meta.id}`).toBe(hexToRgbString(meta.editorial.accentInk));
      expect(styles.tabRadius, `tabRadius=${meta.id}`).toBe('0px');
      expect(styles.cardThemes, `cardThemes=${meta.id}`).toEqual(Array(6).fill(meta.id));
      expect(styles.nonZeroEpicRadii, `epic radii=${meta.id}`).toEqual([]);
      expect(
        wcagContrast(styles.ribbonPhaseFg, styles.ribbonPhaseBg),
        `ribbon phase contrast=${meta.id}`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        wcagContrast(styles.ribbonEloFg, styles.ribbonEloBg),
        `ribbon elo contrast=${meta.id}`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrast(styles.hubInk, styles.hubBg), `hub contrast=${meta.id}`).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrast(styles.heroFg, styles.heroBg), `hero contrast=${meta.id}`).toBeGreaterThanOrEqual(4.5);
      await assertZeroOverflow(page, {
        checkVertical: vp.isPortrait || (vp.width === 568 && vp.height === 320),
      });
    }

    // Verify all 9 viewports cleanly under monochrome light + sand dark
    for (const themeId of ['monochrome', 'sand'] as const) {
      await page.evaluate((id) => {
        window.localStorage.setItem('jodachess.boardTheme', id);
        document.documentElement.dataset.boardTheme = id;
        document.documentElement.dataset.boardMood = id === 'sand' ? 'dark' : 'light';
      }, themeId);
      for (const vp of NINE_VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(50);
        await assertCompactEpicShieldCards(`theme=${themeId}, vp=${vp.width}x${vp.height}`);
        await assertZeroOverflow(page, {
          checkVertical: vp.isPortrait || (vp.width === 568 && vp.height === 320),
        });
      }
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('caches Hub epics and epic-tile WebPs across SPA section switches with zero reloads (#190)', async ({
    page,
  }) => {
    const epicTileRequests: string[] = [];
    const epicTileResponses: Array<{
      url: string;
      status: number;
      contentType: string;
      cacheControl: string;
    }> = [];

    page.on('request', (req) => {
      if (req.url().includes('/epic-tiles/')) {
        epicTileRequests.push(req.url());
      }
    });
    page.on('response', (res) => {
      if (res.url().includes('/epic-tiles/')) {
        const headers = res.headers();
        epicTileResponses.push({
          url: res.url(),
          status: res.status(),
          contentType: headers['content-type'] ?? '',
          cacheControl: headers['cache-control'] ?? '',
        });
      }
    });

    await page.goto('/hub');
    await expect(page.locator(`#${ANCHORS.hubView}`)).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate((epicsId) => {
          const container = document.getElementById(epicsId);
          if (!container) return false;
          const imgs = Array.from(
            container.querySelectorAll<HTMLImageElement>('img.editorial-shield-card__art'),
          );
          if (imgs.length !== 6) return false;
          return imgs.every(
            (img, idx) =>
              img.getAttribute('src') === `/epic-tiles/forest/phase_${idx + 1}.webp` &&
              img.complete &&
              img.naturalWidth === 472 &&
              img.naturalHeight === 422,
          );
        }, ANCHORS.hubEpicsCarousel),
      )
      .toBe(true);

    expect(epicTileResponses.length).toBeGreaterThanOrEqual(6);
    for (const res of epicTileResponses) {
      expect(res.status, res.url).toBe(200);
      expect(res.contentType, res.url).toContain('image/webp');
      expect(res.cacheControl, res.url).toBe(
        'public, max-age=604800, stale-while-revalidate=86400',
      );
    }

    const assertInstantCachedHub = async () => {
      await expect(page.getByTestId('hub-epics-skeleton')).toHaveCount(0);
      const state = await page.evaluate((epicsId) => {
        const container = document.getElementById(epicsId);
        if (!container) return { count: 0, loaded: false };
        const imgs = Array.from(
          container.querySelectorAll<HTMLImageElement>('img.editorial-shield-card__art'),
        );
        return {
          count: imgs.length,
          loaded: imgs.every(
            (img, idx) =>
              img.getAttribute('src') === `/epic-tiles/forest/phase_${idx + 1}.webp` &&
              img.complete &&
              img.naturalWidth === 472 &&
              img.naturalHeight === 422,
          ),
        };
      }, ANCHORS.hubEpicsCarousel);
      expect(state).toEqual({ count: 6, loaded: true });
    };

    // Switch /hub -> /roadmap -> /hub via SPA navigation
    epicTileRequests.length = 0;
    await page
      .locator(`#${ANCHORS.editorialBottomNav}`)
      .getByRole('button', { name: 'ROADMAP' })
      .click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
    await page.getByRole('button', { name: /account menu/i }).click();
    await page
      .locator(`#${ANCHORS.accountMenuPopover}`)
      .getByRole('button', { name: /hub/i })
      .click();
    await expect(page).toHaveURL(/\/hub$/);
    await assertInstantCachedHub();
    expect(epicTileRequests).toEqual([]);

    // Switch /hub -> /play -> /hub via SPA navigation
    epicTileRequests.length = 0;
    await page
      .locator(`#${ANCHORS.editorialBottomNav}`)
      .getByRole('button', { name: 'PLAY' })
      .click();
    await expect(page).toHaveURL(/\/play/);
    await page.getByRole('button', { name: /account menu/i }).click();
    await page
      .locator(`#${ANCHORS.accountMenuPopover}`)
      .getByRole('button', { name: /hub/i })
      .click();
    await expect(page).toHaveURL(/\/hub$/);
    await assertInstantCachedHub();
    expect(epicTileRequests).toEqual([]);
  });
});
