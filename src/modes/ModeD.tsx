// D — Kanban: header with an inline focus bar, three columns Cần làm / Đang làm (limit 3) / Xong with
// drag-and-drop (and keyboard moves), plus a right panel with tabs Ghi chú · Lối tắt.
import { useEffect, useRef, useState } from 'react';
import { useDesk, focusOn, useFocusClock, useFocusTask } from '../store';
import type { Task, TaskStatus } from '../types';
import { Brand, FocusSwitch, ModeSwitcher, AssistantButtons } from '../components/TopBar';
import { UserMenu } from '../components/UserMenu';
import { LinkChip, SpacePill, AdvancedAddButton } from '../components/Tasks';
import { NoteCard, QuickNote } from '../components/Notes';
import { Shortcuts } from '../components/Shortcuts';
import { openTask, openNote } from '../components/TaskDialog';
import { LabelChips } from '../components/Labels';
import { IGrip, IPause, IPlay, IPlus, ISearch, ITarget } from '../components/icons';
import { dueLabel, dueDays } from '../shared/dates.js';
import { t, tx } from '@ui/i18n';

const DOING_LIMIT = 3;
const COLS: { id: TaskStatus; label: string; dot: string }[] = [
  { id: 'todo', label: tx('Cần làm'), dot: '#2F55D4' },
  { id: 'doing', label: tx('Đang làm'), dot: '#F5A524' },
  { id: 'done', label: tx('Xong'), dot: '#2E9E5B' },
];
const LABEL: Record<TaskStatus, string> = { todo: tx('Cần làm'), doing: tx('Đang làm'), done: tx('Xong') };
const fullMsg = () => t('Cột Đang làm đã đủ {limit} việc. Xong hoặc chuyển bớt một việc trước nhé.', { limit: DOING_LIMIT });

const CSS = `
.kd-board { flex: 999 1 600px; min-width: 0; min-height: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.kd-aside { flex: 1 1 340px; max-width: 380px; min-width: 0; min-height: 0; }
.kd-card { position: relative; padding: 12px 14px; border-radius: 14px; background: #fff; border: 1px solid var(--line); box-shadow: 0 1px 2px rgba(26,27,30,.05); display: flex; flex-direction: column; gap: 8px; cursor: grab; }
.kd-card:hover { border-color: #C9C6BC; }
.kd-card:focus-within { border-color: #8FA6EC; }
.kd-card .kd-tools { opacity: 0; transition: opacity 120ms; }
.kd-card:hover .kd-tools, .kd-card:focus-within .kd-tools { opacity: 1; }
.kd-title { all: unset; cursor: pointer; }
.kd-title:focus-visible { outline: 2px solid var(--cobalt); outline-offset: 2px; border-radius: 4px; }
.kd-focusbar { display: flex; align-items: center; gap: 12px; flex: 3 1 280px; min-width: 0; height: 48px; padding: 0 6px 0 16px; border-radius: 14px; background: var(--dark); color: #fff; }
@media (max-width: 900px) {
  .kd-board { grid-template-columns: 1fr; flex-basis: 100%; }
  .kd-aside { max-width: none; flex-basis: 100%; min-height: 480px; }
  .kd-focusbar { flex-basis: 100%; }
}
@media (hover: none) { .kd-card .kd-tools { opacity: 1; } }
`;

const byPos = (a: Task, b: Task) => a.pos - b.pos || a.createdAt.localeCompare(b.createdAt);

// ---------------------------------------------------------------- header + focus bar

