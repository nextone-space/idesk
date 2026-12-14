// What each screen looks like (PNG) and says to assistive technology (ARIA), on the sample desk.
import { test, expect, open } from './support/desk.js';

const SCREENS = [
  ['mode-a', 'A'], ['mode-b', 'B'], ['mode-c', 'C'], ['mode-d', 'D'], ['mode-e', 'E'], ['focus', 'focus'],
  ['settings-general', 'settings/general'], ['settings-modes', 'settings/modes'], ['settings-data', 'settings/data'], ['settings-llm', 'settings/llm'],
];

async function snapshot(page, name, target = page.locator('#root')) {
  await expect(page).toHaveScreenshot(`${name}.png`);
  await expect(target).toMatchAriaSnapshot({ name: `${name}.aria.yml` });
}

for (const [name, path] of SCREENS) {
  test(name, async ({ page }) => {
    await open(page, path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await snapshot(page, name);
  });
}

test('assistant drawer', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Mở trợ lý' }).click();
  await page.getByLabel('Nhắn cho trợ lý').fill('còn việc gì?');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('Còn 3 việc');
  await snapshot(page, 'assistant', page.getByRole('complementary', { name: 'Trợ lý' }));
});

test('search', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog').getByRole('combobox').fill('ke hoach');
  await expect(page.getByRole('dialog')).toContainText('Lên kế hoạch tuần');
  await snapshot(page, 'search', page.getByRole('dialog'));
});

test.describe('English', () => {
  test.use({ locale: 'en-US' });
  for (const [name, path] of [['en-mode-a', 'A'], ['en-settings-llm', 'settings/llm']]) {
    test(name, async ({ page }) => {
      await open(page, path);
      await expect(page.getByRole('heading').first()).toBeVisible();
      await snapshot(page, name);
    });
  }
});
