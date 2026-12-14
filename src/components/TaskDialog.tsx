// The task dialog — edit a task (from a row, search, Kanban cards, the free desk…) or add one with every field
// (from the "Thêm chi tiết" button next to quick add): title, status, space, due, priority, small steps, links.
// Also hosts the global note editor. Window events: "desk-open-task" / "desk-open-note" (id in event.detail),
// "desk-new-task" (initial fields in event.detail).
import { useEffect, useRef, useState } from 'react';
import { useDesk, type TaskDraft } from '../store';
import type { Link, Task } from '../types';
import { SPACES, SPACE_IDS, parseLink } from '../shared/links.js';
import { ICheck, IClose, ITarget, ITrash, IPlus } from './icons';
import { LinkChip } from './Tasks';
import { NoteEditor } from './Notes';
import { LinkEditor, type LinkTarget } from './LinkEditor';
import { LabelPicker } from './Labels';
import { t } from '@ui/i18n';
import { useFocusTrap } from '@ui/focusTrap';

export const openTask = (id: string) => window.dispatchEvent(new CustomEvent('desk-open-task', { detail: id }));
export const openNote = (id: string) => window.dispatchEvent(new CustomEvent('desk-open-note', { detail: id }));
/** Open the "Thêm việc" dialog (all fields), prefilled with what was typed so far. */
export const newTask = (init: Partial<TaskDraft> = {}) => window.dispatchEvent(new CustomEvent('desk-new-task', { detail: init }));

const draftOf = (task: Task): TaskDraft => ({
  title: task.title, status: task.status, space: task.space, due: task.due, priority: task.priority, labels: [...task.labels],
  steps: task.steps.map((s) => ({ ...s })), links: task.links.map((l) => ({ ...l })),
});
const EMPTY: TaskDraft = { title: '', status: 'todo', space: 'me', due: null, priority: false, labels: [], steps: [], links: [] };
const dueInput = (due: string | null) => (due ? (due.length > 10 ? due : due + 'T09:00') : '');

/**
 * One dialog for editing a task and for adding one with every field. Changes stay in a draft until "Lưu" /
 * "Thêm việc" (Ctrl+Enter); "Hủy" / Esc / clicking outside drops them.
 */
