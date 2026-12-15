// Saving a drawing as a file, starting from a template, and the assistant that sees the drawing.
import { readFile } from 'node:fs/promises';
import { test, expect, open, dockAssistant } from './support/desk.js';
import { openDraw, shapes, seedSketch } from './support/drawing.js';
import { op, model, ask } from './support/model.js';

const exportAs = async (page, label) => {
  const download = page.waitForEvent('download');
  await page.getByRole('combobox', { name: 'Xuất bản vẽ' }).selectOption({ label });
  const d = await download;
  return { name: d.suggestedFilename(), body: await readFile(await d.path()) };
};

test('a drawing is saved as PNG, SVG and .excalidraw', async ({ page }) => {
  await seedSketch(page);

  const png = await exportAs(page, 'Ảnh PNG');
  expect(png.name).toBe('Bản vẽ 1.png');
  expect([...png.body.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);

  const svg = await exportAs(page, 'Ảnh SVG');
  expect(svg.name).toBe('Bản vẽ 1.svg');
  expect(svg.body.toString()).toMatch(/^<svg[\s\S]*<\/svg>$/);
  expect(svg.body.toString()).toContain('Ý tưởng');

  const file = await exportAs(page, 'File .excalidraw');
  expect(file.name).toBe('Bản vẽ 1.excalidraw');
  const json = JSON.parse(file.body.toString());
  expect(json.type).toBe('excalidraw');
  expect(json.elements.map((e) => e.id)).toEqual(expect.arrayContaining(['b1', 'b2', 'a1']));
});

test('an empty drawing says so instead of saving an empty file', async ({ page }) => {
  await openDraw(page);
  await page.getByRole('combobox', { name: 'Xuất bản vẽ' }).selectOption({ label: 'Ảnh PNG' });
  await expect(page.getByText('Bản vẽ này còn trống, chưa có gì để xuất.')).toBeVisible();
});

for (const [label, count, texts] of [
  ['Sơ đồ luồng', 19, ['Bắt đầu', 'Điều kiện?', 'Kết thúc']],
  ['Kanban', 13, ['Cần làm', 'Đang làm', 'Xong']],
  ['Bản đồ tư duy', 18, ['Ý chính', 'Nhánh 1', 'ý nhỏ']],
]) {
  test(`template “${label}” lands on the canvas and is saved`, async ({ page }) => {
    await openDraw(page);
    await page.getByRole('combobox', { name: 'Thêm từ mẫu' }).selectOption({ label });
    await expect.poll(async () => (await shapes(page)).length).toBe(count);
    const all = await shapes(page);
    const words = all.map((e) => e.originalText ?? e.name).filter(Boolean);
    for (const w of texts) expect(words).toContain(w);
    // Arrows really hang on their shapes.
    for (const a of all.filter((e) => e.type === 'arrow')) expect(all.some((s) => s.id === a.startBinding?.elementId)).toBe(true);
  });
}

test('the assistant starts from a template and fills it in', async ({ page }) => {
  await model(page, [{ reply: 'Đã dựng bảng.', draw: [
    op({ op: 'template', id: 'k', text: 'kanban', x: 100, y: 100 }),
    op({ op: 'update', id: 'k-todo-1', text: 'Ra mắt bản beta' }),
    op({ op: 'template', id: 'z', text: 'no-such-template' }),
  ] }]);
  await openDraw(page);
  await dockAssistant(page);
  await ask(page, 'Làm bảng kanban cho dự án');
  await expect(page.getByRole('log')).toContainText('Đã sửa bản vẽ');
  await expect(page.getByRole('log')).toContainText('1 thao tác không thực hiện được');
  await expect.poll(async () => (await shapes(page)).find((e) => e.containerId === 'k-todo-1')?.originalText).toBe('Ra mắt bản beta');
  expect((await shapes(page)).filter((e) => e.type === 'frame')).toHaveLength(3);
});

test('the model gets a picture of the drawing only when the user allows it', async ({ page }) => {
  const sent = await model(page, [{}, {}]);
  await seedSketch(page);
  await dockAssistant(page);

  await ask(page, 'Bố cục thế nào?');
  await expect(page.getByRole('log')).toContainText('Xong.');
  const plain = sent[0].messages.at(-1).content;
  expect(typeof plain === 'string' || !plain.some((b) => b.type === 'image')).toBe(true);

  await page.getByRole('checkbox', { name: 'Cho trợ lý nhìn ảnh bản vẽ' }).check();
  await ask(page, 'Nhìn lại xem');
  await expect.poll(() => sent.length).toBe(2);
  const blocks = sent[1].messages.at(-1).content;
  const image = blocks.find((b) => b.type === 'image');
  expect(image.source).toMatchObject({ type: 'base64', media_type: 'image/png' });
  expect(Buffer.from(image.source.data, 'base64').subarray(1, 4).toString()).toBe('PNG');
  expect(sent[1].system).toContain('A picture of the whole drawing is attached');
});

test('the saved raw request keeps the size of the picture, not the picture', async ({ page }) => {
  await model(page, [{}]);
  await seedSketch(page);
  await dockAssistant(page);
  await page.evaluate(() => { const db = JSON.parse(localStorage.getItem('simple-desk.db')); db.settings['desk.canvasImage'] = '1'; db.settings['desk.saveTrace'] = '1'; localStorage.setItem('simple-desk.db', JSON.stringify(db)); });
  await page.reload();
  await page.locator('.excalidraw canvas').first().waitFor();
  await page.getByRole('button', { name: 'Mở trợ lý' }).click();
  await ask(page, 'Nhìn xem');
  await expect(page.getByRole('log')).toContainText('Xong.');
  const history = await page.evaluate(() => localStorage.getItem('simple-desk.history'));
  expect(history).toMatch(/<\d+ base64 chars>/);
  expect(history.length).toBeLessThan(200_000);
});

test('the drawing library is not loaded until the drawing board is opened', async ({ page }) => {
  const loaded = [];
  page.on('request', (r) => { if (/DrawScreen|excalidraw/i.test(new URL(r.url()).pathname)) loaded.push(r.url()); });
  await open(page, 'A');
  await page.waitForTimeout(500);
  expect(loaded).toEqual([]);
  // Pointing at the way in is enough to start the download.
  await page.getByRole('link', { name: 'Bảng vẽ' }).first().hover();
  await expect.poll(() => loaded.length).toBeGreaterThan(0);
  loaded.length = 0;
  await open(page, 'draw');
  await page.locator('.excalidraw canvas').first().waitFor();
});
