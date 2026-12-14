// C — the "Hôm nay" cards under the command box: Đang tập trung (dark), Việc còn lại, Ghi chú gần đây.
import { useState } from 'react';
import { useDesk, useFocusClock, useFocusTask } from '../store';
import type { Task } from '../types';
import { space } from '../shared/links.js';
import { dueDays, dueLabel } from '../shared/dates.js';
import { LinkChip } from '../components/Tasks';
import { openNote, openTask } from '../components/TaskDialog';
import { ICheck, IPause, IPlay } from '../components/icons';
import { t } from '@ui/i18n';

const cardBase: React.CSSProperties = { borderRadius: 20, padding: 18, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' };
const titleBtn: React.CSSProperties = { all: 'unset', cursor: 'pointer', display: 'block', maxWidth: '100%' };

export function CFocusCard() {
  const { act, go } = useDesk();
  const clock = useFocusClock();
  const task = useFocusTask();
  const pct = clock.total ? Math.round(((clock.total - clock.secs) / clock.total) * 100) : 0;
  return (
    <section aria-label={t('Đang tập trung')} className="dark" style={{ ...cardBase, background: 'var(--dark)', color: '#fff', gap: 10 }}>
      <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#C9CBD2' }}>{t('Đang tập trung')}</span>
      <span className="clamp3" style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.35 }}>
        {task ? task.title : t('Chưa chọn việc để tập trung')}
      </span>
      <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
        <span className="tabnum" role="timer" aria-label={t('Còn {time}', { time: clock.text })} style={{ fontSize: 44, fontWeight: 600, lineHeight: 1 }}>{clock.text}</span>
        <button type="button" onClick={() => act.focus(clock.running ? 'pause' : 'resume')} disabled={!task} aria-label={clock.running ? t('Tạm dừng') : t('Tiếp tục')}
          style={{ width: 40, height: 40, flex: '0 0 40px', border: 0, borderRadius: 12, background: '#fff', color: 'var(--dark)', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: task ? 1 : 0.5 }}>
          {clock.running ? <IPause /> : <IPlay />}
        </button>
      </div>
      <div role="progressbar" aria-label={t('Tiến độ phiên')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} style={{ height: 5, borderRadius: 999, background: '#2E3036', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--amber)' }} />
      </div>
      <a href="#/focus" onClick={(e) => { e.preventDefault(); go({ page: 'focus' }); }} style={{ color: '#fff', fontSize: 13, fontWeight: 600, alignSelf: 'flex-start' }}>{t('Vào chế độ Focus')}</a>
    </section>
  );
}

function rank(task: Task) {
  if (task.status === 'doing') return -1e6;
  const d = task.due ? dueDays(task.due) : null;
  return d === null ? 1e5 : d * 10 + (task.due && task.due.includes('T') ? 0 : 5);
}

export function CTasksCard() {
  const { state, act } = useDesk();
  // Tasks ticked here stay visible (struck through) until the page changes, like in the design.
  const [ticked, setTicked] = useState<string[]>([]);
  if (!state) return null;
  const open = state.tasks.filter((tk) => tk.status !== 'done');
  const list = state.tasks
    .filter((tk) => tk.status !== 'done' || ticked.includes(tk.id))
    .slice()
    .sort((a, b) => rank(a) - rank(b) || a.pos - b.pos);
  const toggle = (task: Task) => {
    if (task.status !== 'done') setTicked((x) => [...x, task.id]);
    act.toggleTask(task.id);
  };
  return (
    <section aria-labelledby="c-tasks" style={{ ...cardBase, background: '#fff', border: '1px solid #E1DED5', gap: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <h3 id="c-tasks" style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t('Việc còn lại')}</h3>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>{open.length}</span>
      </div>
      <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', margin: '0 -6px', padding: '0 6px' }}>
        {!list.length && <p style={{ margin: 0, padding: '12px 0', color: 'var(--muted)', fontSize: 13 }}>{t('Hết việc rồi. Gõ vào ô trên để tạo việc mới.')}</p>}
        {list.map((task) => {
          const done = task.status === 'done';
          const overdue = !done && task.due && (dueDays(task.due) ?? 0) < 0;
          return (
            <div key={task.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 4, minHeight: 44, flex: '0 0 auto' }}>
              <button type="button" onClick={() => toggle(task)} aria-label={done ? t('Bỏ đánh dấu hoàn thành: {title}', { title: task.title }) : t('Đánh dấu hoàn thành: {title}', { title: task.title })} aria-pressed={done}
                style={{ width: 36, height: 44, flex: '0 0 36px', border: 0, padding: 0, background: 'transparent', display: 'flex', alignItems: 'center' }}>
                <span style={{ width: 18, height: 18, borderRadius: 5, border: `1.5px solid ${done ? 'var(--green)' : '#ABA89E'}`, background: done ? 'var(--green)' : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {done && <ICheck size={12} />}
                </span>
              </button>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3, paddingTop: 4 }}>
                <button type="button" onClick={() => openTask(task.id)} className="clamp1" title={task.title}
                  style={{ ...titleBtn, fontSize: 14, fontWeight: 500, color: done ? 'var(--muted)' : 'var(--ink)', textDecoration: done ? 'line-through' : 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {task.title}
                </button>
                <span style={{ fontSize: 12, color: overdue ? '#B42318' : 'var(--muted)' }}>{task.status === 'doing' ? t('Đang làm · {due}', { due: dueLabel(task.due) }) : dueLabel(task.due)}</span>
                {task.links.length > 0 && (
                  <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '4px 0 2px' }}>
                    {task.links.map((l) => <LinkChip key={l.id || l.url} link={l} />)}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function CNotesCard() {
  const { state } = useDesk();
  if (!state) return null;
  const recent = state.notes.slice().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 3);
  return (
    <section aria-labelledby="c-notes" style={{ ...cardBase, background: '#fff', border: '1px solid #E1DED5', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 id="c-notes" style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t('Ghi chú gần đây')}</h3>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>{state.notes.length}</span>
      </div>
      <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {!recent.length && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>{t('Chưa có ghi chú. Chọn “+ Ghi chú” ở ô trên để ghi lại một ý.')}</p>}
        {recent.map((n) => (
          <article key={n.id} style={{ flex: '0 0 auto', padding: '10px 12px', borderRadius: 12, background: space(n.space).paper, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
            <h4 style={{ margin: 0, fontSize: 14, fontWeight: 600, maxWidth: '100%' }}>
              <button type="button" onClick={() => openNote(n.id)} className="clamp1" style={{ ...titleBtn, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.title}</button>
            </h4>
            {n.body && <p className="clamp2" style={{ margin: 0, fontSize: 13, color: 'var(--ink-3)' }}>{n.body}</p>}
            {n.links[0] && <span style={{ marginTop: 6, maxWidth: '100%', display: 'flex' }}><LinkChip link={n.links[0]} /></span>}
          </article>
        ))}
      </div>
    </section>
  );
}
