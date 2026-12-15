// E — Bàn tự do: a dotted desk mat; focus card, task list, one sticky per note and the shortcuts card
// can be dragged anywhere (pointer or arrow keys) and resized from the bottom-right corner (drag, or arrow keys on the focused grip).
// Positions, sizes + z-order persist in settings['desk.layoutE'].
import { isPhone } from '../usePhone';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useDesk, focusOn } from '../store';
import type { Link, Note, Task } from '../types';
import { ModeSwitcher, FocusSwitch, AssistantButtons } from '../components/TopBar';
import { UserMenu } from '../components/UserMenu';
import { FocusCard } from '../components/FocusCard';
import { TaskRow, AdvancedAddButton } from '../components/Tasks';
import { LabelChips } from '../components/Labels';
import { Shortcuts } from '../components/Shortcuts';
import { openNote } from '../components/TaskDialog';
import { useDocked } from '../components/Assistant';
import { IDesk, ILink, IPin, IPlus, ISearch } from '../components/icons';
import { space } from '../shared/links.js';
import { ago, longDate } from '../shared/dates.js';
import { t } from '@ui/i18n';

// ---------------------------------------------------------------- layout model

/** Where a card sits; w/h only once the card has been resized (otherwise its default size). */
type Pos = { x: number; y: number; z: number; w?: number; h?: number };
type Layout = Record<string, Pos>;

const KEY = 'desk.layoutE';
const NOTE_W = 216;
const NOTE_H = 200;
/** Default footprint of each card (used to find free spots and to size the scrollable desk) and how far it can be
 *  resized. The focus card only gets wider — its height follows its content. */
type Spec = { w: number; h: number; minW: number; maxW: number; minH: number; maxH: number; fixedH?: boolean };
const SPEC: Record<string, Spec> = {
  focus: { w: 420, h: 270, minW: 340, maxW: 760, minH: 270, maxH: 270, fixedH: true },
  tasks: { w: 420, h: 440, minW: 300, maxW: 960, minH: 220, maxH: 1200 },
  links: { w: 340, h: 640, minW: 260, maxW: 760, minH: 220, maxH: 1200 },
  note: { w: NOTE_W, h: NOTE_H, minW: 160, maxW: 560, minH: 140, maxH: 640 },
};
const specOf = (id: string): Spec => SPEC[id] || SPEC.note;
const sizeOf = (id: string, p?: Pos): [number, number] => { const s = specOf(id); return [p?.w ?? s.w, s.fixedH ? s.h : p?.h ?? s.h]; };
const clampSize = (id: string, w: number, h: number): { w: number; h: number } => {
  const s = specOf(id);
  return { w: Math.round(Math.min(s.maxW, Math.max(s.minW, w))), h: Math.round(Math.min(s.maxH, Math.max(s.minH, h))) };
};
const noteKey = (id: string) => 'n:' + id;

/** Sticky paper colour per space (design: blue, orange, green, yellow…). */
const PAPER: Record<string, string> = { web: '#DCE8FD', mkt: '#FDE6D2', learn: '#EAE2FB', me: '#D9F2E3' };
const DRAFT_PAPER = '#FDF1B8';
const TILTS = [-2, 1.5, 1, -1, 2, -1.5];
const tilt = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return TILTS[Math.abs(h) % TILTS.length];
};

function parseLayout(v: unknown): Layout {
  let raw = v;
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { raw = null; } }
  const out: Layout = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, item] of Object.entries(raw as Record<string, unknown>)) {
    const q = item as Partial<Pos> | null;
    if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) continue;
    const p: Pos = { x: Math.max(0, Math.round(q.x!)), y: Math.max(0, Math.round(q.y!)), z: Number.isFinite(q.z) ? q.z! : 1 };
    if (Number.isFinite(q.w) && Number.isFinite(q.h)) Object.assign(p, clampSize(k, q.w!, q.h!));
    out[k] = p;
  }
  return out;
}

const linksX = () => Math.max(1000, (typeof window !== 'undefined' ? window.innerWidth : 1440) - 384);

