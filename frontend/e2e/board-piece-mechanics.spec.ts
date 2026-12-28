import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { resetDevProfilePrefs } from './navHelpers';

async function getSquareCenter(page: Page, square: string): Promise<{ x: number; y: number; size: number }> {
  const box = await page.locator(`#${ANCHORS.playArenaBoard} button[data-square="${square}"]`).boundingBox();
  if (!box) {
    throw new Error(`Missing square button ${square}`);
  }
  return {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
    size: box.width,
  };
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
}

test.describe('ChessBoard Pointer Drag-and-Drop Lift, Touch Halo & Invalid-Drop Move Guides (#200)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('supports desktop mouse drag lift, illegal-drop move guides (even with arrows off), origin return, legal drop, ray guide & tap parity', async ({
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

    // Turn off visualAids.arrows to prove invalid-drop move guides remain always on.
    await page.evaluate(() => {
      window.localStorage.setItem(
        'jodachess.visualAids',
        JSON.stringify({ values: true, halos: true, arrows: false, ad: true, sound: true }),
      );
    });
    await page.reload();

    const g1 = await getSquareCenter(page, 'g1');
    const g4 = await getSquareCenter(page, 'g4');

    // Drag g1 Knight mid-way to g4 (mouse lift, no touch halo, hover highlight)
    await page.mouse.move(g1.x, g1.y);
    await page.mouse.down();
    await expect(page.locator('button[data-square="g1"]')).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.move(g4.x, g4.y, { steps: 6 });

    const dragPiece = page.getByTestId('board-drag-piece');
    await expect(dragPiece).toBeVisible();
    await expect(dragPiece).toHaveAttribute('data-drag-pointer-type', 'mouse');
    await expect(page.getByTestId('board-touch-halo')).toHaveCount(0);
    await expect(page.locator('button[data-square="g4"]')).toHaveClass(/cb-sq--drag-hover/);

    const dragBox = await dragPiece.boundingBox();
    expect(dragBox).not.toBeNull();
    const dragCenterY = dragBox!.y + dragBox!.height / 2;
    expect(Math.abs(dragCenterY - g4.y)).toBeLessThan(g1.size * 0.45);

    // Drop on illegal square g4 -> snap-back + always-on Knight L move guides
    await page.mouse.up();
    await expect(page.locator('button[data-square="g1"]')).toHaveAttribute('aria-pressed', 'true');
    const guides = page.getByTestId('board-move-guides');
    await expect(guides).toBeVisible();
    await expect(guides.locator('[data-guide-kind="knight_l"]')).toHaveCount(2);
    await expect(guides.locator('[data-guide-to="f3"]')).toBeAttached();
    await expect(guides.locator('[data-guide-to="h3"]')).toBeAttached();

    // Pressing another piece dismisses move guides
    const e2 = await getSquareCenter(page, 'e2');
    const e3 = await getSquareCenter(page, 'e3');
    await page.mouse.move(e2.x, e2.y);
    await page.mouse.down();
    await expect(page.locator('button[data-square="e2"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(guides).toHaveCount(0);

    // Origin return (e2 -> e3 -> e2) keeps selection and suppresses guides
    await page.mouse.move(e3.x, e3.y, { steps: 4 });
    await page.mouse.move(e2.x, e2.y, { steps: 4 });
    await page.mouse.up();
    await expect(page.locator('button[data-square="e2"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('board-move-guides')).toHaveCount(0);

    // Legal drag-drop (e2 -> e4) commits move
    const e4 = await getSquareCenter(page, 'e4');
    await page.mouse.move(e2.x, e2.y);
    await page.mouse.down();
    await expect(page.locator('button[data-square="e2"]')).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.move(e4.x, e4.y, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('button[data-square="e4"]')).toHaveAttribute('data-piece', 'P');
    await expect(page.locator('button[data-square="e2"]')).not.toHaveAttribute('data-piece');
    await expect(page.getByTestId('board-move-guides')).toHaveCount(0);

    // Wait for AI reply so White can drag f1 Bishop onto illegal f3 -> ray guide
    await expect(page.locator(`#${ANCHORS.playArenaBoardBar}`)).toContainText(/white to move/i, {
      timeout: 15000,
    });
    const f1 = await getSquareCenter(page, 'f1');
    const f3 = await getSquareCenter(page, 'f3');
    await page.mouse.move(f1.x, f1.y);
    await page.mouse.down();
    await expect(page.locator('button[data-square="f1"]')).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.move(f3.x, f3.y, { steps: 6 });
    await page.mouse.up();
    const bishopGuides = page.getByTestId('board-move-guides');
    await expect(bishopGuides).toBeVisible();
    await expect(bishopGuides.locator('[data-guide-kind="ray"]')).toHaveCount(1);
    const bishopRayTo = await bishopGuides
      .locator('[data-guide-kind="ray"]')
      .first()
      .getAttribute('data-guide-to');
    expect(bishopRayTo).toMatch(/^[a-e][2-6]$/);

    await assertNoHorizontalOverflow(page);

    // Tap-to-move parity on fresh game
    await page.goto('/play?mode=sparring&level=1');
    await page.locator('button[data-square="e2"]').click();
    await page.locator('button[data-square="e4"]').click();
    await expect(page.locator('button[data-square="e4"]')).toHaveAttribute('data-piece', 'P');
    await expect(page.locator('button[data-square="e2"]')).not.toHaveAttribute('data-piece');

    await assertNoHorizontalOverflow(page);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test.describe('Mobile touch drag ergonomics (390x844)', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    test('renders circular touch target halo, upward piece offset, and Knight guides on touch illegal drop', async ({
      page,
      context,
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

      await page.goto('/play?mode=sparring&level=1');
      const g1 = await getSquareCenter(page, 'g1');
      const g4 = await getSquareCenter(page, 'g4');

      const cdp = await context.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: g1.x, y: g1.y, id: 1 }],
      });
      await expect(page.locator('button[data-square="g1"]')).toHaveAttribute('aria-pressed', 'true');
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: g4.x, y: g4.y, id: 1 }],
      });

      const dragPiece = page.getByTestId('board-drag-piece');
      await expect(dragPiece).toBeVisible();
      await expect(dragPiece).toHaveAttribute('data-drag-pointer-type', 'touch');

      const touchHalo = page.getByTestId('board-touch-halo');
      await expect(touchHalo).toBeVisible();
      const haloBox = await touchHalo.boundingBox();
      expect(haloBox).not.toBeNull();
      expect(haloBox!.width).toBeGreaterThan(g1.size * 2.5);
      expect(haloBox!.width).toBeLessThan(g1.size * 3.5);

      const pieceBox = await dragPiece.boundingBox();
      expect(pieceBox).not.toBeNull();
      expect(pieceBox!.width).toBeGreaterThan(g1.size * 1.4);
      const pieceCenterY = pieceBox!.y + pieceBox!.height / 2;
      expect(pieceCenterY).toBeLessThan(g4.y - g1.size * 0.5);

      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });

      const guides = page.getByTestId('board-move-guides');
      await expect(guides).toBeVisible();
      await expect(guides.locator('[data-guide-kind="knight_l"]')).toHaveCount(2);

      await assertNoHorizontalOverflow(page);
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  });
});

