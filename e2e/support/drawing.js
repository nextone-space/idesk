// Reading and writing the drawings the app keeps in IndexedDB, and a sketch with fixed seeds (so it always looks the same).
import { open } from './desk.js';

export const openDraw = async (page) => {
  await open(page, 'draw');
  await page.locator('.excalidraw canvas').first().waitFor();
};

export const drawings = (page) => page.evaluate(() => new Promise((resolve, reject) => {
  const req = indexedDB.open('simple-desk.draw', 1);
  req.onsuccess = () => {
    const all = req.result.transaction('drawings').objectStore('drawings').getAll();
    all.onsuccess = () => { req.result.close(); resolve(all.result); };
  };
  req.onerror = () => reject(req.error);
}));

/** The shapes on the first drawing, without the deleted ones. */
export const shapes = async (page) => (await drawings(page))[0]?.elements.filter((e) => !e.isDeleted) ?? [];

const base = (id, type, x, y, width, height, seed, more = {}) => ({ id, type, x, y, width, height, seed, version: 2, versionNonce: seed, updated: 0, ...more });
const box = (id, type, x, y, label, seed, backgroundColor) => [
  base(id, type, x, y, 200, 90, seed, { backgroundColor, fillStyle: 'solid', boundElements: [{ id: id + '-t', type: 'text' }, { id: 'a1', type: 'arrow' }] }),
  base(id + '-t', 'text', x + 20, y + 32, 160, 25, seed + 1, { text: label, originalText: label, containerId: id, fontSize: 20, fontFamily: 5, textAlign: 'center', verticalAlign: 'middle' }),
];
export const SKETCH = [
  ...box('b1', 'rectangle', 340, 180, 'Ý tưởng', 101, '#a5d8ff'),
  ...box('b2', 'ellipse', 720, 180, 'Bản thử', 201, '#b2f2bb'),
  base('a1', 'arrow', 546, 225, 168, 0, 301, { points: [[0, 0], [168, 0]], endArrowhead: 'arrow', startBinding: { elementId: 'b1', focus: 0, gap: 6 }, endBinding: { elementId: 'b2', focus: 0, gap: 6 } }),
];

/** Put `elements` on the drawing the app made, then load the page again. */
export async function seedSketch(page, elements = SKETCH) {
  await openDraw(page);
  await page.evaluate((elements) => new Promise((resolve, reject) => {
    const req = indexedDB.open('simple-desk.draw', 1);
    req.onsuccess = () => {
      const tx = req.result.transaction('drawings', 'readwrite');
      const store = tx.objectStore('drawings');
      const all = store.getAll();
      all.onsuccess = () => store.put({ ...all.result[0], elements });
      tx.oncomplete = () => { req.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }), elements);
  await page.reload();
  await page.locator('.excalidraw canvas').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}

/** Drag with the rectangle tool. */
export async function drawRectangle(page, x, y, w = 160, h = 100) {
  await page.getByTitle(/^Rectangle/).click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Excalidraw handles pointer moves once per frame and can drop the one still waiting when the button is let go:
  // move to the end point twice, a frame apart.
  const frame = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.mouse.move(x + w, y + h, { steps: 4 });
  await frame();
  await page.mouse.move(x + w, y + h);
  await frame();
  await page.mouse.up();
}