/** The tidy arrangement ("Sắp gọn"): focus + tasks on the left, stickies in a staggered grid, shortcuts on the right. */
function tidyLayout(noteIds: string[]): Layout {
  const lx = linksX();
  const out: Layout = { focus: { x: 56, y: 92, z: 1 }, tasks: { x: 56, y: 378, z: 1 }, links: { x: lx, y: 92, z: 1 } };
  const cols = Math.max(2, Math.floor((lx - 520 - 16) / 244));
  noteIds.forEach((id, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    out[noteKey(id)] = { x: 520 + col * 244 + (row % 2 ? 16 : 0), y: 100 + row * 234 + (col % 2 ? 28 : 0), z: 1 };
  });
  return out;
}

const overlaps = (a: [number, number, number, number], b: [number, number, number, number], m = 12) =>
  a[0] < b[0] + b[2] + m && b[0] < a[0] + a[2] + m && a[1] < b[1] + b[3] + m && b[1] < a[1] + a[3] + m;

/** First spot (scanning rows from the top of the note area) where a sticky fits without covering anything. */
function freeSpot(placed: Layout): { x: number; y: number } {
  const rects = Object.entries(placed).map(([id, p]) => { const [w, h] = sizeOf(id, p); return [p.x, p.y, w, h] as [number, number, number, number]; });
  const maxX = Math.max(520, (typeof window !== 'undefined' ? window.innerWidth : 1440) - NOTE_W - 24);
  for (let y = 100; y < 3000; y += 26) {
    for (let x = 480; x <= maxX; x += 26) {
      const r: [number, number, number, number] = [x, y, NOTE_W, NOTE_H];
      if (!rects.some((q) => overlaps(r, q))) return { x, y };
    }
  }
  const n = Object.keys(placed).length;
  return { x: 520 + (n % 6) * 24, y: 100 + (n % 6) * 24 };
}

/** Where the one-row top bar ends; the default card positions start below it. */
const BAR_BOTTOM = 64;
/** Room kept between a card and the edge of a narrowed desk. */
const EDGE = 16;

/** With the assistant docked the desk is narrower: cards that would end up out of sight move left into free room
 *  (further down if there is none). For display only — the saved arrangement comes back when undocked. */
function fitDesk(layout: Layout, width: number): Layout {
  const out: Layout = {};
  const taken: [number, number, number, number][] = [];
  const over: string[] = [];
  for (const [id, p] of Object.entries(layout)) {
    const [w, h] = sizeOf(id, p);
    if (p.x + w + EDGE <= width) { out[id] = p; taken.push([p.x, p.y, w, h]); } else over.push(id);
  }
  over.sort((a, b) => layout[a].y - layout[b].y || layout[a].x - layout[b].x);
  for (const id of over) {
    let p = layout[id];
    if (p.w != null) p = { ...p, w: Math.min(p.w, width - 2 * EDGE) };
    const [w, h] = sizeOf(id, p);
    const maxX = Math.max(0, width - w - EDGE);
    let spot: { x: number; y: number } | null = null;
    for (let y = p.y; !spot; y += 13) {
      for (let x = maxX; x >= 0 && !spot; x -= 13) if (!taken.some((q) => overlaps([x, y, w, h], q))) spot = { x, y };
    }
    out[id] = { ...p, ...spot };
    taken.push([spot.x, spot.y, w, h]);
  }
  return out;
}

/** What to save for a card changed on a narrowed desk: whatever the user did not change keeps its stored value. */
function keepStored(next: Pos, shown?: Pos, stored?: Pos): Pos {
  if (!shown || !stored) return next;
  const out = { ...next };
  if (next.x === shown.x && next.y === shown.y) { out.x = stored.x; out.y = stored.y; }
  if (next.w != null && next.w === shown.w) out.w = stored.w;
  return out;
}

/** z values renumbered 1..n in the same order (keeps numbers small, under the top bar and toolbar). */
function normalize(l: Layout): Layout {
  const out: Layout = {};
  Object.entries(l).sort((a, b) => a[1].z - b[1].z).forEach(([k, p], i) => { out[k] = { ...p, z: i + 1 }; });
  return out;
}

// ---------------------------------------------------------------- styles

