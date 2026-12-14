// Notes: quick capture, note cards (coloured by space), and a small editor dialog.
import { useEffect, useRef, useState } from 'react';
import { useDesk } from '../store';
import type { Note } from '../types';
import { space, SPACES, SPACE_IDS, parseLink } from '../shared/links.js';
import { ago } from '../shared/dates.js';
import { IPen, IPin, ITrash, IClose, IPlus } from './icons';
import { LinkChip } from './Tasks';
import { LabelChips, LabelPicker } from './Labels';
import { t } from '@ui/i18n';
import { useFocusTrap } from '@ui/focusTrap';

export function QuickNote({ placeholder = t('Ghi nhanh một ý, dán link…') }: { placeholder?: string }) {
  const { act } = useDesk();
  const [draft, setDraft] = useState('');
  return (
    <label className="addrow solid">
      <IPen />
      <span className="sr">{t('Ghi nhanh')}</span>
      <input type="text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder}
        onKeyDown={(e) => { if (e.key === 'Enter' && draft.trim()) { act.addNote(draft.trim()); setDraft(''); } }} />
    </label>
  );
}

export function NoteCard({ note, onOpen, lines = 2, style }: { note: Note; onOpen?: (n: Note) => void; lines?: 2 | 3; style?: React.CSSProperties }) {
  const s = space(note.space);
  return (
    <article style={{ minHeight: 0, overflow: 'hidden', padding: 14, borderRadius: 14, border: '1px solid var(--line-2)', background: s.paper, display: 'flex', flexDirection: 'column', gap: 6, ...style }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
        <h3 className="clamp2" style={{ flex: 1, margin: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>
          {onOpen ? (
            <button type="button" onClick={() => onOpen(note)} style={{ all: 'unset', cursor: 'pointer' }} aria-label={t('Mở ghi chú {title}', { title: note.title })}>{note.title}</button>
          ) : note.title}
        </h3>
        {note.pinned && <IPin role="img" aria-label={t('Đã ghim')} aria-hidden={false} style={{ flex: '0 0 14px', marginTop: 3, color: 'var(--muted)' }} />}
      </div>
      {note.body && <p className={lines === 3 ? 'clamp3' : 'clamp2'} style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--ink-3)', whiteSpace: 'pre-line' }}>{note.body}</p>}
      {note.links.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {note.links.map((l) => <LinkChip key={l.id || l.url} link={l} />)}
        </div>
      )}
      <LabelChips ids={note.labels} max={3} />
      <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--muted)' }}>
        <span style={{ width: 8, height: 8, borderRadius: 2, background: s.dot }} />
        <span style={{ flex: 1 }}>{s.label}</span>
        <span>{ago(note.updatedAt)}</span>
      </div>
    </article>
  );
}

export function NoteEditor({ note, onClose }: { note: Note; onClose: () => void }) {
  const { act } = useDesk();
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [link, setLink] = useState('');
  const [linkErr, setLinkErr] = useState(false);
  const addLink = () => {
    const lk = parseLink(link);
    if (!lk) { setLinkErr(!!link.trim()); return; }
    act.attachNoteLink(note.id, { url: lk.url, title: lk.title, domain: lk.domain, type: lk.type });
    setLink('');
    setLinkErr(false);
  };
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref);
  const save = () => {
    if (title !== note.title || body !== note.body) act.updateNote(note.id, { title: title.trim() || note.title, body });
    onClose();
  };
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') save(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  });
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) save(); }} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '10vh' }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={t('Sửa ghi chú')} style={{ width: 'min(560px, calc(100vw - 32px))', background: space(note.space).paper, borderRadius: 20, padding: 20, boxShadow: '0 24px 64px rgba(10,10,14,.35)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label={t('Tiêu đề')} autoFocus style={{ flex: 1, fontSize: 18, fontWeight: 600, border: 0, outline: 'none', background: 'transparent' }} />
          <button type="button" className="iconbtn" aria-pressed={note.pinned} aria-label={note.pinned ? t('Bỏ ghim') : t('Ghim')} title={note.pinned ? t('Bỏ ghim') : t('Ghim')} onClick={() => act.updateNote(note.id, { pinned: !note.pinned })} style={{ color: note.pinned ? 'var(--ink)' : undefined }}><IPin /></button>
          <button type="button" className="iconbtn" aria-label={t('Xóa ghi chú')} onClick={() => { act.deleteNote(note.id); onClose(); }}><ITrash /></button>
          <button type="button" className="iconbtn" aria-label={t('Đóng')} onClick={save}><IClose /></button>
        </div>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} aria-label={t('Nội dung')} rows={8} placeholder={t('Nội dung…')}
          style={{ width: '100%', resize: 'vertical', border: '1px solid var(--line)', borderRadius: 12, padding: 12, background: '#fff', outline: 'none', lineHeight: 1.6 }} />
        {note.links.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{note.links.map((l) => <span key={l.id} className="row"><LinkChip link={l} onRemove={() => act.removeLink(l.id!)} /></span>)}</div>}
        <label className="addrow" style={{ height: 38, flex: 'none', background: '#fff' }}>
          <IPlus size={15} /><span className="sr">{t('Thêm link')}</span>
          <input value={link} onChange={(e) => { setLink(e.target.value); setLinkErr(false); }} placeholder={t('Thêm link: dán URL, thư mục hoặc URI ứng dụng rồi Enter')}
            aria-invalid={linkErr} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }} />
        </label>
        {linkErr && <span role="alert" style={{ marginTop: -6, fontSize: 13, color: '#A12020' }}>{t('Không nhận ra URL, thư mục hay URI ứng dụng.')}</span>}
        <div role="group" aria-label={t('Không gian')} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {SPACE_IDS.map((id: string) => {
            const sp = SPACES[id as keyof typeof SPACES];
            return (
              <button key={id} type="button" aria-pressed={note.space === id} onClick={() => act.updateNote(note.id, { space: id as Note['space'] })}
                className="pill" style={{ height: 28, padding: '0 12px', border: `1.5px solid ${note.space === id ? sp.fg : 'transparent'}`, background: sp.bg, color: sp.fg }}>{sp.label}</button>
            );
          })}
        </div>
        <LabelPicker value={note.labels} onChange={(labels) => act.updateNote(note.id, { labels })} />
      </div>
    </div>
  );
}

