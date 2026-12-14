// Nhãn (labels): the user's own tags for tasks and notes, next to the 4 fixed spaces.
//   LabelChips  — the labels of a task / note, as small coloured pills (task rows, note cards, Kanban…)
//   LabelPicker — toggle labels on a task / note, or type a new name to create one on the spot
//   LabelsPanel — Cài đặt › Nhãn: create, rename, recolour and delete labels
import { useId, useState } from 'react';
import { useDesk } from '../store';
import type { Label } from '../types';
import { LABEL_COLORS, LABEL_COLOR_IDS, DEFAULT_LABEL_COLOR, LABEL_NAME_MAX, labelColor, labelKey } from '../shared/labels.js';
import { ICheck, IPlus, ITag, ITrash } from './icons';
import { t } from '@ui/i18n';

/** The labels with these ids, in the user's label order (ids of deleted labels are skipped). */
export function useLabels(ids: string[] | undefined): Label[] {
  const { state } = useDesk();
  if (!state || !ids?.length) return [];
  return state.labels.filter((l) => ids.includes(l.id));
}

export function LabelPill({ label, style }: { label: Pick<Label, 'name' | 'color'>; style?: React.CSSProperties }) {
  const c = labelColor(label.color);
  return (
    <span className="pill label-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: 160, background: c.bg, color: c.fg, ...style }}>
      <span aria-hidden style={{ width: 6, height: 6, flex: '0 0 6px', borderRadius: '50%', background: c.dot }} />
      <span className="clamp1">{label.name}</span>
    </span>
  );
}

/** A task's / note's labels. `max` shows the first few and "+n". */
export function LabelChips({ ids, max = 4 }: { ids: string[] | undefined; max?: number }) {
  const labels = useLabels(ids);
  if (!labels.length) return null;
  const more = labels.length - max;
  return (
    <span role="list" aria-label={t('Nhãn')} style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, minWidth: 0 }}>
      {labels.slice(0, max).map((l) => <span role="listitem" key={l.id} style={{ display: 'inline-flex', minWidth: 0 }}><LabelPill label={l} /></span>)}
      {more > 0 && <span role="listitem" className="pill" title={labels.slice(max).map((l) => l.name).join(', ')} style={{ background: 'var(--line-2)', color: 'var(--ink-2)' }}>+{more}</span>}
    </span>
  );
}

/**
 * Toggle the labels of a task / note. `value` = label ids; onChange gets the new list. Typing a name that does not
 * exist yet and pressing Enter (or "Tạo") creates the label and adds it.
 */
export function LabelPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { state, act } = useDesk();
  const id = useId();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  if (!state) return null;
  const labels = state.labels;
  const toggle = (lid: string) => onChange(value.includes(lid) ? value.filter((x) => x !== lid) : [...value, lid]);
  const typed = name.trim();
  const existing = typed ? labels.find((l) => labelKey(l.name) === labelKey(typed)) : undefined;
  const add = async () => {
    if (!typed || busy) return;
    if (existing) { if (!value.includes(existing.id)) onChange([...value, existing.id]); setName(''); return; }
    setBusy(true);
    const made = await act.createLabel({ name: typed });
    setBusy(false);
    if (made) { onChange([...value, made.id]); setName(''); }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {labels.length > 0 && (
        <div role="group" aria-label={t('Nhãn')} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {labels.map((l) => {
            const on = value.includes(l.id);
            const c = labelColor(l.color);
            return (
              <button key={l.id} type="button" aria-pressed={on} onClick={() => toggle(l.id)} className="pill"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 28, padding: '0 10px', border: `1.5px solid ${on ? c.fg : 'transparent'}`, background: c.bg, color: c.fg, cursor: 'pointer' }}>
                {on ? <ICheck size={11} /> : <span aria-hidden style={{ width: 6, height: 6, borderRadius: '50%', background: c.dot }} />}
                {l.name}
              </button>
            );
          })}
        </div>
      )}
      <div className="addrow" style={{ height: 36, flex: 'none', background: '#fff' }}>
        <ITag size={14} />
        <label htmlFor={id} className="sr">{t('Nhãn mới')}</label>
        <input id={id} value={name} maxLength={LABEL_NAME_MAX} onChange={(e) => setName(e.target.value)}
          placeholder={labels.length ? t('Tìm hoặc tạo nhãn mới…') : t('Tạo nhãn đầu tiên, ví dụ “Gấp”…')}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); add(); } }} />
        {typed && (
          <button type="button" className="btn btn-sm" disabled={busy} onClick={add} style={{ height: 28 }}>
            {existing ? (value.includes(existing.id) ? t('Đã gắn') : t('Gắn “{name}”', { name: existing.name })) : t('Tạo “{name}”', { name: typed })}
          </button>
        )}
      </div>
    </div>
  );
}