function FocusBar() {
  const { act, go } = useDesk();
  const clock = useFocusClock();
  const task = useFocusTask();
  return (
    <section aria-label={t('Đang tập trung')} className="kd-focusbar dark">
      <span className="dot" style={{ background: 'var(--amber)' }} />
      <span className="kd-fb-label" style={{ fontSize: 12, color: '#C9CBD2', whiteSpace: 'nowrap' }}>{t('Đang tập trung')}</span>
      <span className="clamp1" style={{ flex: 1, minWidth: 0, fontWeight: 600, color: task ? '#fff' : '#A9ABB3' }}>
        {task ? task.title : t('Chưa chọn việc — mở ⋯ ở một thẻ để tập trung')}
      </span>
      <span className="tabnum" role="timer" aria-label={t('Còn {time}', { time: clock.text })} style={{ fontSize: 20, fontWeight: 600 }}>{clock.text}</span>
      <button type="button" onClick={() => act.focus(clock.running ? 'pause' : 'resume')} disabled={!task} aria-label={clock.running ? t('Tạm dừng') : t('Tiếp tục')}
        style={{ width: 36, height: 36, flex: '0 0 36px', border: 0, borderRadius: 10, background: '#fff', color: 'var(--dark)', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: task ? 1 : 0.5 }}>
        {clock.running ? <IPause size={14} /> : <IPlay size={14} />}
      </button>
      <a href="#/focus" onClick={(e) => { e.preventDefault(); go({ page: 'focus' }); }}
        style={{ height: 36, padding: '0 12px', display: 'flex', alignItems: 'center', border: '1px solid #3A3C44', borderRadius: 10, color: '#fff', fontSize: 13, textDecoration: 'none', whiteSpace: 'nowrap' }}>
        {t('Toàn màn hình')}
      </a>
    </section>
  );
}

function Header() {
  const { state, openSearch } = useDesk();
  return (
    <header className="topbar">
      <div style={{ flex: '0 0 auto', minWidth: 0, display: 'flex' }}><Brand showDate={false} /></div>
      {focusOn(state) && <FocusBar />}
      <div className="topbar-right" style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
        <FocusSwitch />
        <ModeSwitcher current="D" />
        <AssistantButtons compact />
          <UserMenu />
        <button type="button" className="hb" onClick={() => openSearch()} aria-label={t('Tìm kiếm (⌘K)')} title={t('Tìm kiếm (⌘K)')}
          style={{ width: 48, height: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--line)', borderRadius: 14, background: '#fff', color: 'var(--ink)' }}>
          <ISearch />
        </button>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------- card menu (keyboard-friendly moves)

interface MoveApi {
  moveTo: (task: Task, status: TaskStatus) => void;
  moveBy: (task: Task, delta: -1 | 1) => void;
}

function CardMenu({ task, index, count, api, anchor, onClose }: { task: Task; index: number; count: number; api: MoveApi; anchor: React.RefObject<HTMLButtonElement | null>; onClose: (refocus: boolean) => void }) {
  const { act, go } = useDesk();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node) && !anchor.current?.contains(e.target as Node)) onClose(false); };
    document.addEventListener('mousedown', away);
    ref.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
    return () => document.removeEventListener('mousedown', away);
  }, [onClose, anchor]);
  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); onClose(true); return; }
    if (e.key === 'Tab') { onClose(false); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') || []);
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };
  const item: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 36, padding: '0 10px', border: 0, borderRadius: 8, background: 'transparent', textAlign: 'left', fontSize: 13 };
  const run = (fn: () => void) => () => { onClose(false); fn(); };
  return (
    <div ref={ref} role="menu" aria-label={t('Tùy chọn cho {title}', { title: task.title })} onKeyDown={onKey} onClick={(e) => e.stopPropagation()}
      style={{ position: 'absolute', right: 6, top: 34, zIndex: 50, width: 230, padding: 6, background: '#fff', border: '1px solid var(--line)', borderRadius: 14, boxShadow: '0 16px 40px rgba(20,18,12,.18)', cursor: 'default' }}>
      <div className="eyebrow" style={{ padding: '4px 10px 2px' }}>{t('Chuyển sang')}</div>
      {COLS.filter((c) => c.id !== task.status).map((c) => (
        <button key={c.id} role="menuitem" type="button" className="row" style={item} onClick={run(() => api.moveTo(task, c.id))}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: c.dot }} />{t(c.label)}
        </button>
      ))}
      <div style={{ height: 1, margin: '4px 6px', background: 'var(--line-2)' }} />
      <button role="menuitem" type="button" className="row" style={item} disabled={index === 0} onClick={run(() => api.moveBy(task, -1))}>{t('↑ Lên trên')} <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--muted)' }}>Alt+↑</span></button>
      <button role="menuitem" type="button" className="row" style={item} disabled={index >= count - 1} onClick={run(() => api.moveBy(task, 1))}>{t('↓ Xuống dưới')} <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--muted)' }}>Alt+↓</span></button>
      <div style={{ height: 1, margin: '4px 6px', background: 'var(--line-2)' }} />
      {task.status !== 'done' && (
        <button role="menuitem" type="button" className="row" style={item} onClick={run(() => { act.focus('start', { taskId: task.id }); go({ page: 'focus' }); })}>
          <ITarget size={15} style={{ color: '#D9801A' }} /> {t('Tập trung vào việc này')}
        </button>
      )}
      <button role="menuitem" type="button" className="row" style={item} onClick={run(() => act.updateTask(task.id, { priority: !task.priority }))}>
        <span className="pill pill-high">!</span> {task.priority ? t('Bỏ ưu tiên') : t('Đánh dấu ưu tiên')}
      </button>
      <button role="menuitem" type="button" className="row" style={item} onClick={run(() => openTask(task.id))}>{t('Sửa việc…')}</button>
    </div>
  );
}

