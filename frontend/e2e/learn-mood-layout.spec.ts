import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { BOARD_THEMES } from '../src/shared/boardThemes';
import { assertEditorialContract, NINE_VIEWPORTS } from './navHelpers';

interface ArenaRouteSpec {
  name: string;
  path: string;
  rootId: string;
  boardId: string;
}

const LEARN_ARENAS: readonly ArenaRouteSpec[] = [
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

const EDITORIAL_THEME_CASES = [
  BOARD_THEMES.find((m) => m.id === 'forest')!,
  BOARD_THEMES.find((m) => m.id === 'nordic')!,
  BOARD_THEMES.find((m) => m.id === 'sand')!,
  BOARD_THEMES.find((m) => m.id === 'obsidian')!,
] as const;

function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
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

test.describe('Editorial Contract & Theme Sync Across Phase 4–6 & Mistake Vault Arenas (#156)', () => {
  test('matches editorial tokens, 0px radius, 216x324 satin pieces, and 2-column desktop layout at 1280x800', async ({
    page,
  }) => {
    await mockPopulatedMistakeVault(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    for (const arena of LEARN_ARENAS) {
      await page.goto(arena.path);
      await expect(page.locator(`#${arena.rootId}`)).toBeVisible();
      await expect(page.locator(`#${arena.boardId}`)).toBeVisible();
      await page.addStyleTag({
        content: '*, *::before, *::after { transition: none !important; }',
      });

      for (const meta of EDITORIAL_THEME_CASES) {
        await page.evaluate((theme) => {
          window.localStorage.setItem('jodachess.boardTheme', theme.id);
          document.documentElement.dataset.boardTheme = theme.id;
          document.documentElement.dataset.boardMood = theme.moodSurface;
        }, meta);

        const snapshot = await page.evaluate(
          ({ rootId, boardId }) => {
            const root = document.getElementById(rootId);
            const board = document.getElementById(boardId);
            const panel = root?.querySelector('aside.editorial-arena-side-panel') as HTMLElement | null;
            const rootStyle = root ? window.getComputedStyle(root) : null;
            const topbar = root?.querySelector('.arena-topbar.editorial-topbar') as HTMLElement | null;
            const topbarStyle = topbar ? window.getComputedStyle(topbar) : null;
            return {
              rootBg: rootStyle?.backgroundColor ?? '',
              rootInk: rootStyle?.color ?? '',
              topbarBg: topbarStyle?.backgroundColor ?? '',
              boardRight: board ? board.getBoundingClientRect().right : -1,
              panelLeft: panel ? panel.getBoundingClientRect().left : -1,
              panelRadius: panel ? window.getComputedStyle(panel).borderRadius : '',
            };
          },
          { rootId: arena.rootId, boardId: arena.boardId },
        );

        expect(snapshot.rootBg, `${arena.name} ${meta.id} bg`).toBe(
          hexToRgbString(meta.editorial.bg),
        );
        expect(snapshot.rootInk, `${arena.name} ${meta.id} ink`).toBe(
          hexToRgbString(meta.editorial.ink),
        );
        expect(snapshot.topbarBg, `${arena.name} ${meta.id} topbar bg`).toBe(
          hexToRgbString(meta.editorial.bg),
        );
        expect(snapshot.panelRadius, `${arena.name} sharp 0px side panel`).toBe('0px');
        expect(snapshot.boardRight, `${arena.name} board left of side panel`).toBeLessThan(
          snapshot.panelLeft,
        );

        await assertEditorialContract(page, {
          rootSelector: `#${arena.rootId}`,
          topbarVariant: 'editorial-game',
          bottomNav: 'hidden',
          hasBoard: true,
          hasActionBar: true,
          label: `${arena.name} | 1280x800 | ${meta.id}`,
        });
      }
    }
  });

  test('renders centered 0px editorial empty card for MistakeVaultView (#156)', async ({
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
    const card = root.locator('.editorial-vault-empty-card');
    await expect(card).toBeVisible();
    const forest = BOARD_THEMES.find((m) => m.id === 'forest')!;

    const styles = await page.evaluate((rootId) => {
      const el = document.getElementById(rootId);
      const cardEl = el?.querySelector('.editorial-vault-empty-card');
      return {
        rootBg: el ? window.getComputedStyle(el).backgroundColor : '',
        cardRadius: cardEl ? window.getComputedStyle(cardEl).borderRadius : '',
      };
    }, ANCHORS.mistakeVault);

    expect(styles.rootBg).toBe(hexToRgbString(forest.editorial.bg));
    expect(styles.cardRadius).toBe('0px');
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.mistakeVault}`,
      topbarVariant: 'editorial-game',
      bottomNav: 'hidden',
      hasActionBar: true,
      label: 'MistakeVaultView empty 1280x800',
    });
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`9-viewport editorial audit across Phase 4–6 & Vault arenas at ${vp.name} (${vp.width}x${vp.height})`, async ({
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
        if (vp.isPortrait && vp.width <= 480) {
          const boardWidth = await page
            .locator(`#${arena.boardId}`)
            .evaluate((el) => el.getBoundingClientRect().width);
          expect(
            boardWidth,
            `${arena.name} @ ${vp.name}: board should be near full-bleed`,
          ).toBeGreaterThanOrEqual(vp.width - 12);
        }
        await assertEditorialContract(page, {
          rootSelector: `#${arena.rootId}`,
          topbarVariant: 'editorial-game',
          bottomNav: 'hidden',
          hasBoard: true,
          hasActionBar: true,
          checkVerticalOverflow: vp.isPortrait || (vp.width === 568 && vp.height === 320),
          label: `${arena.name} @ ${vp.name}`,
        });
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }
});