/** "Ghi chú" card of mode A: quick note + grid of the latest notes. */
export function NotesPanel({ max = 6, columns = 2, style }: { max?: number; columns?: number; style?: React.CSSProperties }) {
  const { state, openSearch } = useDesk();
  const [open, setOpen] = useState<Note | null>(null);
  if (!state) return null;
  const notes = state.notes.slice(0, max);
  const current = open ? state.notes.find((n) => n.id === open.id) || null : null;
  const rows = Math.max(1, Math.ceil(notes.length / columns));
  return (
    <section aria-labelledby="h-notes" className="card" style={{ minHeight: 0, padding: '18px 20px 20px', display: 'flex', flexDirection: 'column', gap: 12, ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <h2 id="h-notes" className="h2">{t('Ghi chú')}</h2>
        <button type="button" onClick={() => openSearch('')} style={{ border: 0, background: 'transparent', fontSize: 13, fontWeight: 500, color: 'var(--cobalt-ink)' }}>{t('Tất cả {n}', { n: state.notes.length })}</button>
      </div>
      <QuickNote />
      <div className="scroll notes-grid" style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(120px, 1fr))`, gap: 12 }}>
        {notes.map((n) => <NoteCard key={n.id} note={n} onOpen={setOpen} />)}
        {!notes.length && <p style={{ color: 'var(--muted)', fontSize: 13 }}>{t('Chưa có ghi chú.')}</p>}
      </div>
      {current && <NoteEditor note={current} onClose={() => setOpen(null)} />}
    </section>
  );
}
