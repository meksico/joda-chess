import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { BOARD_THEMES } from '../src/shared/boardThemes';
import {
  assertEditorialContract,
  assertModalTouchContract,
  EDITORIAL_DEV_ID_PATTERN,
  NINE_VIEWPORTS,
  resetDevProfilePrefs,
} from './navHelpers';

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

interface EditorialMatrixRoute {
  path: string;
  anchor: string;
  chromeSelector: string;
  topbarVariant?: 'editorial-hub' | 'editorial-roadmap' | 'editorial-game';
  bottomNav: 'visible' | 'hidden';
  hasBoard: boolean;
  hasActionBar: boolean;
}

async function runEditorialMatrix(
  page: Page,
  routes: readonly EditorialMatrixRoute[],
): Promise<void> {
  for (const route of routes) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(route.path);
    await expect(page.locator(`#${route.anchor}`)).toBeVisible();
    await expect(page.locator(route.chromeSelector).first()).toBeVisible();
    await page.addStyleTag({
      content: '*, *::before, *::after { transition: none !important; }',
    });

    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const checkVertical = vp.isPortrait || (vp.width === 568 && vp.height === 320);

      for (const meta of BOARD_THEMES) {
        await page.evaluate((themeId) => {
          window.localStorage.setItem('jodachess.boardTheme', themeId);
          document.documentElement.dataset.boardTheme = themeId;
          document.documentElement.dataset.boardMood =
            themeId === 'sand' || themeId === 'obsidian' ? 'dark' : 'light';
        }, meta.id);

        const snap = await page.evaluate(
          ({ anchorId, chromeSel }) => {
            const root = document.getElementById(anchorId);
            const primary = root?.querySelector('.arena-btn--primary');
            const chrome = document.querySelector(chromeSel);
            const rootStyle = root ? window.getComputedStyle(root) : null;
            const primaryStyle = primary ? window.getComputedStyle(primary) : null;
            const chromeStyle = chrome ? window.getComputedStyle(chrome) : null;
            return {
              bg: rootStyle?.backgroundColor ?? '',
              ink: rootStyle?.color ?? '',
              primaryBg: primaryStyle?.backgroundColor ?? '',
              primaryFg: primaryStyle?.color ?? '',
              chromeRadius: chromeStyle?.borderRadius ?? '',
            };
          },
          { anchorId: route.anchor, chromeSel: route.chromeSelector },
        );

        const label = `${route.path} | ${vp.name} | ${meta.id}`;
        expect(snap.bg, `bg ${label}`).toBe(hexToRgbString(meta.editorial.bg));
        expect(snap.ink, `ink ${label}`).toBe(hexToRgbString(meta.editorial.ink));
        expect(wcagContrast(snap.ink, snap.bg), `body contrast ${label}`).toBeGreaterThanOrEqual(
          4.5,
        );
        if (snap.primaryBg) {
          expect(snap.primaryBg, `primaryBg ${label}`).toBe(
            hexToRgbString(meta.editorial.accent),
          );
          expect(snap.primaryFg, `primaryFg ${label}`).toBe(
            hexToRgbString(meta.editorial.accentInk),
          );
          expect(
            wcagContrast(snap.primaryFg, snap.primaryBg),
            `cta contrast ${label}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
        expect(snap.chromeRadius, `radius ${label}`).toBe('0px');
        await assertEditorialContract(page, {
          rootSelector: `#${route.anchor}`,
          topbarVariant: route.topbarVariant,
          bottomNav: route.bottomNav,
          hasBoard: route.hasBoard,
          hasActionBar: route.hasActionBar,
          checkVerticalOverflow: checkVertical,
          label,
        });
      }
    }
  }
}

