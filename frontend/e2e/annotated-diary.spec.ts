import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import {
  assertEditorialContract,
  NINE_VIEWPORTS,
  resetDevProfilePrefs,
  switchMenuLanguage,
} from './navHelpers';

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
    await assertEditorialContract(page, {
      rootSelector: `#${ANCHORS.annotatedDiary}`,
      topbarVariant: 'editorial-roadmap',
      bottomNav: 'visible',
      label: '/profile/diary 1024x768',
    });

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
    await switchMenuLanguage(page, 'uk');
    await expect(page.getByRole('heading', { name: /Щоденник партій/i })).toBeVisible();
    await switchMenuLanguage(page, 'en');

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
    request,
  }) => {
    for (let i = 1; i <= 2; i += 1) {
      const res = await request.post('/api/games', {
        headers: { Authorization: 'Bearer dev:player@jodachess.local' },
        data: {
          mode: 'rapid_training',
          level: 3 + i,
          timeControl: '15+10',
          result: i === 1 ? 'win' : 'draw',
          movesCount: 30 + i,
          pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4',
          scores5d: { material: 86, tactics: 82, calculation: 79, kingSafety: 84, tempo: 81 },
          highlightMove: `${10 + i}. Nd5!`,
          turningPoint: `${15 + i}. f4!`,
          selfReview: {
            unassistedNotes: `Portrait layout verification game ${i}.`,
            turningPoints: ['endgame_transition'],
            move12Imbalances: ['minor_pieces'],
            variationCount: 2,
            completedBeforeEngine: true,
          },
          durationSec: 420,
        },
      });
      expect(res.status()).toBe(201);
    }

    for (const vp of NINE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/profile/diary');
      await expect(page.locator('#portrait-guard')).toHaveCount(0);
      await expect(page.locator(`#${ANCHORS.annotatedDiary}`)).toBeVisible();
      await expect(page.locator(`#${ANCHORS.annotatedDiaryList} .editorial-diary-list > article`).first()).toBeVisible();
      if (vp.isPortrait) {
        const diaryLayout = await page.evaluate((diaryId) => {
          const panel = document.querySelector(`#${diaryId} .editorial-page-scroll`);
          const cards = document.querySelectorAll(`#${diaryId}__list .editorial-diary-list > article`);
          const c1 = cards[0]?.getBoundingClientRect();
          const c2 = cards[1]?.getBoundingClientRect();
          return {
            overflowY: panel ? window.getComputedStyle(panel).overflowY : '',
            cardCount: cards.length,
            card1Bottom: c1?.bottom ?? -1,
            card2Top: c2?.top ?? -1,
          };
        }, ANCHORS.annotatedDiary);
        expect(diaryLayout.overflowY).toBe('auto');
        if (diaryLayout.cardCount >= 2) {
          expect(diaryLayout.card2Top).toBeGreaterThanOrEqual(diaryLayout.card1Bottom - 1);
        }
      }
      await assertEditorialContract(page, {
        rootSelector: `#${ANCHORS.annotatedDiary}`,
        topbarVariant: 'editorial-roadmap',
        bottomNav: 'visible',
        checkVerticalOverflow: vp.isPortrait,
        label: `/profile/diary ${vp.width}x${vp.height}`,
      });
    }
  });
});
