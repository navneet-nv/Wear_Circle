import { defineConfig, devices } from '@playwright/test';

const isCi = process.env['CI'] !== undefined;
const VITE = 'pnpm exec vite';
const CONFIG = '--config tests/e2e/vite.config.ts';

/** Whole journeys in a real browser. Needs MongoDB and Redis: docker compose up -d */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 2,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5273',
    // Kept files would hide what the server really sends
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    // Edge is on every Windows computer, so nothing has to be downloaded there
    ...(!isCi && { channel: 'msedge' }),
  },
  projects: [
    { name: 'laptop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: [
    {
      command: 'node ../api/tests/e2e/server.ts',
      url: 'http://localhost:4100/ready',
      stdout: 'pipe',
      timeout: 60_000,
    },
    {
      command: `${VITE} build ${CONFIG} --logLevel warn && ${VITE} preview ${CONFIG}`,
      url: 'http://localhost:5273',
      timeout: 120_000,
      env: {
        VITE_API_URL: 'http://localhost:4100/api/v1',
        VITE_CLERK_PUBLISHABLE_KEY: 'pk_test_e2e',
      },
    },
  ],
});
