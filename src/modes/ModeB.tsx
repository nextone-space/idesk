// B — Bảng widget: a 4×2 grid of widgets. "Sắp xếp bàn" turns on edit mode: drag a title bar to swap
// places (or use the ←/→ buttons), drag the bottom-right corner to resize (snaps to 1–4 columns × 1–2 rows;
// the corner also takes arrow keys) or cycle the size 1×1 → 2×1 → 1×2 → 2×2, hide a widget; hidden ones wait
// in a tray at the top. The layout is saved in settings 'desk.layoutB'. The focus widget follows the
// shared "Tập trung" switch; when it is off, Ghi chú grows to 2×2.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useDesk, focusOn } from '../store';
import { Brand, SearchButton, ModeSwitcher, FocusSwitch, AssistantButtons } from '../components/TopBar';
import { UserMenu } from '../components/UserMenu';
import { IGrip, IResize, IEyeOff, IArrowL, IArrowR } from '../components/icons';
import { FocusBody, TasksBody, NotesBody, LinksBody } from './ModeBWidgets';
import { t, tx } from '@ui/i18n';

type WId = 'focus' | 'tasks' | 'links' | 'notes';
/** Columns × rows a widget spans. */
type Span = [number, number];
interface LayoutB { order: WId[]; size: Record<WId, Span>; hidden: Partial<Record<WId, boolean>> }

const IDS: WId[] = ['focus', 'tasks', 'links', 'notes'];
const COLS = 4;
const ROWS = 2;
/** Sizes the "Đổi kích thước" button cycles through (dragging the corner allows any span up to 4×2). */
const SIZES: Span[] = [[1, 1], [2, 1], [1, 2], [2, 2]];
const DEFAULT: LayoutB = { order: ['focus', 'tasks', 'links', 'notes'], size: { focus: [2, 1], tasks: [1, 2], links: [1, 2], notes: [2, 1] }, hidden: {} };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** A saved size: [cols, rows] (or the old format, an index into SIZES). */
function readSpan(v: unknown): Span | null {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < SIZES.length) return SIZES[v];
  if (Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n))) return [clamp(v[0], 1, COLS), clamp(v[1], 1, ROWS)];
  return null;
}
const LABELS: Record<WId, string> = { focus: tx('Đang tập trung'), tasks: tx('Việc cần làm'), links: tx('Lối tắt'), notes: tx('Ghi chú') };
const label = (id: WId) => t(LABELS[id]);

/** Read the saved layout, keeping only what makes sense; anything missing comes from the default. */
function readLayout(raw: unknown): LayoutB {
  let v: unknown = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  if (!v || typeof v !== 'object') return DEFAULT;
  const o = v as Record<string, unknown>;
  const order: WId[] = [];
  if (Array.isArray(o.order)) o.order.forEach((x) => { if (IDS.includes(x as WId) && !order.includes(x as WId)) order.push(x as WId); });
  IDS.forEach((id) => { if (!order.includes(id)) order.push(id); });
  const size = { ...DEFAULT.size };
  const hidden: LayoutB['hidden'] = {};
  const rs = (o.size && typeof o.size === 'object' ? o.size : {}) as Record<string, unknown>;
  const rh = (o.hidden && typeof o.hidden === 'object' ? o.hidden : {}) as Record<string, unknown>;
  IDS.forEach((id) => {
    const n = readSpan(rs[id]);
    if (n) size[id] = n;
    if (rh[id] === true && id !== 'focus') hidden[id] = true;
  });
  return { order, size, hidden };
}

const GRID_CSS = `
.wgrid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: minmax(0, 1fr); grid-auto-flow: dense; gap: 16px; padding: 0 24px 24px; }
@media (max-width: 900px) {
  .wgrid { grid-template-columns: 1fr !important; grid-auto-rows: minmax(320px, auto) !important; }
  .wgrid > .w { grid-column: auto !important; grid-row: auto !important; }
}
.wtray-btn:hover { background: #F5F7FE !important; }
.wresize { position: absolute; right: 4px; bottom: 4px; width: 28px; height: 28px; border: 0; border-radius: 8px; padding: 0; background: transparent; color: inherit; cursor: nwse-resize; touch-action: none; display: flex; align-items: flex-end; justify-content: flex-end; opacity: .7 }
.wresize:hover, .wresize:focus-visible, .wresize[data-active] { opacity: 1; background: rgba(47,85,212,.12) }
@media (max-width: 900px) { .wresize { display: none } }
`;