interface ObservedGlide {
  from: string;
  to: string;
}

interface GlideObserverWindow extends Window {
  __observedOpponentGlides?: ObservedGlide[];
  __glideObserver?: MutationObserver;
}

async function installOpponentGlideObserver(page: Page): Promise<void> {
  await page.evaluate((boardId: string) => {
    const w = window as GlideObserverWindow;
    w.__glideObserver?.disconnect();
    w.__observedOpponentGlides = [];
    const board = document.getElementById(boardId);
    if (!board) {
      throw new Error(`Missing #${boardId}`);
    }
    const recordNode = (node: Node): void => {
      if (!(node instanceof Element)) {
        return;
      }
      const matches = node.matches('[data-opponent-animating="true"]')
        ? [node]
        : Array.from(node.querySelectorAll('[data-opponent-animating="true"]'));
      for (const el of matches) {
        w.__observedOpponentGlides?.push({
          from: el.getAttribute('data-glide-from') ?? '',
          to: el.getAttribute('data-glide-to') ?? '',
        });
      }
    };
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const added of mutation.addedNodes) {
          recordNode(added);
        }
      }
    });
    observer.observe(board, { childList: true, subtree: true });
    w.__glideObserver = observer;
  }, ANCHORS.playArenaBoard);
}

async function readObservedOpponentGlides(page: Page): Promise<ObservedGlide[]> {
  return page.evaluate(() => (window as GlideObserverWindow).__observedOpponentGlides ?? []);
}

