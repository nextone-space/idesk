// Tasks: link chips, one task row (with a small menu), the grouped task list (Đang làm / Tiếp theo / Đã xong).
import { useEffect, useRef, useState } from 'react';
import { useDesk } from '../store';
import type { Link, Task, TaskStatus } from '../types';
import { space, SPACES, SPACE_IDS, parseLink } from '../shared/links.js';
import { dueLabel, dueDays, ymd } from '../shared/dates.js';
import { ICheck, ILink, IPen, IPlus, ISliders, ITarget, ITrash } from './icons';
import { editLink } from './LinkEditor';
import { openTask, newTask } from './TaskDialog';
import { LabelChips } from './Labels';
import { t, tx } from '@ui/i18n';

export function LinkChip({ link, onRemove }: { link: Link; onRemove?: () => void }) {
  const { act } = useDesk();
  const type = link.type || 'web';
  const open = (e: React.MouseEvent) => {
    if (type === 'web') return; // normal link
    e.preventDefault();
    act.openShortcut({ id: '', type, uri: link.url });
  };
  return (
    <span style={{ display: 'inline-flex', maxWidth: '100%', minWidth: 0, alignItems: 'center' }}>
      <a href={link.url} target="_blank" rel="noopener noreferrer" className={'lchip ' + type} title={link.url} onClick={open}>
        <ILink style={{ flex: '0 0 12px' }} />
        <span className="clamp1">{link.title}</span>
        {link.domain && link.domain !== link.title && <span className="dom">{link.domain}</span>}
      </a>
      {onRemove && link.id && <button type="button" className="iconbtn row-tools" style={{ width: 24, height: 24 }} aria-label={t('Sửa link {title}', { title: link.title })} title={t('Sửa link')} onClick={() => editLink({ kind: 'link', id: link.id! })}><IPen size={13} /></button>}
      {onRemove && <button type="button" className="iconbtn row-tools" style={{ width: 24, height: 24 }} aria-label={t('Bỏ link {title}', { title: link.title })} onClick={onRemove}>×</button>}
    </span>
  );
}

export function SpacePill({ id, dark = false }: { id: string; dark?: boolean }) {
  const s = space(id);
  return <span className="pill" style={dark ? { background: s.dark, color: s.darkFg, padding: '3px 10px' } : { background: s.bg, color: s.fg }}>{s.label}</span>;
}

/** Quick due presets for the task menu. */
function duePresets() {
  const d = (n: number) => { const x = new Date(); x.setDate(x.getDate() + n); return ymd(x); };
  return [[t('Hôm nay'), d(0)], [t('Mai'), d(1)], [t('Tuần sau'), d(7)], [t('Bỏ hạn'), null]] as const;
}

