// The assistant's changes turned into Excalidraw elements: labels sit inside their shapes, arrows run from
// edge to edge and follow the shapes they connect. Changed elements get a new version, deleted ones stay as
// tombstones — the same as when a person edits, so saving, merging between tabs and undo work unchanged.
import { convertToExcalidrawElements } from '@excalidraw/excalidraw';
import { BLANK_OP, COLORS, SHAPE_TYPES, type CanvasItem, type CanvasView, type DrawOp } from './ops';
import { expandTemplate } from './templates';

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
    const text = e.type === 'text' ? e.originalText ?? e.text : e.type === 'frame' ? (e.name as string | null) ?? undefined : labels.get(e.id);
    const stroke = colorName(e.strokeColor, 0);
    const fill = colorName(e.backgroundColor, 1);
    return {
      id: e.id, type: e.type, x: round(e.x), y: round(e.y), width: round(e.width), height: round(e.height),
      ...(text ? { text: text.slice(0, 500) } : {}),
      ...(e.startBinding ? { from: e.startBinding.elementId } : {}),
      ...(e.endBinding ? { to: e.endBinding.elementId } : {}),
      ...(stroke && stroke !== 'black' ? { stroke } : {}),
      ...(fill ? { fill } : {}),
      ...(e.frameId ? { frame: e.frameId as string } : {}),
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

/** The hand-drawn wobble follows from the id: the same answer draws the same picture. */
const seedOf = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7);
const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-20000, Math.min(20000, v)) : def);
const size = (v: unknown, def: number) => Math.max(10, Math.abs(num(v, def)));

const MAX_POINTS = 600;
/** A usable path from what the assistant sent, or null. */
function cleanPoints(v: unknown) {
  if (!Array.isArray(v)) return null;
  const pts = v.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)).slice(0, MAX_POINTS).map((p) => ({ x: num(p.x, 0), y: num(p.y, 0) }));
  return pts.length >= 2 ? pts : null;
}
/** Excalidraw's way of holding a path: the first point is the origin, the others are relative to it. */
function pathGeo(pts: { x: number; y: number }[]) {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return {
    x: pts[0]!.x, y: pts[0]!.y, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys),
    points: pts.map((p) => [p.x - pts[0]!.x, p.y - pts[0]!.y] as [number, number]),
  };
}
const MAX_IMAGE = 400_000;
/** An image the canvas can hold: SVG markup or a data URL, with its shape if known. */
function toImage(src: string | null) {
  let s = (src ?? '').trim();
  if (!s || s.length > MAX_IMAGE) return null;
  if (/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(s)) return { mimeType: s.slice(5, s.indexOf(';')), dataURL: s, ratio: 0 };
  if (!/^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(s)) return null;
  if (!/<svg[^>]*\sxmlns=/i.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
  const ratio = vb && +vb[1]! > 0 && +vb[2]! > 0 ? +vb[2]! / +vb[1]! : 0;
  return { mimeType: 'image/svg+xml', dataURL: 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(s))), ratio };
}
const style = (op: DrawOp) => ({
  ...(COLORS[op.stroke] ? { strokeColor: COLORS[op.stroke]![0] } : {}),
  ...(COLORS[op.fill] ? { backgroundColor: COLORS[op.fill]![1], fillStyle: 'solid' } : op.fill === 'none' ? { backgroundColor: 'transparent' } : {}),
});

