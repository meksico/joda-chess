import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { BOARD_THEME_IDS } from '../src/shared/boardThemes';
import { PHASE_1_ROADMAP_MODULE_IDS } from '../src/shared/roadmapTiles';
import {
  assertEditorialContract,
  assertZeroOverflow,
  navigateViaMenu,
  NINE_VIEWPORTS,
  openSettingsFromMenu,
  resetDevProfilePrefs,
  switchMenuLanguage,
} from './navHelpers';

const DEV_ID_RE = /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b/;
const STRK_RE = /\bSTRK-\d+\b/;

test.describe('Curriculum Roadmap 3D Zigzag, Deep-Link Routes & Interactive Lesson Cards (#38, #138)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('navigates /roadmap phases via switcher popover, enforces anti-CRM zero dev IDs, and supports Back/Forward + Escape + /hub', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    // Open Roadmap from global Account Menu
    await navigateViaMenu(page, /curriculum roadmap/i);
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
    await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.roadmapZigzagViewport}`)).toBeVisible();
    await expect(page.getByTestId('roadmap-next-badge')).toBeVisible();

    // Anti-CRM: zero visible dev IDs anywhere inside #roadmap-drawer
    const p1Text = await page.locator(`#${ANCHORS.roadmapDrawer}`).innerText();
    expect(p1Text).not.toMatch(DEV_ID_RE);
    expect(p1Text).not.toMatch(STRK_RE);

    // Selecting a tile updates #roadmap-drawer__module-card
    await page.locator('button[data-module-code="MG-1.1.3"]').click();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerModuleCard}`)).toHaveAttribute(
      'data-module-code',
      'MG-1.1.3',
    );

    // Switch to Phase 3 via Phase Switcher popover
    await page.getByTestId('roadmap-phase-switcher-btn').click();
    await expect(page.locator(`#${ANCHORS.roadmapDrawerPhaseList}`)).toBeVisible();
    await page.getByRole('button', { name: /Phase 3: Endgames/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_3$/);
    await expect(page.locator('button[data-module-code="EG-3.3.6"]')).toBeAttached();

    // Switch to Phase 5 (playable at v0.4.0 GA)
    await page.getByTestId('roadmap-phase-switcher-btn').click();
    await page.getByRole('button', { name: /Phase 5: Woodpecker/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5$/);
    await expect(page.locator('button[data-module-code="WP-5.1.1"]')).toBeAttached();
    await expect(page.getByText(/Coming in v0\.4\.0/i)).toHaveCount(0);
    const p5Text = await page.locator(`#${ANCHORS.roadmapDrawer}`).innerText();
    expect(p5Text).not.toMatch(DEV_ID_RE);
    expect(p5Text).not.toMatch(STRK_RE);

    // Browser Back/Forward parity
    await page.goBack();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_3$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5$/);

    // Escape closes drawer back to Play Arena
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);

    // Back button (←) on editorial-roadmap topbar navigates to /hub
    await page.goto('/roadmap?phase=phase_1');
    await page.getByRole('button', { name: /back to hub/i }).click();
    await expect(page).toHaveURL(/\/hub$/);

    // EditorialBottomNav navigates Roadmap -> Hub cleanly
    await page
      .locator(`#${ANCHORS.editorialBottomNav}`)
      .getByRole('button', { name: 'ROADMAP' })
      .click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
    await page
      .locator(`#${ANCHORS.editorialBottomNav}`)
      .getByRole('button', { name: 'HUB' })
      .click();
    await expect(page).toHaveURL(/\/hub$/);
  });

  test('completes interactive Lesson Card micro-check (standard + kingless FEN), switches EN/UK, and recovers missing moduleId', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });

    // Cold-load /learn/mg_1_1_1?tab=lesson
    await page.goto('/learn/mg_1_1_1?tab=lesson');
    await expect(page.locator(`#${ANCHORS.learnArena}`)).toBeVisible();
    const lessonBoard = page.locator(`#${ANCHORS.learnArenaBoard}`);
    await expect(lessonBoard).toBeVisible();
    await expect(lessonBoard).toHaveAttribute('data-board-theme', 'forest');
    await expect(lessonBoard).toHaveAttribute('data-board-frame', 'tray');
    await expect(lessonBoard.locator('img.piece-img')).toHaveCount(8);
    expect(await lessonBoard.textContent()).not.toMatch(/[♔♕♖♗♘♙♚♛♜♝♞♟]/);
    await expect(page.locator(`#${ANCHORS.learnArenaArrows}`)).toBeVisible();

    // Open Settings via Account Menu from Lesson header and verify live theme/frame update across tabs (#97)
    await openSettingsFromMenu(page);
    const styleSection = page.locator(`#${ANCHORS.settingsModalBoardStyle}`);
    await expect(styleSection).toBeVisible();
    await styleSection.locator('[data-board-theme-option="nordic"]').click();
    await styleSection.locator('[data-board-frame-option="slab"]').click();
    await expect(lessonBoard).toHaveAttribute('data-board-theme', 'nordic');
    await expect(lessonBoard).toHaveAttribute('data-board-frame', 'slab');
    await page.keyboard.press('Escape');
    await expect(page.locator(`#${ANCHORS.settingsModal}`)).toHaveCount(0);

    // Wrong move triggers retry hint
    await page.getByRole('button', { name: 'a2', exact: true }).click();
    await page.getByRole('button', { name: 'a3', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toContainText(/Try Again/i);

    // Valid target move b2 -> b4 solves micro-check
    await page.getByRole('button', { name: 'b2', exact: true }).click();
    await page.getByRole('button', { name: 'b4', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toContainText(/Solved/i);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toHaveCount(0);

    // Switch to UK bilingual mode
    await switchMenuLanguage(page, 'uk');
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toContainText(/Виконано/i);

    // Switch to Practice tab and verify URL + shared theme/frame inheritance + Back history
    await page.getByRole('tab', { name: /Практика/i }).click();
    await expect(page).toHaveURL(/\/learn\/mg_1_1_1\?tab=practice$/);
    await expect(page.locator(`#${ANCHORS.learnArenaPractice}`)).toBeVisible();
    await expect(lessonBoard).toHaveAttribute('data-board-theme', 'nordic');
    await expect(lessonBoard).toHaveAttribute('data-board-frame', 'slab');

    await page.goBack();
    await expect(page).toHaveURL(/\/learn\/mg_1_1_1\?tab=lesson$/);

    // Restore EN so persisted /api/me preference renders English micro-check label below
    await switchMenuLanguage(page, 'en');

    // Kingless Phase 1 lesson card (mg_1_1_2: 8v8 Pawn Race)
    await page.goto('/learn/mg_1_1_2?tab=lesson');
    await expect(lessonBoard).toBeVisible();
    await expect(lessonBoard).toHaveAttribute('data-board-theme', 'nordic');
    await expect(lessonBoard).toHaveAttribute('data-board-frame', 'slab');
    await expect(lessonBoard.locator('img.piece-img')).toHaveCount(16);
    expect(await lessonBoard.textContent()).not.toMatch(/[♔♕♖♗♘♙♚♛♜♝♞♟]/);
    await page.getByRole('button', { name: 'e2', exact: true }).click();
    await page.getByRole('button', { name: 'e4', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toContainText(/Solved/i);

    // Missing module deep-link recovers cleanly to /roadmap with error toast
    await page.goto('/learn/nonexistent_module_id');
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_1$/);
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.toastBanner}`)).toHaveClass(/editorial-toast--error/);
  });

  test('keeps full-width slab board and unclipped wrapped action bar buttons in iOS Safari portrait 390x680 (#169)', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('jodachess.boardFrame', 'slab');
    });
    await page.setViewportSize({ width: 390, height: 680 });
    await page.goto('/learn/mg_1_1_1?tab=lesson');

    const board = page.locator(`#${ANCHORS.learnArenaBoard}`);
    await expect(board).toBeVisible();
    await expect(board).toHaveAttribute('data-board-frame', 'slab');

    await expect(page.getByTestId('lesson-concept-toggle')).toHaveCount(0);
    await expect(page.locator('.editorial-lesson-micro-strip')).toHaveCount(0);
    const deck = page.locator('[data-deck-mode="portrait-deck"]');
    await expect(deck).toBeVisible();
    await expect(deck.getByTestId('msg-deck-counter')).toHaveText('1/2');

    const assertFullWidthBoardAndButtons = async (ctx: string) => {
      const metrics = await page.evaluate((boardId) => {
        const boardEl = document.getElementById(boardId)!;
        const boardRect = boardEl.getBoundingClientRect();
        const buttons = Array.from(
          document.querySelectorAll<HTMLButtonElement>('.editorial-play-action-bar .editorial-play-action-btn'),
        ).map((btn) => {
          const r = btn.getBoundingClientRect();
          return {
            text: (btn.textContent ?? '').trim(),
            width: r.width,
            height: r.height,
            scrollWidth: btn.scrollWidth,
            clientWidth: btn.clientWidth,
            scrollHeight: btn.scrollHeight,
            clientHeight: btn.clientHeight,
          };
        });
        return {
          vw: window.innerWidth,
          boardLeft: boardRect.left,
          boardRight: boardRect.right,
          boardWidth: boardRect.width,
          buttons,
        };
      }, ANCHORS.learnArenaBoard);

      expect(metrics.boardWidth, `full-width board (${ctx})`).toBeGreaterThanOrEqual(388);
      expect(metrics.boardLeft, `left margin (${ctx})`).toBeLessThanOrEqual(1);
      expect(metrics.vw - metrics.boardRight, `right margin (${ctx})`).toBeLessThanOrEqual(1);
      for (const btn of metrics.buttons) {
        expect(btn.height, `button height "${btn.text}" (${ctx})`).toBeGreaterThanOrEqual(45);
        expect(btn.height, `button height "${btn.text}" (${ctx})`).toBeLessThanOrEqual(48);
        expect(btn.scrollWidth, `no horizontal clip "${btn.text}" (${ctx})`).toBeLessThanOrEqual(
          btn.clientWidth + 1,
        );
        expect(btn.scrollHeight, `no vertical clip "${btn.text}" (${ctx})`).toBeLessThanOrEqual(
          btn.clientHeight + 1,
        );
      }
    };

    const initialBoardTop = await page.evaluate((boardId) => {
      return document.getElementById(boardId)!.getBoundingClientRect().top;
    }, ANCHORS.learnArenaBoard);
    await assertFullWidthBoardAndButtons('portrait deck pre-solve EN');

    // Verify deck ^/v navigation and keyboard slider before solving
    await deck.getByRole('button', { name: /older message/i }).click();
    await expect(deck.getByTestId('msg-deck-counter')).toHaveText('2/2');
    await deck.getByRole('button', { name: /newer message/i }).click();
    await expect(deck.getByTestId('msg-deck-counter')).toHaveText('1/2');

    // Solve micro-check -> solved card prepends at 1/3, board stays full width & <=1px top shift
    await page.getByRole('button', { name: 'b2', exact: true }).click();
    await page.getByRole('button', { name: 'b4', exact: true }).click();
    await expect(page.locator(`#${ANCHORS.learnArenaMicrocheck}`)).toContainText(/Solved/i);
    await expect(deck.getByTestId('msg-deck-counter')).toHaveText('1/3');
    const solvedBoardTop = await page.evaluate((boardId) => {
      return document.getElementById(boardId)!.getBoundingClientRect().top;
    }, ANCHORS.learnArenaBoard);
    expect(Math.abs(solvedBoardTop - initialBoardTop)).toBeLessThanOrEqual(1);
    await expect(page.getByRole('button', { name: 'Practice →' })).toBeVisible();
    await assertFullWidthBoardAndButtons('portrait deck solved EN');
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.learnArena}`,
      topbarVariant: 'editorial-game',
      bottomNav: 'hidden',
      hasBoard: true,
      hasActionBar: true,
      checkVerticalOverflow: true,
      label: '/learn/mg_1_1_1 390x680 slab solved EN',
    });

    // Verify UK solved CTA ("До практики →") also renders unclipped
    await switchMenuLanguage(page, 'uk');
    await expect(page.getByRole('button', { name: 'До практики →' })).toBeVisible();
    await assertFullWidthBoardAndButtons('portrait deck solved UK');
    await assertZeroOverflow(page, { checkVertical: true });
    await switchMenuLanguage(page, 'en');
  });

  test('keeps constant orthographic aspect ratio across scroll and opacity=1 on Phase 1 (illustrated) and Phase 2 (classic) without WebKit perspective distortion (#147, #218)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    const verifyOrthographicPhase = async (
      path: string,
      expectedMinRatio: number,
      expectedMaxRatio: number,
      expectIllustrated: boolean,
      expectNextBadge: boolean,
    ) => {
      await page.goto(path);
      const viewport = page.locator(`#${ANCHORS.roadmapZigzagViewport}`);
      await expect(viewport).toBeVisible();
      await expect(viewport).toHaveAttribute(
        'data-illustrated',
        expectIllustrated ? 'true' : 'false',
      );
      if (expectNextBadge) {
        await expect(page.getByTestId('roadmap-next-badge')).toBeVisible();
      }

      const styleCheck = await page.evaluate(
        ({ vpId, isIllustrated }) => {
          const vp = document.getElementById(vpId)!;
          const plane = vp.querySelector<HTMLElement>('.roadmap-zigzag-plane')!;
          const slots = Array.from(vp.querySelectorAll<HTMLElement>('.zigzag-slot'));
          // Strip will-change inline to mirror WebKit not flattening preserve-3d on opacity hints.
          for (const slot of slots) {
            slot.style.willChange = 'auto';
          }
          const tileTransforms = isIllustrated
            ? [
                ...new Set(
                  Array.from(vp.querySelectorAll<HTMLElement>('.zigzag-tile--illustrated')).map(
                    (t) => window.getComputedStyle(t).transform,
                  ),
                ),
              ]
            : [];
          return {
            vpPerspective: window.getComputedStyle(vp).perspective,
            planeTransformStyle: window.getComputedStyle(plane).transformStyle,
            slotTransformStyles: [
              ...new Set(slots.map((s) => window.getComputedStyle(s).transformStyle)),
            ],
            tileTransforms,
            maxScroll: Math.max(0, vp.scrollHeight - vp.clientHeight),
          };
        },
        { vpId: ANCHORS.roadmapZigzagViewport, isIllustrated: expectIllustrated },
      );

      expect(styleCheck.vpPerspective).toBe('none');
      expect(styleCheck.planeTransformStyle).toBe('flat');
      expect(styleCheck.slotTransformStyles).toEqual(['flat']);
      if (expectIllustrated) {
        expect(styleCheck.tileTransforms).toEqual(['none']);
      }

      const scrollPositions = [0, Math.round(styleCheck.maxScroll / 2), styleCheck.maxScroll];
      let sawTranslucent = false;
      let sawOpaque = false;

      for (const scrollTop of scrollPositions) {
        const samples = await page.evaluate(
          async ({ vpId, targetScroll }) => {
            const vp = document.getElementById(vpId)!;
            vp.scrollTop = targetScroll;
            await new Promise<void>((r) =>
              requestAnimationFrame(() => requestAnimationFrame(() => r())),
            );
            const vpRect = vp.getBoundingClientRect();
            const tiles = Array.from(vp.querySelectorAll<HTMLElement>('.zigzag-tile'));
            const measured: { opacity: number; ratio: number; isBg: boolean }[] = [];
            for (const tile of tiles) {
              const rect = tile.getBoundingClientRect();
              const intersects = rect.bottom > vpRect.top && rect.top < vpRect.bottom;
              if (!intersects || rect.height === 0) {
                continue;
              }
              const slot = tile.closest<HTMLElement>('.zigzag-slot');
              const opacity = slot ? Number.parseFloat(window.getComputedStyle(slot).opacity) : 1;
              measured.push({
                opacity,
                ratio: rect.width / rect.height,
                isBg: tile.classList.contains('zigzag-tile--bg'),
              });
            }
            return measured;
          },
          { vpId: ANCHORS.roadmapZigzagViewport, targetScroll: scrollTop },
        );

        expect(samples.length).toBeGreaterThan(0);
        for (const s of samples) {
          if (!s.isBg && s.opacity < 0.99) {
            sawTranslucent = true;
          }
          if (!s.isBg && s.opacity >= 0.999) {
            sawOpaque = true;
          }
          expect(
            s.ratio,
            `aspect ratio drift (${path}) at scrollTop=${scrollTop} opacity=${s.opacity} isBg=${s.isBg}`,
          ).toBeGreaterThanOrEqual(expectedMinRatio);
          expect(
            s.ratio,
            `aspect ratio drift (${path}) at scrollTop=${scrollTop} opacity=${s.opacity} isBg=${s.isBg}`,
          ).toBeLessThanOrEqual(expectedMaxRatio);
        }
      }

      expect(sawTranslucent, `sawTranslucent ${path}`).toBe(true);
      expect(sawOpaque, `sawOpaque ${path}`).toBe(true);

      if (expectNextBadge) {
        const nextBadgeInfo = await page.evaluate((vpId) => {
          const vp = document.getElementById(vpId)!;
          const badge = vp.querySelector<HTMLElement>('[data-testid="roadmap-next-badge"]')!;
          const slot = badge.closest<HTMLElement>('.zigzag-slot')!;
          const tile = slot.querySelector<HTMLElement>('button.zigzag-tile')!;
          const badgeRect = badge.getBoundingClientRect();
          const tileRect = tile.getBoundingClientRect();
          return {
            badgeHeight: badgeRect.height,
            badgeTop: badgeRect.top,
            tileCenterY: tileRect.top + tileRect.height / 2,
            slotZIndex: Number.parseInt(window.getComputedStyle(slot).zIndex, 10),
          };
        }, ANCHORS.roadmapZigzagViewport);

        expect(nextBadgeInfo.badgeHeight).toBeGreaterThan(0);
        expect(nextBadgeInfo.badgeTop).toBeLessThan(nextBadgeInfo.tileCenterY);
        expect(nextBadgeInfo.slotZIndex).toBeGreaterThanOrEqual(6);
      }
    };

    await verifyOrthographicPhase('/roadmap?phase=phase_1', 1.24, 1.32, true, true);
    await verifyOrthographicPhase('/roadmap?phase=phase_2', 1.44, 1.55, false, false);
  });

  test('renders illustrated Phase 1 roadmap (24 WebPs + locked + stars_1..3), golden SVG path, HTTP cache, 9 themes & classic Phase 2 (#218, REQ-UX-024)', async ({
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

    // Verify HTTP 200, image/webp MIME and 7-day Cache-Control on all 28 sliced assets.
    const allAssetPaths = [
      ...PHASE_1_ROADMAP_MODULE_IDS.map((id) => `/roadmap-tiles/phase_1/${id}.webp`),
      '/roadmap-tiles/shared/locked.webp',
      '/roadmap-tiles/shared/stars_1.webp',
      '/roadmap-tiles/shared/stars_2.webp',
      '/roadmap-tiles/shared/stars_3.webp',
    ];
    for (const assetPath of allAssetPaths) {
      const res = await page.request.get(assetPath);
      expect(res.status(), `status ${assetPath}`).toBe(200);
      expect(res.headers()['content-type'] ?? '', `mime ${assetPath}`).toContain('image/webp');
      const cc = res.headers()['cache-control'] ?? '';
      expect(cc, `max-age ${assetPath}`).toContain('max-age=604800');
      expect(cc, `swr ${assetPath}`).toContain('stale-while-revalidate=86400');
    }

    // Build mock phases payload exercising 1★, 2★, 3★, NEXT, unlocked & locked simultaneously.
    const realPhasesRes = await page.request.get('/api/curriculum/phases');
    expect(realPhasesRes.ok()).toBe(true);
    const phasesPayload = (await realPhasesRes.json()) as {
      phases: Array<{
        phase: { phaseId: string };
        masteredModules: number;
        earnedStars: number;
        modules: Array<{
          module: { moduleId: string };
          progress: { status: string; stars: number; bestScore100: number; attemptsCount: number };
        }>;
      }>;
    };
    const p1 = phasesPayload.phases.find((entry) => entry.phase.phaseId === 'phase_1')!;
    p1.modules.forEach((entry, idx) => {
      if (idx === 0) {
        entry.progress = { ...entry.progress, status: 'mastered', stars: 1, bestScore100: 70, attemptsCount: 1 };
      } else if (idx === 1) {
        entry.progress = { ...entry.progress, status: 'mastered', stars: 2, bestScore100: 82, attemptsCount: 1 };
      } else if (idx === 2) {
        entry.progress = { ...entry.progress, status: 'mastered', stars: 3, bestScore100: 95, attemptsCount: 1 };
      } else if (idx < 23) {
        entry.progress = { ...entry.progress, status: 'unlocked', stars: 0, bestScore100: 0, attemptsCount: 0 };
      } else {
        entry.progress = { ...entry.progress, status: 'locked', stars: 0, bestScore100: 0, attemptsCount: 0 };
      }
    });
    p1.masteredModules = 3;
    p1.earnedStars = 6;

    await page.route('**/api/curriculum/phases', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(phasesPayload),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/roadmap?phase=phase_1');
    const viewport = page.locator(`#${ANCHORS.roadmapZigzagViewport}`);
    await expect(viewport).toHaveAttribute('data-illustrated', 'true');
    await expect(page.locator('.is-bg-only')).toHaveCount(0);

    const pathSvg = page.getByTestId('roadmap-zigzag-path');
    await expect(pathSvg).toBeVisible();
    await expect(pathSvg.locator('[data-edge-id]')).toHaveCount(23);
    await expect(pathSvg.locator('[data-edge-state="active"]')).toHaveCount(22);
    await expect(pathSvg.locator('[data-edge-state="locked"]')).toHaveCount(1);
    await expect(pathSvg.locator('.roadmap-zigzag-path__glow')).toHaveCount(22);
    await expect(page.getByTestId('roadmap-tile-aura-gold')).toHaveCount(1);
    await expect(page.getByTestId('roadmap-tile-aura-active')).toHaveCount(1);
    await expect(page.getByTestId('roadmap-next-badge')).toBeVisible();

    // Confirm all tile & star sprites decoded cleanly with exact pixel dimensions.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const tiles = Array.from(
            document.querySelectorAll<HTMLImageElement>('img.zigzag-tile-art__img'),
          );
          const stars = Array.from(
            document.querySelectorAll<HTMLImageElement>('img.zigzag-star-badge'),
          );
          return (
            tiles.length === 24 &&
            stars.length === 3 &&
            tiles.every((img) => img.complete && img.naturalWidth === 184 && img.naturalHeight === 144) &&
            stars.every((img) => img.complete && img.naturalWidth === 148 && img.naturalHeight === 82)
          );
        }),
      )
      .toBe(true);

    // Scroll updates SVG edge x1 coordinates live to track horizon-pulled nodes.
    const edgeScrollCheck = await page.evaluate(async (vpId) => {
      const vp = document.getElementById(vpId)!;
      const line = vp.querySelector<SVGLineElement>(
        '[data-edge-id="edge-1-2"] line.roadmap-zigzag-path__line',
      )!;
      vp.scrollTop = 0;
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      const x1Top = line.getAttribute('x1');
      vp.scrollTop = Math.max(0, vp.scrollHeight - vp.clientHeight);
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      const x1Bottom = line.getAttribute('x1');
      return { x1Top, x1Bottom };
    }, ANCHORS.roadmapZigzagViewport);
    expect(edgeScrollCheck.x1Bottom).not.toBe(edgeScrollCheck.x1Top);

    // Verify all 9 themes define distinct active/locked path colors and pass Editorial Contract.
    const expectedActiveColors: Record<(typeof BOARD_THEME_IDS)[number], string> = {
      sand: '#F2C95D',
      forest: '#C88A16',
      nordic: '#C68814',
      lavender: '#C48414',
      walnut: '#B87810',
      monochrome: '#B8800E',
      ochre: '#A96D06',
      berry: '#C08012',
      obsidian: '#F5CE62',
    };
    for (const themeId of BOARD_THEME_IDS) {
      await page.evaluate((id) => {
        window.localStorage.setItem('jodachess.boardTheme', id);
        document.documentElement.dataset.boardTheme = id;
        document.documentElement.dataset.boardMood =
          id === 'sand' || id === 'obsidian' ? 'dark' : 'light';
      }, themeId);
      const tokenVal = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--roadmap-path-active').trim(),
      );
      expect(tokenVal.toUpperCase(), `path active ${themeId}`).toBe(expectedActiveColors[themeId]);
      await assertEditorialContract(page, {
        rootSelector: `#${ANCHORS.roadmapDrawer}`,
        topbarVariant: 'editorial-roadmap',
        bottomNav: 'visible',
        checkVerticalOverflow: true,
        label: `/roadmap phase_1 ${themeId}`,
      });
    }

    // Phase 2 remains classic CSS 3D diamonds with fillers and zero SVG path.
    await page.goto('/roadmap?phase=phase_2');
    await expect(page.locator(`#${ANCHORS.roadmapZigzagViewport}`)).toHaveAttribute(
      'data-illustrated',
      'false',
    );
    await expect(page.getByTestId('roadmap-zigzag-path')).toHaveCount(0);
    const phase2Fillers = await page.locator('.is-bg-only').count();
    expect(phase2Fillers).toBeGreaterThan(0);

    expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });

  test('switches Phase 1 to Phase 5 via phase switcher popover in portrait (375x667)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/roadmap?phase=phase_1');
    await page.getByTestId('roadmap-phase-switcher-btn').click();
    const phaseList = page.locator(`#${ANCHORS.roadmapDrawerPhaseList}`);
    await expect(phaseList).toBeVisible();
    await phaseList.getByRole('button', { name: /Phase 5: Woodpecker/i }).click();
    await expect(page).toHaveURL(/\/roadmap\?phase=phase_5$/);
    await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerStrip}`)).toBeVisible();
    await assertZeroOverflow(page, { checkVertical: true });
  });

  test('renders seamless 9-theme WebP alpha-mask topographic backdrop across all 9 themes (#193, #196, REQ-UX-019)', async ({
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

    const expectedTopoRgb: Record<(typeof BOARD_THEME_IDS)[number], string> = {
      sand: 'rgb(51, 80, 74)',
      forest: 'rgb(189, 208, 191)',
      nordic: 'rgb(183, 204, 224)',
      lavender: 'rgb(202, 192, 226)',
      walnut: 'rgb(211, 197, 180)',
      monochrome: 'rgb(207, 207, 207)',
      ochre: 'rgb(217, 203, 155)',
      berry: 'rgb(219, 188, 200)',
      obsidian: 'rgb(54, 58, 65)',
    };

    await page.setViewportSize({ width: 390, height: 844 });
    const webpResponsePromise = page.waitForResponse((res) =>
      /\/assets\/roadmap-topo-tile.*\.webp/.test(res.url()),
    );
    await page.goto('/roadmap?phase=phase_1');
    const topo = page.getByTestId('roadmap-topo-backdrop');
    await expect(topo).toBeVisible();

    const webpRes = await webpResponsePromise;
    expect(webpRes.status()).toBe(200);
    expect(webpRes.headers()['content-type'] ?? '').toContain('image/webp');
    expect(webpRes.headers()['cache-control'] ?? '').toContain('immutable');

    for (const themeId of BOARD_THEME_IDS) {
      await page.evaluate((id) => {
        window.localStorage.setItem('jodachess.boardTheme', id);
        document.documentElement.dataset.boardTheme = id;
        document.documentElement.dataset.boardMood =
          id === 'sand' || id === 'obsidian' ? 'dark' : 'light';
      }, themeId);

      const metrics = await page.evaluate(() => {
        const plane = document.querySelector<HTMLElement>('.roadmap-zigzag-plane');
        const backdrop = document.querySelector<HTMLElement>('[data-testid="roadmap-topo-backdrop"]');
        if (!plane || !backdrop) {
          return null;
        }
        const style = window.getComputedStyle(backdrop);
        const backdropRect = backdrop.getBoundingClientRect();
        return {
          insidePlane: plane.contains(backdrop),
          pointerEvents: style.pointerEvents,
          zIndex: style.zIndex,
          backgroundColor: style.backgroundColor,
          maskImage: style.maskImage || style.webkitMaskImage,
          maskRepeat: style.maskRepeat || style.webkitMaskRepeat,
          backdropHeight: backdropRect.height,
          planeClientHeight: plane.clientHeight,
        };
      });

      expect(metrics, `Missing topo metrics for ${themeId}`).not.toBeNull();
      expect(metrics!.insidePlane, `insidePlane ${themeId}`).toBe(true);
      expect(metrics!.pointerEvents, `pointerEvents ${themeId}`).toBe('none');
      expect(metrics!.zIndex, `zIndex ${themeId}`).toBe('0');
      expect(metrics!.backgroundColor, `backgroundColor ${themeId}`).toBe(expectedTopoRgb[themeId]);
      expect(metrics!.maskImage, `maskImage ${themeId}`).toMatch(/roadmap-topo-tile.*\.webp/);
      expect(metrics!.maskRepeat, `maskRepeat ${themeId}`).toBe('repeat');
      expect(metrics!.backdropHeight, `backdropHeight ${themeId}`).toBeGreaterThanOrEqual(
        metrics!.planeClientHeight - 1,
      );
      await assertZeroOverflow(page, { checkVertical: true });
    }

    expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport layout audit for /roadmap and /learn/:moduleId at ${vp.name} (${vp.width}x${vp.height})`, async ({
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

      for (const path of ['/roadmap?phase=phase_1', '/learn/mg_1_1_1?tab=lesson']) {
        await page.goto(path);
        await expect(page.locator('#portrait-guard')).toHaveCount(0);
        if (path.startsWith('/roadmap')) {
          await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
          await expect(page.locator(`#${ANCHORS.roadmapZigzagViewport}`)).toBeVisible();
          const colWidth = await page
            .locator('.editorial-column')
            .evaluate((el) => el.getBoundingClientRect().width);
          expect(colWidth).toBeLessThanOrEqual(430.5);
        } else {
          await expect(page.locator(`#${ANCHORS.learnArena}`)).toBeVisible();
          await assertEditorialContract(page, {
            rootSelector: `#${ANCHORS.learnArena}`,
            topbarVariant: 'editorial-game',
            bottomNav: 'hidden',
            hasBoard: true,
            hasActionBar: true,
            checkVerticalOverflow: vp.isPortrait || (vp.width === 568 && vp.height === 320),
            label: `/learn/mg_1_1_1 ${vp.name}`,
          });
        }
        await assertZeroOverflow(page, {
          checkVertical: vp.isPortrait || (vp.width === 568 && vp.height === 320),
        });
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }
});