export function TaskMenu({ task, onClose }: { task: Task; onClose: () => void }) {
  const { act, go, toast } = useDesk();
  const ref = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState('');
  const [linkErr, setLinkErr] = useState(false);
  /** Attach a pasted URL / folder / app URI to this task. */
  const attach = () => {
    const lk = parseLink(link.trim());
    if (!lk) { setLinkErr(true); return; }
    act.attachLink(task.id, lk).then(() => toast(t('Đã gắn link vào việc')));
    onClose();
  };
  useEffect(() => {
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    ref.current?.querySelector('button')?.focus();
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [onClose]);
  const item: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 36, padding: '0 10px', border: 0, borderRadius: 8, background: 'transparent', textAlign: 'left', fontSize: 13 };
  const doClose = (fn: () => void) => () => { fn(); onClose(); };
  return (
    <div ref={ref} role="menu" style={{ position: 'absolute', right: 0, top: '100%', zIndex: 50, width: 230, padding: 6, background: '#fff', border: '1px solid var(--line)', borderRadius: 14, boxShadow: '0 16px 40px rgba(20,18,12,.18)' }}>
      <button role="menuitem" type="button" className="row" style={item} onClick={doClose(() => openTask(task.id))}>
        <IPen size={15} /> {t('Sửa việc…')}
      </button>
      {task.status !== 'done' && (
        <button role="menuitem" type="button" className="row" style={item} onClick={doClose(() => { act.focus('start', { taskId: task.id }); go({ page: 'focus' }); })}>
          <ITarget size={15} style={{ color: '#D9801A' }} /> {t('Tập trung vào việc này')}
        </button>
      )}
      <button role="menuitem" type="button" className="row" style={item} onClick={doClose(() => act.updateTask(task.id, { priority: !task.priority }))}>
        <span className="pill pill-high">!</span> {task.priority ? t('Bỏ ưu tiên') : t('Đánh dấu ưu tiên')}
      </button>
      <div style={{ padding: '6px 10px 2px' }} className="eyebrow">{t('Không gian')}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: '2px 6px 6px' }}>
        {SPACE_IDS.map((id: string) => (
          <button key={id} type="button" aria-pressed={task.space === id} onClick={doClose(() => act.updateTask(task.id, { space: id as Task['space'] }))}
            className="pill" style={{ border: task.space === id ? `1.5px solid ${SPACES[id as keyof typeof SPACES].fg}` : '1.5px solid transparent', height: 26, background: SPACES[id as keyof typeof SPACES].bg, color: SPACES[id as keyof typeof SPACES].fg }}>
            {SPACES[id as keyof typeof SPACES].label}
          </button>
        ))}
      </div>
      <div style={{ padding: '2px 10px 2px' }} className="eyebrow">{t('Hạn')}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: '2px 6px 6px' }}>
        {duePresets().map(([label, v]) => (
          <button key={label} type="button" className="btn btn-sm" style={{ height: 28 }} onClick={doClose(() => act.updateTask(task.id, { due: v }))}>{label}</button>
        ))}
        <input type="datetime-local" aria-label={t('Chọn ngày giờ')} defaultValue={task.due && task.due.length > 10 ? task.due : task.due ? task.due + 'T09:00' : ''}
          onChange={(e) => e.target.value && act.updateTask(task.id, { due: e.target.value })}
          style={{ width: '100%', height: 32, border: '1px solid var(--line)', borderRadius: 8, padding: '0 8px', fontSize: 12 }} />
      </div>
      <label style={{ display: 'block', padding: '2px 10px 2px' }} className="eyebrow" htmlFor={'tm-link-' + task.id}>{t('Gắn link')}</label>
      <div style={{ padding: '2px 6px 6px' }}>
        <input id={'tm-link-' + task.id} type="text" value={link} placeholder={t('Dán link, thư mục hoặc URI ứng dụng…')} aria-invalid={linkErr || undefined}
          aria-describedby={linkErr ? 'tm-link-err-' + task.id : undefined}
          onChange={(e) => { setLink(e.target.value); setLinkErr(false); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); attach(); } }}
          style={{ width: '100%', height: 32, border: `1px solid ${linkErr ? '#B42318' : 'var(--line)'}`, borderRadius: 8, padding: '0 8px', fontSize: 12 }} />
        {linkErr && <span id={'tm-link-err-' + task.id} role="alert" style={{ display: 'block', marginTop: 4, fontSize: 12, color: '#B42318' }}>{t('Không nhận ra URL, thư mục hay URI ứng dụng')}</span>}
      </div>
      <button role="menuitem" type="button" className="row" style={{ ...item, color: '#B42318' }} onClick={doClose(() => act.deleteTask(task.id))}>
        <ITrash /> {t('Xóa việc')}
      </button>
    </div>
  );
}

