// E2E tests (Playwright) on the built app. Run: npm run test:e2e   ·  update snapshots: npm run test:e2e:update
// Every test starts with empty localStorage and a fixed clock, so the snapshots in e2e/__snapshots__ are stable
// and are committed to the repo.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4388;

export default defineConfig({
  testDir: 'e2e',
  // Screenshots differ per OS font rendering -> one set per platform; ARIA snapshots are plain text, shared.
  snapshotPathTemplate: 'e2e/__snapshots__/{testFileName}/{arg}-{projectName}-{platform}{ext}',
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide' },
    toMatchAriaSnapshot: { pathTemplate: 'e2e/__snapshots__/{testFileName}/{arg}{ext}' },
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', testIgnore: /mobile\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', testMatch: /mobile\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
