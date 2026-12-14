// ⌘K quick search over tasks, notes, links (attached + shortcuts) and assistant messages. Accent-insensitive.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDesk, canAssistant } from '../store';
import { matches, space, SHORTCUT_LOOK } from '../shared/links.js';
import { dueLabel, ago } from '../shared/dates.js';
import { t, tx } from '@ui/i18n';
import { useFocusTrap } from '@ui/focusTrap';
import { IChat, ILink, INote, IPlus, ISearch, ITask } from './icons';

type Kind = 'task' | 'note' | 'link' | 'chat';
interface Item { kind: Kind; key: string; title: string; sub: string; open: () => void }

const ORDER: Kind[] = ['task', 'note', 'link', 'chat'];
const LABEL: Record<Kind, string> = { task: tx('Việc'), note: tx('Ghi chú'), link: tx('Liên kết'), chat: tx('Hội thoại') };
const ICON: Record<Kind, [string, string]> = { task: ['#E8EEFD', '#2346B8'], note: ['#FDEFD9', '#8A4A06'], link: ['#E2F3E8', '#1D6B3C'], chat: ['#EFEAFC', '#5735B0'] };

export function SearchDialog() {
  const { state, search, closeSearch, act, setAssistantOpen, toast, setShortcutsOpen } = useDesk();
  const [q, setQ] = useState(search.query);
  const [filter, setFilter] = useState<'all' | Kind>('all');
  const [sel, setSel] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, { active: search.open });

  useEffect(() => { if (search.open) { setQ(search.query); setSel(0); setFilter('all'); } }, [search.open, search.query]);

  const items = useMemo<Item[]>(() => {
    if (!state) return [];
    const out: Item[] = [];
    // Labels show as "#Gấp" in the second line, so searching a label's name (or "#Gấp") finds its tasks and notes.
    const names = new Map(state.labels.map((l) => [l.id, l.name]));
    const tags = (ids: string[]) => ids.map((id) => names.get(id)).filter(Boolean).map((n) => '#' + n).join(' ');
    for (const task of state.tasks) {
      out.push({ kind: 'task', key: 't' + task.id, title: task.title, sub: [space(task.space).label, dueLabel(task.due), task.priority ? t('Ưu tiên') : '', task.status === 'done' ? t('Đã xong') : '', tags(task.labels)].filter(Boolean).join(' · '),
        open: () => { closeSearch(); window.dispatchEvent(new CustomEvent('desk-open-task', { detail: task.id })); } });
      for (const l of task.links) out.push({ kind: 'link', key: 'tl' + (l.id || l.url) + task.id, title: l.title, sub: t('{domain} · trong việc “{title}”', { domain: l.domain, title: task.title }), open: () => { closeSearch(); act.openShortcut({ id: '', type: l.type || 'web', uri: l.url }); } });
    }
    for (const n of state.notes) {
      out.push({ kind: 'note', key: 'n' + n.id, title: n.title, sub: `${n.body ? '“' + n.body.slice(0, 60) + (n.body.length > 60 ? '…' : '') + '” · ' : ''}${space(n.space).label} · ${ago(n.updatedAt)}${n.labels.length ? ' · ' + tags(n.labels) : ''}`,
        open: () => { closeSearch(); window.dispatchEvent(new CustomEvent('desk-open-note', { detail: n.id })); } });
      for (const l of n.links) out.push({ kind: 'link', key: 'nl' + (l.id || l.url) + n.id, title: l.title, sub: t('{domain} · trong ghi chú “{title}”', { domain: l.domain, title: n.title }), open: () => { closeSearch(); act.openShortcut({ id: '', type: l.type || 'web', uri: l.url }); } });
    }
    for (const s of state.shortcuts) {
      out.push({ kind: 'link', key: 's' + s.id, title: s.name, sub: t('Lối tắt · {type} · {address}', { type: SHORTCUT_LOOK[s.type].label.toLowerCase(), address: s.display }), open: () => { closeSearch(); act.openShortcut(s); } });
    }
    for (const m of state.messages) {
      if (m.role !== 'user' || m.id.startsWith('tmp')) continue;
      out.push({ kind: 'chat', key: 'm' + m.id, title: m.text, sub: t('Hội thoại với trợ lý · {ago}', { ago: ago(m.createdAt) }), open: () => { closeSearch(); setAssistantOpen(true); } });
    }
    return out;
  }, [state, act, closeSearch, setAssistantOpen]);

  const matched = useMemo(() => (q.trim() ? items.filter((it) => matches(q, it.title, it.sub)) : items.filter((it) => it.kind !== 'chat').slice(0, 40)), [items, q]);
  const counts: Record<string, number> = { all: matched.length };
  ORDER.forEach((k) => { counts[k] = matched.filter((m) => m.kind === k).length; });
  const shown = matched.filter((m) => filter === 'all' || m.kind === filter).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)).slice(0, 60);
  const cur = Math.min(sel, Math.max(shown.length - 1, 0));

  useEffect(() => { listRef.current?.querySelector(`[data-idx="${cur}"]`)?.scrollIntoView({ block: 'nearest' }); }, [cur]);

  if (!search.open || !state) return null;
  const query = q.trim();
  const createTask = () => { if (!query) return; act.addTask(query); closeSearch(); toast(t('Đã tạo việc “{title}”', { title: query })); };
  const createNote = () => { if (!query) return; act.addNote(query); closeSearch(); toast(t('Đã tạo ghi chú “{title}”', { title: query })); };
  const ai = canAssistant(state);
  const askAssistant = () => { if (!query || !ai) return; closeSearch(); setAssistantOpen(true); act.chat(query); };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel(Math.min(cur + 1, shown.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(cur - 1, 0)); }
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); askAssistant(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[cur]) shown[cur].open(); else createTask(); }
    else if (e.key === 'Tab' && query) { e.preventDefault(); createTask(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeSearch(); }
  };

  const actionBtn: React.CSSProperties = { width: '100%', minHeight: 48, display: 'flex', alignItems: 'center', gap: 12, padding: '6px 12px', border: 0, borderRadius: 12, background: 'transparent', textAlign: 'left' };
  const dashIcon: React.CSSProperties = { width: 36, height: 36, flex: '0 0 36px', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px dashed #BDBAB0', color: 'var(--ink-2)' };

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closeSearch(); }} style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '56px 16px 16px' }}>
      <style>{'.opt:hover{background:#F4F3EF}'}</style>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('Tìm kiếm nhanh')} style={{ width: 680, maxWidth: '100%', maxHeight: 'calc(100vh - 80px)', background: '#fff', borderRadius: 20, boxShadow: '0 24px 64px rgba(10,10,14,.35), 0 2px 6px rgba(10,10,14,.12)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12, height: 64, flex: '0 0 64px', padding: '0 20px', borderBottom: '1px solid var(--line-2)' }}>
          <ISearch size={20} style={{ color: 'var(--muted)' }} />
          <span className="sr">{t('Tìm kiếm')}</span>
          <input type="text" autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={onKey} placeholder={t('Tìm việc, ghi chú, liên kết, hội thoại…')}
            role="combobox" aria-expanded="true" aria-controls="search-results" aria-activedescendant={shown[cur] ? 'opt-' + cur : undefined}
            style={{ flex: 1, minWidth: 0, height: '100%', border: 0, outline: 'none', background: 'transparent', fontSize: 17 }} />
          <span className="kbd">esc</span>
        </label>
        <div role="group" aria-label={t('Lọc kết quả')} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '10px 16px', borderBottom: '1px solid var(--line-2)' }}>
          {([['all', t('Tất cả')], ['task', t('Việc')], ['note', t('Ghi chú')], ['link', t('Liên kết')], ['chat', t('Hội thoại')]] as const).filter(([id]) => ai || id !== 'chat').map(([id, label]) => (
            <button key={id} type="button" className="filter" style={{ padding: '0 12px' }} aria-pressed={filter === id} onClick={() => { setFilter(id); setSel(0); }}>{label}<span className="count">{counts[id]}</span></button>
          ))}
        </div>
        <div ref={listRef} id="search-results" role="listbox" className="scroll" style={{ flex: 1, maxHeight: 600, padding: 8 }}>
          {!shown.length && <p style={{ margin: 0, padding: '24px 12px', textAlign: 'center', color: 'var(--muted)' }}>{ai ? t('Không thấy kết quả. Thử tạo mới hoặc hỏi trợ lý bên dưới.') : t('Không thấy kết quả. Thử tạo mới bên dưới.')}</p>}
          {shown.map((r, i) => (
            <div key={r.key}>
              {(i === 0 || shown[i - 1].kind !== r.kind) && <div className="eyebrow" style={{ padding: '10px 12px 4px' }}>{t(LABEL[r.kind])}</div>}
              <button type="button" id={'opt-' + i} role="option" aria-selected={i === cur} data-idx={i} className="opt" onClick={r.open} onMouseMove={() => sel !== i && setSel(i)}
                style={{ width: '100%', minHeight: 56, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', border: 0, borderRadius: 12, textAlign: 'left', background: i === cur ? '#EFEEE9' : 'transparent' }}>
                <span style={{ width: 36, height: 36, flex: '0 0 36px', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', background: ICON[r.kind][0], color: ICON[r.kind][1] }}>
                  {r.kind === 'task' ? <ITask /> : r.kind === 'note' ? <INote /> : r.kind === 'link' ? <ILink size={18} sw={1.8} /> : <IChat size={18} />}
                </span>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span className="clamp1" style={{ fontSize: 14, fontWeight: 500 }}>{r.title}</span>
                  <span className="clamp1" style={{ fontSize: 12, color: 'var(--muted)' }}>{r.sub}</span>
                </span>
                {i === cur && <span style={{ fontSize: 12, color: 'var(--ink-2)', display: 'flex', alignItems: 'center', gap: 6 }}>{t('Mở')} <span className="kbd">↵</span></span>}
              </button>
            </div>
          ))}
          {query && (
            <>
              <div className="eyebrow" style={{ padding: '10px 12px 4px' }}>{t('Hành động')}</div>
              <button type="button" className="opt" style={actionBtn} onClick={createTask}><span style={dashIcon}><IPlus size={16} /></span><span style={{ flex: 1 }}>{t('Tạo việc “{query}”', { query })}</span><span style={{ fontSize: 12, color: 'var(--muted)' }}>Tab</span></button>
              <button type="button" className="opt" style={actionBtn} onClick={createNote}><span style={dashIcon}><INote size={16} /></span><span style={{ flex: 1 }}>{t('Tạo ghi chú “{query}”', { query })}</span></button>
              {ai && <button type="button" className="opt" style={actionBtn} onClick={askAssistant}>
                <span style={{ ...dashIcon, border: 0, background: '#E9EEFC', color: 'var(--cobalt-ink)' }}><IChat size={16} /></span>
                <span style={{ flex: 1 }}>{t('Hỏi trợ lý về “{query}”', { query })}</span><span style={{ fontSize: 12, color: 'var(--muted)' }}>⌘↵</span>
              </button>}
            </>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16, minHeight: 44, padding: '0 20px', borderTop: '1px solid var(--line-2)', background: 'var(--paper-2)', fontSize: 12, color: 'var(--muted)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span className="kbd">↑↓</span>{t('Di chuyển')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span className="kbd">↵</span>{t('Mở')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span className="kbd">Tab</span>{t('Tạo mới')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span className="kbd">⌘↵</span>{t('Hỏi trợ lý')}</span>
          <span style={{ marginLeft: 'auto' }}>{t('Tìm không cần dấu')}</span>
          <button type="button" aria-label={t('Xem phím tắt')} onClick={() => { closeSearch(); setShortcutsOpen(true); }}
            style={{ height: 30, padding: '0 8px', border: 0, borderRadius: 8, background: 'transparent', color: 'var(--cobalt-ink)', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="kbd">?</span>{t('Phím tắt')}
          </button>
        </div>
      </div>
    </div>
  );
}