// ---------------------------------------------------------------- card

function Card({ task, index, count, dragging, api, onDragStart, onDragEnd }: {
  task: Task; index: number; count: number; dragging: boolean; api: MoveApi; onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const done = task.status === 'done';
  const overdue = !done && task.due && (dueDays(task.due) ?? 0) < 0;
  const stepsDone = task.steps.filter((s) => s.done).length;
  const colIdx = COLS.findIndex((c) => c.id === task.status);
  const onKey = (e: React.KeyboardEvent) => {
    if (!e.altKey || menu) return;
    const k = e.key;
    if (k === 'ArrowLeft' && colIdx > 0) { e.preventDefault(); api.moveTo(task, COLS[colIdx - 1].id); }
    else if (k === 'ArrowRight' && colIdx < COLS.length - 1) { e.preventDefault(); api.moveTo(task, COLS[colIdx + 1].id); }
    else if (k === 'ArrowUp' && index > 0) { e.preventDefault(); api.moveBy(task, -1); }
    else if (k === 'ArrowDown' && index < count - 1) { e.preventDefault(); api.moveBy(task, 1); }
  };
  return (
    <article className="kd-card" data-card-id={task.id} draggable={!menu} onDragStart={onDragStart} onDragEnd={onDragEnd} onKeyDown={onKey}
      onClick={(e) => { if (!(e.target as Element).closest('a, button, input, [role="menu"]')) openTask(task.id); }}
      style={{ opacity: dragging ? 0.4 : 1, zIndex: menu ? 5 : undefined }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, minHeight: 20 }}>
        <SpacePill id={task.space} />
        {task.priority && !done && <span className="pill pill-high">{t('Ưu tiên')}</span>}
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <button ref={menuBtn} type="button" className="iconbtn kd-tools" aria-haspopup="menu" aria-expanded={menu}
            aria-label={t('Di chuyển / tùy chọn: {title}', { title: task.title })} title={t('Di chuyển, tùy chọn')} onClick={() => setMenu((m) => !m)}
            style={{ width: 28, height: 28, margin: '-4px 0' }}>⋯</button>
          <IGrip style={{ color: '#ABA89E' }} />
        </span>
      </div>
      <h3 className="clamp2" style={{ margin: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.4, color: done ? 'var(--muted)' : 'var(--ink)', textDecoration: done ? 'line-through' : 'none' }}>
        <button type="button" className="kd-title" onClick={() => openTask(task.id)} aria-describedby="kd-help">{task.title}</button>
      </h3>
      <LabelChips ids={task.labels} max={3} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: 'var(--muted)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: overdue ? '#B42318' : undefined }}>
          <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          {dueLabel(task.due)}
        </span>
        {task.steps.length > 0 && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }} aria-label={t('{done}/{total} bước', { done: stepsDone, total: task.steps.length })}>
            <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
            {stepsDone}/{task.steps.length}
          </span>
        )}
      </div>
      {task.links.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {task.links.map((l) => <LinkChip key={l.id || l.url} link={l} />)}
        </div>
      )}
      {menu && <CardMenu task={task} index={index} count={count} api={api} anchor={menuBtn} onClose={(refocus) => { setMenu(false); if (refocus) menuBtn.current?.focus(); }} />}
    </article>
  );
}

