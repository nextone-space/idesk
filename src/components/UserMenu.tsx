// On every mode's header: an avatar button that opens a small panel with the name, language and settings links.
import { useEffect, useId, useRef, useState } from 'react';
import { useDesk } from '../store';
import { initials } from '@ui/format';
import { t } from '@ui/i18n';
import { LanguageSwitcher } from '@ui/LanguageSwitcher';

export function UserMenu({ floating = false }: { floating?: boolean }) {
  const { state, go } = useDesk();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey, true); };
  }, [open]);

  if (!state) return null;
  const name = state.user.name;
  return (
    <div ref={box} style={{ position: 'relative', display: 'inline-flex' }}>
      <button ref={btn} type="button" className="hb" aria-expanded={open} aria-controls={panelId} aria-label={t('Hồ sơ: {name}', { name })} title={name}
        onClick={() => setOpen(!open)}
        style={{ width: 44, height: 44, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 999, border: `1px solid ${floating ? '#fff' : 'var(--line)'}`, background: '#fff', boxShadow: floating ? '0 1px 3px rgba(40,36,24,.12)' : 'none' }}>
        <span className="avatar" aria-hidden>{initials(name)}</span>
      </button>
      {open && (
        <div id={panelId} role="dialog" aria-label={t('Hồ sơ')} className="user-menu">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="avatar" aria-hidden style={{ width: 40, height: 40, fontSize: 14 }}>{initials(name)}</span>
            <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <b className="clamp1" style={{ fontSize: 15 }}>{name}</b>
              <span className="clamp1" style={{ fontSize: 13, color: 'var(--muted)' }}>{t('Dữ liệu cục bộ')}</span>
            </span>
          </div>
          <div className="user-menu-lang">
            <span>{t('Ngôn ngữ')}</span>
            <LanguageSwitcher />
          </div>
          <div className="user-menu-items">
            <a href="#/settings/data" onClick={(e) => { e.preventDefault(); setOpen(false); go({ page: 'settings', section: 'data' }); }}>{t('Xuất / nhập dữ liệu')}</a>
            <a href="#/settings/modes" onClick={(e) => { e.preventDefault(); setOpen(false); go({ page: 'settings', section: 'modes' }); }}>{t('Cài đặt')}</a>
          </div>
        </div>
      )}
    </div>
  );
}
