// Cài đặt › Chế độ (#/settings/modes): 5 mode cards with a layout thumbnail, plus "Khi mở bàn làm việc".
import { useState } from 'react';
import { MODES, useDesk, modesFor } from '../store';
import type { ModeId } from '../types';
import { IArrowUR, ICheck } from './icons';
import { t } from '@ui/i18n';

function Thumb({ id }: { id: ModeId }) {
  const w = '#FFFFFF';
  const box = (s: React.CSSProperties) => <div style={{ borderRadius: 6, ...s }} />;
  if (id === 'A') return (
    <div style={{ height: '100%', display: 'flex', gap: 6, padding: 10 }}>
      <div style={{ flex: 1.15, display: 'flex', flexDirection: 'column', gap: 6 }}>{box({ height: 34, background: 'var(--dark)' })}{box({ flex: 1, background: w, border: '1px solid var(--line)' })}</div>
      <div style={{ flex: 1, borderRadius: 6, background: w, border: '1px solid var(--line)', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 4, padding: 5 }}>
        {['#E8EEFD', '#FDEFD9', '#EFEAFC', '#E2F3E8'].map((c) => <div key={c} style={{ borderRadius: 3, background: c }} />)}
      </div>
      {box({ flex: 0.8, background: w, border: '1px solid var(--line)' })}
    </div>
  );
  if (id === 'B') return (
    <div style={{ height: '100%', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gridTemplateRows: 'repeat(2, minmax(0,1fr))', gap: 6, padding: 10 }}>
      {box({ gridColumn: 'span 2', background: 'var(--dark)' })}
      {box({ gridRow: 'span 2', background: w, border: '1.5px dashed #C3C0B5' })}
      {box({ gridRow: 'span 2', background: w, border: '1.5px dashed #C3C0B5' })}
      {box({ gridColumn: 'span 2', background: w, border: '1.5px dashed #C3C0B5' })}
    </div>
  );
  if (id === 'C') return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, background: '#F6F4EE' }}>
      <div style={{ width: '55%', height: 7, borderRadius: 4, background: 'var(--ink)' }} />
      <div style={{ width: '80%', height: 22, borderRadius: 8, background: w, border: '1px solid #E1DED5', boxShadow: '0 3px 8px rgba(40,36,24,.08)' }} />
      <div style={{ width: '80%', display: 'flex', gap: 5 }}>
        {box({ flex: 1, height: 50, background: 'var(--dark)' })}{box({ flex: 1, height: 50, background: w, border: '1px solid #E1DED5' })}{box({ flex: 1, height: 50, background: w, border: '1px solid #E1DED5' })}
      </div>
    </div>
  );
  if (id === 'D') {
    const col = (n: number, fade = false) => (
      <div style={{ flex: 1, borderRadius: 6, background: '#E6E3DA', padding: 4, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {Array.from({ length: n }, (_, i) => <div key={i} style={{ height: 16, borderRadius: 3, background: w, opacity: fade ? 0.6 : 1 }} />)}
      </div>
    );
    return (
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 6, padding: 10 }}>
        <div style={{ height: 10, borderRadius: 4, background: 'var(--dark)' }} />
        <div style={{ flex: 1, display: 'flex', gap: 5 }}>{col(3)}{col(2)}{col(1, true)}<div style={{ flex: 0.9, borderRadius: 6, background: w, border: '1px solid var(--line)' }} /></div>
      </div>
    );
  }
  return (
    <div className="mat" style={{ position: 'relative', height: '100%' }}>
      <div style={{ position: 'absolute', left: 10, top: 12, width: '34%', height: 28, borderRadius: 5, background: 'var(--dark)' }} />
      <div style={{ position: 'absolute', left: 10, top: 46, width: '34%', height: 80, borderRadius: 5, background: w }} />
      <div style={{ position: 'absolute', left: '42%', top: 14, width: 40, height: 38, background: '#DCE8FD', transform: 'rotate(-4deg)' }} />
      <div style={{ position: 'absolute', left: '62%', top: 20, width: 40, height: 38, background: '#FDF1B8', transform: 'rotate(3deg)' }} />
      <div style={{ position: 'absolute', left: '44%', top: 62, width: 40, height: 38, background: '#FDE6D2', transform: 'rotate(2deg)' }} />
      <div style={{ position: 'absolute', right: 8, top: 12, width: '18%', height: 112, borderRadius: 5, background: w }} />
      <div style={{ position: 'absolute', left: '38%', bottom: 8, width: '30%', height: 10, borderRadius: 4, background: 'var(--ink)' }} />
    </div>
  );
}

