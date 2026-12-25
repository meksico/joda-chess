import { expect, test, type Page } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { APP_VERSION } from '../src/shared/version';

interface ViewportAuditSpec {
  name: string;
  width: number;
  height: number;
  expectPortraitGuard: boolean;
}

const ALL_REQUIRED_VIEWPORTS: readonly ViewportAuditSpec[] = [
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

test.describe('Production Monolith Static Serving, API Contracts & Multi-Viewport Audit (#25, #66, #85)', () => {
  test('serves /api/health with unified SemVer, /api/auth/config, v0.4.0 GA catalog endpoints, SPA fallback HTML, WASM MIME type, and JSON API 404', async ({
    request,
  }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      version: string;
      adapters: { auth: string; storage: string; coach: string };
    };
    expect(health.status).toBe('ok');
    expect(health.version).toBe(APP_VERSION);
    expect(health.adapters.auth).toBe('dev');

    const authConfigRes = await request.get('/api/auth/config');
    expect(authConfigRes.status()).toBe(200);
    const authConfig = (await authConfigRes.json()) as {
      authProvider: string;
      firebaseConfig: unknown;
    };
    expect(authConfig.authProvider).toBe('dev');

    const phasesRes = await request.get('/api/curriculum/phases');
    expect(phasesRes.status()).toBe(200);
    expect(phasesRes.headers()['x-catalog-etag']).toBeTruthy();
    const phasesBody = (await phasesRes.json()) as {
      activeReleases?: string[];
      phases: Array<{
        phase: { phaseId: string; playableInRelease: string };
        totalModules: number;
        playableModules: number;
        modules: Array<{ module: { moduleId: string; playableInRelease: string } }>;
      }>;
    };
    expect(phasesBody.phases).toHaveLength(6);
    expect(phasesBody.activeReleases).toEqual(expect.arrayContaining(['v0.2.0', 'v0.3.0', 'v0.4.0']));
    const totalModules = phasesBody.phases.reduce((sum, p) => sum + p.modules.length, 0);
    const GA_RELEASES = ['v0.2.0', 'v0.3.0', 'v0.4.0'];
    const playableGa = phasesBody.phases.reduce(
      (sum, p) =>
        sum +
        p.modules.filter((item) => GA_RELEASES.includes(item.module.playableInRelease)).length,
      0,
    );
    const reportedPlayable = phasesBody.phases.reduce((sum, p) => sum + p.playableModules, 0);
    expect(totalModules).toBe(174);
    expect(playableGa).toBe(174);
    expect(reportedPlayable).toBe(174);

    const p3Res = await request.get('/api/curriculum/modules/eg_3_1_1');
    expect(p3Res.status()).toBe(200);
    const p3Body = (await p3Res.json()) as {
      module: { moduleId: string };
      lessons: unknown[];
      exercises: unknown[];
    };
    expect(p3Body.module.moduleId).toBe('eg_3_1_1');
    expect(p3Body.lessons.length).toBeGreaterThan(0);
    expect(p3Body.exercises.length).toBeGreaterThan(0);

    const p4Res = await request.get('/api/curriculum/modules/im_4_1_1');
    expect(p4Res.status()).toBe(200);
    const p4Body = (await p4Res.json()) as {
      module: { moduleId: string };
      lessons: unknown[];
      exercises: unknown[];
    };
    expect(p4Body.module.moduleId).toBe('im_4_1_1');
    expect(p4Body.lessons.length).toBeGreaterThan(0);
    expect(p4Body.exercises.length).toBeGreaterThan(0);

    for (const moduleId of ['wp_5_1_1', 'yu_6_1_1', 'yu_6_3_18']) {
      const gaRes = await request.get(`/api/curriculum/modules/${moduleId}`);
      expect(gaRes.status(), `Module ${moduleId} must be served at GA`).toBe(200);
      const gaBody = (await gaRes.json()) as {
        module: { moduleId: string };
        lessons: unknown[];
        exercises: unknown[];
      };
      expect(gaBody.module.moduleId).toBe(moduleId);
      expect(gaBody.lessons.length).toBeGreaterThan(0);
      expect(gaBody.exercises.length).toBeGreaterThan(0);
    }

    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    expect(manifestRes.headers()['content-type']).toContain('application/manifest+json');
    expect(manifestRes.headers()['cache-control']).toBe('no-cache');

    for (const deepPath of [
      '/play?mode=sparring&level=1',
      '/play?mode=rapid_training&tc=15%2B10&level=4',
      '/roadmap?phase=phase_4',
      '/learn/eg_3_1_1?tab=practice',
      '/learn/im_4_1_1?tab=practice',
      '/profile/badges',
      '/woodpecker',
      '/roadmap?phase=phase_5',
      '/roadmap?phase=phase_6',
      '/learn/wp_5_1_1?tab=practice',
      '/learn/yu_6_1_1?tab=practice',
      '/profile/diary',
    ]) {
      const spaDeepRes = await request.get(deepPath);
      expect(spaDeepRes.status(), `SPA fallback failed for ${deepPath}`).toBe(200);
      expect(spaDeepRes.headers()['content-type']).toContain('text/html');
      expect(spaDeepRes.headers()['cache-control']).toBe('no-cache');
    }

    const spaDeepRes = await request.get('/play?mode=sparring&level=1');
    const html = await spaDeepRes.text();
    const assetMatch = html.match(/\/assets\/[^"']+\.js/);
    expect(assetMatch, 'Expected hashed Vite JS bundle in production index.html').not.toBeNull();

    const assetRes = await request.get(assetMatch![0]);
    expect(assetRes.status()).toBe(200);
    expect(assetRes.headers()['cache-control']).toContain('immutable');

    const bundleText = await assetRes.text();
    const workerMatch = bundleText.match(/\/engine\/stockfish[^"']+\.js/);
    expect(workerMatch, 'Expected synced Stockfish worker path in production bundle').not.toBeNull();

    const workerJsRes = await request.get(workerMatch![0]);
    expect(workerJsRes.status()).toBe(200);

    const wasmUrl = workerMatch![0].replace(/\.js$/i, '.wasm');
    const wasmRes = await request.get(wasmUrl);
    expect(wasmRes.status()).toBe(200);
    expect(wasmRes.headers()['content-type']).toContain('application/wasm');

    const unknownApiRes = await request.get('/api/nonexistent-route');
    expect(unknownApiRes.status()).toBe(404);
    const unknownApiBody = (await unknownApiRes.json()) as { error: string };
    expect(unknownApiBody.error).toBe('NotFoundError');
  });

  for (const vp of ALL_REQUIRED_VIEWPORTS) {
    test(`zero runtime errors and zero bounding-box overflow across v0.4.0 GA routes at ${vp.name} (${vp.width}x${vp.height})`, async ({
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
      await page.goto('/play?mode=rapid_training&tc=15%2B10&level=4');

      if (vp.expectPortraitGuard) {
        await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toBeVisible();
        await expect(page.locator(`#${ANCHORS.playArena}`)).toHaveCount(0);
        await assertZeroOverflowAndBounds(page);
      } else {
        await expect(page.locator(`#${ANCHORS.portraitGuard}`)).toHaveCount(0);
        await expect(page.locator(`#${ANCHORS.playArena}`)).toBeVisible();
        await expect(page.locator(`#${ANCHORS.playArenaClock}`)).toBeVisible();
        await expect(page.locator(`#${ANCHORS.coachCorner}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);

        await page.goto('/roadmap?phase=phase_4');
        await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);

        await page.goto('/learn/eg_3_1_1?tab=practice');
        await expect(page.locator(`#${ANCHORS.learnArenaEndgame}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);

        await page.goto('/learn/im_4_1_1?tab=practice');
        await expect(page.locator(`#${ANCHORS.learnArenaImbalance}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);

        await page.goto('/profile/badges');
        await expect(page.locator(`#${ANCHORS.badgeCabinet}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);

        await page.goto('/roadmap?phase=phase_6');
        await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);

        await page.goto('/woodpecker');
        await expect(page).toHaveURL(/\/roadmap\?phase=phase_5$/);
        await expect(page.locator(`#${ANCHORS.roadmapDrawer}`)).toBeVisible();
        await expect(page.locator(`#${ANCHORS.roadmapDrawerWoodpeckerStrip}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);

        await page.goto('/profile/diary');
        await expect(page.locator(`#${ANCHORS.annotatedDiary}`)).toBeVisible();
        await assertZeroOverflowAndBounds(page);
      }

      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }
});
