// Phone width: the same screens with the tab bar at the bottom.
import { test, expect, open } from './support/desk.js';

for (const [name, path] of [['mode-a', 'A'], ['mode-c', 'C'], ['mode-d', 'D'], ['settings-data', 'settings/data']]) {
  test(name, async ({ page }) => {
    await open(page, path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(page).toHaveScreenshot(`${name}.png`);
    await expect(page.locator('#root')).toMatchAriaSnapshot({ name: `phone-${name}.aria.yml` });
  });
}

test('the page does not scroll sideways', async ({ page }) => {
  for (const path of ['A', 'B', 'C', 'D', 'settings/llm']) {
    await open(page, path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390);
  }
});
