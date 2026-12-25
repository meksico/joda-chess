import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { openSettingsFromMenu, resetDevProfilePrefs } from './navHelpers';

const ALL_VIEWPORTS = [
  { name: 'SE Portrait', width: 320, height: 568, checkVertical: true, portrait: true },
  { name: 'Phone Portrait 375', width: 375, height: 667, checkVertical: true, portrait: true },
  { name: 'Phone Portrait 390', width: 390, height: 844, checkVertical: true, portrait: true },
  { name: 'Tablet Portrait', width: 768, height: 1024, checkVertical: true, portrait: true },
  { name: 'SE Landscape', width: 568, height: 320, checkVertical: true, portrait: false },
  { name: 'Phone Landscape 667', width: 667, height: 375, checkVertical: false, portrait: false },
  { name: 'Phone Landscape 844', width: 844, height: 390, checkVertical: false, portrait: false },
  { name: 'Tablet Landscape', width: 1024, height: 768, checkVertical: false, portrait: false },
  { name: 'Desktop', width: 1280, height: 800, checkVertical: false, portrait: false },
] as const;

async function assertZeroOverflow(page: Page, checkVertical = false) {
  const layout = await page.evaluate((verifyVertical) => {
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
      verifyVertical,
      outOfBounds,
    };
  }, checkVertical);

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
  if (layout.verifyVertical) {
    expect(layout.scrollHeight).toBeLessThanOrEqual(layout.clientHeight);
  }
  expect(layout.outOfBounds).toEqual([]);
}

