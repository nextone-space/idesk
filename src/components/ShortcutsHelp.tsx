// Keyboard shortcuts: the list (Cài đặt › Phím tắt) and the "?" dialog around it.
import { useEffect, useRef } from 'react';
import { useDesk, canAssistant } from '../store';
import { SHORTCUTS } from '../shortcuts';
import { IClose } from './icons';
import { t, tn } from '@ui/i18n';
import { useFocusTrap } from '@ui/focusTrap';

export function ShortcutsList() {
  const { state } = useDesk();
  const ai = canAssistant(state);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {SHORTCUTS.map((g) => (
        <section key={g.title} aria-labelledby={`sc-${g.title}`}>
          <h3 id={`sc-${g.title}`} style={{ margin: '0 0 6px', fontSize: 12, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--muted)' }}>{g.title}</h3>
          <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 210px) 1fr', columnGap: 16 }}>
            {g.items.filter((s) => ai || !s.assistant).map((s, i) => (
              <div key={i} style={{ display: 'contents' }}>
                <dt style={{ padding: '7px 0', borderTop: '1px solid var(--line-2)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
                  {s.keys.map((combo, j) => (
                    <span key={j} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      {j > 0 && <span style={{ color: 'var(--muted)', fontSize: 12, margin: '0 3px' }}>/</span>}
                      {combo.map((k, n) => <kbd key={n} className="kbd">{k}</kbd>)}
                    </span>
                  ))}
                </dt>
                <dd style={{ margin: 0, padding: '7px 0', borderTop: '1px solid var(--line-2)', fontSize: 14 }}>
                  {s.label}
                  {s.where && <span style={{ color: 'var(--muted)', fontSize: 13 }}> · {s.where}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

export function ShortcutsDialog() {
  const { shortcutsOpen, setShortcutsOpen } = useDesk();
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, { active: shortcutsOpen });
  useEffect(() => {
    if (!shortcutsOpen) return;
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setShortcutsOpen(false); } };
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('keydown', esc, true); back?.focus?.(); };
  }, [shortcutsOpen, setShortcutsOpen]);
  if (!shortcutsOpen) return null;
  return (
    <div onMouseDown={(e) => { if (e.target === e.currentTarget) setShortcutsOpen(false); }}
      style={{ position: 'fixed', inset: 0, zIndex: 12000, background: 'rgba(20,18,12,.35)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '8vh 16px 16px' }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="sc-title"
        style={{ width: 640, maxWidth: '100%', maxHeight: '84vh', overflow: 'auto', background: '#fff', borderRadius: 20, boxShadow: '0 24px 64px rgba(20,18,12,.25)', padding: '18px 22px 22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <h2 id="sc-title" style={{ flex: 1, margin: 0, fontSize: 18 }}>{t('Phím tắt')}</h2>
          <button ref={closeRef} type="button" className="iconbtn" aria-label={t('Đóng')} onClick={() => setShortcutsOpen(false)} style={{ width: 40, height: 40 }}><IClose /></button>
        </div>
        <ShortcutsList />
        <p style={{ margin: '16px 0 0', fontSize: 13, color: 'var(--muted)' }}>{tn('Bảng này cũng có ở Cài đặt › Phím tắt. Nhấn {key} ở bất kỳ đâu (khi không gõ chữ) để mở lại.', { key: <kbd className="kbd">?</kbd> })}</p>
      </div>
    </div>
  );
}