const SHADOW = '0 2px 8px rgba(30,26,16,0.12)';
const SHADOW_UP = '0 24px 48px rgba(30,26,16,0.28)';
const PILL_SHADOW = '0 1px 3px rgba(40,36,24,0.12)';
const MAT: CSSProperties = { backgroundColor: '#E7E3D8', backgroundImage: 'radial-gradient(#CFC9BA 1.2px, transparent 1.3px)', backgroundSize: '22px 22px' };
const INTERACTIVE = 'button, input, textarea, select, a, label, [role="menu"], [draggable="true"], [contenteditable="true"], [data-resize]';
const CSS = `
.desk-e .btn[role="switch"]{border-radius:999px;border-color:#fff;box-shadow:${PILL_SHADOW}}
.desk-e-item{touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab}
.desk-e-item:active{cursor:grabbing}
.desk-e-item input,.desk-e-item textarea{user-select:text;-webkit-user-select:text}
.desk-e-item:focus-visible{outline:3px solid var(--cobalt);outline-offset:3px}
.desk-e-resize{position:absolute;right:2px;bottom:2px;width:28px;height:28px;z-index:2;display:flex;align-items:flex-end;justify-content:flex-end;padding:6px;border:0;background:transparent;border-radius:8px;color:var(--ink-3);cursor:nwse-resize;touch-action:none;opacity:.35;transition:opacity 120ms}
.desk-e-item:hover>.desk-e-resize,.desk-e-item:focus-visible>.desk-e-resize,.desk-e-resize:focus-visible,.desk-e-resize[data-active]{opacity:1}
.desk-e-resize:hover{background:rgba(26,27,30,.06)}
.desk-e .clamp4{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.desk-e-tool{height:44px;padding:0 14px;display:flex;align-items:center;gap:8px;border:0;border-radius:12px;background:transparent;color:#fff;font-weight:500;white-space:nowrap}
.desk-e-tool:hover{background:#2E3036}
.desk-e-tool:focus-visible{outline-color:var(--amber)}
.desk-e-chip{height:30px;padding:0 8px;display:flex;align-items:center;gap:6px;border:1px solid rgba(26,27,30,0.12);border-radius:8px;background:rgba(255,255,255,0.7);color:#1F3A99;font-size:12px;font-weight:500;text-decoration:none}
.desk-e-chip:hover{border-color:#8FA6EC}
`;

function shortDate(d = new Date()) {
  return t('{weekday}, {day}/{month}', { weekday: longDate(d).split(',')[0], day: d.getDate(), month: d.getMonth() + 1 });
}

// ---------------------------------------------------------------- the mode

type Draft = { x: number; y: number; text: string; saving: boolean };