test.describe('ChessBoard Smooth Opponent Move Glide Animation (#201)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('glides AI opponent reply on desktop without animating player move and settles cleanly', async ({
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
    await installOpponentGlideObserver(page);

    await page.locator('button[data-square="e2"]').click();
    await page.locator('button[data-square="e4"]').click();
    await expect(page.locator('button[data-square="e4"]')).toHaveAttribute('data-piece', 'P');
    const afterPlayerGlides = await readObservedOpponentGlides(page);
    expect(afterPlayerGlides.filter((g) => g.from === 'e2' && g.to === 'e4')).toEqual([]);

    await expect(page.locator(`#${ANCHORS.playArenaBoardBar}`)).toContainText(/white to move/i, {
      timeout: 15000,
    });
    const observed = await readObservedOpponentGlides(page);
    expect(observed.length).toBeGreaterThanOrEqual(1);
    expect(observed.some((g) => g.from === 'e2' && g.to === 'e4')).toBe(false);

    const blackLastMoveSq = page.locator(
      `#${ANCHORS.playArenaBoard} button[data-last-move="true"][data-piece]`,
    );
    const settledTo = await blackLastMoveSq.first().getAttribute('data-square');
    expect(settledTo).toBeTruthy();
    const settledPiece = await blackLastMoveSq.first().getAttribute('data-piece');
    expect(settledPiece).toMatch(/^[pnbrqk]$/);
    expect(observed.some((g) => g.from !== 'e2' && g.to === settledTo)).toBe(true);

    await expect(page.locator('[data-opponent-animating="true"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('skips opponent move glide animation when prefers-reduced-motion is reduce', async ({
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

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/play?mode=sparring&level=1');
    await installOpponentGlideObserver(page);

    await page.locator('button[data-square="e2"]').click();
    await page.locator('button[data-square="e4"]').click();
    await expect(page.locator(`#${ANCHORS.playArenaBoardBar}`)).toContainText(/white to move/i, {
      timeout: 15000,
    });

    const settledPiece = await page
      .locator(`#${ANCHORS.playArenaBoard} button[data-last-move="true"][data-piece]`)
      .first()
      .getAttribute('data-piece');
    expect(settledPiece).toMatch(/^[pnbrqk]$/);

    const observed = await readObservedOpponentGlides(page);
    expect(observed).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('glides AI opponent reply cleanly on mobile portrait (390x844) with zero overflow', async ({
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
    await page.goto('/play?mode=sparring&level=1');
    await installOpponentGlideObserver(page);

    await page.locator('button[data-square="e2"]').click();
    await page.locator('button[data-square="e4"]').click();
    await expect(page.locator(`#${ANCHORS.playArenaBoardBar}`)).toContainText(/white to move/i, {
      timeout: 15000,
    });

    const observed = await readObservedOpponentGlides(page);
    expect(observed.length).toBeGreaterThanOrEqual(1);
    const settledTo = await page
      .locator(`#${ANCHORS.playArenaBoard} button[data-last-move="true"][data-piece]`)
      .first()
      .getAttribute('data-square');
    expect(observed.some((g) => g.from !== 'e2' && g.to === settledTo)).toBe(true);

    await expect(page.locator('[data-opponent-animating="true"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
