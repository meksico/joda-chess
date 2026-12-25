import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.CI,
);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command:
      'npm run build && AUTH_PROVIDER=dev STORAGE_PROVIDER=memory COACH_PROVIDER=deterministic ADMIN_EMAILS=player@jodachess.local STATIC_DIR=dist ../.venv/bin/python -m jodachess --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173/api/health',
    reuseExistingServer: !isCI,
    timeout: 60000,
  },
});