export function ModeE() {
  const { state, act, openSearch } = useDesk();
  const showFocus = focusOn(state);
  const saved = parseLayout(state?.settings[KEY]);
  const savedKey = JSON.stringify(saved);

  // Live changes not yet saved (dragging, arrow keys); merged over the saved layout.
  const [override, setOverride] = useState<Layout>({});
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const overrideRef = useRef(override);
  overrideRef.current = override;
  const posRef = useRef<Layout>({});
  const shownRef = useRef<Layout>({});
  // The width of the desk while the assistant is docked beside it (null = not docked).
  const docked = useDocked();
  const [deskEl, setDeskEl] = useState<HTMLElement | null>(null);
  const [deskW, setDeskW] = useState(0);
  // How far the top bar reaches: on a narrow desk it wraps onto more rows.
  const [barBottom, setBarBottom] = useState(0);
  useEffect(() => {
    if (!deskEl) return;
    const bar = deskEl.parentElement!.querySelector<HTMLElement>('.desk-e-top')!;
    const seen = new ResizeObserver(() => { setDeskW(deskEl.clientWidth); setBarBottom(bar.offsetTop + bar.offsetHeight); });
    seen.observe(deskEl);
    seen.observe(bar);
    return () => seen.disconnect();
  }, [deskEl]);
  const fitW = docked && deskW && !isPhone() ? deskW : null;
  const dragRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean; raised: boolean } | null>(null);
  const resizeRef = useRef<{ id: string; sx: number; sy: number; w: number; h: number } | null>(null);
  const kbdTimer = useRef<number | undefined>(undefined);
  const knownNotes = useRef<Set<string> | null>(null);
  const pendingSpot = useRef<{ x: number; y: number } | null>(null);
  const taskInput = useRef<HTMLInputElement>(null);
  const tasksEl = useRef<HTMLElement>(null);

  // ----- positions for everything on the desk (saved → default → automatic free spot)
  const notes = state?.notes ?? [];
  const pos: Layout = {};
  const defaults = tidyLayout([]);
  for (const id of ['focus', 'tasks', 'links']) pos[id] = saved[id] || defaults[id];
  for (const n of notes) if (saved[noteKey(n.id)]) pos[noteKey(n.id)] = saved[noteKey(n.id)];
  if (draft) pos.draft = { x: draft.x, y: draft.y, z: 0 };
  const unplaced = notes.filter((n) => !saved[noteKey(n.id)]).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let topZ = Math.max(0, ...Object.values(pos).map((p) => p.z));
  for (const n of unplaced) { pos[noteKey(n.id)] = { ...freeSpot(pos), z: ++topZ }; }
  delete pos.draft;
  posRef.current = pos;
  const onDesk = { ...pos };
  if (!showFocus) delete onDesk.focus;
  const shown = fitW ? fitDesk(onDesk, fitW) : pos;
  shownRef.current = shown;
  const at = (id: string): Pos => override[id] || shown[id] || pos[id] || { x: 0, y: 0, z: 1 };
  /** Keeps a dragged card on the visible desk while the assistant is docked. */
  const maxLeft = (id: string) => (fitW ? Math.max(0, fitW - sizeOf(id, at(id))[0] - EDGE) : Infinity);
  const maxZ = Math.max(1, ...Object.keys(pos).map((k) => at(k).z));

  /** Persist the whole desk (current positions + any extra placements). Called on drag end, not on every move. */
  const merge = useCallback((extra: Layout = {}) => {
    const next = { ...posRef.current };
    for (const [id, p] of Object.entries({ ...overrideRef.current, ...extra })) next[id] = keepStored(p, shownRef.current[id], posRef.current[id]);
    return normalize(next);
  }, []);
  const commit = useCallback((extra: Layout = {}) => {
    window.clearTimeout(kbdTimer.current);
    const merged = merge(extra);
    setOverride({});
    act.setSetting(KEY, merged);
  }, [act, merge]);

  // Flush pending keyboard moves when leaving the mode.
  useEffect(() => () => {
    if (Object.keys(overrideRef.current).length) {
      window.clearTimeout(kbdTimer.current);
      act.setSetting(KEY, merge());
    }
  }, [act, merge]);

  // New notes: the one created from "+ Giấy ghi chú" lands where its draft was; others get a free spot. Save either way.
  const noteIdsKey = notes.map((n) => n.id).join(',');
  useEffect(() => {
    if (!state) return;
    const known = knownNotes.current;
    const fresh = known ? state.notes.filter((n) => !known.has(n.id)) : [];
    knownNotes.current = new Set(state.notes.map((n) => n.id));
    const extra: Layout = {};
    if (pendingSpot.current && fresh.length) {
      const newest = fresh.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      extra[noteKey(newest.id)] = { ...pendingSpot.current, z: 1e6 };
      pendingSpot.current = null;
      setDraft(null);
    }
    const missing = ['focus', 'tasks', 'links'].some((id) => !saved[id]) || state.notes.some((n) => !saved[noteKey(n.id)]);
    if (missing || Object.keys(extra).length) commit(extra);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteIdsKey, savedKey, !!state]);

  // ----- drag + keyboard handlers for one desk item
  const itemProps = (id: string, onKey?: (e: KeyboardEvent<HTMLElement>) => void) => ({
    tabIndex: 0,
    className: 'desk-e-item',
    'aria-describedby': 'desk-e-help',
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || dragRef.current || isPhone()) return; // phones: cards are stacked, the page scrolls
      const el = e.target as HTMLElement;
      if (el.closest && el.closest(INTERACTIVE)) return;
      const p = at(id);
      const raised = p.z < maxZ || Object.values(pos).filter((q) => q.z === p.z).length > 1;
      dragRef.current = { id, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y, moved: false, raised };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (raised) setOverride((o) => ({ ...o, [id]: { ...p, z: maxZ + 1 } }));
      setActive(id);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      if (!d || d.id !== id) return;
      const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      d.moved = true;
      const p0 = at(id);
      const x = Math.min(maxLeft(id), Math.max(0, Math.round(d.ox + dx))), y = Math.max(0, Math.round(d.oy + dy));
      setOverride((o) => ({ ...o, [id]: { ...p0, x, y, z: o[id]?.z ?? p0.z } }));
    },
    onPointerUp: () => {
      const d = dragRef.current;
      if (!d || d.id !== id) return;
      dragRef.current = null;
      setActive(null);
      if (d.moved || d.raised) commit();
    },
    onPointerCancel: () => {
      if (!dragRef.current || dragRef.current.id !== id) return;
      dragRef.current = null;
      setActive(null);
      commit();
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      const step = e.shiftKey ? 66 : 11;
      const dir: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const d = dir[e.key];
      if (d) {
        e.preventDefault();
        const p = at(id);
        const z = p.z >= maxZ ? p.z : maxZ + 1;
        setOverride((o) => ({ ...o, [id]: { ...p, x: Math.min(maxLeft(id), Math.max(0, p.x + d[0])), y: Math.max(0, p.y + d[1]), z } }));
        window.clearTimeout(kbdTimer.current);
        kbdTimer.current = window.setTimeout(() => commit(), 500);
        return;
      }
      onKey?.(e);
    },
  });

  const place = (id: string, extra: CSSProperties = {}): CSSProperties => {
    const p = at(id);
    return { position: 'absolute', left: p.x, top: p.y, zIndex: p.z, boxShadow: active === id ? SHADOW_UP : SHADOW, ...extra };
  };
  /** Size of a card: the saved one, or its default (has = whether it was resized). */
  const dims = (id: string) => { const p = at(id); const [w, h] = sizeOf(id, p); return { w, h, has: p.w != null }; };

  /** The corner grip: drag to resize, arrow keys when focused (Shift = bigger steps), double-click = default size. */
  const grip = (id: string, label: string) => (
    <button type="button" data-resize="" className="desk-e-resize" title={t('Kéo để đổi kích thước · nhấp đúp để về cỡ mặc định')}
      aria-label={t('Đổi kích thước {card}, đang {width}×{height}. Phím mũi tên để đổi, nhấp đúp để về cỡ mặc định', { card: label, width: dims(id).w, height: dims(id).h })}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 60 : 12;
        const dir: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        const d = dir[e.key];
        if (!d) return;
        e.preventDefault(); e.stopPropagation();
        const p = at(id), [w, h] = sizeOf(id, p);
        setOverride((o) => ({ ...o, [id]: { ...p, z: p.z >= maxZ ? p.z : maxZ + 1, ...clampSize(id, Math.min(w + d[0], fitW ? fitW - p.x - EDGE : Infinity), h + d[1]) } }));
        window.clearTimeout(kbdTimer.current);
        kbdTimer.current = window.setTimeout(() => commit(), 500);
      }}
      data-active={resizeRef.current?.id === id ? '' : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0 || dragRef.current) return;
        e.preventDefault(); e.stopPropagation();
        const card = e.currentTarget.parentElement as HTMLElement;
        const p = at(id);
        resizeRef.current = { id, sx: e.clientX, sy: e.clientY, w: card.offsetWidth, h: card.offsetHeight };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        setOverride((o) => ({ ...o, [id]: { ...p, z: p.z >= maxZ ? p.z : maxZ + 1 } }));
        setActive(id);
      }}
      onPointerMove={(e) => {
        const r = resizeRef.current;
        if (!r || r.id !== id) return;
        const size = clampSize(id, Math.min(r.w + e.clientX - r.sx, fitW ? fitW - at(id).x - EDGE : Infinity), r.h + e.clientY - r.sy);
        setOverride((o) => ({ ...o, [id]: { ...(o[id] || at(id)), ...size } }));
      }}
      onPointerUp={() => { if (resizeRef.current?.id === id) { resizeRef.current = null; setActive(null); commit(); } }}
      onPointerCancel={() => { if (resizeRef.current?.id === id) { resizeRef.current = null; setActive(null); commit(); } }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        const { w: _w, h: _h, ...rest } = at(id);
        void _w; void _h;
        commit({ [id]: rest });
      }}>
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M11 4L4 11M11 8l-3 3" /></svg>
    </button>
  );

  // ----- toolbar actions
  const addSticky = () => {
    if (draft) { document.getElementById('desk-e-draft')?.focus(); return; }
    const spot = fitW ? fitDesk({ ...shownRef.current, draft: { x: fitW, y: 100, z: 0 } }, fitW).draft : freeSpot(posRef.current);
    setDraft({ x: spot.x, y: spot.y, text: '', saving: false });
    window.setTimeout(() => document.getElementById('desk-e-draft')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), 0);
  };
  const saveDraft = () => {
    if (!draft || draft.saving) return;
    const text = draft.text.trim();
    if (!text) { setDraft(null); return; }
    const [first, ...rest] = text.split('\n');
    const body = rest.join('\n').trim();
    pendingSpot.current = { x: draft.x, y: draft.y };
    setDraft({ ...draft, saving: true });
    act.addNote(first.trim(), body ? { body } : {});
    // If the new note never shows up (error), drop the draft after a while.
    window.setTimeout(() => { if (pendingSpot.current) { pendingSpot.current = null; setDraft(null); } }, 6000);
  };
  const focusTaskInput = () => {
    setOverride((o) => ({ ...o, tasks: { ...at('tasks'), z: maxZ + 1 } }));
    window.setTimeout(() => commit(), 0);
    tasksEl.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    taskInput.current?.focus();
  };
  const tidy = () => {
    window.clearTimeout(kbdTimer.current);
    setOverride({});
    act.setSetting(KEY, tidyLayout(notes.map((n) => n.id)));
  };

  if (!state) return <div className="desk-e" style={{ ...MAT, height: '100vh' }} />;

  // Desk extent (scrolls on small screens — the free desk keeps fixed coordinates).
  let extentX = 0, extentY = 0;
  for (const id of Object.keys(pos)) {
    if (id === 'focus' && !showFocus) continue;
    const p = at(id), [w, h] = sizeOf(id, p);
    extentX = Math.max(extentX, p.x + w + 40);
    extentY = Math.max(extentY, p.y + h + 110);
  }
  if (draft) { extentX = Math.max(extentX, draft.x + NOTE_W + 40); extentY = Math.max(extentY, draft.y + NOTE_H + 110); }

  return (
    <div className="desk-e" style={{ ...MAT, position: 'relative', isolation: 'isolate', height: '100vh', minHeight: 640, overflow: 'hidden', color: 'var(--ink)' }}>
      <style>{CSS}</style>
      <p id="desk-e-help" className="sr">{t('Kéo để di chuyển, hoặc dùng phím mũi tên (giữ Shift để đi xa hơn). Kéo góc dưới phải để đổi kích thước (nút ở góc cũng nhận phím mũi tên).')}</p>

      <DeskTopBar onSearch={() => openSearch()} />

      <main ref={setDeskEl} aria-label={t('Mặt bàn')} style={{ position: 'absolute', inset: 0, top: Math.max(0, barBottom - BAR_BOTTOM), overflow: 'auto' }}>
        <div style={{ ...MAT, position: 'relative', width: `max(100%, ${extentX}px)`, height: `max(100%, ${extentY}px)` }}>
          {showFocus && (
            <div {...itemProps('focus')} role="group" aria-label={t('Thẻ Đang tập trung')} style={place('focus', { width: dims('focus').w, borderRadius: 20 })}>
              <FocusCard compact />
              {grip('focus', t('thẻ Đang tập trung'))}
            </div>
          )}

          <section {...itemProps('tasks')} ref={tasksEl} aria-labelledby="e-tasks"
            style={place('tasks', { width: dims('tasks').w, ...(dims('tasks').has ? { height: dims('tasks').h } : { maxHeight: 440 }), padding: '18px 20px', borderRadius: 20, background: '#fff', display: 'flex', flexDirection: 'column', gap: 8 })}>
            <TasksCardBody tasks={state.tasks} inputRef={taskInput} />
            {grip('tasks', t('Việc cần làm'))}
          </section>

          {notes.map((n) => {
            const id = noteKey(n.id);
            return (
              <article key={n.id} {...itemProps(id, (e) => { if (e.key === 'Enter') { e.preventDefault(); openNote(n.id); } })}
                aria-label={t('Giấy ghi chú: {title}. Enter hoặc nhấp đúp để mở', { title: n.title })} aria-keyshortcuts="Enter"
                onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest(INTERACTIVE)) openNote(n.id); }}
                style={place(id, stickyStyle(PAPER[n.space] || PAPER.me, tilt(n.id), dims(id)))}>
                <StickyBody note={n} fill={dims(id).has} />
                {grip(id, t('giấy ghi chú {title}', { title: n.title }))}
              </article>
            );
          })}

          {draft && (
            <article style={{ position: 'absolute', left: draft.x, top: draft.y, zIndex: maxZ + 2, boxShadow: SHADOW_UP, ...stickyStyle(DRAFT_PAPER, 2) }}>
              <label style={{ flex: 1, display: 'flex' }}>
                <span className="sr">{t('Ghi chú mới — dòng đầu là tiêu đề')}</span>
                <textarea id="desk-e-draft" autoFocus value={draft.text} readOnly={draft.saving} placeholder={t('Viết gì đó…')}
                  onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                  onBlur={saveDraft}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') { e.preventDefault(); if (!draft.text.trim()) setDraft(null); else (e.target as HTMLTextAreaElement).blur(); }
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); }
                  }}
                  style={{ flex: 1, minHeight: 150, border: 0, outline: 'none', resize: 'none', background: 'transparent', fontSize: 14, lineHeight: 1.5 }} />
              </label>
              <span style={{ fontSize: 12, color: '#45474E' }}>{draft.saving ? t('Đang lưu…') : t('Bấm ra ngoài để dán lên bàn')}</span>
            </article>
          )}

          <section {...itemProps('links')} aria-label={t('Lối tắt')}
            style={place('links', { width: dims('links').w, ...(dims('links').has ? { height: dims('links').h } : { maxHeight: 'max(320px, min(700px, calc(100vh - 180px)))' }), display: 'flex', flexDirection: 'column', padding: '18px 18px 16px', borderRadius: 20, background: '#fff' })}>
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}><Shortcuts variant="list" /></div>
            {grip('links', t('Lối tắt'))}
          </section>
        </div>
      </main>

      <div role="toolbar" aria-label={t('Công cụ bàn')} className="desk-e-toolbar" style={{ position: 'absolute', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 9000, display: 'flex', alignItems: 'center', gap: 4, padding: 6, borderRadius: 18, background: '#1A1B1E', color: '#fff', boxShadow: '0 12px 32px rgba(20,18,12,0.3)' }}>
        <button type="button" className="desk-e-tool" onClick={addSticky}>
          <span aria-hidden style={{ width: 14, height: 14, borderRadius: 3, background: DRAFT_PAPER }} />{t('+ Giấy ghi chú')}
        </button>
        <button type="button" className="desk-e-tool" onClick={focusTaskInput}>{t('+ Việc')}</button>
        <span aria-hidden style={{ width: 1, height: 24, background: '#3A3C44', margin: '0 4px' }} />
        <button type="button" className="desk-e-tool" onClick={tidy}>{t('Sắp gọn')}</button>
      </div>
    </div>
  );
}

