// The docked assistant pushes the desk aside: nothing of any mode is under it, and each mode has its snapshot.
import { test, expect, open, stored, dockAssistant } from './support/desk.js';

const PANEL = 380;
const MODES = [['mode-a', 'A'], ['mode-b', 'B'], ['mode-c', 'C'], ['mode-d', 'D'], ['mode-e', 'E']];

/** Buttons, fields, headings and cards of the desk that reach past `right` (what a sideways scroller holds is not counted). */
const pastEdge = (page, right) => page.evaluate((right) => {
  const scrollsSideways = (el) => {
    for (let p = el.parentElement; p && p.id !== 'root'; p = p.parentElement) {
      if (p.scrollWidth > p.clientWidth && /auto|scroll/.test(getComputedStyle(p).overflowX) && p.getBoundingClientRect().right <= right + 1) return true;
    }
    return false;
  };
  return [...document.querySelectorAll('#root :is(button, a, input, textarea, h1, h2, h3, article, section, .card, .desk-e-item)')]
    .filter((el) => !el.closest('.assistant-drawer, .sr') && el.checkVisibility())
    .filter((el) => el.getBoundingClientRect().width > 1 && el.getBoundingClientRect().right > right + 1 && !scrollsSideways(el))
    .map((el) => `${el.tagName} ${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 40)}`);
}, right);

/** Pairs of cards on the free desk that cover each other. */
const covering = (page) => page.evaluate(() => {
  const cards = [...document.querySelectorAll('.desk-e-item')].map((el) => ({ name: el.textContent.slice(0, 20), x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }));
  return cards.flatMap((a, i) => cards.slice(i + 1).filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map((b) => `${a.name} / ${b.name}`));
});

/** Cards of the free desk that the top bar (wrapped onto more rows on a narrow desk) covers. */
const underTopBar = (page) => page.evaluate(() => {
  const bar = document.querySelector('.desk-e-top').getBoundingClientRect();
  return [...document.querySelectorAll('.desk-e-item')].filter((el) => el.getBoundingClientRect().top < bar.bottom).map((el) => el.textContent.slice(0, 20));
});

/** Controls and headings cut off by a box that does not scroll (they cannot be reached). */
const clipped = (page) => page.evaluate(() => {
  const cut = (el, axis) => {
    const r = el.getBoundingClientRect();
    for (let p = el.parentElement; p; p = p.parentElement) {
      const overflow = getComputedStyle(p)[axis === 'x' ? 'overflowX' : 'overflowY'];
      if (overflow === 'visible') continue;
      if (/auto|scroll/.test(overflow)) return false; // scrolled into view
      const b = p.getBoundingClientRect();
      if (axis === 'x' ? r.right > b.right + 1 : r.bottom > b.bottom + 1) return true;
    }
    return false;
  };
  return [...document.querySelectorAll('#root :is(button, a, input, textarea, h1, h2, h3)')]
    .filter((el) => !el.closest('.assistant-drawer, .sr, .clamp1, .clamp2, .clamp3') && el.checkVisibility() && el.getBoundingClientRect().width > 1)
    .filter((el) => cut(el, 'x') || cut(el, 'y'))
    .map((el) => `${el.tagName} ${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 40)}`);
});

for (const [name, path] of MODES) {
  test(`docked ${name}`, async ({ page }) => {
    await open(page, path);
    await dockAssistant(page);
    await expect.poll(() => pastEdge(page, 1440 - PANEL)).toEqual([]);
    if (path === 'E') expect(await covering(page)).toEqual([]);
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot(`docked-${name}.png`);
    await expect(page.locator('#root')).toMatchAriaSnapshot({ name: `docked-${name}.aria.yml` });
  });

  test(`docked ${name} narrow`, async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await open(page, path);
    await dockAssistant(page);
    await expect.poll(() => pastEdge(page, 1100 - PANEL)).toEqual([]);
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot(`docked-${name}-narrow.png`);
  });

  for (const width of [1000, 1100, 1280, 1920]) {
    test(`docked ${name} at ${width}px keeps everything beside the panel`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, path);
      await dockAssistant(page);
      await expect.poll(() => pastEdge(page, width - PANEL)).toEqual([]);
      await expect.poll(() => clipped(page)).toEqual([]);
      if (path === 'E') {
        await expect.poll(() => covering(page)).toEqual([]);
        await expect.poll(() => underTopBar(page)).toEqual([]);
      }
    });
  }
}

test('the free desk moves cards aside only while docked', async ({ page }) => {
  await open(page, 'E');
  const links = page.getByRole('region', { name: 'Lối tắt' });
  await expect.poll(async () => (await stored(page)).settings['desk.layoutE']?.links).toBeTruthy();
  const saved = (await stored(page)).settings['desk.layoutE'];
  const before = await links.boundingBox();

  await dockAssistant(page);
  await expect.poll(async () => { const b = await links.boundingBox(); return b.x + b.width; }).toBeLessThanOrEqual(1440 - PANEL);
  // Picking a card up (without moving it) raises it, and does not save where it was pushed to.
  await links.click({ position: { x: 8, y: 8 } });
  await expect.poll(async () => (await stored(page)).settings['desk.layoutE'].links.z).toBeGreaterThan(saved.links.z);
  expect((await stored(page)).settings['desk.layoutE'].links).toMatchObject({ x: saved.links.x, y: saved.links.y });

  await page.getByRole('button', { name: 'Ẩn trợ lý' }).last().click();
  await expect.poll(async () => (await links.boundingBox()).x).toBe(before.x);
});

for (const docked of [false, true]) {
  test(`nothing of the free desk is above the search dialog${docked ? ' while docked' : ''}`, async ({ page }) => {
    await open(page, 'E');
    if (docked) await dockAssistant(page);
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog')).toBeVisible();
    // Every control of the desk's bars must have the dialog's backdrop (or the dialog) on top of it.
    const above = await page.evaluate(() => [...document.querySelectorAll('.desk-e-top button, .desk-e-top a, .desk-e-toolbar button')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && !document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.overlay');
      })
      .map((el) => el.getAttribute('aria-label') || el.textContent));
    expect(above).toEqual([]);
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot(`search-mode-e${docked ? '-docked' : ''}.png`);
  });
}
