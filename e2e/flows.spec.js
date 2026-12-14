// What a user does, checked against what ends up in localStorage.
import { readFile } from 'node:fs/promises';
import { test, expect, open, stored, NOW } from './support/desk.js';

const newTask = (page) => page.getByPlaceholder('Thêm việc… dán link để đính kèm');

test('a task stays after a reload', async ({ page }) => {
  await open(page);
  await newTask(page).fill('Gửi hợp đồng');
  await newTask(page).press('Enter');
  await expect(page.getByRole('button', { name: 'Gửi hợp đồng', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Gửi hợp đồng', exact: true })).toBeVisible();
});

test('the assistant works without a key', async ({ page }) => {
  await open(page, 'C');
  const box = page.getByPlaceholder('Hỏi bất cứ điều gì về việc và ghi chú của bạn…');
  await box.fill('Nhắc mình gọi nhà in 9h mai');
  await box.press('Enter');
  await expect.poll(async () => (await stored(page)).tasks.at(-1)).toMatchObject({ title: 'gọi nhà in', due: '2026-12-15T09:00' });
});

test('export, delete everything, import', async ({ page }) => {
  await open(page, 'settings/data');
  const before = await stored(page);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Tải bản sao lưu' }).click()]);
  expect(download.suggestedFilename()).toBe('simple-desk-2026-12-14.json');
  const file = await readFile(await download.path(), 'utf8');

  const reset = page.getByRole('region', { name: 'Xoá toàn bộ dữ liệu' });
  await reset.getByRole('checkbox').check();
  await reset.getByRole('button', { name: 'Xoá dữ liệu' }).click();
  await expect.poll(async () => (await stored(page)).tasks.length).toBe(0);

  await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.getByRole('radio', { name: /Thay thế toàn bộ/ }).check();
  await page.getByRole('checkbox', { name: 'Tôi hiểu dữ liệu hiện có sẽ bị xoá' }).first().check();
  await page.getByRole('button', { name: 'Thay thế và nhập' }).click();
  await expect(page.getByText('Đã nhập xong (thay thế toàn bộ).')).toBeVisible();

  const after = await stored(page);
  for (const key of ['tasks', 'notes', 'labels', 'shortcuts', 'settings', 'focus']) expect(after[key], key).toEqual(before[key]);
});

test('a file that is not a backup is refused', async ({ page }) => {
  await open(page, 'settings/data');
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"other"}') });
  await expect(page.getByRole('alert')).toContainText('không phải bản sao lưu');
});

test('API key: kept in this browser, sent to Claude Sonnet, left out of the export', async ({ page }) => {
  // Stands in for api.anthropic.com: no real key, no network.
  let sent;
  await page.route('https://api.anthropic.com/**', async (route) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    sent = { headers: await route.request().allHeaders(), body: route.request().postDataJSON() };
    const reply = { reply: 'Đã thêm.', actions: [{ type: 'add_task', id: '', title: 'Việc từ mô hình', body: '', due: '', space: 'web', status: '', priority: false }] };
    return route.fulfill({ headers: cors, json: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(reply) }], usage: { input_tokens: 1, output_tokens: 1 } } });
  });

  await open(page, 'settings/llm');
  await expect(page.getByLabel('Model', { exact: true })).toContainText('Mặc định (claude-sonnet-5-5)');
  await page.getByLabel('API key', { exact: true }).fill('sk-ant-e2e-secret');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('API key của bạn · Claude API · claude-sonnet-5-5')).toBeVisible();
  expect((await stored(page, 'simple-desk.ai')).key).toBe('sk-ant-e2e-secret');

  await open(page, 'C');
  const box = page.getByPlaceholder('Hỏi bất cứ điều gì về việc và ghi chú của bạn…');
  await box.fill('thêm cho website một việc');
  await box.press('Enter');
  await expect(page.getByText('Đã thêm.').first()).toBeVisible();
  expect(sent.body.model).toBe('claude-sonnet-5-5');
  expect(sent.headers.authorization).toBe('Bearer sk-ant-e2e-secret'); // how the SDK sends an API key
  expect((await stored(page)).tasks.at(-1)).toMatchObject({ title: 'Việc từ mô hình', space: 'web' });

  await open(page, 'settings/data');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Tải bản sao lưu' }).click()]);
  expect(await readFile(await download.path(), 'utf8')).not.toContain('sk-ant-e2e-secret');
});

test('the chosen language is remembered', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /^Hồ sơ/ }).click();
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Desk', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Desk', exact: true })).toBeVisible();
});

test('the focus timer counts down and ends the session', async ({ page }) => {
  await page.clock.install({ time: NOW });
  await open(page, 'focus');
  const timer = page.getByRole('timer');
  await expect(timer).toHaveText('25:00');
  await page.getByRole('button', { name: /^(Bắt đầu|Tiếp tục)/ }).click();
  await page.clock.runFor(60_000);
  await expect(timer).toHaveText('24:00');
  await page.clock.fastForward('25:00');
  await expect(timer).toHaveText('00:00');
});

test('the assistant docks to the right side and stays docked', async ({ page }) => {
  await open(page);
  const panel = page.getByRole('complementary', { name: 'Trợ lý' });
  const main = page.getByRole('main');
  await page.getByRole('button', { name: 'Mở trợ lý' }).click();
  await page.getByRole('button', { name: 'Ghim vào cạnh phải' }).click();
  await expect.poll(async () => (await panel.boundingBox()).x).toBe(1060);
  expect(await panel.boundingBox()).toMatchObject({ y: 0, width: 380, height: 900 });
  const box = await main.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(1060);

  await page.keyboard.press('Escape');
  await expect(panel).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Mở trợ lý' }).click();
  await expect.poll(async () => (await panel.boundingBox()).x).toBe(1060);

  // Too narrow to dock: the same panel floats.
  await page.setViewportSize({ width: 900, height: 800 });
  await expect(page.getByRole('button', { name: 'Ghim vào cạnh phải' })).toBeHidden();
  expect((await panel.boundingBox()).y).toBe(76);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole('button', { name: 'Ẩn trợ lý' }).last().click();
  await expect.poll(async () => (await main.boundingBox()).width).toBe(1440);
});
