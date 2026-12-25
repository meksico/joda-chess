import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { resetDevProfilePrefs } from './resetDevPrefs';

interface ViewportAuditSpec {
  name: string;
  width: number;
  height: number;
  expectPortraitGuard: boolean;
}

const NINE_VIEWPORTS: readonly ViewportAuditSpec[] = [
  { name: 'SE Portrait', width: 320, height: 568, expectPortraitGuard: true },
  { name: 'Phone Portrait 375', width: 375, height: 667, expectPortraitGuard: true },
  { name: 'Phone Portrait 390', width: 390, height: 844, expectPortraitGuard: true },
  { name: 'Tablet Portrait', width: 768, height: 1024, expectPortraitGuard: true },
  { name: 'SE Landscape', width: 568, height: 320, expectPortraitGuard: false },
  { name: 'Phone Landscape 667', width: 667, height: 375, expectPortraitGuard: false },
  { name: 'Phone Landscape 844', width: 844, height: 390, expectPortraitGuard: false },
  { name: 'Tablet Landscape', width: 1024, height: 768, expectPortraitGuard: false },
  { name: 'Desktop', width: 1280, height: 800, expectPortraitGuard: false },
];

async function assertZeroOverflowAndBounds(page: Page) {
  const audit = await page.evaluate(() => {
    const docOverflow =
      document.documentElement.scrollWidth > document.documentElement.clientWidth;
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
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      outOfBounds,
    };
  });

  expect(
    audit.docOverflow,
    `Horizontal overflow: scrollWidth=${audit.scrollWidth} > clientWidth=${audit.clientWidth}`,
  ).toBe(false);
  expect(audit.outOfBounds, JSON.stringify(audit.outOfBounds)).toEqual([]);
}

test.describe('Annotated Rapid Game Diary (/profile/diary, #84)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test.afterEach(async ({ request }) => {
    await resetDevProfilePrefs(request);
  });

  test('cold-loads /profile/diary, displays annotated Move-12 Rapid game, filters, navigates to 5D Scorecard & supports Back/Forward + UK toggle', async ({
    page,
    request,
  }) => {
    // Seed an annotated Rapid Training game via live backend POST /api/games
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

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/profile/diary');

    await expect(page.locator(`#${ANCHORS.annotatedDiary}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.annotatedDiarySummary}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.annotatedDiaryFilters}`)).toBeVisible();
    await expect(page.locator(`#${ANCHORS.annotatedDiaryList}`)).toBeVisible();

    const card = page.locator(`article[data-game-id="${seeded.gameId}"]`);
    await expect(card).toBeVisible();
    await expect(card).toContainText('Minor pieces');
    await expect(card).toContainText('Pawn structure');
    await expect(card).toContainText(/Endgame transition/i);
    await expect(card).toContainText('16. Nd5!');

    // Filter by Move-12 imbalance via URL-addressable select
    await page.getByLabel('Move-12 Imbalance').selectOption('pawn_structure');
    await expect(page).toHaveURL(/\/profile\/diary\?.*imbalance=pawn_structure/);
    await expect(card).toBeVisible();

    // Switch language to Ukrainian and verify localized chrome
    await page.getByRole('button', { name: /Switch language/i }).click();
    await expect(page.getByRole('heading', { name: /Щоденник партій/i })).toBeVisible();
    await page.getByRole('button', { name: /Змінити мову/i }).click();

    // Click 5D Scorecard link and verify deep-link + browser Back restoration
    await card.getByRole('button', { name: /5D Scorecard/i }).click();
    await expect(page).toHaveURL(new RegExp(`/scorecard/${seeded.gameId}\\?tab=radar`));
    await expect(page.locator(`#${ANCHORS.scorecardView}`)).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/profile\/diary\?.*imbalance=pawn_structure/);
    await expect(page.locator(`#${ANCHORS.annotatedDiary}`)).toBeVisible();
  });

  test('passes 9-viewport bounding-box & zero-overflow audit on /profile/diary', async ({
    page,
  }) => {
    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/profile/diary');
      if (vp.expectPortraitGuard) {
        await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toBeVisible();
      } else {
        await expect(page.locator(`#${ANCHORS.annotatedDiary}`)).toBeVisible();
      }
      await assertZeroOverflowAndBounds(page);
    }
  });
});