function TaskForm({ task, init, onClose }: { task?: Task; init?: Partial<TaskDraft>; onClose: () => void }) {
  const { act, go } = useDesk();
  const [d, setD] = useState<TaskDraft>(() => (task ? draftOf(task) : { ...EMPTY, ...init }));
  const [step, setStep] = useState('');
  const [link, setLink] = useState('');
  const [linkErr, setLinkErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusTrap(formRef);
  const set = (p: Partial<TaskDraft>) => setD((x) => ({ ...x, ...p }));
  const ok = d.title.trim().length > 0;
  const save = async () => {
    if (!ok || busy) { if (!ok) titleRef.current?.focus(); return; }
    setBusy(true);
    const done = await act.saveTask({ ...d, title: d.title.trim() }, task);
    setBusy(false);
    if (done) onClose();
  };
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  });
  useEffect(() => { titleRef.current?.focus(); }, []);
  const addStep = () => { if (step.trim()) { set({ steps: [...d.steps, { id: '', label: step.trim(), done: false }] }); setStep(''); } };
  const addLink = () => {
    const lk = parseLink(link.trim());
    if (!lk) { setLinkErr(true); return; }
    set({ links: [...d.links, lk as Link] }); setLink('');
  };
  const lbl: React.CSSProperties = { fontSize: 12, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--muted)' };
  const name = task ? t('Sửa việc') : t('Thêm việc');
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '8vh 16px 16px' }}>
      <form ref={formRef} role="dialog" aria-modal="true" aria-label={name} className="scroll" onSubmit={(e) => { e.preventDefault(); save(); }}
        style={{ width: 560, maxWidth: '100%', maxHeight: '84vh', background: '#fff', borderRadius: 20, padding: 20, boxShadow: '0 24px 64px rgba(10,10,14,.35)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="eyebrow" style={{ flex: 1 }}>{name}</span>
          {task && task.status !== 'done' && (
            <button type="button" className="btn btn-sm" onClick={() => { act.focus('start', { taskId: task.id }); onClose(); go({ page: 'focus' }); }}>
              <ITarget size={15} style={{ color: '#D9801A' }} />{t('Tập trung')}
            </button>
          )}
          {task && <button type="button" className="iconbtn" aria-label={t('Xóa việc')} onClick={() => { act.deleteTask(task.id); onClose(); }}><ITrash /></button>}
          <button type="button" className="iconbtn" aria-label={t('Đóng')} onClick={onClose}><IClose /></button>
        </div>
        <input ref={titleRef} value={d.title} onChange={(e) => set({ title: e.target.value })} aria-label={t('Tên việc')} placeholder={t('Tên việc…')} required
          style={{ fontSize: 18, fontWeight: 600, border: '1px solid var(--line)', borderRadius: 10, padding: '8px 12px', outline: 'none' }} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={lbl}>{t('Trạng thái')}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="group" aria-label={t('Trạng thái')}>
            {([['todo', t('Tiếp theo')], ['doing', t('Đang làm')], ['done', t('Đã xong')]] as const).map(([id, label]) => (
              <button key={id} type="button" className="filter" aria-pressed={d.status === id} onClick={() => set({ status: id })}>{label}</button>
            ))}
          </div>
        </div>

        <div className="task-dialog-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={lbl}>{t('Hạn')}</span>
            <input type="datetime-local" value={dueInput(d.due)} onChange={(e) => set({ due: e.target.value || null })}
              style={{ height: 38, minWidth: 0, width: '100%', border: '1px solid var(--line)', borderRadius: 10, padding: '0 10px' }} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, alignSelf: 'end', height: 38 }}>
            <input type="checkbox" checked={d.priority} onChange={(e) => set({ priority: e.target.checked })} style={{ width: 18, height: 18, accentColor: '#B42318' }} />
            {t('Ưu tiên')}
          </label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={lbl}>{t('Không gian')}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="group" aria-label={t('Không gian')}>
            {SPACE_IDS.map((id: string) => {
              const sp = SPACES[id as keyof typeof SPACES];
              return <button key={id} type="button" aria-pressed={d.space === id} onClick={() => set({ space: id as Task['space'] })} className="pill"
                style={{ height: 28, padding: '0 12px', border: `1.5px solid ${d.space === id ? sp.fg : 'transparent'}`, background: sp.bg, color: sp.fg }}>{sp.label}</button>;
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={lbl}>{t('Nhãn')}</span>
          <LabelPicker value={d.labels} onChange={(labels) => set({ labels })} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={lbl}>{t('Các bước nhỏ · {done}/{total}', { done: d.steps.filter((s) => s.done).length, total: d.steps.length })}</span>
          {d.steps.map((s, i) => (
            <div key={s.id || 'new' + i} className="row" style={{ display: 'flex', alignItems: 'center' }}>
              <button type="button" className="check" style={{ width: 36, height: 36, flex: '0 0 36px' }} aria-pressed={s.done} aria-label={s.label}
                onClick={() => set({ steps: d.steps.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })}>
                <span className={'box' + (s.done ? ' on' : '')} style={{ width: 18, height: 18 }}>{s.done && <ICheck size={12} />}</span>
              </button>
              <span style={{ flex: 1, color: s.done ? 'var(--muted)' : undefined, textDecoration: s.done ? 'line-through' : undefined }}>{s.label}</span>
              <button type="button" className="iconbtn row-tools" style={{ width: 28, height: 28 }} aria-label={t('Xóa bước {label}', { label: s.label })}
                onClick={() => set({ steps: d.steps.filter((_, j) => j !== i) })}><IClose size={14} /></button>
            </div>
          ))}
          <label className="addrow" style={{ height: 38, flex: 'none' }}>
            <IPlus size={15} /><span className="sr">{t('Thêm bước')}</span>
            <input value={step} onChange={(e) => setStep(e.target.value)} placeholder={t('Thêm bước nhỏ…')}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); addStep(); } }} />
          </label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={lbl}>{t('Link đính kèm')}</span>
          {d.links.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {d.links.map((l, i) => (
                <span key={l.id || l.url + i} className="row" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                  <LinkChip link={l} />
                  <button type="button" className="iconbtn" style={{ width: 24, height: 24 }} aria-label={t('Bỏ link {title}', { title: l.title })}
                    onClick={() => set({ links: d.links.filter((_, j) => j !== i) })}><IClose size={13} /></button>
                </span>
              ))}
            </div>
          )}
          <label className="addrow" style={{ height: 38, flex: 'none', borderColor: linkErr ? '#B42318' : undefined }}>
            <IPlus size={15} /><span className="sr">{t('Đính kèm link')}</span>
            <input value={link} onChange={(e) => { setLink(e.target.value); setLinkErr(false); }} placeholder={t('Dán link, thư mục hoặc URI ứng dụng…')}
              aria-invalid={linkErr || undefined} aria-describedby={linkErr ? 'tf-link-err' : undefined}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (link.trim()) addLink(); } }} />
          </label>
          {linkErr && <span id="tf-link-err" role="alert" style={{ fontSize: 12, color: '#B42318' }}>{t('Không nhận ra URL, thư mục hay URI ứng dụng')}</span>}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, paddingTop: 4, borderTop: '1px solid var(--line-2)' }}>
          <span style={{ marginRight: 'auto', fontSize: 12, color: 'var(--muted)' }}>{t('Ctrl+Enter để lưu')}</span>
          <button type="button" className="btn" onClick={onClose}>{t('Hủy')}</button>
          <button type="submit" className="btn btn-primary" disabled={!ok || busy}>{task ? t('Lưu') : t('Thêm việc')}</button>
        </div>
      </form>
    </div>
  );
}

