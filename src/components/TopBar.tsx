// Page header shared by every mode: brand + date, ⌘K search, mode switcher, "Tập trung" switch, assistant buttons.
// In every mode: search comes right after the brand, and the right side ends with
// mode switcher · "Tập trung" · assistant · account (UserMenu), in that order.
import type { ReactNode } from 'react';
import { MODES, useDesk, focusOn, canAssistant, modesFor } from '../store';
import type { ModeId } from '../types';
import { longDate } from '../shared/dates.js';
import { ISearch, ITarget, IChat, IMic, ModeIcon, ISliders, ICanvas } from './icons';
import { LogoMark } from '@ui/brand/Logo';
import { UserMenu } from './UserMenu';
import { t } from '@ui/i18n';
import { usePhone } from '../usePhone';

export function ModeSwitcher({ current }: { current: ModeId }) {
  const { state, go } = useDesk();
  const def = state?.settings['desk.defaultMode'] || 'A';
  const phone = usePhone();
  if (phone) {
    // Phones: a tab bar fixed at the bottom of the screen (icon + name of every mode, then Settings).
    return (
      <nav aria-label={t('Chế độ bàn làm việc')} className="mode-tabbar">
        {modesFor(state).map((m) => {
          const i = MODES.indexOf(m);
          const on = m.id === current;
          const aria = m.id === def ? t('Chế độ {mode} (mặc định) — Alt+{n}', { mode: m.label, n: i + 1 }) : t('Chế độ {mode} — Alt+{n}', { mode: m.label, n: i + 1 });
          return (
            <a key={m.id} href={'#/' + m.id} onClick={(e) => { e.preventDefault(); go(m.id); }} aria-label={aria} aria-current={on ? 'page' : undefined}>
              <ModeIcon mode={m.id} />
              <span aria-hidden className="clamp1">{m.label}</span>
            </a>
          );
        })}
        <a href="#/draw" onClick={(e) => { e.preventDefault(); go({ page: 'draw' }); }} aria-label={t('Bảng vẽ')}>
          <ICanvas />
          <span aria-hidden className="clamp1">{t('Vẽ')}</span>
        </a>
        <a href="#/settings/modes" onClick={(e) => { e.preventDefault(); go({ page: 'settings', section: 'modes' }); }} aria-label={t('Cài đặt (chế độ mặc định, trợ lý, dữ liệu…)')}>
          <ISliders />
          <span aria-hidden className="clamp1">{t('Cài đặt')}</span>
        </a>
      </nav>
    );
  }
  return (
    <nav aria-label={t('Chế độ bàn làm việc')} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, height: 44, padding: 2, borderRadius: 12, background: '#fff', border: '1px solid var(--line)', fontSize: 13, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
      {modesFor(state).map((m) => {
        const i = MODES.indexOf(m);
        const on = m.id === current;
        const isDefault = m.id === def;
        const aria = isDefault ? t('Chế độ {mode} (mặc định) — Alt+{n}', { mode: m.label, n: i + 1 }) : t('Chế độ {mode} — Alt+{n}', { mode: m.label, n: i + 1 });
        return (
          <a key={m.id} href={'#/' + m.id} onClick={(e) => { e.preventDefault(); go(m.id); }} aria-label={aria} title={aria} aria-current={on ? 'page' : undefined}
            style={{ position: 'relative', height: 38, minWidth: 38, padding: on ? '0 12px' : 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 9, textDecoration: 'none', fontWeight: 600, background: on ? 'var(--ink)' : '#fff', color: on ? '#fff' : 'var(--ink-2)' }}>
            <ModeIcon mode={m.id} />
            {on && <span>{m.label}</span>}
            {isDefault && <span aria-hidden style={{ position: 'absolute', top: 4, right: 4, width: 7, height: 7, borderRadius: '50%', background: 'var(--amber)', boxShadow: `0 0 0 1.5px ${on ? 'var(--ink)' : '#fff'}` }} />}
          </a>
        );
      })}
      <span aria-hidden style={{ width: 1, height: 20, background: 'var(--line)', margin: '0 2px' }} />
      <a href="#/draw" onClick={(e) => { e.preventDefault(); go({ page: 'draw' }); }} aria-label={t('Bảng vẽ')} title={t('Bảng vẽ')}
        style={{ width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 9, color: 'var(--muted)' }}>
        <ICanvas />
      </a>
      <a href="#/settings/modes" onClick={(e) => { e.preventDefault(); go({ page: 'settings', section: 'modes' }); }} aria-label={t('Cài đặt (chế độ mặc định, trợ lý, dữ liệu…)')} title={t('Cài đặt (chế độ mặc định, trợ lý, dữ liệu…)')}
        style={{ width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 9, color: 'var(--muted)' }}>
        <ISliders />
      </a>
    </nav>
  );
}