// ---------------------------------------------------------------- column add row

function ColumnAdd({ status, onClose }: { status: TaskStatus; onClose: () => void }) {
  const { act } = useDesk();
  const [draft, setDraft] = useState('');
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
    <label className="addrow" style={{ background: '#fff', flex: 1, minWidth: 0 }}>
      <IPlus />
      <span className="sr">{t('Thêm thẻ vào cột {column}', { column: t(LABEL[status]) })}</span>
      <input type="text" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('Tên việc… dán link để đính kèm')}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); onClose(); }
          if (e.key === 'Enter' && draft.trim()) { act.addTask(draft.trim(), { status }); setDraft(''); }
        }} />
    </label>
    <AdvancedAddButton title={draft} status={status} onOpen={onClose} />
    </div>
  );
}

// ---------------------------------------------------------------- board

type Over = { status: TaskStatus; index: number } | null;

function Board() {
  const { state, act, toast } = useDesk();
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<Over>(null);
  const [adding, setAdding] = useState<TaskStatus | null>(null);
  const [live, setLive] = useState('');
  const lists = useRef<Partial<Record<TaskStatus, HTMLDivElement | null>>>({});
  const refocus = useRef<string | null>(null);

  const tasks = state?.tasks || [];
  const cols: Record<TaskStatus, Task[]> = { todo: [], doing: [], done: [] };
  for (const tk of [...tasks].sort(byPos)) cols[tk.status]?.push(tk);

  // Keep keyboard focus on a card after it moved (it remounts in another column).
  useEffect(() => {
    const id = refocus.current;
    if (!id) return;
    const el = document.querySelector<HTMLButtonElement>(`[data-card-id="${id}"] .kd-title`);
    if (el) { el.focus(); el.scrollIntoView({ block: 'nearest' }); refocus.current = null; }
  });

  if (!state) return null;

  const blocked = (task: Task, status: TaskStatus) => status === 'doing' && task.status !== 'doing' && cols.doing.length >= DOING_LIMIT;

  /** Put a task in `status` at `index` (index among the column's cards without the task itself). */
  const place = (task: Task, status: TaskStatus, index: number) => {
    if (blocked(task, status)) { toast(fullMsg()); setLive(fullMsg()); return false; }
    const list = cols[status].filter((tk) => tk.id !== task.id);
    const i = Math.max(0, Math.min(index, list.length));
    const prev = list[i - 1], next = list[i];
    let pos: number;
    if (prev && next) pos = (prev.pos + next.pos) / 2;
    else if (prev) pos = prev.pos + 1;
    else if (next) pos = next.pos - 1;
    else pos = 0;
    const fits = (!prev || pos > prev.pos) && (!next || pos < next.pos);
    if (!fits) {
      // Neighbours share a pos: renumber the whole column in the new order.
      const order = [...list.slice(0, i), task, ...list.slice(i)];
      order.forEach((tk, k) => {
        if (tk.id === task.id) act.updateTask(tk.id, { status, pos: k });
        else if (tk.pos !== k) act.updateTask(tk.id, { pos: k });
      });
    } else if (task.status !== status || task.pos !== pos) {
      act.updateTask(task.id, { status, pos });
    }
    return true;
  };

  const api: MoveApi = {
    moveTo: (task, status) => {
      if (!place(task, status, cols[status].length)) return;
      refocus.current = task.id;
      setLive(t('Đã chuyển “{title}” sang {column}.', { title: task.title, column: t(LABEL[status]) }));
    },
    moveBy: (task, delta) => {
      const cur = cols[task.status].findIndex((tk) => tk.id === task.id);
      if (!place(task, task.status, cur + delta)) return;
      refocus.current = task.id;
      setLive(delta < 0
        ? t('Đã chuyển “{title}” lên, vị trí {pos}.', { title: task.title, pos: cur + delta + 1 })
        : t('Đã chuyển “{title}” xuống, vị trí {pos}.', { title: task.title, pos: cur + delta + 1 }));
    },
  };

  const dragTask = drag ? tasks.find((tk) => tk.id === drag) || null : null;

  const indexAt = (status: TaskStatus, y: number) => {
    const el = lists.current[status];
    if (!el) return 0;
    const cards = Array.from(el.querySelectorAll<HTMLElement>('[data-card-id]')).filter((c) => c.dataset.cardId !== drag);
    const i = cards.findIndex((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return i < 0 ? cards.length : i;
  };

  const onOver = (status: TaskStatus) => (e: React.DragEvent) => {
    if (!dragTask) return;
    e.preventDefault();
    const isBlocked = blocked(dragTask, status);
    e.dataTransfer.dropEffect = isBlocked ? 'none' : 'move';
    const index = indexAt(status, e.clientY);
    if (!over || over.status !== status || over.index !== index) setOver({ status, index });
  };
  const onLeave = (status: TaskStatus) => (e: React.DragEvent) => {
    const to = e.relatedTarget as Node | null;
    if (to && (e.currentTarget as Node).contains(to)) return;
    if (over?.status === status) setOver(null);
  };
  const onDrop = (status: TaskStatus) => (e: React.DragEvent) => {
    e.preventDefault();
    if (dragTask) {
      const index = indexAt(status, e.clientY);
      if (place(dragTask, status, index) && dragTask.status !== status) setLive(t('Đã chuyển “{title}” sang {column}.', { title: dragTask.title, column: t(LABEL[status]) }));
    }
    setDrag(null);
    setOver(null);
  };

  return (
    <div className="kd-board">
      <p id="kd-help" className="sr">{t('Nhấn để mở chi tiết. Alt + mũi tên trái/phải để chuyển cột, Alt + mũi tên lên/xuống để đổi thứ tự, hoặc dùng nút ⋯.')}</p>
      <div className="sr" aria-live="polite">{live}</div>
      {COLS.map((col) => {
        const list = cols[col.id];
        const hot = !!dragTask && over?.status === col.id;
        const isBlocked = hot && blocked(dragTask!, col.id);
        const limited = col.id === 'doing';
        const overLimit = limited && list.length > DOING_LIMIT;
        const full = limited && list.length >= DOING_LIMIT;
        let k = 0; // index among cards other than the dragged one
        const showLineAt = hot && !isBlocked ? over!.index : -1;
        const line = <div key="kd-line" aria-hidden style={{ height: 3, margin: '-5.5px 4px', borderRadius: 3, background: 'var(--cobalt)', flex: '0 0 3px' }} />;
        return (
          <section key={col.id} aria-labelledby={`kd-h-${col.id}`} onDragOver={onOver(col.id)} onDragLeave={onLeave(col.id)} onDrop={onDrop(col.id)}
            style={{ minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: 12, borderRadius: 18, transition: 'background 120ms',
              background: isBlocked ? '#FBECEA' : hot ? '#E9EEFC' : '#EBE9E2',
              outline: `2px dashed ${isBlocked ? '#E8A29B' : hot ? '#8FA6EC' : 'transparent'}`, outlineOffset: -2 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 4px' }}>
              <span aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: col.dot }} />
              <h2 id={`kd-h-${col.id}`} style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t(col.label)}</h2>
              <span className="tabnum" style={{ fontSize: 12, color: overLimit ? '#B42318' : 'var(--muted)', fontWeight: overLimit ? 600 : 400 }}
                aria-label={limited
                  ? (overLimit ? t('{count} trên giới hạn {limit} việc, vượt giới hạn', { count: list.length, limit: DOING_LIMIT }) : t('{count} trên giới hạn {limit} việc', { count: list.length, limit: DOING_LIMIT }))
                  : t('{n} việc', { n: list.length })}
                title={limited ? t('Giới hạn {limit} việc đang làm cùng lúc', { limit: DOING_LIMIT }) : undefined}>
                {limited ? `${list.length}/${DOING_LIMIT}` : list.length}
              </span>
              <button type="button" className="iconbtn" aria-label={t('Thêm thẻ vào {column}', { column: t(col.label) })} aria-expanded={adding === col.id} style={{ marginLeft: 'auto' }}
                onClick={() => { if (adding !== col.id && full) { toast(fullMsg()); return; } setAdding(adding === col.id ? null : col.id); }}>
                <IPlus size={16} />
              </button>
            </div>
            {(isBlocked || overLimit) && (
              <p role={isBlocked ? undefined : 'status'} style={{ margin: '-4px 4px 0', fontSize: 12, color: '#B42318' }}>
                {isBlocked ? t('Đã đủ {limit} việc — không thể thả thêm.', { limit: DOING_LIMIT }) : t('Đang ôm {count} việc, quá giới hạn {limit}.', { count: list.length, limit: DOING_LIMIT })}
              </p>
            )}
            {adding === col.id && <ColumnAdd status={col.id} onClose={() => setAdding(null)} />}
            <div ref={(el) => { lists.current[col.id] = el; }} className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, padding: 2, margin: -2 }}>
              {list.map((tk, i) => {
                const isDragged = tk.id === drag;
                const before = !isDragged && k++ === showLineAt ? line : null;
                return [
                  before,
                  <Card key={tk.id} task={tk} index={i} count={list.length} dragging={isDragged} api={api}
                    onDragStart={(e) => {
                      try { e.dataTransfer.setData('text/plain', tk.id); e.dataTransfer.effectAllowed = 'move'; } catch { /* ignore */ }
                      setDrag(tk.id);
                    }}
                    onDragEnd={() => { setDrag(null); setOver(null); }} />,
                ];
              })}
              {showLineAt >= 0 && showLineAt >= k && list.length > 0 && line}
              {list.length === 0 && (
                <div style={{ flex: 1, minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1.5px dashed #CBC8BE', borderRadius: 14, color: 'var(--muted)', fontSize: 13 }}>
                  {t('Thả thẻ vào đây')}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- side panel

function SidePanel() {
  const { state } = useDesk();
  const [tab, setTab] = useState<'notes' | 'links'>('notes');
  const tabs = [['notes', t('Ghi chú')], ['links', t('Lối tắt')]] as const;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = tab === 'notes' ? 'links' : 'notes';
    setTab(next);
    document.getElementById(`kd-tab-${next}`)?.focus();
  };
  return (
    <aside aria-label={t('Bảng phụ')} className="kd-aside" style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 20, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div role="tablist" aria-label={t('Bảng phụ')} onKeyDown={onKey} style={{ display: 'flex', gap: 4, padding: 8, borderBottom: '1px solid var(--line-2)' }}>
        {tabs.map(([id, label]) => {
          const on = tab === id;
          return (
            <button key={id} id={`kd-tab-${id}`} type="button" role="tab" aria-selected={on} aria-controls={`kd-panel-${id}`} tabIndex={on ? 0 : -1} onClick={() => setTab(id)}
              style={{ flex: 1, height: 40, border: 0, borderRadius: 10, fontSize: 13, fontWeight: 600, background: on ? 'var(--ink)' : 'transparent', color: on ? '#fff' : 'var(--ink-2)' }}>
              {label}
            </button>
          );
        })}
      </div>
      {tab === 'notes' ? (
        <div id="kd-panel-notes" role="tabpanel" aria-labelledby="kd-tab-notes" className="scroll" style={{ flex: 1, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <QuickNote />
          {state?.notes.map((n) => <NoteCard key={n.id} note={n} onOpen={(x) => openNote(x.id)} style={{ flex: '0 0 auto', padding: '12px 14px', gap: 4 }} />)}
          {state && !state.notes.length && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>{t('Chưa có ghi chú.')}</p>}
        </div>
      ) : (
        <div id="kd-panel-links" role="tabpanel" aria-labelledby="kd-tab-links" className="scroll" style={{ flex: 1, padding: 16 }}>
          <Shortcuts variant="list" showTitle={false} />
        </div>
      )}
    </aside>
  );
}

export function ModeD() {
  return (
    <div className="shell">
      <style>{CSS}</style>
      <Header />
      <main className="kd-main" style={{ flex: 1, minHeight: 0, display: 'flex', flexWrap: 'wrap', gap: 16, padding: '0 24px 24px' }}>
        <Board />
        <SidePanel />
      </main>
    </div>
  );
}