const stickyStyle = (paper: string, deg: number, size?: { w: number; h: number; has: boolean }): CSSProperties => ({
  width: size?.w ?? NOTE_W, ...(size?.has ? { height: size.h, overflow: 'hidden' } : { minHeight: 196 }), padding: 16, borderRadius: '4px 4px 18px 4px', background: paper,
  transform: `rotate(${deg}deg)`, display: 'flex', flexDirection: 'column', gap: 6,
});

// ---------------------------------------------------------------- pieces

function DeskTopBar({ onSearch }: { onSearch: () => void }) {
  const pill: CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, height: 44, borderRadius: 999, background: '#fff', boxShadow: PILL_SHADOW, pointerEvents: 'auto' };
  return (
    <header className="desk-e-top" style={{ position: 'absolute', top: 20, left: 24, right: 24, zIndex: 8000, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, pointerEvents: 'none' }}>
      <div style={{ ...pill, padding: '0 16px 0 8px' }}>
        <span style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IDesk size={15} /></span>
        <h1 style={{ margin: 0, fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{t('Bàn làm việc')}</h1>
        <span className="desk-e-date" style={{ fontSize: 13, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{shortDate()}</span>
      </div>
      <button type="button" onClick={onSearch} aria-keyshortcuts="Control+K Meta+K" title={t('Tìm mọi thứ (⌘K)')} style={{ ...pill, padding: '0 14px', border: 0, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
        <ISearch size={17} />
        <span className="desk-e-search-text">{t('Tìm mọi thứ')}</span>
        <span aria-hidden className="desk-e-search-text" style={{ fontSize: 12, padding: '0 6px', border: '1px solid var(--line)', borderRadius: 6 }}>⌘K</span>
      </button>
      <span className="desk-e-hint" style={{ flex: '1 1 0', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
        <span className="clamp1" style={{ fontSize: 13, color: 'var(--ink-3)', padding: '6px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.6)' }}>{t('Kéo mọi thứ để sắp xếp bàn')}</span>
      </span>
      <div style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
        <div style={{ pointerEvents: 'auto' }}><ModeSwitcher current="E" /></div>
        <div style={{ pointerEvents: 'auto' }}><FocusSwitch /></div>
        <div className="topbar-end" style={{ pointerEvents: 'auto', gap: 12 }}>
          <AssistantButtons floating />
          <UserMenu floating />
        </div>
      </div>
    </header>
  );
}

function TasksCardBody({ tasks, inputRef }: { tasks: Task[]; inputRef: React.RefObject<HTMLInputElement | null> }) {
  const { act } = useDesk();
  const [text, setText] = useState('');
  const rank = { doing: 0, todo: 1, done: 2 } as const;
  const today = new Date().toDateString();
  const open = tasks.filter((tk) => tk.status !== 'done');
  const doneToday = tasks.filter((tk) => tk.status === 'done' && !!tk.doneAt && new Date(tk.doneAt).toDateString() === today);
  const list = [...open, ...doneToday].sort((a, b) => rank[a.status] - rank[b.status] || a.pos - b.pos);
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h2 id="e-tasks" className="h2" style={{ fontSize: 16 }}>{t('Việc cần làm')}</h2>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>{t('{n} còn lại', { n: open.length })}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '0 0 40px' }}>
        <label className="addrow" style={{ height: 40, flex: 1, minWidth: 0, cursor: 'text' }}>
          <IPlus size={16} />
          <span className="sr">{t('Thêm việc')}</span>
          <input ref={inputRef} type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Thêm việc… dán link để đính kèm')}
            onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { act.addTask(text.trim(), { top: true }); setText(''); } }} />
        </label>
        <AdvancedAddButton title={text} onOpen={() => setText('')} />
      </div>
      <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {list.map((tk) => <TaskRow key={tk.id} task={tk} compact />)}
        {!list.length && <p style={{ margin: '4px 0', fontSize: 13, color: 'var(--muted)' }}>{t('Trống — thêm việc ở ô bên trên.')}</p>}
      </div>
    </>
  );
}

/** fill: the sticky was resized — the body uses the space it has instead of a fixed 4 lines. */
function StickyBody({ note, fill }: { note: Note; fill?: boolean }) {
  const s = space(note.space);
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
        <h3 className="clamp2" style={{ flex: 1, margin: 0, fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{note.title}</h3>
        {note.pinned && <IPin role="img" aria-label={t('Đã ghim')} aria-hidden={false} style={{ flex: '0 0 14px', marginTop: 3, color: 'var(--ink-3)' }} />}
      </div>
      {note.body && <p className={fill ? undefined : 'clamp4'} style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--ink-2)', whiteSpace: 'pre-line', ...(fill ? { flex: '0 1 auto', minHeight: 0, overflow: 'hidden' } : {}) }}>{note.body}</p>}
      {note.links.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 2 }}>
          {note.links.map((l) => <StickyLink key={l.id || l.url} link={l} />)}
        </div>
      )}
      <LabelChips ids={note.labels} max={3} />
      <span style={{ marginTop: 'auto', fontSize: 12, color: 'var(--ink-3)' }}>{s.label} · {ago(note.updatedAt)}</span>
    </>
  );
}

function StickyLink({ link }: { link: Link }): ReactNode {
  const { act } = useDesk();
  const type = link.type || 'web';
  return (
    <a href={link.url} target="_blank" rel="noopener noreferrer" className="desk-e-chip" title={link.url}
      onClick={(e) => { if (type !== 'web') { e.preventDefault(); act.openShortcut({ id: '', type, uri: link.url }); } }}>
      <ILink style={{ flex: '0 0 12px' }} />
      <span className="clamp1" style={{ flex: 1, minWidth: 0 }}>{link.title}</span>
    </a>
  );
}
