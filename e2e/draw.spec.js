// The drawing board: what is drawn stays in this browser, travels with the backup, and looks as in the snapshots.
import { readFile } from 'node:fs/promises';
import { test, expect, open, dockAssistant, NOW } from './support/desk.js';
import { openDraw, drawings, shapes, seedSketch, drawRectangle } from './support/drawing.js';

test('a drawing stays after a reload', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: 'Bảng vẽ' }).click();
  await page.locator('.excalidraw canvas').first().waitFor();
  await drawRectangle(page, 500, 300);
  await expect.poll(() => shapes(page)).toMatchObject([{ type: 'rectangle', width: 160, height: 100 }]);
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu' })).toBeVisible();

  await page.reload();
  await page.locator('.excalidraw canvas').first().waitFor();
  expect(await shapes(page)).toHaveLength(1);
});

test('leaving right after drawing still saves', async ({ page }) => {
  await openDraw(page);
  await drawRectangle(page, 500, 300);
  await page.getByRole('button', { name: /^Quay lại/ }).click();
  await expect(page.getByRole('heading', { name: 'Bàn làm việc', exact: true })).toBeVisible();
  await expect.poll(() => shapes(page)).toHaveLength(1);
});

test('several drawings: add, rename, switch, delete', async ({ page }) => {
  await openDraw(page);
  await drawRectangle(page, 500, 300);
  await expect.poll(() => shapes(page)).toHaveLength(1);
  const choose = page.getByRole('combobox', { name: 'Chọn bản vẽ' });
  const name = page.getByRole('textbox', { name: 'Tên bản vẽ' });

  await page.getByRole('button', { name: 'Bản vẽ mới' }).click();
  await expect(name).toHaveValue('Bản vẽ 2');
  await name.fill('Sơ đồ');
  await name.press('Enter');
  await expect(choose.locator('option')).toHaveText(['Bản vẽ 1', 'Sơ đồ']);

  // The one last opened opens again.
  await page.reload();
  await expect(name).toHaveValue('Sơ đồ');
  await choose.selectOption({ label: 'Bản vẽ 1' });
  await expect(name).toHaveValue('Bản vẽ 1');

  await page.getByRole('button', { name: 'Xoá bản vẽ' }).click();
  await page.getByRole('button', { name: 'Xoá thật?' }).click();
  await expect(choose.locator('option')).toHaveText(['Sơ đồ']);
  await expect.poll(async () => (await drawings(page)).map((d) => [d.name, d.elements.length])).toEqual([['Sơ đồ', 0]]);
});

test('two tabs on one drawing keep both shapes', async ({ page, context }) => {
  await openDraw(page);
  const other = await context.newPage();
  await other.clock.setFixedTime(NOW);
  await openDraw(other);

  await drawRectangle(page, 400, 250);
  await expect.poll(() => shapes(page)).toHaveLength(1);
  await drawRectangle(other, 800, 450);
  await expect.poll(() => shapes(page)).toHaveLength(2);
  // Undo in the first tab removes its own shape only.
  await page.bringToFront();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await shapes(page)).map((e) => e.x)).toEqual([800]);
});

test('the backup carries the drawings; deleting everything removes them', async ({ page }) => {
  await seedSketch(page);
  const before = await drawings(page);

  await open(page, 'settings/data');
  await expect(page.getByText('1 bản vẽ')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Tải bản sao lưu' }).click()]);
  const file = await readFile(await download.path(), 'utf8');
  expect(JSON.parse(file).data.drawings).toHaveLength(1);

  const reset = page.getByRole('region', { name: 'Xoá toàn bộ dữ liệu' });
  await reset.getByRole('checkbox').check();
  await reset.getByRole('button', { name: 'Xoá dữ liệu' }).click();
  await expect.poll(() => drawings(page)).toEqual([]);

  await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.getByRole('button', { name: /^Nhập \d+ mục/ }).click();
  await expect.poll(() => drawings(page)).toEqual(before);
});

test('fonts come from the app, nothing is fetched from elsewhere', async ({ page }) => {
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await seedSketch(page);
  await expect.poll(() => requests.filter((u) => u.includes('/excalidraw/fonts/')).length).toBeGreaterThan(0);
  expect(requests.filter((u) => !/^(http:\/\/localhost|data:|blob:)/.test(u))).toEqual([]);
});

test('the sketch looks and reads as before', async ({ page }) => {
  await seedSketch(page);
  await expect(page).toHaveScreenshot('draw.png');
  await expect(page.locator('.draw-top')).toMatchAriaSnapshot({ name: 'draw-header.aria.yml' });
  const data = (await shapes(page)).map((e) => `${e.id} ${e.type} ${e.x},${e.y} ${e.width}x${e.height}${e.text ? ` “${e.text}”` : ''}`);
  expect(data.join('\n') + '\n').toMatchSnapshot('sketch.txt');
});

test('the sketch beside the docked assistant', async ({ page }) => {
  await seedSketch(page);
  await dockAssistant(page);
  await expect.poll(async () => { const b = await page.locator('.draw-canvas').boundingBox(); return b.x + b.width; }).toBeLessThanOrEqual(1060);
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot('draw-docked.png');
});

test.describe('English', () => {
  test.use({ locale: 'en-US' });
  test('draw header', async ({ page }) => {
    await openDraw(page);
    await expect(page.locator('.draw-top')).toMatchAriaSnapshot({ name: 'en-draw-header.aria.yml' });
  });
});
