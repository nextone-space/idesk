// B — bodies of the widgets (focus, tasks, notes, shortcuts). The frame/grid lives in ModeB.tsx.
import { useDesk, useFocusClock, useFocusTask } from '../store';
import { TaskRow, QuickAddTask, SpacePill } from '../components/Tasks';
import { NoteCard, QuickNote } from '../components/Notes';
import { Shortcuts } from '../components/Shortcuts';
import { openNote } from '../components/TaskDialog';
import { ICheck } from '../components/icons';
import { t } from '@ui/i18n';

export function FocusBody() {
  const { state, act, go } = useDesk();
  const clock = useFocusClock();
  const task = useFocusTask();
  if (!state) return null;
  const stepsDone = task?.steps.filter((s) => s.done).length ?? 0;
  const ghost: React.CSSProperties = { height: 44, padding: '0 14px', display: 'flex', alignItems: 'center', gap: 6, border: '1px solid #3A3C44', borderRadius: 12, background: 'transparent', color: '#fff', fontWeight: 500, textDecoration: 'none', whiteSpace: 'nowrap' };
  return (
    <div className="dark" style={{ flex: 1, minHeight: 0, display: 'flex', flexWrap: 'wrap', alignContent: 'space-between', gap: 16, overflow: 'auto' }}>
      <div style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="clamp2" style={{ fontSize: 22, fontWeight: 600, lineHeight: 1.3 }}>
          {task ? task.title : t('Chưa chọn việc — bấm ⋯ ở một việc để tập trung')}
        </span>
        {task && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 12 }}>
            <SpacePill id={task.space} dark />
            {task.steps.length > 0 && <span style={{ padding: '2px 10px', borderRadius: 999, background: '#2A2B31', color: '#D5D6DC' }}>{t('{done}/{total} bước', { done: stepsDone, total: task.steps.length })}</span>}
          </div>
        )}
      </div>
      <span className="tabnum" role="timer" aria-label={t('Còn {time}', { time: clock.text })} style={{ fontSize: 56, fontWeight: 600, lineHeight: 1, letterSpacing: '-0.02em' }}>{clock.text}</span>
      <div style={{ flex: '1 1 100%', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" disabled={!task} onClick={() => act.focus(clock.running ? 'pause' : 'resume')}
          style={{ height: 44, padding: '0 18px', border: 0, borderRadius: 12, background: '#F5A524', color: '#18191D', fontWeight: 600, opacity: task ? 1 : 0.5 }}>
          {clock.running ? t('Tạm dừng') : t('Tiếp tục')}
        </button>
        <button type="button" disabled={!task} onClick={() => act.focus('finish')} aria-label={t('Xong việc này')} title={t('Xong việc này')} style={{ ...ghost, opacity: task ? 1 : 0.5 }}>
          <ICheck size={16} sw={2.4} />
        </button>
        <button type="button" onClick={() => act.focus('add5')} style={ghost}>{t('+5 phút')}</button>
        <a href="#/focus" onClick={(e) => { e.preventDefault(); go({ page: 'focus' }); }} style={ghost}>{t('Toàn màn hình')}</a>
      </div>
    </div>
  );
}

export function TasksBody() {
  const { state } = useDesk();
  if (!state) return null;
  const today = new Date().toDateString();
  const doing = state.tasks.filter((tk) => tk.status === 'doing');
  const todo = state.tasks.filter((tk) => tk.status === 'todo');
  const doneToday = state.tasks.filter((tk) => tk.status === 'done' && !!tk.doneAt && new Date(tk.doneAt).toDateString() === today);
  const list = [...doing, ...todo, ...doneToday];
  return (
    <>
      <QuickAddTask />
      <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {list.map((tk) => <TaskRow key={tk.id} task={tk} compact />)}
        {!list.length && <p style={{ margin: '4px 0', fontSize: 13, color: 'var(--muted)' }}>{t('Trống — thêm việc ở ô bên trên.')}</p>}
      </div>
    </>
  );
}

export function NotesBody() {
  const { state } = useDesk();
  if (!state) return null;
  return (
    <>
      <QuickNote />
      <div className="scroll" style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gridAutoRows: 156, gap: 10, alignContent: 'start' }}>
        {state.notes.map((n) => <NoteCard key={n.id} note={n} onOpen={(x) => openNote(x.id)} style={{ padding: 12, borderRadius: 12, gap: 4 }} />)}
        {!state.notes.length && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>{t('Chưa có ghi chú.')}</p>}
      </div>
    </>
  );
}

export function LinksBody() {
  return (
    <div className="scroll" style={{ flex: 1 }}>
      <Shortcuts variant="list" showTitle={false} />
    </div>
  );
}