test.describe('MLP Editorial UI Core & 9x9 Audit (#139, #152, REQ-MLP-007, REQ-MLP-008, REQ-MLP-009)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('verifies / -> /hub -> /roadmap -> /play flow, editorial headers, bottom nav visibility, 3D board art & zero dev IDs', async ({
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

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page).toHaveURL(/\/hub$/);
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.hubView}`,
      topbarVariant: 'editorial-hub',
      bottomNav: 'visible',
      checkVerticalOverflow: true,
      label: '/hub 390x844',
    });

    await page
      .locator(`#${ANCHORS.editorialBottomNav}`)
      .getByRole('button', { name: 'ROADMAP' })
      .click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.roadmapDrawer}`,
      topbarVariant: 'editorial-roadmap',
      bottomNav: 'visible',
      checkVerticalOverflow: true,
      label: '/roadmap 390x844',
    });

    await page.getByTestId('roadmap-gate-info-btn').click();
    await assertModalTouchContract(page, '[data-testid="roadmap-gate-info-modal"]', {
      label: 'GateInfoModal 390x844',
    });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('roadmap-gate-info-modal')).toHaveCount(0);

    await page
      .locator(`#${ANCHORS.editorialBottomNav}`)
      .getByRole('button', { name: 'PLAY' })
      .click();
    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.playArena}`,
      topbarVariant: 'editorial-game',
      bottomNav: 'hidden',
      hasBoard: true,
      hasActionBar: true,
      checkVerticalOverflow: true,
      label: '/play 390x844',
    });

    // Mode/level modal opens, exposes scenario select & Lv cycler, and closes on Escape
    await page.getByTestId('play-mode-switcher-btn').click();
    const popover = page.getByTestId('play-mode-popover');
    await expect(popover).toBeVisible();
    await expect(popover.locator(`#${ANCHORS.playArenaScenarioSelect}`)).toHaveValue('sparring');
    await expect(popover.getByRole('button', { name: /cycle difficulty/i })).toHaveText('Lv1');
    await assertModalTouchContract(page, '[data-testid="play-mode-popover"]', {
      label: 'PlayModeModal 390x844',
    });
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);

    // 12 luxury satin WebP pieces & .cboard-stage circular legal dots carve-out preserved
    const pieceMetrics = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('img.piece-img'));
      return {
        count: imgs.length,
        allLoaded: imgs.every(
          (img) => img.complete && img.naturalWidth === 216 && img.naturalHeight === 324,
        ),
      };
    });
    expect(pieceMetrics.count).toBe(32);
    expect(pieceMetrics.allLoaded).toBe(true);

    await page.getByRole('button', { name: 'e2' }).click();
    const dotRadius = await page.evaluate(() => {
      const dot = document.querySelector<HTMLElement>('.cb-legal-dot');
      return dot ? window.getComputedStyle(dot).borderRadius : '';
    });
    expect(dotRadius).not.toBe('0px');
    await page.keyboard.press('Escape');

    // Back arrow returns to /hub
    await page.getByRole('button', { name: /back to hub/i }).click();
    await expect(page).toHaveURL(/\/hub$/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('collapses COACH NOTE on portrait mobile, auto-expands on live blunder, and switches Sparring/Rapid 4-col action bars', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/play?mode=sparring&level=3');

    const toggle = page.getByTestId('coach-note-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toHaveCount(0);
    await expect(page.getByTestId('play-eval-badge')).toHaveText('+0.0');
    await expect(page.locator(`#${ANCHORS.editorialBottomNav}`)).toHaveCount(0);

    // Status strip & Sparring 4-col bar
    const boardBar = page.locator(`#${ANCHORS.playArenaBoardBar}`);
    await expect(boardBar).toContainText('White to move');
    await expect(boardBar).toContainText('Mat: 0');
    await expect(boardBar).toContainText('Move 1');

    const footer = page.locator(`#${ANCHORS.coachCornerFooter}`);
    for (const label of ['Hint', 'Back', 'Reset', 'Finish']) {
      await expect(footer.getByRole('button', { name: label })).toBeVisible();
    }

    // Manual toggle open / close
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`#${ANCHORS.coachCornerFeed}`)).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    // Play 1. e4 then blunder 2. Ba6 -> COACH NOTE auto-expands
    await page.getByRole('button', { name: 'e2' }).click();
    await page.getByRole('button', { name: 'e4' }).click();
    await expect(page.getByTestId('play-move-counter')).toContainText(/Move 2|Move 1/, {
      timeout: 15_000,
    });
    await page.waitForTimeout(1000);
    await page.getByRole('button', { name: 'f1' }).click();
    await page.getByRole('button', { name: 'a6' }).click();

    await expect(page.locator(`#${ANCHORS.coachCornerBlunderAlert}`)).toBeVisible({
      timeout: 15_000,
    });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.playArena}`,
      topbarVariant: 'editorial-game',
      bottomNav: 'hidden',
      hasBoard: true,
      hasActionBar: true,
      checkVerticalOverflow: true,
      label: '/play blunder expanded',
    });

    // Rewind via Back button in 4-col footer
    await footer.getByRole('button', { name: 'Back' }).click();
    await expect(page.locator(`#${ANCHORS.coachCornerBlunderAlert}`)).toHaveCount(0);

    // Switch to Rapid via popover -> verify Rapid 4-col action bar + clock
    await page.getByTestId('play-mode-switcher-btn').click();
    await page.locator(`#${ANCHORS.playArenaScenarioSelect}`).selectOption('rapid:15+10');
    await expect(page).toHaveURL(/mode=rapid_training&tc=15%2B10/);
    await expect(page.locator(`#${ANCHORS.playArenaClock}`)).toBeVisible();
    await expect(footer.getByRole('button', { name: /pause/i })).toBeVisible();
    await expect(page.getByTestId('rapid-move12-toggle')).toBeVisible();
    await expect(footer.getByRole('button', { name: /resign/i })).toBeVisible();
    await expect(footer.getByRole('button', { name: 'Finish' })).toBeVisible();
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.playArena}`,
      topbarVariant: 'editorial-game',
      bottomNav: 'hidden',
      hasBoard: true,
      hasActionBar: true,
      checkVerticalOverflow: true,
      label: '/play rapid 390x844',
    });
  });

  test('renders adaptive 2-column editorial desktop stage at 1280x800 with 380px zero-radius COACH NOTE', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/play?mode=sparring&level=1');

    await expect(page.locator(`#${ANCHORS.playArena}`)).toHaveAttribute(
      'data-play-layout',
      'desktop',
    );
    await expect(page.locator(`#${ANCHORS.editorialBottomNav}`)).toHaveCount(0);
    await expect(page.getByTestId('coach-note-toggle')).toHaveCount(0);
    await expect(page.locator(`#${ANCHORS.coachCorner}`)).toHaveAttribute(
      'data-coach-expanded',
      'true',
    );

    const geometry = await page.evaluate(
      ({ hudId, boardId, coachId }) => {
        const hudRect = document.getElementById(hudId)!.getBoundingClientRect();
        const boardRect = document.getElementById(boardId)!.getBoundingClientRect();
        const coachEl = document.getElementById(coachId)!;
        const coachRect = coachEl.getBoundingClientRect();
        const coachRadius = window.getComputedStyle(coachEl).borderRadius;
        return {
          hudWidth: hudRect.width,
          boardRight: boardRect.right,
          coachLeft: coachRect.left,
          coachWidth: coachRect.width,
          coachRadius,
        };
      },
      {
        hudId: ANCHORS.playArenaHud,
        boardId: ANCHORS.playArenaBoard,
        coachId: ANCHORS.coachCorner,
      },
    );

    expect(geometry.hudWidth).toBeLessThanOrEqual(1122);
    expect(geometry.boardRight).toBeLessThan(geometry.coachLeft);
    expect(geometry.coachWidth).toBeGreaterThanOrEqual(360);
    expect(geometry.coachWidth).toBeLessThanOrEqual(400);
    expect(geometry.coachRadius).toBe('0px');
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.playArena}`,
      topbarVariant: 'editorial-game',
      bottomNav: 'hidden',
      hasBoard: true,
      hasActionBar: true,
      label: '/play desktop 1280x800',
    });
  });

  test('audits 12 core & board arena editorial screens (SignIn, Hub, Roadmap, Play, Lesson, Phases 1–6 & Mistake Vault) across full 9 viewports x 9 themes matrix (WCAG AA, 0px radius, zero overflow)', async ({
    page,
  }) => {
    test.setTimeout(600_000);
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

    await page.route('**/api/curriculum/exams/yu_6_1_1/session', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          moduleId: 'yu_6_1_1',
          phaseId: 'phase_6',
          exists: false,
          totalLimitSec: 3600,
          cooldownActive: false,
          cooldownUntil: null,
          cooldownRemainingSec: 0,
          resetBlockModuleIds: ['yu_6_1_1'],
          session: null,
        }),
      });
    });

    const detailRes = await page.request.get('/api/curriculum/modules/st_2_1_5');
    expect(detailRes.ok()).toBe(true);
    const vaultDetail = (await detailRes.json()) as {
      module: { title: { en: string; uk: string } };
      exercises: Array<{ exerciseId: string } & Record<string, unknown>>;
    };
    expect(vaultDetail.exercises.length).toBeGreaterThan(0);
    const firstVaultEx = vaultDetail.exercises[0];
    await page.route('**/api/curriculum/mistake-vault*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total: 1,
          limit: 50,
          items: [
            {
              state: {
                uid: 'dev-local-player',
                exerciseId: firstVaultEx.exerciseId,
                moduleId: 'st_2_1_5',
                attemptsCount: 2,
                solvedCount: 0,
                blunderCount: 1,
                avgSolveTimeMs: 4200,
                streakCount: 1,
                inMistakeVault: true,
                lastAttemptAt: '2026-12-24T07:00:00Z',
                nextReviewAt: null,
              },
              exercise: firstVaultEx,
              moduleTitle: vaultDetail.module.title,
            },
          ],
        }),
      });
    });

    const coreRoutes: readonly EditorialMatrixRoute[] = [
      {
        path: '/signin',
        anchor: ANCHORS.signinView,
        chromeSelector: `#${ANCHORS.signinViewCard}`,
        bottomNav: 'hidden',
        hasBoard: false,
        hasActionBar: false,
      },
      {
        path: '/hub',
        anchor: ANCHORS.hubView,
        chromeSelector: `#${ANCHORS.hubHeroCard}`,
        topbarVariant: 'editorial-hub',
        bottomNav: 'visible',
        hasBoard: false,
        hasActionBar: false,
      },
      {
        path: '/roadmap?phase=phase_1',
        anchor: ANCHORS.roadmapDrawer,
        chromeSelector: `#${ANCHORS.roadmapDrawerModuleCard}`,
        topbarVariant: 'editorial-roadmap',
        bottomNav: 'visible',
        hasBoard: false,
        hasActionBar: false,
      },
      {
        path: '/play?mode=sparring&level=1',
        anchor: ANCHORS.playArena,
        chromeSelector: `#${ANCHORS.coachCornerFooter}`,
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
      {
        path: '/learn/mg_1_1_1?tab=lesson',
        anchor: ANCHORS.learnArena,
        chromeSelector: '.editorial-play-action-bar',
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
      {
        path: '/learn/mg_1_1_3?tab=practice',
        anchor: ANCHORS.learnArena,
        chromeSelector: '.editorial-play-action-bar',
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
      {
        path: '/learn/st_2_1_5?tab=practice',
        anchor: ANCHORS.learnArena,
        chromeSelector: '.editorial-play-action-bar',
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
      {
        path: '/learn/eg_3_1_1?tab=practice',
        anchor: ANCHORS.learnArena,
        chromeSelector: '.editorial-play-action-bar',
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
      {
        path: '/learn/im_4_1_1?tab=practice',
        anchor: ANCHORS.learnArena,
        chromeSelector: '.editorial-play-action-bar',
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
      {
        path: '/learn/wp_5_1_6?tab=practice',
        anchor: ANCHORS.learnArena,
        chromeSelector: '.editorial-play-action-bar',
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
      {
        path: '/learn/yu_6_1_1?tab=practice',
        anchor: ANCHORS.learnArenaExam,
        chromeSelector: '.editorial-play-action-bar',
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
      {
        path: '/mistake-vault?moduleId=st_2_1_5',
        anchor: ANCHORS.mistakeVault,
        chromeSelector: '.editorial-play-action-bar',
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
    ];

    await runEditorialMatrix(page, coreRoutes);

    expect(EDITORIAL_DEV_ID_PATTERN.test('ST-2.1.1')).toBe(true);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('audits 4 post-game, profile & admin editorial pages (Scorecard, Badges, Diary & Admin) across full 9 viewports x 9 themes matrix plus Review tab', async ({
    page,
  }) => {
    test.setTimeout(360_000);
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

    const authHeaders = { Authorization: 'Bearer dev:player@jodachess.local' };
    const seededGameRes = await page.request.post('/api/games', {
      headers: authHeaders,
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
    expect(seededGameRes.status()).toBe(201);
    const { gameId: seededGameId } = (await seededGameRes.json()) as { gameId: string };
    const rxRes = await page.request.post('/api/feedback/reaction', {
      headers: authHeaders,
      data: {
        gameId: seededGameId,
        fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
        moveSan: 'Bb5',
        persona: 'academy',
        lang: 'en',
        coachText: 'Pin pressure against e5 defender.',
        reaction: 'helpful',
      },
    });
    expect(rxRes.status()).toBe(201);
    const pulseRes = await page.request.post('/api/feedback/pulse', {
      headers: authHeaders,
      data: {
        gameId: seededGameId,
        rating: 'just_right',
        note: 'Great editorial telemetry audit!',
      },
    });
    expect(pulseRes.status()).toBe(201);

    const pageRoutes: readonly EditorialMatrixRoute[] = [
      {
        path: '/scorecard/demo-game',
        anchor: ANCHORS.scorecardView,
        chromeSelector: '.editorial-scorecard-hero',
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: false,
        hasActionBar: true,
      },
      {
        path: '/profile/badges',
        anchor: ANCHORS.badgeCabinet,
        chromeSelector: '.editorial-badge-card',
        topbarVariant: 'editorial-hub',
        bottomNav: 'visible',
        hasBoard: false,
        hasActionBar: false,
      },
      {
        path: '/profile/diary',
        anchor: ANCHORS.annotatedDiary,
        chromeSelector: '.editorial-diary-card',
        topbarVariant: 'editorial-roadmap',
        bottomNav: 'visible',
        hasBoard: false,
        hasActionBar: false,
      },
      {
        path: '/admin/feedback?filter=all&limit=5',
        anchor: ANCHORS.adminFeedback,
        chromeSelector: '.editorial-admin-panel',
        topbarVariant: 'editorial-roadmap',
        bottomNav: 'visible',
        hasBoard: false,
        hasActionBar: false,
      },
    ];

    await runEditorialMatrix(page, pageRoutes);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('audits all 4 bonus states (SettingsModal, Hub 5D Radar Modal, Review tab & Play Rapid 15+10) across full 9 viewports x 9 themes matrix (#160, REQ-MLP-014)', async ({
    page,
  }) => {
    test.setTimeout(360_000);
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

    const bonusRoutes: readonly EditorialMatrixRoute[] = [
      {
        path: '/scorecard/demo-game?tab=review',
        anchor: ANCHORS.scorecardView,
        chromeSelector: `#${ANCHORS.scorecardViewSelfReview}`,
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: false,
        hasActionBar: true,
      },
      {
        path: '/play?mode=rapid_training&tc=15%2B10&level=4',
        anchor: ANCHORS.playArena,
        chromeSelector: `#${ANCHORS.playArenaClock}`,
        topbarVariant: 'editorial-game',
        bottomNav: 'hidden',
        hasBoard: true,
        hasActionBar: true,
      },
    ];

    await runEditorialMatrix(page, bonusRoutes);

    // Bonus 17: SettingsModal across 9 viewports x 9 themes
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/hub?settings=open');
    const settingsModal = page.locator(`#${ANCHORS.settingsModal}`);
    await expect(settingsModal).toBeVisible();
    await page.addStyleTag({
      content: '*, *::before, *::after { transition: none !important; }',
    });
    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const checkVertical = vp.isPortrait || (vp.width === 568 && vp.height === 320);
      for (const meta of BOARD_THEMES) {
        await page.evaluate((themeId) => {
          window.localStorage.setItem('jodachess.boardTheme', themeId);
          document.documentElement.dataset.boardTheme = themeId;
          document.documentElement.dataset.boardMood =
            themeId === 'sand' || themeId === 'obsidian' ? 'dark' : 'light';
        }, meta.id);
        const snap = await page.evaluate((modalId) => {
          const modalEl = document.getElementById(modalId);
          const primary = modalEl?.querySelector('.arena-btn--primary');
          const ms = modalEl ? window.getComputedStyle(modalEl) : null;
          const ps = primary ? window.getComputedStyle(primary) : null;
          return {
            bg: ms?.backgroundColor ?? '',
            fg: ms?.color ?? '',
            radius: ms?.borderRadius ?? '',
            primaryBg: ps?.backgroundColor ?? '',
            primaryFg: ps?.color ?? '',
          };
        }, ANCHORS.settingsModal);
        const label = `SettingsModal | ${vp.name} | ${meta.id}`;
        expect(snap.radius, `radius ${label}`).toBe('0px');
        expect(wcagContrast(snap.fg, snap.bg), `contrast ${label}`).toBeGreaterThanOrEqual(4.5);
        if (snap.primaryBg) {
          expect(
            wcagContrast(snap.primaryFg, snap.primaryBg),
            `cta contrast ${label}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
        await assertEditorialContract(page, {
          rootSelector: `#${ANCHORS.settingsModal}`,
          hasTopBar: false,
          checkVerticalOverflow: checkVertical,
          label,
        });
      }
    }

    // Bonus 18: Hub 5D Radar Modal across 9 viewports x 9 themes
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/hub');
    await page.locator('.editorial-hub-radar-btn').click();
    await expect(page.locator(`#${ANCHORS.hubRadarModal}`)).toBeVisible();
    await assertModalTouchContract(page, '.editorial-radar-modal__panel', {
      label: 'HubRadarModal 390x844',
    });
    await page.addStyleTag({
      content: '*, *::before, *::after { transition: none !important; }',
    });
    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const checkVertical = vp.isPortrait || (vp.width === 568 && vp.height === 320);
      for (const meta of BOARD_THEMES) {
        await page.evaluate((themeId) => {
          window.localStorage.setItem('jodachess.boardTheme', themeId);
          document.documentElement.dataset.boardTheme = themeId;
          document.documentElement.dataset.boardMood =
            themeId === 'sand' || themeId === 'obsidian' ? 'dark' : 'light';
        }, meta.id);
        const snap = await page.evaluate(() => {
          const panel = document.querySelector<HTMLElement>('.editorial-radar-modal__panel');
          const ps = panel ? window.getComputedStyle(panel) : null;
          return {
            bg: ps?.backgroundColor ?? '',
            fg: ps?.color ?? '',
            radius: ps?.borderRadius ?? '',
          };
        });
        const label = `HubRadarModal | ${vp.name} | ${meta.id}`;
        expect(snap.radius, `radius ${label}`).toBe('0px');
        expect(wcagContrast(snap.fg, snap.bg), `contrast ${label}`).toBeGreaterThanOrEqual(4.5);
        await assertEditorialContract(page, {
          rootSelector: '.editorial-radar-modal__panel',
          hasTopBar: false,
          checkVerticalOverflow: checkVertical,
          label,
        });
      }
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
