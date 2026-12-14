// Edit a link chip (attached to a task or note) or a shortcut: display name + address (URL, folder or app URI).
// Open from anywhere with editLink({ kind, id }); the dialog lives in GlobalDialogs.
import { useEffect, useId, useRef, useState } from 'react';
import { useDesk } from '../store';
import { detectShortcut, SHORTCUT_LOOK } from '../shared/links.js';
import type { ShortcutType } from '../types';
import { IClose, ITrash } from './icons';
import { t } from '@ui/i18n';
import { useFocusTrap } from '@ui/focusTrap';

export type LinkTarget = { kind: 'link' | 'shortcut'; id: string };
export const editLink = (t: LinkTarget) => window.dispatchEvent(new CustomEvent('desk-edit-link', { detail: t }));

export function LinkEditor({ target, onClose }: { target: LinkTarget; onClose: () => void }) {
  const { state, act } = useDesk();
  const nameId = useId();
  const urlId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  useFocusTrap(formRef);
  const item = (() => {
    if (!state) return null;
    if (target.kind === 'shortcut') {
      const s = state.shortcuts.find((x) => x.id === target.id);
      return s ? { name: s.name, address: s.uri, owner: t('Lối tắt') } : null;
    }
    for (const task of state.tasks) { const l = task.links.find((x) => x.id === target.id); if (l) return { name: l.title, address: l.url, owner: t('Việc “{title}”', { title: task.title }) }; }
    for (const n of state.notes) { const l = n.links.find((x) => x.id === target.id); if (l) return { name: l.title, address: l.url, owner: t('Ghi chú “{title}”', { title: n.title }) }; }
    return null;
  })();
  const [name, setName] = useState(item?.name || '');
  const [address, setAddress] = useState(item?.address || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Capture + stop: Escape closes only this dialog, not the task/note dialog underneath.
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', esc, true);
    return () => document.removeEventListener('keydown', esc, true);
  }, [onClose]);
  useEffect(() => { if (state && !item) onClose(); }, [state, item, onClose]); // deleted elsewhere

  if (!item) return null;
  const kind = detectShortcut(address.trim()) as ShortcutType | null;
  const look = kind ? SHORTCUT_LOOK[kind] : null;
  const addressChanged = address.trim() !== item.address;
  const nameChanged = name.trim() !== item.name;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kind || busy) return;
    if (!addressChanged && !nameChanged) return onClose();
    setBusy(true);
    // Address changed and name untouched: let the store name it from the new address.
    const ok = target.kind === 'shortcut'
      ? await act.updateShortcut(target.id, { uri: addressChanged ? address.trim() : undefined, name: nameChanged ? name.trim() : addressChanged ? '' : undefined })
      : await act.updateLink(target.id, { url: addressChanged ? address.trim() : undefined, title: nameChanged ? name.trim() : addressChanged ? '' : undefined });
    setBusy(false);
    if (ok) onClose();
  };
  const remove = () => {
    if (target.kind === 'shortcut') act.deleteShortcut(target.id); else act.removeLink(target.id);
    onClose();
  };

  const input: React.CSSProperties = { height: 44, padding: '0 12px', border: '1px solid var(--line)', borderRadius: 12, width: '100%', minWidth: 0 };
  const title = target.kind === 'shortcut' ? t('Sửa lối tắt') : t('Sửa link');
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '12vh 16px 16px' }}>
      <form ref={formRef} role="dialog" aria-modal="true" aria-label={title} onSubmit={save}
        style={{ width: 520, maxWidth: '100%', background: '#fff', borderRadius: 20, padding: 20, boxShadow: '0 24px 64px rgba(10,10,14,.35)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{title}</h2>
            <span className="clamp1" style={{ fontSize: 13, color: 'var(--muted)' }}>{item.owner}</span>
          </div>
          <button type="button" className="iconbtn" style={{ width: 40, height: 40 }} aria-label={t('Đóng')} onClick={onClose}><IClose /></button>
        </div>
        <label htmlFor={nameId} style={{ fontWeight: 500 }}>{t('Tên hiển thị')}</label>
        <input id={nameId} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Để trống: đặt tên theo địa chỉ')} style={{ ...input, marginTop: -8 }} autoFocus />
        <label htmlFor={urlId} style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 8 }}>
          {t('Địa chỉ')}
          {look && <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 12, fontWeight: 600, background: look.bg, color: look.fg }}>{look.label}</span>}
        </label>
        <input id={urlId} value={address} onChange={(e) => setAddress(e.target.value)} spellCheck={false} aria-invalid={!kind}
          placeholder={t('https://…, C:\\Thư mục\\…, vscode://…')} style={{ ...input, marginTop: -8, fontFamily: 'ui-monospace, monospace', fontSize: 13, borderColor: kind ? 'var(--line)' : '#D98A8A' }} />
        {!kind && <span role="alert" style={{ marginTop: -8, fontSize: 13, color: '#A12020' }}>{t('Không nhận ra URL, thư mục hay URI ứng dụng.')}</span>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <button type="button" className="btn btn-ghost" style={{ color: '#A12020' }} onClick={remove}><ITrash />{target.kind === 'shortcut' ? t('Xóa lối tắt') : t('Bỏ link')}</button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>{t('Huỷ')}</button>
          <button type="submit" className="btn btn-primary" disabled={!kind || busy}>{t('Lưu')}</button>
        </div>
      </form>
    </div>
  );
}
