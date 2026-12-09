import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  retries: 1,
  timeout: 60_000,           // the first tests wait for a cold dev server
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5199', trace: 'on-first-retry', screenshot: 'only-on-failure', video: 'retain-on-failure' },
  webServer: { command: 'npx vite --port 5199 --strictPort', env: { VITE_SYNC_URL: 'http://sync.test' }, url: 'http://localhost:5199', reuseExistingServer: true, timeout: 60_000 },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'iphone-14', use: { ...devices['iPhone 14'] } },   // WebKit
  ],
});