/** All elements after `ops` (new ones without an order index yet), the ids that changed, and the count of each result. */
export function applyOps(before: readonly unknown[], ops: DrawOp[]) {
  const els = new Map((before as El[]).map((e) => [e.id, e]));
  const changed = new Set<string>();
  const renamed = new Map<string, string>();
  const files: { id: string; mimeType: string; dataURL: string; created: number }[] = [];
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

  /** An element built by hand, for the kinds convertToExcalidrawElements does not make; restoreElements fills in the rest. */
  const raw = (type: string, id: string, x: number, y: number, width: number, height: number, extra: Partial<El> = {}): El => ({
    id, type, x, y, width, height, version: 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now(), index: null, isDeleted: false,
    strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100,
    angle: 0, groupIds: [], frameId: null, boundElements: null, roundness: null, link: null, locked: false, ...extra,
  });
  const frameOf = (id: string | undefined | null) => { const f = live(id); return f?.type === 'frame' ? f : null; };
  /** Put elements into a frame, and the frame around them when it has no size of its own. */
  function adopt(frame: El, ids: string[]) {
    for (const id of ids) {
      const k = live(id);
      if (k && k.id !== frame.id && k.type !== 'frame' && !(k.type === 'text' && k.containerId)) touch(k, { frameId: frame.id });
    }
  }
  const framed = (frame: El) => [...els.values()].filter((e) => !e.isDeleted && e.frameId === frame.id);

  function add(op: DrawOp) {
    if (!(SHAPE_TYPES as readonly string[]).includes(op.type)) return false;
    const x = num(op.x, 0), y = num(op.y, 0);
    const text = (op.text ?? '').slice(0, 2000);
    const pts = cleanPoints(op.points);
    if (op.type === 'freedraw' || op.type === 'curve' || (op.type === 'line' && pts)) {
      if (!pts) return false;
      const { points, ...g } = pathGeo(pts);
      const id = unused(op.id);
      insert(raw(op.type === 'freedraw' ? 'freedraw' : 'line', id, g.x, g.y, g.width, g.height, {
        points,
        ...(op.type === 'freedraw' ? { pressures: [], simulatePressure: true, lastCommittedPoint: null }
          : { lastCommittedPoint: null, startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: null, polygon: false, ...(op.type === 'curve' ? { roundness: { type: 2 } } : {}) }),
        ...style(op),
      }));
      const f = frameOf(op.frame);
      if (f) adopt(f, [id]);
      return true;
    }
    if (op.type === 'image') {
      const img = toImage(op.src);
      if (!img) return false;
      const w = size(op.width, 200);
      const h = op.height !== null ? size(op.height, 200) : img.ratio ? Math.max(10, Math.round(w * img.ratio)) : w;
      const fileId = 'img-' + Math.random().toString(36).slice(2, 12);
      files.push({ id: fileId, mimeType: img.mimeType, dataURL: img.dataURL, created: Date.now() });
      const id = unused(op.id);
      insert(raw('image', id, x, y, w, h, { fileId, status: 'saved', scale: [1, 1], crop: null }));
      const f = frameOf(op.frame);
      if (f) adopt(f, [id]);
      return true;
    }
    if (op.type === 'frame') {
      const kids = op.children.map((c) => live(c)).filter((e): e is El => !!e && e.type !== 'frame');
      const pad = 24;
      const fit = kids.length && (op.width === null || op.height === null);
      const x0 = fit ? Math.min(...kids.map((k) => k.x)) - pad : x, y0 = fit ? Math.min(...kids.map((k) => k.y)) - pad : y;
      const w = fit ? Math.max(...kids.map((k) => k.x + k.width)) + pad - x0 : size(op.width, 400);
      const h = fit ? Math.max(...kids.map((k) => k.y + k.height)) + pad - y0 : size(op.height, 300);
      const id = unused(op.id);
      insert(raw('frame', id, op.x !== null && fit ? x : x0, op.y !== null && fit ? y : y0, w, h, { name: text || null }));
      adopt(els.get(id)!, op.children);
      return true;
    }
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
    const f = frameOf(op.frame);
    if (f) adopt(f, [id]);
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
      const pts = cleanPoints(op.points);
      touch(el, { ...(pts ? pathGeo(pts) : { x, y }), ...style(op) });
    } else if (el.type === 'frame') {
      const width = op.width === null ? el.width : size(op.width, el.width);
      const height = op.height === null ? el.height : size(op.height, el.height);
      const dx = x - el.x, dy = y - el.y;
      if (dx || dy) for (const k of framed(el)) touch(k, { x: k.x + dx, y: k.y + dy });
      touch(el, { x, y, width, height, ...(op.text !== null ? { name: op.text || null } : {}), ...style(op) });
      adopt(el, op.children);
    } else {
      const width = op.width === null ? el.width : size(op.width, el.width);
      const height = op.height === null ? el.height : size(op.height, el.height);
      touch(el, { x, y, width, height, ...style(op) });
    }
    const f = frameOf(op.frame);
    if (f && el.type !== 'frame') adopt(f, [el.id]);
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
    if (el.type === 'frame') for (const k of framed(el)) touch(k, { frameId: null });
    if (el.containerId) { const c = live(el.containerId); if (c) touch(c, { boundElements: (c.boundElements ?? []).filter((b) => b.id !== el.id) }); }
    touch(els.get(el.id)!, { isDeleted: true });
    return true;
  }

  // Not every provider holds the model to the schema: a field left out means none.
  // A template is a set of ordinary ops.
  let unknown = Math.max(0, ops.length - MAX_OPS);
  const list = ops.slice(0, MAX_OPS).flatMap((o): DrawOp[] => {
    if (o.op !== 'template') return [{ ...BLANK_OP, ...o }];
    const made = expandTemplate(o.text, /^[\w-]{1,40}$/.test(o.id) ? o.id : 'tpl', num(o.x, 0), num(o.y, 0));
    if (!made) unknown++;
    return made ?? [];
  });
  // Shapes first, so that arrows find the ones named in the same answer; deletions last.
  const order = (o: DrawOp) => (o.op === 'add' ? (o.type === 'arrow' ? 2 : o.type === 'frame' ? 3 : 0) : o.op === 'update' ? (els.get(o.id)?.type === 'frame' ? 3 : 1) : 4);
  let done = 0;
  for (const op of [...list].sort((a, b) => order(a) - order(b))) {
    let ok = false;
    try { ok = op.op === 'add' ? add(op) : op.op === 'update' ? update(op) : op.op === 'delete' ? remove(op) : false; } catch (e) { console.warn(e); }
    if (ok) done++;
  }
  // A label goes wherever its shape goes.
  for (const e of [...els.values()]) {
    if (e.isDeleted || e.type !== 'text' || !e.containerId) continue;
    const c = els.get(e.containerId);
    if (c && (c.frameId ?? null) !== (e.frameId ?? null)) touch(e, { frameId: c.frameId ?? null });
  }
  return { elements: [...els.values()], changed, files, done, failed: list.length + unknown - done };
}