export function TaskRow({ task, compact = false }: { task: Task; compact?: boolean }) {
  const { act } = useDesk();
  const [menu, setMenu] = useState(false);
  const done = task.status === 'done';
  if (done) {
    return (
      <div className="row" style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 46, padding: '0 8px 0 0' }}>
        <button type="button" className="check" onClick={() => act.toggleTask(task.id)} aria-label={t('Bỏ đánh dấu hoàn thành')}>
          <span className="box on"><ICheck /></span>
        </button>
        <span className="clamp1" style={{ flex: 1, minWidth: 0, color: 'var(--muted)', textDecoration: 'line-through' }}>{task.title}</span>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>{dueLabel(task.due)}</span>
        <button type="button" className="iconbtn row-tools" aria-label={t('Xóa việc')} onClick={() => act.deleteTask(task.id)}><ITrash /></button>
      </div>
    );
  }
  const overdue = task.due && (dueDays(task.due) ?? 0) < 0;
  return (
    <div className="row" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, minHeight: compact ? 46 : 52, padding: '2px 8px 2px 0' }}>
      <button type="button" className="check" onClick={() => act.toggleTask(task.id)} aria-label={t('Đánh dấu hoàn thành: {title}', { title: task.title })}>
        <span className="box" />
      </button>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <button type="button" className="clamp1 task-title" onClick={() => openTask(task.id)} title={t('Sửa việc')}
          style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.35, padding: 0, border: 0, background: 'transparent', textAlign: 'left', color: 'inherit', cursor: 'pointer', maxWidth: '100%' }}>{task.title}</button>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12, color: overdue ? '#B42318' : 'var(--muted)' }}>
          <SpacePill id={task.space} />
          <span>{dueLabel(task.due)}</span>
          {task.priority && <span className="pill pill-high">{t('Ưu tiên')}</span>}
          {task.steps.length > 0 && <span style={{ color: 'var(--muted)' }}>{t('{done}/{total} bước', { done: task.steps.filter((s) => s.done).length, total: task.steps.length })}</span>}
          <LabelChips ids={task.labels} max={compact ? 2 : 4} />
        </div>
        {task.links.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
            {task.links.map((l) => <LinkChip key={l.id || l.url} link={l} onRemove={l.id ? () => act.removeLink(l.id!) : undefined} />)}
          </div>
        )}
      </div>
      <div style={{ position: 'relative' }}>
        <button type="button" className="iconbtn row-tools" aria-haspopup="menu" aria-expanded={menu} aria-label={t('Tùy chọn cho {title}', { title: task.title })} onClick={() => setMenu((m) => !m)}>⋯</button>
        {menu && <TaskMenu task={task} onClose={() => setMenu(false)} />}
      </div>
    </div>
  );
}

export function GroupHeader({ color, label, count }: { color: string; label: string; count: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 0' }}>
      <span className="dot" style={{ background: color }} />
      <span className="eyebrow">{label} · {count}</span>
    </div>
  );
}

const STATUS_LABEL: Record<TaskStatus, string> = { doing: tx('Đang làm'), todo: tx('Tiếp theo'), done: tx('Đã xong') };
/** Labels are getters, so they follow the UI language. */
export const STATUS_LOOK: Record<TaskStatus, { label: string; color: string }> = {
  doing: { get label() { return t(STATUS_LABEL.doing); }, color: '#F5A524' },
  todo: { get label() { return t(STATUS_LABEL.todo); }, color: '#2F55D4' },
  done: { get label() { return t(STATUS_LABEL.done); }, color: '#2E9E5B' },
};

export type TaskRange = 'today' | 'upcoming' | 'all';

/** Tasks visible for a time filter (open tasks only; done ones are filtered by completion date for "today"). */
export function filterTasks(tasks: Task[], range: TaskRange) {
  if (range === 'all') return tasks;
  return tasks.filter((t) => {
    const d = t.due ? dueDays(t.due) : null;
    if (range === 'today') {
      if (t.status === 'done') return !!t.doneAt && new Date(t.doneAt).toDateString() === new Date().toDateString();
      return t.status === 'doing' || d === null || d <= 1; // doing, undated, overdue, today, tomorrow
    }
    return t.status !== 'done' && d !== null && d >= 1;
  });
}

/** "Hôm nay x/y đã xong": tasks due today or doing, plus those finished today. */
export function todayProgress(tasks: Task[]) {
  const today = new Date().toDateString();
  const rel = tasks.filter((t) => (t.status === 'done' ? !!t.doneAt && new Date(t.doneAt).toDateString() === today : t.status === 'doing' || (t.due ? (dueDays(t.due) ?? 1) <= 0 : false)));
  const done = rel.filter((t) => t.status === 'done').length;
  return { done, total: rel.length, pct: rel.length ? Math.round((done / rel.length) * 100) : 0 };
}

