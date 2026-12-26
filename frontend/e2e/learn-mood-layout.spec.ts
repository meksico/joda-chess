import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';

interface ArenaRouteSpec {
  name: string;
  path: string;
  rootId: string;
  boardId: string;
}

interface ViewportAuditSpec {
  name: string;
  width: number;
  height: number;
  isPortrait: boolean;
}

const LEARN_ARENAS: readonly ArenaRouteSpec[] = [
  {
    name: 'LessonCardRunner',
    path: '/learn/mg_1_1_1?tab=lesson',
    rootId: ANCHORS.learnArena,
    boardId: ANCHORS.learnArenaBoard,
  },
  {
    name: 'MiniGameArena',
    path: '/learn/mg_1_1_3?tab=practice',
    rootId: ANCHORS.learnArena,
    boardId: ANCHORS.learnArenaBoard,
  },
  {
    name: 'PuzzleArena',
    path: '/learn/st_2_1_5?tab=practice',
    rootId: ANCHORS.learnArena,
    boardId: ANCHORS.learnArenaBoard,
  },
  {
    name: 'HybridPracticeRunner',
    path: '/learn/eg_3_1_1?tab=practice',
    rootId: ANCHORS.learnArena,
    boardId: ANCHORS.learnArenaBoard,
  },
  {
    name: 'ImbalanceTaggerArena',
    path: '/learn/im_4_1_1?tab=practice',
    rootId: ANCHORS.learnArena,
    boardId: ANCHORS.learnArenaBoard,
  },
  {
    name: 'WoodpeckerArena',
    path: '/learn/wp_5_1_6?tab=practice',
    rootId: ANCHORS.learnArena,
    boardId: ANCHORS.learnArenaBoard,
  },
  {
    name: 'LessonExamArena',
    path: '/learn/yu_6_1_1?tab=practice',
    rootId: ANCHORS.learnArenaExam,
    boardId: ANCHORS.learnArenaBoard,
  },
  {
    name: 'MistakeVaultView (populated)',
    path: '/mistake-vault?moduleId=st_2_1_5',
    rootId: ANCHORS.mistakeVault,
    boardId: ANCHORS.mistakeVaultBoard,
  },
];

const MOOD_CASES = [
  { theme: 'forest', mood: 'light', bg: 'rgb(216, 230, 217)' },
  { theme: 'nordic', mood: 'light', bg: 'rgb(211, 227, 243)' },
  { theme: 'sand', mood: 'dark', bg: 'rgb(66, 119, 111)' },
  { theme: 'obsidian', mood: 'dark', bg: 'rgb(18, 18, 18)' },
] as const;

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

function parseRgb(rgb: string): [number, number, number] {
  const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [-1, -1, -1];
}

async function mockPopulatedMistakeVault(page: Page): Promise<void> {
  const detailRes = await page.request.get('/api/curriculum/modules/st_2_1_5');
  expect(detailRes.ok()).toBe(true);
  const detail = (await detailRes.json()) as {
    module: { title: { en: string; uk: string } };
    exercises: Array<{ exerciseId: string } & Record<string, unknown>>;
  };
  expect(detail.exercises.length).toBeGreaterThan(0);
  const firstExercise = detail.exercises[0];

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
              exerciseId: firstExercise.exerciseId,
              moduleId: 'st_2_1_5',
              attemptsCount: 2,
              solvedCount: 0,
              blunderCount: 1,
              avgSolveTimeMs: 4200,
              streakCount: 0,
              inMistakeVault: true,
              lastAttemptAt: '2026-12-24T07:00:00Z',
              nextReviewAt: null,
            },
            exercise: firstExercise,
            moduleTitle: detail.module.title,
          },
        ],
      }),
    });
  });
}

