// Lối tắt (independent shortcuts): web pages, folders, app URIs. Two variants: list (A, B, D, E) and chips (C).
import { useState } from 'react';
import { useDesk } from '../store';
import type { Shortcut, ShortcutType } from '../types';
import { detectShortcut, SHORTCUT_LOOK, SHORTCUT_ORDER } from '../shared/links.js';
import { IArrowUR, IPen, IPlus, ShortcutIcon, ITrash } from './icons';
import { editLink } from './LinkEditor';
import { t } from '@ui/i18n';

const look = (t: string) => SHORTCUT_LOOK[t as ShortcutType];

function TypeBadge({ raw, round = false }: { raw: string; round?: boolean }) {
  const t = detectShortcut(raw) as ShortcutType | null;
  if (!t) return null;
  const l = look(t);
  return <span style={{ flex: '0 0 auto', padding: round ? '0 8px' : '2px 8px', borderRadius: round ? 999 : 6, fontSize: 12, fontWeight: 600, background: l.bg, color: l.fg }}>{l.label}</span>;
}

export function ShortcutRow({ s, draggable = false, onDragStart, onDrop }: { s: Shortcut; draggable?: boolean; onDragStart?: () => void; onDrop?: () => void }) {
  const { act } = useDesk();
  const l = look(s.type);
  return (
    <div className="row" style={{ display: 'flex', alignItems: 'center' }} draggable={draggable}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-shortcut', s.id); onDragStart?.(); }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('text/x-shortcut')) e.preventDefault(); }}
      onDrop={(e) => { e.preventDefault(); onDrop?.(); }}>
      <a href={s.uri} target={s.type === 'web' ? '_blank' : undefined} rel="noopener noreferrer" title={s.uri}
        onClick={(e) => { e.preventDefault(); act.openShortcut(s); }}
        style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '6px 8px', borderRadius: 12, color: 'var(--ink)', textDecoration: 'none' }}>
        <span style={{ width: 34, height: 34, flex: '0 0 34px', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', background: l.bg, color: l.fg }}>
          <ShortcutIcon type={s.type} />
        </span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
          <span className="clamp1" style={{ fontSize: 14, fontWeight: 500 }}>{s.name}</span>
          <span className="clamp1" style={{ fontSize: 12, color: 'var(--muted)' }}>{s.display}</span>
        </span>
        <IArrowUR size={14} style={{ flex: '0 0 14px', color: 'var(--muted)' }} />
      </a>
      <button type="button" className="iconbtn row-tools" aria-label={t('Sửa lối tắt {name}', { name: s.name })} title={t('Sửa lối tắt')} onClick={() => editLink({ kind: 'shortcut', id: s.id })}><IPen size={15} /></button>
      <button type="button" className="iconbtn row-tools" aria-label={t('Xóa lối tắt {name}', { name: s.name })} onClick={() => act.deleteShortcut(s.id)}><ITrash /></button>
    </div>
  );
}

function useAdd() {
  const { act } = useDesk();
  const [draft, setDraft] = useState('');
  const add = async () => {
    if (!detectShortcut(draft)) return false;
    const ok = await act.addShortcut(draft.trim());
    if (ok) setDraft('');
    return ok;
  };
  return { draft, setDraft, add };
}