export function QuickAddTask({ placeholder = t('Thêm việc… dán link để đính kèm'), status = 'todo' as TaskStatus, autoFocus = false }) {
  const { act } = useDesk();
  const [draft, setDraft] = useState('');
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <label className="addrow" style={{ flex: 1, minWidth: 0 }}>
        <IPlus />
        <span className="sr">{t('Thêm việc mới')}</span>
        <input type="text" value={draft} autoFocus={autoFocus} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder}
          onKeyDown={(e) => { if (e.key === 'Enter' && draft.trim()) { act.addTask(draft.trim(), { status }); setDraft(''); } }} />
      </label>
      <AdvancedAddButton title={draft} status={status} onOpen={() => setDraft('')} />
    </div>
  );
}

/** Next to a quick-add box: open the "Thêm việc" dialog (every field), taking what was typed as the title. */
export function AdvancedAddButton({ title = '', status = 'todo' as TaskStatus, onOpen }: { title?: string; status?: TaskStatus; onOpen?: () => void }) {
  return (
    <button type="button" className="iconbtn" aria-label={t('Thêm việc (chi tiết)…')} title={t('Thêm việc (chi tiết)…')}
      onClick={() => { newTask({ title: title.trim(), status }); onOpen?.(); }}><ISliders size={16} /></button>
  );
}

/** The "Việc cần làm" card used by mode A (and B as a widget). */
export function TaskPanel({ style, showFilter = true }: { style?: React.CSSProperties; showFilter?: boolean }) {
  const { state } = useDesk();
  const [range, setRange] = useState<TaskRange>('today');
  const [showDone, setShowDone] = useState(false);
  if (!state) return null;
  const list = filterTasks(state.tasks, range);
  const doing = list.filter((t) => t.status === 'doing');
  const next = list.filter((t) => t.status === 'todo');
  const done = list.filter((t) => t.status === 'done');
  const prog = todayProgress(state.tasks);
  return (
    <section aria-labelledby="h-tasks" className="card" style={{ minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12, ...style }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2 id="h-tasks" className="h2">{t('Việc cần làm')}</h2>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)' }}>
            <span style={{ width: 64, height: 5, borderRadius: 999, background: 'var(--line-2)', overflow: 'hidden', display: 'block' }}>
              <span style={{ display: 'block', height: '100%', background: 'var(--cobalt)', width: prog.pct + '%' }} />
            </span>
            {t('Hôm nay {done}/{total} đã xong', { done: prog.done, total: prog.total })}
          </span>
        </div>
        {showFilter && (
          <div role="group" aria-label={t('Lọc theo thời gian')} className="seg">
            {([['today', t('Hôm nay')], ['upcoming', t('Sắp tới')], ['all', t('Tất cả')]] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={range === id} onClick={() => setRange(id)}>{label}</button>
            ))}
          </div>
        )}
      </div>
      <QuickAddTask />
      <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <GroupHeader color="#F5A524" label={t('Đang làm')} count={doing.length} />
          {doing.map((t) => <TaskRow key={t.id} task={t} />)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <GroupHeader color="#2F55D4" label={t('Tiếp theo')} count={next.length} />
          {next.map((t) => <TaskRow key={t.id} task={t} />)}
          {!next.length && <p style={{ margin: '4px 0 0 16px', fontSize: 13, color: 'var(--muted)' }}>{range === 'upcoming' ? t('Không có việc sắp tới.') : t('Trống — thêm việc ở ô bên trên.')}</p>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid var(--line-2)', paddingTop: 4 }}>
          <button type="button" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}
            style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: 0, border: 0, background: 'transparent', textAlign: 'left' }}>
            <span className="dot" style={{ background: 'var(--green)' }} />
            <span className="eyebrow" style={{ flex: 1 }}>{t('Đã xong · {n}', { n: done.length })}</span>
            <span style={{ fontSize: 13, color: 'var(--cobalt-ink)', fontWeight: 500 }}>{showDone ? t('Ẩn') : t('Hiện')}</span>
          </button>
          {showDone && done.map((t) => <TaskRow key={t.id} task={t} />)}
        </div>
      </div>
    </section>
  );
}