function ColorSelect({ value, onChange, label }: { value: string; onChange: (c: string) => void; label: string }) {
  const c = labelColor(value);
  return (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <span aria-hidden style={{ position: 'absolute', left: 10, width: 12, height: 12, borderRadius: '50%', background: c.dot, pointerEvents: 'none' }} />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
        style={{ height: 38, padding: '0 10px 0 28px', border: '1px solid var(--line)', borderRadius: 10, background: '#fff' }}>
        {LABEL_COLOR_IDS.map((id) => <option key={id} value={id}>{LABEL_COLORS[id].name}</option>)}
      </select>
    </span>
  );
}

/** Cài đặt › Nhãn. */
export function LabelsPanel() {
  const { state, act } = useDesk();
  const nameId = useId();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(DEFAULT_LABEL_COLOR);
  const [busy, setBusy] = useState(false);
  if (!state) return null;
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    if (await act.createLabel({ name: name.trim(), color })) setName('');
    setBusy(false);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form className="card" onSubmit={add} aria-labelledby="lbl-new-h" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 id="lbl-new-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Thêm nhãn')}</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <label htmlFor={nameId} className="sr">{t('Tên nhãn')}</label>
          <input id={nameId} value={name} maxLength={LABEL_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={t('Tên nhãn, ví dụ “Gấp”, “Khách A”…')}
            style={{ flex: '1 1 220px', minWidth: 0, height: 38, padding: '0 12px', border: '1px solid var(--line)', borderRadius: 10 }} />
          <ColorSelect value={color} onChange={setColor} label={t('Màu nhãn mới')} />
          <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}><IPlus size={15} />{t('Thêm nhãn')}</button>
        </div>
        {name.trim() && <span style={{ fontSize: 13, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>{t('Xem trước:')} <LabelPill label={{ name: name.trim(), color }} /></span>}
      </form>

      <section className="card" aria-labelledby="lbl-list-h" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h2 id="lbl-list-h" style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 600 }}>{t('Nhãn của bạn · {n}', { n: state.labels.length })}</h2>
        {!state.labels.length && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>{t('Chưa có nhãn. Tạo nhãn ở trên, hoặc gõ tên nhãn mới khi sửa việc / ghi chú.')}</p>}
        {state.labels.map((l) => <LabelRow key={l.id + l.name + l.color} label={l} />)}
      </section>
    </div>
  );
}

function LabelRow({ label }: { label: Label }) {
  const { state, act } = useDesk();
  const [name, setName] = useState(label.name);
  const [confirm, setConfirm] = useState(false);
  const tasks = state?.tasks.filter((x) => x.labels.includes(label.id)).length || 0;
  const notes = state?.notes.filter((x) => x.labels.includes(label.id)).length || 0;
  const rename = async () => {
    const v = name.trim();
    if (!v || v === label.name) { setName(label.name); return; }
    if (!(await act.updateLabel(label.id, { name: v }))) setName(label.name);
  };
  return (
    <div className="row" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 52, padding: '4px 6px' }}>
      <ColorSelect value={label.color} onChange={(c) => act.updateLabel(label.id, { color: c })} label={t('Màu nhãn {name}', { name: label.name })} />
      <input value={name} maxLength={LABEL_NAME_MAX} aria-label={t('Tên nhãn {name}', { name: label.name })} onChange={(e) => setName(e.target.value)} onBlur={rename}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } if (e.key === 'Escape') setName(label.name); }}
        style={{ flex: '1 1 180px', minWidth: 0, height: 38, padding: '0 12px', border: '1px solid var(--line)', borderRadius: 10, fontWeight: 500 }} />
      <span style={{ fontSize: 13, color: 'var(--muted)', minWidth: 120 }}>{t('{tasks} việc · {notes} ghi chú', { tasks, notes })}</span>
      {confirm ? (
        <span role="group" aria-label={t('Xoá nhãn {name}?', { name: label.name })} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 13 }}>{tasks + notes ? t('Gỡ khỏi {n} mục và xoá?', { n: tasks + notes }) : t('Xoá nhãn?')}</span>
          <button type="button" className="btn btn-sm" style={{ color: '#B42318' }} onClick={() => act.deleteLabel(label.id)}>{t('Xoá')}</button>
          <button type="button" className="btn btn-sm" autoFocus onClick={() => setConfirm(false)}>{t('Hủy')}</button>
        </span>
      ) : (
        <button type="button" className="iconbtn" aria-label={t('Xoá nhãn {name}', { name: label.name })} onClick={() => setConfirm(true)}><ITrash /></button>
      )}
    </div>
  );
}