test.describe('Landscape Board Visual Aids, Danger Halos, SVG Arrows & A/D Pill E2E', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('toggles piece values, danger halos, SVG arrows, and A/D pill live via SettingsModal Board & Play tab', async ({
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

    const board = page.locator(`#${ANCHORS.playArenaBoard}`);
    await expect(board.locator('[data-piece-value]')).not.toHaveCount(0);

    await page.getByRole('button', { name: 'e2' }).click();
    const adPill = page.locator(`#${ANCHORS.playArenaAdPill}`);
    await expect(adPill).toBeVisible();
    await expect(adPill).toContainText(/e2:\s*0A vs 4D/i);

    const modal = await openSettingsFromMenu(page);
    const visualAidsSection = modal.locator(`#${ANCHORS.settingsModalVisualAids}`);
    await expect(visualAidsSection).toBeVisible();

    await visualAidsSection.getByRole('button', { name: /piece values/i }).click();
    await expect(board.locator('[data-piece-value]')).toHaveCount(0);

    await visualAidsSection.getByRole('button', { name: /danger halos/i }).click();
    await visualAidsSection.getByRole('button', { name: /coach tactical arrows/i }).click();
    await expect(page.locator(`#${ANCHORS.playArenaArrows}`)).toHaveCount(0);

    await visualAidsSection.getByRole('button', { name: /attacker vs defender pill/i }).click();
    await expect(adPill).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('draws attacker/defender SVG arrows on e2 inspection and Hint green arrow in Street Sparring', async ({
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

    const arrowsSvg = page.locator(`#${ANCHORS.playArenaArrows}`);
    await expect(arrowsSvg).toBeVisible();

    await page.getByRole('button', { name: /dismiss square inspection/i }).click();
    await expect(adPill).toHaveCount(0);

    await page.getByRole('button', { name: /^hint$/i }).click();
    await expect(
      page.locator(`#${ANCHORS.playArenaArrows} [data-arrow-color="green"]`).first(),
    ).toBeAttached({ timeout: 15000 });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  for (const vp of ALL_VIEWPORTS) {
    test(`keeps zero bounding-box overflow with all visual aids active at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/play?mode=sparring&level=1');

      await page.getByRole('button', { name: 'e2' }).click();
      await expect(page.locator(`#${ANCHORS.playArenaAdPill}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.playArenaArrows}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.playArenaMaterialBar}`)).toBeVisible();

      if (vp.portrait) {
        const placement = await page.evaluate(
          ({ pillId, boardId, barId }) => {
            const pill = document.getElementById(pillId);
            const board = document.getElementById(boardId);
            const bar = document.getElementById(barId);
            const pillRect = pill?.getBoundingClientRect();
            const boardRect = board?.getBoundingClientRect();
            return {
              insideBar: Boolean(bar && pill && bar.contains(pill)),
              pillBottom: pillRect?.bottom ?? -1,
              boardTop: boardRect?.top ?? -1,
            };
          },
          {
            pillId: ANCHORS.playArenaAdPill,
            boardId: ANCHORS.playArenaBoard,
            barId: ANCHORS.playArenaBoardBar,
          },
        );
        expect(placement.insideBar, 'A/D pill should mount inside portrait board strip').toBe(true);
        expect(placement.pillBottom).toBeLessThanOrEqual(placement.boardTop + 1);
      }

      await assertZeroOverflow(page, vp.checkVertical);
    });
  }

  test('loads all 12 luxury satin WebPs, aligns SVG arrows to .cb-grid-well, and fits Pawns cleanly (#92)', async ({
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

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/play?mode=sparring&level=1');

    const board = page.locator(`#${ANCHORS.playArenaBoard}`);
    await expect(board).toHaveAttribute('data-board-theme', 'forest');
    await expect(board).toHaveAttribute('data-board-frame', 'tray');

    const pieceCodes = [
      'wK', 'wQ', 'wR', 'wB', 'wN', 'wP',
      'bK', 'bQ', 'bR', 'bB', 'bN', 'bP',
    ];
    for (const code of pieceCodes) {
      const response = await page.request.get(`/pieces/luxury-satin/${code}.webp`);
      expect(response.status(), `sprite ${code}.webp status`).toBe(200);
      expect(response.headers()['content-type']).toContain('image/webp');
    }

    const spriteMetrics = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('img.piece-img'));
      return imgs.map((img) => ({
        src: img.getAttribute('src'),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      }));
    });
    expect(spriteMetrics).toHaveLength(32);
    for (const metric of spriteMetrics) {
      expect(metric.complete).toBe(true);
      expect(metric.naturalWidth).toBe(216);
      expect(metric.naturalHeight).toBe(324);
    }

    const pawnFit = await page.evaluate(() => {
      const squares = ['a2', 'e2', 'a7', 'e7'];
      return squares.map((coord) => {
        const btn = document.querySelector<HTMLButtonElement>(`button[aria-label="${coord}"]`);
        const img = btn?.querySelector<HTMLImageElement>('img.piece-img');
        const btnRect = btn?.getBoundingClientRect();
        const imgRect = img?.getBoundingClientRect();
        if (!btnRect || !imgRect || !img || !img.complete) {
          return { coord, visibleTopMarginRatio: -1 };
        }
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return { coord, visibleTopMarginRatio: -1 };
        }
        ctx.drawImage(img, 0, 0);
        const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        let firstOpaqueY = height;
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            if (data[(y * width + x) * 4 + 3] > 128) {
              firstOpaqueY = y;
              break;
            }
          }
          if (firstOpaqueY < height) {
            break;
          }
        }
        const paintedTop = imgRect.top + (firstOpaqueY / img.naturalHeight) * imgRect.height;
        return {
          coord,
          visibleTopMarginRatio: (paintedTop - btnRect.top) / btnRect.height,
        };
      });
    });
    for (const item of pawnFit) {
      expect(
        item.visibleTopMarginRatio,
        `Painted Pawn on ${item.coord} should fit inside its square with top margin`,
      ).toBeGreaterThan(0.02);
    }

    await page.goto('/play?mode=sparring&level=1');
    await page.getByRole('button', { name: 'e2' }).click();
    await expect(page.locator(`#${ANCHORS.playArenaArrows}`)).toBeVisible();
    const alignment = await page.evaluate((arrowsId) => {
      const well = document.querySelector('.cb-grid-well');
      const outer = document.querySelector('.cboard--tray');
      const svg = document.getElementById(arrowsId);
      const w = well?.getBoundingClientRect();
      const o = outer?.getBoundingClientRect();
      const s = svg?.getBoundingClientRect();
      return {
        well: w ? { left: w.left, top: w.top, width: w.width, height: w.height } : null,
        outer: o ? { left: o.left, top: o.top, width: o.width, height: o.height } : null,
        svg: s ? { left: s.left, top: s.top, width: s.width, height: s.height } : null,
      };
    }, ANCHORS.playArenaArrows);

    expect(alignment.well).not.toBeNull();
    expect(alignment.outer).not.toBeNull();
    expect(alignment.svg).not.toBeNull();
    expect(Math.abs(alignment.svg!.left - alignment.well!.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(alignment.svg!.top - alignment.well!.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(alignment.svg!.width - alignment.well!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(alignment.svg!.height - alignment.well!.height)).toBeLessThanOrEqual(1);
    expect(alignment.outer!.width).toBeGreaterThan(alignment.well!.width);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('renders forest/nordic/obsidian tray and sand slab with zero SE 568x320 overflow (#92)', async ({
    page,
  }) => {
    const combos = [
      { theme: 'forest', frame: 'tray' },
      { theme: 'nordic', frame: 'tray' },
      { theme: 'sand', frame: 'slab' },
      { theme: 'obsidian', frame: 'tray' },
    ] as const;

    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto('/play?mode=sparring&level=1');
    for (const combo of combos) {
      await page.evaluate(({ theme, frame }) => {
        window.localStorage.setItem('jodachess.boardTheme', theme);
        window.localStorage.setItem('jodachess.boardFrame', frame);
      }, combo);
      await page.reload();
      const board = page.locator(`#${ANCHORS.playArenaBoard}`);
      await expect(board).toHaveAttribute('data-board-theme', combo.theme);
      await expect(board).toHaveAttribute('data-board-frame', combo.frame);
      await page.getByRole('button', { name: 'e2' }).click();
      await expect(page.locator(`#${ANCHORS.playArenaAdPill}`)).toBeVisible();
      await assertZeroOverflow(page, true);
    }
  });

  test('applies mood backdrop, unified full-width top bar, 4-side board breathing room & adaptive CoachCorner (#100)', async ({
    page,
  }) => {
    const parseRgb = (rgb: string): [number, number, number] => {
      const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [-1, -1, -1];
    };

    const cases = [
      { theme: 'forest', mood: 'light', bg: 'rgb(216, 230, 217)' },
      { theme: 'nordic', mood: 'light', bg: 'rgb(211, 227, 243)' },
      { theme: 'sand', mood: 'dark', bg: 'rgb(66, 119, 111)' },
      { theme: 'obsidian', mood: 'dark', bg: 'rgb(18, 18, 18)' },
    ] as const;

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/play?mode=sparring&level=1');

    for (const item of cases) {
      await page.evaluate((theme) => {
        window.localStorage.setItem('jodachess.boardTheme', theme);
      }, item.theme);
      await page.reload();

      const html = page.locator('html');
      await expect(html).toHaveAttribute('data-board-theme', item.theme);
      await expect(html).toHaveAttribute('data-board-mood', item.mood);

      const snapshot = await page.evaluate(
        ({ hudId, arenaId, boardId, coachId }) => {
          const hud = document.getElementById(hudId);
          const arena = document.getElementById(arenaId);
          const board = document.getElementById(boardId);
          const coach = document.getElementById(coachId);
          const arenaStyle = arena ? window.getComputedStyle(arena) : null;
          const coachStyle = coach ? window.getComputedStyle(coach) : null;
          return {
            vw: window.innerWidth,
            vh: window.innerHeight,
            hudRect: hud ? hud.getBoundingClientRect().toJSON() : null,
            boardRect: board ? board.getBoundingClientRect().toJSON() : null,
            coachRect: coach ? coach.getBoundingClientRect().toJSON() : null,
            arenaBg: arenaStyle?.backgroundColor ?? '',
            coachBg: coachStyle?.backgroundColor ?? '',
            coachColor: coachStyle?.color ?? '',
            coachRadius: coachStyle ? parseFloat(coachStyle.borderTopLeftRadius) : 0,
          };
        },
        {
          hudId: ANCHORS.playArenaHud,
          arenaId: ANCHORS.playArena,
          boardId: ANCHORS.playArenaBoard,
          coachId: ANCHORS.coachCorner,
        },
      );

      expect(snapshot.hudRect.width).toBeGreaterThanOrEqual(snapshot.vw - 1);
      expect(snapshot.arenaBg).toBe(item.bg);

      const [tr, tg, tb] = parseRgb(snapshot.coachColor);
      const textLum = (tr + tg + tb) / 3;
      if (item.mood === 'light') {
        expect(textLum, `light mood ${item.theme} text should be dark`).toBeLessThan(90);
      } else {
        expect(textLum, `dark mood ${item.theme} text should be light`).toBeGreaterThan(200);
      }
      expect(snapshot.coachBg.length).toBeGreaterThan(0);

      // Balanced 4-side breathing room & Lookbook proportions on 1280x800
      expect(snapshot.boardRect.top - snapshot.hudRect.bottom).toBeGreaterThanOrEqual(36);
      expect(snapshot.vh - snapshot.boardRect.bottom).toBeGreaterThanOrEqual(36);
      expect(snapshot.boardRect.left).toBeGreaterThanOrEqual(36);
      expect(snapshot.coachRect.left - snapshot.boardRect.right).toBeGreaterThanOrEqual(24);
      expect(snapshot.coachRect.width).toBeLessThan(snapshot.boardRect.width);
      expect(snapshot.coachRadius).toBeGreaterThanOrEqual(12);
      expect(snapshot.coachRect.top).toBeGreaterThan(snapshot.hudRect.bottom + 20);
      expect(snapshot.vh - snapshot.coachRect.bottom).toBeGreaterThan(20);
    }
  });
});