export function ModesPanel() {
  const { state, act, go } = useDesk();
  const [saved, setSaved] = useState('');
  if (!state) return null;
  const def = state.settings['desk.defaultMode'] || 'A';
  const open = state.settings['desk.openMode'] || 'default';
  const pick = (id: ModeId, label: string) => { act.setSetting('desk.defaultMode', id); setSaved(t('Đã đặt “{mode}” làm mặc định', { mode: label })); };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <style>{'.mcard:hover{border-color:#B9C7F2 !important}.mcard:focus-within{outline:2px solid var(--cobalt);outline-offset:2px}'}</style>
      {saved && (
        <span role="status" style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8, height: 40, padding: '0 14px', borderRadius: 999, background: '#E7F4EC', color: '#17552F', fontWeight: 500 }}>
          <ICheck size={16} sw={2.2} />{saved}
        </span>
      )}
      <fieldset style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
        <legend className="sr">{t('Chọn chế độ mặc định')}</legend>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 16 }}>
          {modesFor(state).map((m) => {
            const on = def === m.id;
            return (
              <label key={m.id} className="mcard" style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 12, padding: '12px 12px 14px', borderRadius: 20, background: '#fff', cursor: 'pointer', border: `2px solid ${on ? 'var(--cobalt)' : 'var(--line)'}`, boxShadow: on ? '0 8px 24px rgba(47,85,212,.14)' : 'none' }}>
                <input type="radio" name="default-mode" className="sr" checked={on} onChange={() => pick(m.id, t(m.name))} />
                <div aria-hidden style={{ height: 140, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--line-2)', background: 'var(--paper)' }}><Thumb id={m.id} /></div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '0 4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 24, height: 24, borderRadius: 7, background: '#F0EEE8', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{m.id}</span>
                    <span style={{ fontSize: 16, fontWeight: 600 }}>{t(m.name)}</span>
                  </div>
                  <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>{t(m.desc)}</span>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>{t('Hợp khi: {fit}', { fit: t(m.fit) })}</span>
                </div>
                <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '0 4px' }}>
                  {on ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, height: 32, padding: '0 10px', borderRadius: 999, background: 'var(--cobalt)', color: '#fff', fontSize: 13, fontWeight: 600 }}><ICheck size={14} sw={2.6} />{t('Mặc định')}</span>
                  ) : (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 32, fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.25 }}><span style={{ flex: '0 0 18px', width: 18, height: 18, borderRadius: '50%', border: '1.5px solid #ABA89E' }} />{t('Đặt làm mặc định')}</span>
                  )}
                  <a href={'#/' + m.id} onClick={(e) => { e.preventDefault(); go(m.id); }} style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 36, fontSize: 13, fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}>{t('Xem thử')}<IArrowUR /></a>
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <fieldset className="card" style={{ flex: '1 1 420px', margin: 0, padding: 20, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <legend style={{ float: 'left', padding: 0, marginBottom: 6, fontSize: 15, fontWeight: 600 }}>{t('Khi mở bàn làm việc')}</legend>
          {([['default', t('Luôn mở chế độ mặc định'), t('Mỗi lần vào đều bắt đầu ở cùng một kiểu bàn.')], ['last', t('Mở chế độ dùng gần nhất'), t('Tiếp tục đúng kiểu bàn bạn đang dùng lần trước.')]] as const).map(([id, label, hint]) => (
            <label key={id} style={{ clear: 'both', display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, cursor: 'pointer' }}>
              <input type="radio" name="open-mode" checked={open === id} onChange={() => { act.setSetting('desk.openMode', id); setSaved(t('Đã lưu cách mở bàn làm việc')); }} style={{ width: 18, height: 18, accentColor: 'var(--cobalt)', margin: 0 }} />
              <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.35 }}>
                <span style={{ fontWeight: 500 }}>{label}</span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="card" style={{ flex: '1 1 420px', padding: 20, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t('Đổi nhanh giữa các chế độ')}</h2>
          <p style={{ margin: 0, color: 'var(--ink-3)' }}>{t('Dùng thanh chế độ ở đầu mỗi trang — chấm cam đánh dấu chế độ mặc định. Hoặc bấm phím tắt (Alt dùng được trên mọi trình duyệt):')}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 13 }}>
            {modesFor(state).map((m) => [m, MODES.indexOf(m)] as const).map(([m, i]) => (
              <span key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 32, padding: '0 10px', borderRadius: 8, background: 'var(--paper)' }}>
                <span className="kbd" style={{ borderColor: '#D4D1C7' }}>⌘{i + 1} / Alt+{i + 1}</span>{t(m.label)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