export function FocusSwitch({ compact: compactProp = false }: { compact?: boolean }) {
  const { state, act } = useDesk();
  const phone = usePhone();
  const compact = compactProp || phone;
  const on = focusOn(state);
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={compact ? t('Tập trung') : undefined} onClick={() => act.setSetting('desk.focusOn', on ? '0' : '1')} title={t('Bật/tắt phần Đang tập trung')}
      className="btn" style={{ padding: compact ? '0 10px' : '0 12px 0 14px', gap: 10 }}>
      <ITarget style={{ color: '#D9801A' }} />
      {!compact && <span className="focus-label">{t('Tập trung')}</span>}
      <span aria-hidden style={{ position: 'relative', display: 'block', width: 34, height: 20, borderRadius: 999, background: on ? 'var(--amber-ink)' : '#A9A69C', transition: 'background 120ms' }}>
        <span style={{ position: 'absolute', top: 2, left: on ? 16 : 2, width: 16, height: 16, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,.25)', transition: 'left 120ms' }} />
      </span>
    </button>
  );
}

/** "Trợ lý" + mic buttons. compact = icons only (B, D); floating = round pills with shadow (E). */
export function AssistantButtons({ compact: compactProp = false, floating = false }: { compact?: boolean; floating?: boolean }) {
  const { state, assistant, setAssistantOpen, startVoice } = useDesk();
  const phone = usePhone();
  const compact = compactProp || phone;
  if (!canAssistant(state)) return null; // the assistant needs a permission
  const open = assistant.open;
  const radius = floating ? 999 : 12;
  const shadow = floating ? '0 1px 3px rgba(40,36,24,.12)' : 'none';
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <button type="button" className="hb" onClick={() => setAssistantOpen(!open)} aria-expanded={open} aria-label={open ? t('Ẩn trợ lý') : t('Mở trợ lý')} title={(open ? t('Ẩn trợ lý') : t('Mở trợ lý')) + ' (Alt+A)'} aria-keyshortcuts="Alt+A"
        style={{ height: 44, minWidth: 44, padding: compact ? 0 : '0 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius, fontWeight: 600, whiteSpace: 'nowrap',
          border: `1px solid ${open ? '#C9D5F8' : floating ? '#fff' : 'var(--line)'}`, background: open ? '#E9EEFC' : '#fff', color: open ? 'var(--cobalt-ink)' : 'var(--ink)', boxShadow: shadow }}>
        <IChat />
        {!compact && <span>{t('Trợ lý')}</span>}
      </button>
      <button type="button" className="hb" onClick={startVoice} aria-label={t('Nói với trợ lý')} title={t('Nói với trợ lý')}
        style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, borderRadius: radius, background: 'var(--ink)', color: '#fff', boxShadow: shadow }}>
        <IMic />
      </button>
    </div>
  );
}

/** compact = icon only (phones, and D while the focus bar takes the room). */
export function SearchButton({ style, compact = false }: { style?: React.CSSProperties; compact?: boolean }) {
  const { openSearch, state } = useDesk();
  const phone = usePhone();
  const label = canAssistant(state) ? t('Tìm việc, ghi chú, liên kết, hội thoại…') : t('Tìm việc, ghi chú, liên kết…');
  if (phone || compact) {
    return (
      <button type="button" className="iconbtn header-icon" onClick={() => openSearch()} aria-label={label} title={label}>
        <ISearch />
      </button>
    );
  }
  return (
    <button type="button" className="searchbtn" onClick={() => openSearch()} style={style}>
      <ISearch />
      <span className="clamp1" style={{ flex: 1 }}>{label}</span>
      <span className="kbd">⌘K</span>
    </button>
  );
}

export function Brand({ showDate: showDateProp = true }: { showDate?: boolean }) {
  const phone = usePhone();
  const showDate = showDateProp && !phone;
  return (
    <div className="brand">
      <LogoMark size={32} />
      <h1>{t('Bàn làm việc')}</h1>
      {showDate && <span className="brand-date">{longDate(new Date())}</span>}
    </div>
  );
}

/** The standard header (A). Other modes can compose Brand / SearchButton / ModeSwitcher / FocusSwitch / AssistantButtons themselves. */
export function TopBar({ mode, compact = false, extra }: { mode: ModeId; compact?: boolean; extra?: ReactNode }) {
  return (
    <header className="topbar">
      <Brand />
      <SearchButton />
      <div className="topbar-right" style={{ flex: '1 1 220px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
        {extra}
        <ModeSwitcher current={mode} />
        <FocusSwitch compact={compact} />
        <span className="topbar-end">
          <AssistantButtons compact={compact} />
          <UserMenu />
        </span>
      </div>
    </header>
  );
}