async function assertZeroOverflowAndBounds(page: Page, checkVertical: boolean): Promise<void> {
  const audit = await page.evaluate((shouldCheckVertical) => {
    const docOverflow =
      document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const verticalOverflow = shouldCheckVertical
      ? document.documentElement.scrollHeight > document.documentElement.clientHeight
      : false;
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
      verticalOverflow,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
      outOfBounds,
    };
  }, checkVertical);

  expect(
    audit.docOverflow,
    `Horizontal overflow: ${audit.scrollWidth} > ${audit.clientWidth}`,
  ).toBe(false);
  expect(
    audit.verticalOverflow,
    `Vertical overflow: ${audit.scrollHeight} > ${audit.clientHeight}`,
  ).toBe(false);
  expect(audit.outOfBounds, JSON.stringify(audit.outOfBounds)).toEqual([]);
}

test.describe('Unified Mood Stage, Dark Top Bar & Floating Adaptive Side Panel Across All 8 Learn Arenas (#101)', () => {
  test('matches mood bg, dark topbar, adaptive light/dark polarity, and 4-side breathing room at 1280x800', async ({
    page,
  }) => {
    await mockPopulatedMistakeVault(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    for (const arena of LEARN_ARENAS) {
      await page.goto(arena.path);
      await expect(page.locator(`#${arena.rootId}`)).toBeVisible();
      await expect(page.locator(`#${arena.boardId}`)).toBeVisible();

      for (const moodCase of MOOD_CASES) {
        await page.evaluate((theme) => {
          window.localStorage.setItem('jodachess.boardTheme', theme);
        }, moodCase.theme);
        await page.reload();

        await expect(page.locator('html')).toHaveAttribute('data-board-theme', moodCase.theme);
        await expect(page.locator('html')).toHaveAttribute('data-board-mood', moodCase.mood);
        await expect(page.locator(`#${arena.rootId}`)).toBeVisible();
        await expect(page.locator(`#${arena.boardId}`)).toBeVisible();

        const snapshot = await page.evaluate(
          ({ rootId, boardId }) => {
            const root = document.getElementById(rootId);
            const topbar = root?.querySelector('.arena-topbar') as HTMLElement | null;
            const board = document.getElementById(boardId);
            const panel = root?.querySelector('aside.arena-panel-card') as HTMLElement | null;
            const rootStyle = root ? window.getComputedStyle(root) : null;
            const topbarStyle = topbar ? window.getComputedStyle(topbar) : null;
            const panelStyle = panel ? window.getComputedStyle(panel) : null;
            return {
              vw: window.innerWidth,
              vh: window.innerHeight,
              rootBg: rootStyle?.backgroundColor ?? '',
              topbarBg: topbarStyle?.backgroundColor ?? '',
              topbarRect: topbar ? topbar.getBoundingClientRect().toJSON() : null,
              boardRect: board ? board.getBoundingClientRect().toJSON() : null,
              panelRect: panel ? panel.getBoundingClientRect().toJSON() : null,
              panelColor: panelStyle?.color ?? '',
              panelRadius: panelStyle ? parseFloat(panelStyle.borderTopLeftRadius) : 0,
            };
          },
          { rootId: arena.rootId, boardId: arena.boardId },
        );

        expect(snapshot.topbarBg, `${arena.name} topbar bg`).toBe('rgb(11, 14, 20)');
        expect(snapshot.topbarRect.width, `${arena.name} full-width topbar`).toBeGreaterThanOrEqual(
          snapshot.vw - 1,
        );
        expect(snapshot.rootBg, `${arena.name} ${moodCase.theme} mood bg`).toBe(moodCase.bg);

        const [tr, tg, tb] = parseRgb(snapshot.panelColor);
        const textLum = (tr + tg + tb) / 3;
        if (moodCase.mood === 'light') {
          expect(textLum, `${arena.name} light mood ${moodCase.theme} text`).toBeLessThan(90);
        } else {
          expect(textLum, `${arena.name} dark mood ${moodCase.theme} text`).toBeGreaterThan(200);
        }

        expect(snapshot.panelRadius, `${arena.name} rounded floating card`).toBeGreaterThanOrEqual(
          12,
        );
        expect(
          snapshot.boardRect.top - snapshot.topbarRect.bottom,
          `${arena.name} board top breathing room`,
        ).toBeGreaterThanOrEqual(36);
        expect(
          snapshot.vh - snapshot.boardRect.bottom,
          `${arena.name} board bottom breathing room`,
        ).toBeGreaterThanOrEqual(36);
        expect(snapshot.boardRect.left, `${arena.name} board left margin`).toBeGreaterThanOrEqual(
          36,
        );
        expect(
          snapshot.panelRect.left - snapshot.boardRect.right,
          `${arena.name} board-to-panel gutter`,
        ).toBeGreaterThanOrEqual(24);
        expect(
          snapshot.panelRect.width,
          `${arena.name} panel narrower than board`,
        ).toBeLessThan(snapshot.boardRect.width);
        expect(
          snapshot.panelRect.top,
          `${arena.name} panel floating top gap`,
        ).toBeGreaterThan(snapshot.topbarRect.bottom + 20);
        expect(
          snapshot.vh - snapshot.panelRect.bottom,
          `${arena.name} panel floating bottom gap`,
        ).toBeGreaterThan(20);
      }
    }
  });

  test('renders centered adaptive floating card for empty MistakeVaultView (#101)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/mistake-vault?moduleId=st_2_1_1');
    await page.evaluate(() => {
      window.localStorage.setItem('jodachess.boardTheme', 'forest');
    });
    await page.reload();

    const root = page.locator(`#${ANCHORS.mistakeVault}`);
    await expect(root).toBeVisible();
    const card = root.locator('.arena-panel-card--centered');
    await expect(card).toBeVisible();

    const styles = await page.evaluate((rootId) => {
      const el = document.getElementById(rootId);
      const topbar = el?.querySelector('.arena-topbar');
      const cardEl = el?.querySelector('.arena-panel-card--centered');
      return {
        rootBg: el ? window.getComputedStyle(el).backgroundColor : '',
        topbarBg: topbar ? window.getComputedStyle(topbar).backgroundColor : '',
        cardColor: cardEl ? window.getComputedStyle(cardEl).color : '',
        cardRadius: cardEl ? parseFloat(window.getComputedStyle(cardEl).borderTopLeftRadius) : 0,
      };
    }, ANCHORS.mistakeVault);

    expect(styles.rootBg).toBe('rgb(216, 230, 217)');
    expect(styles.topbarBg).toBe('rgb(11, 14, 20)');
    expect(styles.cardRadius).toBeGreaterThanOrEqual(12);
    const [r, g, b] = parseRgb(styles.cardColor);
    expect((r + g + b) / 3).toBeLessThan(90);
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport zero-overflow audit across all 8 learn arenas at ${vp.name} (${vp.width}x${vp.height})`, async ({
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

      await mockPopulatedMistakeVault(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const arena of LEARN_ARENAS) {
        await page.goto(arena.path);
        await expect(page.locator('#portrait-guard')).toHaveCount(0);
        await expect(page.locator(`#${arena.rootId}`)).toBeVisible();
        await expect(page.locator(`#${arena.boardId}`)).toBeVisible();
        if (vp.isPortrait) {
          const stack = await page.evaluate(
            ({ rootId, boardId }) => {
              const root = document.getElementById(rootId);
              const panel = root?.querySelector('aside.arena-panel-card');
              const board = document.getElementById(boardId);
              const boardRect = board?.getBoundingClientRect();
              return {
                panelBottom: panel?.getBoundingClientRect().bottom ?? -1,
                boardTop: boardRect?.top ?? -1,
                boardWidth: boardRect?.width ?? 0,
              };
            },
            { rootId: arena.rootId, boardId: arena.boardId },
          );
          expect(
            stack.panelBottom,
            `${arena.name} @ ${vp.name}: panel should sit above board`,
          ).toBeLessThanOrEqual(stack.boardTop + 1);
          if (vp.width <= 480) {
            expect(
              stack.boardWidth,
              `${arena.name} @ ${vp.name}: board should be near full-bleed`,
            ).toBeGreaterThanOrEqual(vp.width - 12);
          }
        }
        await assertZeroOverflowAndBounds(
          page,
          vp.isPortrait || (vp.width === 568 && vp.height === 320),
        );
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }
});
