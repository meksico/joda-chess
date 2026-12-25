import type { APIRequestContext } from '@playwright/test';

const DEV_AUTH_HEADERS = {
  Authorization: 'Bearer dev:player@jodachess.local',
};

export async function resetDevProfilePrefs(request: APIRequestContext): Promise<void> {
  const response = await request.patch('/api/me', {
    headers: DEV_AUTH_HEADERS,
    data: {
      preferredLang: 'en',
      preferredPersona: 'academy',
    },
  });
  if (!response.ok()) {
    throw new Error(
      `Failed to reset dev profile prefs: ${response.status()} ${await response.text()}`,
    );
  }
}
