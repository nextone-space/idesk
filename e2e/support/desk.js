// Shared fixtures: a fixed clock, a check that nothing errored, and helpers for reading the stored desk.
import { test as base, expect } from '@playwright/test';

/** Monday 14 December 2026, 09:00 in Vietnam. */
export const NOW = new Date('2026-12-14T09:00:00+07:00');

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Excalidraw listens for `unload`, which Chrome reports as a violation on the drawing page.
    // Exporting an SVG: Excalidraw's font-subsetting worker shares a build chunk with the drawing page, which cannot run in a
    // worker; Excalidraw reports it and subsets on the main thread instead (the file is the same).
    const known = ['unload is not allowed', 'Failed to use workers for subsetting'];
    page.on('console', (m) => { if (m.type() === 'error' && !known.some((k) => m.text().includes(k))) errors.push(m.text()); });
    // Date.now() stands still; timers still run. A test that needs time to pass installs the clock itself.
    await page.clock.setFixedTime(NOW);
    await use(page);
    expect(errors, 'errors in the browser').toEqual([]);
  },
});
export { expect };

export async function open(page, path = 'A') {
  await page.goto('/#/' + path);
  await page.locator('#root > *').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}

export const stored = (page, key = 'simple-desk.db') => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);

/** Opens the assistant and docks it to the right side. */
export async function dockAssistant(page) {
  await page.getByRole('button', { name: 'Mở trợ lý' }).click();
  await page.getByRole('button', { name: 'Ghim vào cạnh phải' }).click();
  await expect(page.locator('html')).toHaveClass(/assistant-docked/);
}