/** Mount once (App): shows the task dialog / note editor when asked through window events. */
export function GlobalDialogs() {
  const { state } = useDesk();
  const [taskId, setTaskId] = useState<string | null>(null);
  const [newInit, setNewInit] = useState<Partial<TaskDraft> | null>(null);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [linkTarget, setLinkTarget] = useState<LinkTarget | null>(null);
  useEffect(() => {
    const t = (e: Event) => setTaskId((e as CustomEvent<string>).detail);
    const n = (e: Event) => setNoteId((e as CustomEvent<string>).detail);
    const nt = (e: Event) => setNewInit((e as CustomEvent<Partial<TaskDraft>>).detail || {});
    window.addEventListener('desk-new-task', nt);
    const l = (e: Event) => setLinkTarget((e as CustomEvent<LinkTarget>).detail);
    window.addEventListener('desk-open-task', t);
    window.addEventListener('desk-open-note', n);
    window.addEventListener('desk-edit-link', l);
    return () => { window.removeEventListener('desk-open-task', t); window.removeEventListener('desk-open-note', n); window.removeEventListener('desk-edit-link', l); window.removeEventListener('desk-new-task', nt); };
  }, []);
  const task = taskId ? state?.tasks.find((t) => t.id === taskId) : null;
  const note = noteId ? state?.notes.find((n) => n.id === noteId) : null;
  return (
    <>
      {task && <TaskForm key={task.id} task={task} onClose={() => setTaskId(null)} />}
      {newInit && <TaskForm init={newInit} onClose={() => setNewInit(null)} />}
      {note && <NoteEditor note={note} onClose={() => setNoteId(null)} />}
      {linkTarget && <LinkEditor key={linkTarget.kind + linkTarget.id} target={linkTarget} onClose={() => setLinkTarget(null)} />}
    </>
  );
}