export function ModeB() {
  const { state, act } = useDesk();
  const [editing, setEditing] = useState(false);
  const [drag, setDrag] = useState<WId | null>(null);
  const [over, setOver] = useState<WId | null>(null);
  const [say, setSay] = useState('');
  /** Size shown while the corner is being dragged (saved on release). */
  const [live, setLive] = useState<{ id: WId; span: Span } | null>(null);
  const gridRef = useRef<HTMLElement>(null);
  const resizeRef = useRef<{ id: WId; sx: number; sy: number; c: number; r: number; cell: [number, number]; gap: number } | null>(null);
  if (!state) return null;

  const layout = readLayout(state.settings['desk.layoutB']);
  const showFocus = focusOn(state);
  const isHidden = (id: WId) => (id === 'focus' ? !showFocus : !!layout.hidden[id]);
  const save = (next: LayoutB) => act.setSetting('desk.layoutB', next);

  const visible = layout.order.filter((id) => !isHidden(id));
  const hiddenList = layout.order.filter(isHidden);

  const swap = (a: WId, b: WId) => {
    if (a === b) return;
    const order = layout.order.slice();
    const i = order.indexOf(a), j = order.indexOf(b);
    order[i] = b; order[j] = a;
    save({ ...layout, order });
  };
  const step = (id: WId, dir: -1 | 1) => {
    const i = visible.indexOf(id);
    const other = visible[i + dir];
    if (!other) return;
    swap(id, other);
    setSay(t('Đã chuyển {widget} sang vị trí {pos} / {total}.', { widget: label(id), pos: i + dir + 1, total: visible.length }));
  };
  const setSpan = (id: WId, span: Span) => {
    const [c, r] = [clamp(span[0], 1, COLS), clamp(span[1], 1, ROWS)];
    const [c0, r0] = layout.size[id];
    if (c !== c0 || r !== r0) save({ ...layout, size: { ...layout.size, [id]: [c, r] } });
    setSay(t('{widget}: cỡ {cols}×{rows}.', { widget: label(id), cols: c, rows: r }));
  };
  const resize = (id: WId) => {
    const [c, r] = layout.size[id];
    const i = SIZES.findIndex(([a, b]) => a === c && b === r);
    setSpan(id, SIZES[(i + 1) % SIZES.length]);
  };

  // ----- dragging the corner: the span follows the pointer, snapped to grid cells
  const startResize = (id: WId, e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const grid = gridRef.current;
    if (!grid) return;
    e.preventDefault();
    const cs = getComputedStyle(grid);
    const gap = parseFloat(cs.columnGap) || 16;
    const inner = grid.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const innerH = grid.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const rows = Math.max(ROWS, cs.gridTemplateRows.split(' ').length);
    const cell: [number, number] = [(inner - gap * (COLS - 1)) / COLS, (innerH - gap * (rows - 1)) / rows];
    const [c, r] = layout.size[id];
    resizeRef.current = { id, sx: e.clientX, sy: e.clientY, c, r, cell, gap };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    setLive({ id, span: [c, r] });
  };
  const moveResize = (e: PointerEvent<HTMLButtonElement>) => {
    const d = resizeRef.current;
    if (!d) return;
    const c = clamp(Math.round(d.c + (e.clientX - d.sx) / (d.cell[0] + d.gap)), 1, COLS);
    const r = clamp(Math.round(d.r + (e.clientY - d.sy) / (d.cell[1] + d.gap)), 1, ROWS);
    if (!live || live.span[0] !== c || live.span[1] !== r) setLive({ id: d.id, span: [c, r] });
  };
  const endResize = () => {
    const d = resizeRef.current;
    if (!d) return;
    resizeRef.current = null;
    if (live) setSpan(d.id, live.span);
    setLive(null);
  };
  const keyResize = (id: WId, e: KeyboardEvent<HTMLButtonElement>) => {
    const [c, r] = layout.size[id];
    const next: Record<string, Span> = { ArrowLeft: [c - 1, r], ArrowRight: [c + 1, r], ArrowUp: [c, r - 1], ArrowDown: [c, r + 1] };
    if (!next[e.key]) return;
    e.preventDefault();
    setSpan(id, next[e.key]);
  };
  const hide = (id: WId) => {
    if (id === 'focus') act.setSetting('desk.focusOn', '0');
    else save({ ...layout, hidden: { ...layout.hidden, [id]: true } });
    setSay(t('Đã ẩn {widget}. Thêm lại ở khay phía trên.', { widget: label(id) }));
  };
  const show = (id: WId) => {
    if (id === 'focus') act.setSetting('desk.focusOn', '1');
    else { const h = { ...layout.hidden }; delete h[id]; save({ ...layout, hidden: h }); }
    setSay(t('Đã thêm lại {widget}.', { widget: label(id) }));
  };
  const reset = () => {
    save(DEFAULT);
    if (!showFocus) act.setSetting('desk.focusOn', '1');
    setSay(t('Đã khôi phục bố cục mặc định.'));
  };

  const meta: Record<WId, string> = {
    focus: t('Phiên {n}', { n: state.focus.session }),
    tasks: t('{n} việc', { n: state.tasks.filter((tk) => tk.status !== 'done').length }),
    links: t('Web · thư mục · ứng dụng'),
    notes: String(state.notes.length),
  };

  return (
    <div className="shell">
      <style>{GRID_CSS}</style>
      <header className="topbar">
        <Brand />
        <SearchButton />
        <div className="topbar-right" style={{ flex: '0 1 auto', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
          {/* Arranging belongs to this mode's layout: before the app-wide buttons, which keep the same order in every mode. */}
          <button type="button" className="hb hb-wide" onClick={() => { setEditing((e) => !e); setDrag(null); setOver(null); }} aria-pressed={editing}
            style={{ height: 44, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: 12, fontWeight: 600, whiteSpace: 'nowrap',
              border: `1px solid ${editing ? 'var(--cobalt)' : 'var(--line)'}`, background: editing ? 'var(--cobalt)' : '#fff', color: editing ? '#fff' : 'var(--ink)' }}>
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20" /></svg>
            <span className="sr-phone">{editing ? t('Xong sắp xếp') : t('Sắp xếp bàn')}</span>
          </button>
          <ModeSwitcher current="B" />
          <FocusSwitch />
          <span className="topbar-end">
            <AssistantButtons compact />
            <UserMenu />
          </span>
        </div>
      </header>

      <p className="sr" aria-live="polite">{say}</p>

      {editing && (
        <div role="region" aria-label={t('Khay sắp xếp bàn')} style={{ margin: '0 24px 12px', padding: '10px 12px 10px 16px', borderRadius: 14, background: '#E9EEFC', border: '1px solid #C9D5F8', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, fontSize: 13, color: '#1F3A99' }}>
          <span style={{ flex: '1 1 320px' }}>{t('Kéo tiêu đề một khối để đổi chỗ (hoặc dùng nút ← →) · kéo góc dưới phải để đổi kích thước (hoặc nút đổi cỡ) · nút ẩn để bỏ khỏi bàn.')}</span>
          {hiddenList.map((id) => (
            <button key={id} type="button" className="wtray-btn" onClick={() => show(id)} aria-label={t('Thêm lại khối {widget}', { widget: label(id) })}
              style={{ height: 34, padding: '0 12px', border: '1px dashed #8FA6EC', borderRadius: 999, background: '#fff', color: '#1F3A99', fontSize: 13, fontWeight: 500 }}>
              + {label(id)}
            </button>
          ))}
          <button type="button" onClick={reset} style={{ height: 34, padding: '0 12px', border: 0, borderRadius: 999, background: 'transparent', color: '#1F3A99', fontSize: 13, fontWeight: 600 }}>{t('Khôi phục mặc định')}</button>
        </div>
      )}

      <main className="wgrid" ref={gridRef}>
        {visible.map((id, i) => {
          let [c, r] = live?.id === id ? live.span : layout.size[id];
          if (id === 'notes' && !showFocus && c === 2 && r === 1) r = 2;
          const dark = id === 'focus';
          const target = editing && over === id && drag && drag !== id;
          const ctrl: React.CSSProperties = { width: 36, height: 36, flex: '0 0 36px', border: 0, borderRadius: 10, background: dark ? '#2A2B31' : '#F0EEE8', color: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center' };
          return (
            <section key={id} className={'w' + (dark ? ' dark' : '')} aria-labelledby={`wb-${id}`}
              onDragOver={(e) => { if (drag) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (over !== id) setOver(id); } }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === id ? null : o)); }}
              onDrop={(e) => { e.preventDefault(); if (drag) { swap(drag, id); setSay(t('Đã đổi chỗ {widget} với {other}.', { widget: label(drag), other: label(id) })); } setDrag(null); setOver(null); }}
              style={{ position: 'relative', gridColumn: `span ${c}`, gridRow: `span ${r}`, minWidth: 0, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', borderRadius: 20,
                background: dark ? 'var(--dark)' : '#fff', color: dark ? '#fff' : 'var(--ink)',
                border: editing ? `2px dashed ${target ? 'var(--cobalt)' : dark ? '#5B5E68' : '#C3C0B5'}` : `1px solid ${dark ? 'var(--dark)' : 'var(--line)'}`,
                boxShadow: target ? '0 0 0 3px rgba(47,85,212,.25)' : 'none',
                opacity: drag === id ? 0.4 : 1, transition: 'opacity 120ms, box-shadow 120ms' }}>
              <div draggable={editing}
                onDragStart={(e) => { try { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; } catch { /* ignore */ } setDrag(id); }}
                onDragEnd={() => { setDrag(null); setOver(null); }}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 12px 8px 16px', cursor: editing ? 'grab' : 'default', minHeight: 56 }}>
                {editing && <IGrip size={16} style={{ opacity: 0.6, flex: '0 0 16px' }} />}
                <h2 id={`wb-${id}`} className="clamp1" style={{ flex: 1, minWidth: 0, margin: 0, fontSize: 15, fontWeight: 600 }}>{label(id)}</h2>
                {editing ? (
                  <>
                    <span style={{ fontSize: 12, opacity: 0.75, whiteSpace: 'nowrap' }}>{c}×{r}</span>
                    <button type="button" style={{ ...ctrl, opacity: i === 0 ? 0.35 : 1 }} disabled={i === 0} onClick={() => step(id, -1)} aria-label={t('Chuyển {widget} lên trước', { widget: label(id) })} title={t('Chuyển lên trước')}><IArrowL size={16} /></button>
                    <button type="button" style={{ ...ctrl, opacity: i === visible.length - 1 ? 0.35 : 1 }} disabled={i === visible.length - 1} onClick={() => step(id, 1)} aria-label={t('Chuyển {widget} ra sau', { widget: label(id) })} title={t('Chuyển ra sau')}><IArrowR size={16} /></button>
                    <button type="button" style={ctrl} onClick={() => resize(id)} aria-label={t('Đổi kích thước {widget}, đang {cols}×{rows}', { widget: label(id), cols: c, rows: r })} title={t('Đổi kích thước')}><IResize size={16} sw={2} /></button>
                    <button type="button" style={ctrl} onClick={() => hide(id)} aria-label={t('Ẩn khối {widget}', { widget: label(id) })} title={t('Ẩn khối này')}><IEyeOff size={16} sw={2} /></button>
                  </>
                ) : (
                  <span style={{ fontSize: 12, opacity: 0.75, whiteSpace: 'nowrap' }}>{meta[id]}</span>
                )}
              </div>
              <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {id === 'focus' && <FocusBody />}
                {id === 'tasks' && <TasksBody />}
                {id === 'notes' && <NotesBody />}
                {id === 'links' && <LinksBody />}
              </div>
              {editing && (
                <button type="button" className="wresize" data-active={live?.id === id ? '' : undefined}
                  onPointerDown={(e) => startResize(id, e)} onPointerMove={moveResize} onPointerUp={endResize} onPointerCancel={endResize}
                  onKeyDown={(e) => keyResize(id, e)}
                  aria-label={t('Kéo góc để đổi kích thước {widget}, đang {cols}×{rows}. Phím mũi tên: thêm/bớt cột, hàng', { widget: label(id), cols: c, rows: r })}
                  title={t('Kéo để đổi kích thước (hoặc phím mũi tên)')}>
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" style={{ margin: 5 }}><path d="M13 5L5 13M13 9l-4 4" /></svg>
                </button>
              )}
            </section>
          );
        })}
        {!visible.length && (
          <div style={{ gridColumn: '1 / -1', gridRow: 'span 2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', border: '2px dashed var(--line-3)', borderRadius: 20 }}>
            {t('Bàn đang trống — bấm “Sắp xếp bàn” để thêm lại các khối.')}
          </div>
        )}
      </main>
    </div>
  );
}
