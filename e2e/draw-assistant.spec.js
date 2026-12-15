// Drawing together with the assistant. api.anthropic.com is stood in for: the test says what the model answers
// and checks what it was sent and what ended up on the canvas.
import { test, expect, open, dockAssistant } from './support/desk.js';
import { openDraw, shapes, seedSketch } from './support/drawing.js';

const op = (o) => ({ type: '', x: null, y: null, width: null, height: null, text: null, from: '', to: '', stroke: '', fill: '', points: null, src: null, frame: '', children: [], ...o });

/** An API key in this browser, and a model that gives `replies` in turn. Returns the requests it gets. */
async function model(page, replies, { wait } = {}) {
  await page.addInitScript(() => localStorage.setItem('simple-desk.ai', JSON.stringify({ provider: 'anthropic', key: 'sk-ant-e2e', model: null, effort: null, updatedAt: '2026-12-14T02:00:00.000Z', checkedAt: null, checkOk: null })));
  const sent = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    sent.push(route.request().postDataJSON());
    await wait;
    const reply = { reply: 'Xong.', actions: [], draw: [], ...replies[sent.length - 1] };
    return route.fulfill({ headers: cors, json: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(reply) }], usage: { input_tokens: 1, output_tokens: 1 } } });
  });
  return sent;
}

async function ask(page, text) {
  const box = page.getByRole('textbox', { name: 'Nhắn cho trợ lý' });
  await box.fill(text);
  await box.press('Enter');
}

const canvasSent = (body) => JSON.parse(/<canvas>(.*)<\/canvas>/s.exec(body.system)[1]);
const byId = async (page) => Object.fromEntries((await shapes(page)).map((e) => [e.id, e]));
const labelOf = async (page, id) => (await shapes(page)).find((e) => e.containerId === id)?.originalText;
const log = (page) => page.getByRole('log');

const FLOW = [
  op({ op: 'add', id: 'start', type: 'ellipse', x: 260, y: 160, text: 'Mở app', fill: 'green' }),
  op({ op: 'add', id: 'check', type: 'diamond', x: 560, y: 150, width: 200, height: 110, text: 'Đã đăng nhập?', fill: 'yellow' }),
  op({ op: 'add', id: 'form', type: 'rectangle', x: 570, y: 390, text: 'Nhập mật khẩu', fill: 'blue' }),
  // Named before the shapes exist in the canvas: they are made first.
  op({ op: 'add', id: 'to-check', type: 'arrow', from: 'start', to: 'check' }),
  op({ op: 'add', id: 'to-form', type: 'arrow', from: 'check', to: 'form', text: 'chưa' }),
  op({ op: 'add', id: 'title', type: 'text', x: 260, y: 90, text: 'Quy trình đăng nhập', stroke: 'violet' }),
];

test('the assistant draws a flow chart', async ({ page }) => {
  const sent = await model(page, [{ reply: 'Đã vẽ sơ đồ.', draw: FLOW }]);
  await openDraw(page);
  await dockAssistant(page);
  await ask(page, 'Vẽ sơ đồ quy trình đăng nhập');
  await expect(log(page)).toContainText('Đã sửa bản vẽ: 6 thay đổi');

  // The model was told about the (empty) canvas and was asked for drawing changes.
  expect(canvasSent(sent[0])).toMatchObject({ name: 'Bản vẽ 1', elements: [], selected: [] });
  expect(sent[0].output_config.format.schema.required).toContain('draw');

  // Saved a moment after the change, like anything drawn by hand.
  await expect.poll(() => shapes(page)).toHaveLength(10);
  const all = await byId(page);
  expect(all['to-check']).toMatchObject({ type: 'arrow', startBinding: { elementId: 'start' }, endBinding: { elementId: 'check' } });
  expect(all.check.boundElements.map((b) => b.id)).toEqual(expect.arrayContaining(['to-check', 'to-form']));
  expect(await labelOf(page, 'form')).toBe('Nhập mật khẩu');
  expect(await labelOf(page, 'to-form')).toBe('chưa');

  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot('assistant-flow.png');

  // Kept like anything drawn by hand.
  await page.reload();
  await page.locator('.excalidraw canvas').first().waitFor();
  expect(await shapes(page)).toHaveLength(10);
});

test('the assistant changes what is there; one undo takes it all back', async ({ page }) => {
  const sent = await model(page, [{ draw: [
    op({ op: 'update', id: 'b2', y: 420 }),
    op({ op: 'update', id: 'b1', text: 'Khảo sát', fill: 'orange' }),
    op({ op: 'update', id: 'ghost', x: 1 }),
  ] }]);
  await seedSketch(page);
  const before = await byId(page);
  await dockAssistant(page);
  await ask(page, 'Dời bản thử xuống, đổi tên ý tưởng');
  await expect(log(page)).toContainText('Đã sửa bản vẽ: 2 thay đổi');
  await expect(log(page)).toContainText('(1 thao tác không thực hiện được)');

  expect(canvasSent(sent[0]).elements.map((e) => `${e.id} ${e.type} ${e.text ?? ''} ${e.from ?? ''} ${e.to ?? ''} ${e.fill ?? ''}`.replace(/ +/g, ' ').trim()).join('\n') + '\n').toMatchSnapshot('canvas-sent.txt');

  await expect.poll(async () => (await byId(page)).b2.y).toBe(420);
  const after = await byId(page);
  expect(after['b2-t'].y).toBeGreaterThan(420);
  expect(await labelOf(page, 'b1')).toBe('Khảo sát');
  // The arrow followed its shape down.
  expect(after.a1.points.at(-1)[1]).toBeGreaterThan(100);
  expect(after.a1.endBinding.elementId).toBe('b2');

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => { const e = await byId(page); return [e.b2.y, e.a1.points.at(-1)[1], await labelOf(page, 'b1')]; }).toEqual([before.b2.y, 0, 'Ý tưởng']);
});