export function Shortcuts({ variant = 'list', showTitle = true, limit = 6, chipsJustify = 'flex-start' }: { variant?: 'list' | 'chips'; showTitle?: boolean; limit?: number; chipsJustify?: string }) {
  const { state, act } = useDesk();
  const [filter, setFilter] = useState<'all' | ShortcutType>('all');
  const [adding, setAdding] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const { draft, setDraft, add } = useAdd();
  if (!state) return null;
  const all = state.shortcuts;

  if (variant === 'chips') {
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: chipsJustify, gap: 8 }}>
        {showTitle && <span className="eyebrow" style={{ marginRight: 4 }}>{t('Lối tắt')}</span>}
        {all.slice(0, limit).map((s) => {
          const l = look(s.type);
          return (
            <a key={s.id} href={s.uri} title={s.uri} onClick={(e) => { e.preventDefault(); act.openShortcut(s); }}
              style={{ height: 36, padding: '0 12px 0 6px', display: 'flex', alignItems: 'center', gap: 8, border: '1px solid #E1DED5', borderRadius: 999, background: '#fff', color: 'var(--ink)', textDecoration: 'none', fontSize: 13, whiteSpace: 'nowrap' }}>
              <span style={{ width: 24, height: 24, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: l.bg, color: l.fg }}><ShortcutIcon type={s.type} size={13} /></span>
              {s.name}
            </a>
          );
        })}
        {!adding ? (
          <button type="button" onClick={() => setAdding(true)} style={{ height: 36, padding: '0 12px', border: '1px dashed #BDBAB0', borderRadius: 999, background: 'transparent', fontSize: 13, color: 'var(--ink-2)' }}>{t('+ Thêm')}</button>
        ) : (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, height: 36, padding: '0 6px 0 12px', border: '1px solid #8FA6EC', borderRadius: 999, background: '#fff' }}>
            <span className="sr">{t('Thêm lối tắt')}</span>
            <input type="text" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('URL, thư mục, URI ứng dụng…')}
              onKeyDown={async (e) => { if (e.key === 'Enter') { e.preventDefault(); if (await add()) setAdding(false); } if (e.key === 'Escape') { setAdding(false); setDraft(''); } }}
              onBlur={() => { if (!draft) setAdding(false); }}
              style={{ width: 220, border: 0, outline: 'none', background: 'transparent', fontSize: 13 }} />
            <TypeBadge raw={draft} round />
          </label>
        )}
      </div>
    );
  }

  const counts: Record<string, number> = { all: all.length };
  SHORTCUT_ORDER.forEach((t: string) => { counts[t] = all.filter((x) => x.type === t).length; });
  const shown = all.filter((x) => filter === 'all' || x.type === filter).slice().sort((a, b) => SHORTCUT_ORDER.indexOf(a.type) - SHORTCUT_ORDER.indexOf(b.type) || a.pos - b.pos);

  // Drag to reorder within a type group: drop above the target row.
  const dropOn = (target: Shortcut) => {
    const src = all.find((x) => x.id === dragId);
    setDragId(null);
    if (!src || src.id === target.id || src.type !== target.type) return;
    const group = shown.filter((x) => x.type === target.type && x.id !== src.id);
    const i = group.findIndex((x) => x.id === target.id);
    const before = group[i - 1];
    const pos = before ? (before.pos + target.pos) / 2 : target.pos - 1;
    act.moveShortcut(src.id, pos);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {showTitle && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <h2 className="h2">{t('Lối tắt')}</h2>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>{t('{n} mục', { n: all.length })}</span>
        </div>
      )}
      <div role="group" aria-label={t('Lọc lối tắt')} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {([['all', t('Tất cả')], ['web', 'Web'], ['folder', t('Thư mục')], ['app', t('Ứng dụng')]] as const).map(([id, label]) => (
          <button key={id} type="button" className="filter" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}<span className="count">{counts[id]}</span></button>
        ))}
      </div>
      <label className="addrow" style={{ flex: 'none', padding: '0 6px 0 12px', gap: 8 }}>
        <span className="sr">{t('Thêm lối tắt')}</span>
        <IPlus size={16} />
        <input type="text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('Dán URL, thư mục hoặc URI ứng dụng…')}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } if (e.key === 'Escape') setDraft(''); }} />
        <TypeBadge raw={draft} />
      </label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {shown.map((s, i) => (
          <div key={s.id}>
            {filter === 'all' && (i === 0 || shown[i - 1].type !== s.type) && (
              <div className="eyebrow" style={{ padding: '8px 2px 2px' }}>{look(s.type).label}</div>
            )}
            <ShortcutRow s={s} draggable onDragStart={() => setDragId(s.id)} onDrop={() => dropOn(s)} />
          </div>
        ))}
        {!shown.length && <p style={{ margin: 0, padding: '16px 4px', color: 'var(--muted)', fontSize: 13 }}>{t('Chưa có lối tắt loại này.')}</p>}
      </div>
      <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
        {t('Ứng dụng mở bằng địa chỉ của nó; thư mục thì chép đường dẫn.')}
      </p>
    </div>
  );
}
