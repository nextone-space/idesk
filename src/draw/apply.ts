// The assistant's changes turned into Excalidraw elements: labels sit inside their shapes, arrows run from
// edge to edge and follow the shapes they connect. Changed elements get a new version, deleted ones stay as
// tombstones — the same as when a person edits, so saving, merging between tabs and undo work unchanged.
import { convertToExcalidrawElements } from '@excalidraw/excalidraw';
import { COLORS, SHAPE_TYPES, type CanvasItem, type CanvasView, type DrawOp } from './ops';

/** An Excalidraw element with the fields used here. */
interface El {
  id: string; type: string; x: number; y: number; width: number; height: number; version: number; versionNonce: number; updated: number; index: string | null;
  isDeleted: boolean; locked?: boolean; strokeColor: string; backgroundColor: string; fillStyle?: string; fontSize?: number; fontFamily?: number;
  text?: string; originalText?: string; containerId?: string | null; points?: [number, number][];
  boundElements?: { id: string; type: 'text' | 'arrow' }[] | null;
  startBinding?: { elementId: string; focus: number; gap: number } | null;
  endBinding?: { elementId: string; focus: number; gap: number } | null;
  [k: string]: unknown;
}

const MAX_ITEMS = 300;
const MAX_OPS = 100;
const GAP = 6;
const CONTAINERS = ['rectangle', 'ellipse', 'diamond'];

const colorName = (hex: string, i: 0 | 1) => Object.keys(COLORS).find((k) => COLORS[k]![i] === hex);
const round = (n: number) => Math.round(n);

export function describeElements(all: readonly unknown[]): Pick<CanvasView, 'elements' | 'omitted'> {
  const live = (all as El[]).filter((e) => !e.isDeleted);
  const labels = new Map(live.filter((e) => e.type === 'text' && e.containerId).map((e) => [e.containerId!, e.originalText ?? e.text ?? '']));
  const items = live.filter((e) => !(e.type === 'text' && e.containerId)).map((e): CanvasItem => {
    const text = e.type === 'text' ? e.originalText ?? e.text : labels.get(e.id);
    const stroke = colorName(e.strokeColor, 0);
    const fill = colorName(e.backgroundColor, 1);
    return {
      id: e.id, type: e.type, x: round(e.x), y: round(e.y), width: round(e.width), height: round(e.height),
      ...(text ? { text: text.slice(0, 500) } : {}),
      ...(e.startBinding ? { from: e.startBinding.elementId } : {}),
      ...(e.endBinding ? { to: e.endBinding.elementId } : {}),
      ...(stroke && stroke !== 'black' ? { stroke } : {}),
      ...(fill ? { fill } : {}),
    };
  });
  // The newest are the ones most likely talked about.
  return { elements: items.slice(-MAX_ITEMS), omitted: Math.max(0, items.length - MAX_ITEMS) };
}

/** Where the line from the middle of `s` towards (tx, ty) leaves the shape, a small gap further out. */
function edge(s: El, tx: number, ty: number): [number, number] {
  const cx = s.x + s.width / 2, cy = s.y + s.height / 2;
  const dx = tx - cx, dy = ty - cy;
  const len = Math.hypot(dx, dy);
  if (!len) return [cx, cy];
  const nx = Math.abs(dx) / (s.width / 2 || 1), ny = Math.abs(dy) / (s.height / 2 || 1);
  const scale = s.type === 'ellipse' ? 1 / Math.hypot(nx, ny) : s.type === 'diamond' ? 1 / (nx + ny) : 1 / Math.max(nx, ny);
  const k = Math.min(1, scale + GAP / len);
  return [cx + dx * k, cy + dy * k];
}

type Skeleton = Parameters<typeof convertToExcalidrawElements>[0];
const convert = (skeleton: unknown) => convertToExcalidrawElements([skeleton] as Skeleton, { regenerateIds: false }) as unknown as El[];

const BLANK: Omit<DrawOp, 'op' | 'id'> = { type: '', x: null, y: null, width: null, height: null, text: null, from: '', to: '', stroke: '', fill: '' };
/** The hand-drawn wobble follows from the id: the same answer draws the same picture. */
const seedOf = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7);
const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-20000, Math.min(20000, v)) : def);
const size = (v: unknown, def: number) => Math.max(10, Math.abs(num(v, def)));
const style = (op: DrawOp) => ({
  ...(COLORS[op.stroke] ? { strokeColor: COLORS[op.stroke]![0] } : {}),
  ...(COLORS[op.fill] ? { backgroundColor: COLORS[op.fill]![1], fillStyle: 'solid' } : op.fill === 'none' ? { backgroundColor: 'transparent' } : {}),
});