test('the floating panel is not counted as visible canvas', async ({ page }) => {
  const sent = await model(page, [{}]);
  await openDraw(page);
  await page.getByRole('button', { name: 'Mở trợ lý' }).click();
  await ask(page, 'xin chào');
  await expect(log(page)).toContainText('Xong.');
  // 1440 wide, the panel 380 wide and 24 from the right edge.
  expect(canvasSent(sent[0]).visible.width).toBe(1036);
});

test('the assistant deletes a shape; its arrow stays, unattached', async ({ page }) => {
  await model(page, [{ draw: [op({ op: 'delete', id: 'b2' })] }]);
  await seedSketch(page);
  await dockAssistant(page);
  await ask(page, 'Bỏ bản thử');
  await expect(log(page)).toContainText('Đã sửa bản vẽ: 1 thay đổi');
  await expect.poll(async () => Object.keys(await byId(page)).sort()).toEqual(['a1', 'b1', 'b1-t']);
  expect((await byId(page)).a1.endBinding).toBeNull();
});

test('leaving the drawing while the model thinks draws nothing', async ({ page }) => {
  let answer;
  const sent = await model(page, [{ draw: FLOW }], { wait: new Promise((done) => { answer = done; }) });
  await openDraw(page);
  await dockAssistant(page);
  await ask(page, 'Vẽ sơ đồ');
  await expect.poll(() => sent.length).toBe(1);
  await page.getByRole('button', { name: 'Bản vẽ mới' }).click();
  await expect(page.getByRole('textbox', { name: 'Tên bản vẽ' })).toHaveValue('Bản vẽ 2');
  answer();
  await expect(log(page)).toContainText('Bạn đã rời bản vẽ đó nên mình chưa vẽ gì.');
  expect(await shapes(page)).toHaveLength(0);
});

test('away from the drawing board the model is not told about drawings', async ({ page }) => {
  const sent = await model(page, [{}]);
  await seedSketch(page);
  await open(page);
  await page.getByRole('button', { name: 'Mở trợ lý' }).click();
  await ask(page, 'xin chào');
  await expect(log(page)).toContainText('Xong.');
  expect(sent[0].system).not.toContain('<canvas>');
  expect(sent[0].output_config.format.schema.properties.draw).toBeUndefined();
});

test('without a key the assistant says it needs one to draw', async ({ page }) => {
  await openDraw(page);
  await page.getByRole('button', { name: 'Mở trợ lý' }).click();
  await page.getByTitle('Vẽ sơ đồ quy trình đăng nhập').click();
  await expect(log(page)).toContainText('Để mình cùng vẽ, hãy thêm API key');
});

test('the assistant draws strokes, curves, an image and a frame', async ({ page }) => {
  const svg = '<svg viewBox="0 0 100 50"><circle cx="25" cy="25" r="20" fill="red"/></svg>';
  const stroke = Array.from({ length: 20 }, (_, i) => ({ x: 300 + i * 10, y: 300 + Math.sin(i / 3) * 30 }));
  await model(page, [{ draw: [
    op({ op: 'add', id: 'pencil', type: 'freedraw', points: stroke, stroke: 'red' }),
    op({ op: 'add', id: 'wave', type: 'curve', points: [{ x: 300, y: 400 }, { x: 380, y: 350 }, { x: 460, y: 420 }] }),
    op({ op: 'add', id: 'pic', type: 'image', x: 600, y: 300, width: 200, src: svg }),
    op({ op: 'add', id: 'box', type: 'rectangle', x: 300, y: 500, text: 'Trong khung' }),
    op({ op: 'add', id: 'fr', type: 'frame', text: 'Nhóm', children: ['pencil', 'wave', 'pic', 'box'] }),
  ] }]);
  await openDraw(page);
  await dockAssistant(page);
  await ask(page, 'Vẽ thử');
  await expect(log(page)).toContainText('Đã sửa bản vẽ: 5 thay đổi');
  await expect.poll(() => shapes(page)).toHaveLength(6);
  const all = await byId(page);
  expect(all.pencil).toMatchObject({ type: 'freedraw', frameId: 'fr' });
  expect(all.wave).toMatchObject({ type: 'line', frameId: 'fr', roundness: { type: 2 } });
  expect(all.pic).toMatchObject({ type: 'image', height: 100, frameId: 'fr' });
  expect(all.fr).toMatchObject({ type: 'frame', name: 'Nhóm' });
  expect(all.fr.width).toBeGreaterThan(500);
});
