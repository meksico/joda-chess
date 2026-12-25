import { expect, test } from '@playwright/test';
import { ANCHORS } from '../src/shared/anchors';
import { assertZeroOverflow, NINE_VIEWPORTS } from './navHelpers';

test.describe('Firebase Auth Sign-In Gate & Runtime Config E2E', () => {
  test('exposes /api/auth/config and supports dev sign-in and sign-out round-trip', async ({
    page,
    request,
  }) => {
    const configRes = await request.get('/api/auth/config');
    expect(configRes.status()).toBe(200);
    const config = (await configRes.json()) as {
      authProvider: string;
      firebaseConfig: unknown;
    };
    expect(config.authProvider).toBe('dev');
    expect(config.firebaseConfig).toBeNull();

    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/signin');
    await expect(page.locator(`#${ANCHORS.signinView}`)).toBeVisible();
    await expect(page.getByTestId('signin-provider-badge')).toContainText(/offline dev mode/i);

    await page.getByRole('button', { name: /continue with google/i }).click();
    await expect(page).toHaveURL(/\/play\?mode=sparring&level=1$/);
    await expect(page.locator(`#${ANCHORS.playArena}`)).toBeVisible();

    await page.getByRole('button', { name: /account menu/i }).click();
    await page.getByRole('button', { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.locator(`#${ANCHORS.signinView}`)).toBeVisible();
  });

  test('enforces upfront Firebase Sign-In Gate with accessible config alert when AUTH_PROVIDER=firebase', async ({
    page,
  }) => {
    await page.route('**/api/auth/config', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authProvider: 'firebase',
          firebaseConfig: null,
        }),
      });
    });

    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/play?mode=sparring&level=1');

    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.locator(`#${ANCHORS.signinView}`)).toBeVisible();
    await expect(page.getByTestId('signin-provider-badge')).toContainText(
      /google auth · cloud firestore/i,
    );
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeDisabled();
    const alert = page.getByTestId('signin-error-alert');
    await expect(alert).toHaveAttribute('role', 'alert');
    await expect(alert).toContainText(/FIREBASE_WEB_API_KEY/i);
  });

  for (const vp of NINE_VIEWPORTS) {
    test(`audits Firebase Sign-In Gate zero overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.route('**/api/auth/config', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            authProvider: 'firebase',
            firebaseConfig: null,
          }),
        });
      });

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/signin');
      await expect(page.locator('#portrait-guard')).toHaveCount(0);
      await expect(page.locator(`#${ANCHORS.signinView}`)).toBeVisible();
      await expect(page.getByTestId('signin-error-alert')).toBeVisible();
      await assertZeroOverflow(page, { checkVertical: vp.isPortrait });
    });
  }
});