/** All elements after `ops` (new ones without an order index yet), the ids that changed, and the count of each result. */
export function applyOps(before: readonly unknown[], ops: DrawOp[]) {
  const els = new Map((before as El[]).map((e) => [e.id, e]));
  const changed = new Set<string>();
  const renamed = new Map<string, string>();
  const live = (id: string | undefined | null) => {
    const e = id ? els.get(renamed.get(id) ?? id) : undefined;
    return e && !e.isDeleted ? e : null;
  };
  const touch = (e: El, patch: Partial<El>) => {
    const next: El = { ...e, ...patch, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() };
    els.set(e.id, next);
    changed.add(e.id);
    return next;
  };
  const insert = (e: El) => {
    els.set(e.id, { ...e, seed: seedOf(e.id), index: null });
    changed.add(e.id);
  };
  const unused = (wanted: string) => {
    let id = /^[\w-]{1,40}$/.test(wanted) ? wanted : 'ai';
    while (els.has(id)) id += '-' + Math.random().toString(36).slice(2, 6);
    if (wanted) renamed.set(wanted, id);
    return id;
  };
  const labelOf = (e: El) => (e.boundElements ?? []).map((b) => (b.type === 'text' ? live(b.id) : null)).find(Boolean) ?? null;

  /** Put `text` inside / on `shape` again (after it or its text changed). */
  function relabel(shape: El, text: string) {
    const old = labelOf(shape);
    const others = (shape.boundElements ?? []).filter((b) => b.type !== 'text');
    if (!text) {
      if (old) { touch(old, { isDeleted: true }); touch(shape, { boundElements: others }); }
      return;
    }
    const { boundElements: _b, index: _i, startBinding: _s, endBinding: _e, ...bare } = shape;
    const out = convert({ ...bare, label: { text, fontSize: old?.fontSize ?? 20, ...(old?.fontFamily ? { fontFamily: old.fontFamily } : {}), strokeColor: shape.strokeColor } });
    const label = out.find((e) => e.type === 'text')!;
    const container = out.find((e) => e.id === shape.id)!;
    const labelId = old?.id ?? label.id;
    touch(shape, { boundElements: [...others, { id: labelId, type: 'text' }], ...(CONTAINERS.includes(shape.type) ? { height: container.height, width: container.width } : {}) });
    const placed = { ...label, id: labelId, containerId: shape.id };
    if (old) touch(old, { ...placed, version: old.version, index: old.index });
    else insert(placed);
  }

  /** Geometry of an arrow between two shapes (or towards a free point). */
  function route(from: El | null, to: El | null, x: number, y: number, dx: number, dy: number) {
    const aim = (s: El | null, px: number, py: number): [number, number] => (s ? [s.x + s.width / 2, s.y + s.height / 2] : [px, py]);
    const a = aim(from, x, y);
    const b = aim(to, from ? a[0] + dx : x + dx, from ? a[1] + dy : y + dy);
    const start = from ? edge(from, ...b) : a;
    const end = to ? edge(to, ...a) : b;
    const w = end[0] - start[0], h = end[1] - start[1];
    return { x: start[0], y: start[1], width: Math.abs(w), height: Math.abs(h), points: [[0, 0], [w, h]] as [number, number][] };
  }
  const bind = (s: El | null) => (s ? { elementId: s.id, focus: 0, gap: GAP } : null);
  const reach = (e: El) => e.points?.[e.points.length - 1] ?? [e.width, e.height];
  function reroute(arrow: El) {
    const from = live(arrow.startBinding?.elementId);
    const to = live(arrow.endBinding?.elementId);
    const [dx, dy] = reach(arrow);
    const next = touch(arrow, route(from, to, arrow.x, arrow.y, dx!, dy!));
    const label = labelOf(next);
    if (label) relabel(next, label.originalText ?? label.text ?? '');
  }
  /** Tell shapes which arrows hang on them. */
  function hang(arrowId: string, shape: El | null) {
    if (!shape) return;
    const s = els.get(shape.id)!;
    if (!(s.boundElements ?? []).some((b) => b.id === arrowId)) touch(s, { boundElements: [...(s.boundElements ?? []), { id: arrowId, type: 'arrow' }] });
  }
  function unhang(arrowId: string, shapeId: string | undefined) {
    const s = live(shapeId);
    if (s) touch(s, { boundElements: (s.boundElements ?? []).filter((b) => b.id !== arrowId) });
  }

  function add(op: DrawOp) {
    if (!(SHAPE_TYPES as readonly string[]).includes(op.type)) return false;
    const x = num(op.x, 0), y = num(op.y, 0);
    const text = (op.text ?? '').slice(0, 2000);
    if (op.type === 'text') {
      if (!text) return false;
      for (const e of convert({ type: 'text', id: unused(op.id), x, y, text, fontSize: 20, ...style({ ...op, fill: '' }) })) insert(e);
      return true;
    }
    const id = unused(op.id);
    if (op.type === 'arrow' || op.type === 'line') {
      const from = op.type === 'arrow' ? live(op.from) : null;
      const to = op.type === 'arrow' ? live(op.to) : null;
      // An arrow that names a shape which is not there would end up anywhere.
      if (op.type === 'arrow' && ((op.from && !from) || (op.to && !to))) return false;
      const geo = route(from, to, x, y, num(op.width, 160), num(op.height, 0));
      for (const e of convert({ type: op.type, id, ...geo, ...style(op) })) insert({ ...e, ...geo, ...(op.type === 'arrow' ? { startBinding: bind(from), endBinding: bind(to) } : {}) });
      hang(id, from);
      hang(id, to);
    } else {
      for (const e of convert({ type: op.type, id, x, y, width: size(op.width, 180), height: size(op.height, 90), ...style(op) })) insert(e);
    }
    if (text) relabel(els.get(id)!, text);
    return true;
  }

  function update(op: DrawOp) {
    let el = live(op.id);
    if (el?.type === 'text' && el.containerId) el = live(el.containerId);
    if (!el || el.locked) return false;
    const x = num(op.x, el.x), y = num(op.y, el.y);
    if (el.type === 'text') {
      const next = touch(el, { x, y, ...style({ ...op, fill: '' }) });
      if (op.text !== null && op.text !== '') {
        const [m] = convert({ type: 'text', id: el.id, x, y, text: op.text.slice(0, 2000), fontSize: el.fontSize, fontFamily: el.fontFamily });
        els.set(el.id, { ...next, text: m!.text, originalText: m!.originalText, width: m!.width, height: m!.height });
      }
      return true;
    }
    const old = labelOf(el);
    const text = op.text ?? old?.originalText ?? old?.text ?? '';
    if (el.type === 'arrow') {
      const from = op.from ? live(op.from) : live(el.startBinding?.elementId);
      const to = op.to ? live(op.to) : live(el.endBinding?.elementId);
      if ((op.from && !from) || (op.to && !to)) return false;
      if (op.from) unhang(el.id, el.startBinding?.elementId);
      if (op.to) unhang(el.id, el.endBinding?.elementId);
      const [dx, dy] = reach(el);
      // Between shapes the ends decide the geometry; a free arrow or end moves as asked.
      const geo = op.from || op.to || op.width !== null || op.height !== null || !(from || to)
        ? route(from, to, x, y, num(op.width, dx!), num(op.height, dy!)) : {};
      touch(el, { ...geo, ...style(op), startBinding: bind(from), endBinding: bind(to) });
      hang(el.id, from);
      hang(el.id, to);
    } else if (el.type === 'line' || el.type === 'freedraw') {
      touch(el, { x, y, ...style(op) });
    } else {
      const width = op.width === null ? el.width : size(op.width, el.width);
      const height = op.height === null ? el.height : size(op.height, el.height);
      touch(el, { x, y, width, height, ...style(op) });
    }
    const next = els.get(el.id)!;
    if (CONTAINERS.includes(next.type) || next.type === 'arrow') relabel(next, text);
    for (const b of els.get(el.id)!.boundElements ?? []) {
      const arrow = b.type === 'arrow' ? live(b.id) : null;
      if (arrow) reroute(arrow);
    }
    return true;
  }

  function remove(op: DrawOp) {
    const el = live(op.id);
    if (!el || el.locked) return false;
    const label = labelOf(el);
    if (label) touch(label, { isDeleted: true });
    if (el.type === 'arrow') { unhang(el.id, el.startBinding?.elementId); unhang(el.id, el.endBinding?.elementId); }
    for (const b of el.boundElements ?? []) {
      const arrow = b.type === 'arrow' ? live(b.id) : null;
      if (!arrow) continue;
      touch(arrow, {
        ...(arrow.startBinding?.elementId === el.id ? { startBinding: null } : {}),
        ...(arrow.endBinding?.elementId === el.id ? { endBinding: null } : {}),
      });
    }
    if (el.containerId) { const c = live(el.containerId); if (c) touch(c, { boundElements: (c.boundElements ?? []).filter((b) => b.id !== el.id) }); }
    touch(els.get(el.id)!, { isDeleted: true });
    return true;
  }

  // Not every provider holds the model to the schema: a field left out means none.
  const list = ops.slice(0, MAX_OPS).map((o) => ({ ...BLANK, ...o }));
  // Shapes first, so that arrows find the ones named in the same answer; deletions last.
  const order = (o: DrawOp) => (o.op === 'add' ? (o.type === 'arrow' ? 2 : 0) : o.op === 'update' ? 1 : 3);
  let done = 0;
  for (const op of [...list].sort((a, b) => order(a) - order(b))) {
    let ok = false;
    try { ok = op.op === 'add' ? add(op) : op.op === 'update' ? update(op) : op.op === 'delete' ? remove(op) : false; } catch (e) { console.warn(e); }
    if (ok) done++;
  }
  return { elements: [...els.values()], changed, done, failed: ops.length - done };
}
