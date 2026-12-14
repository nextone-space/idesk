// Trang Cài đặt (#/settings/<mục>): settings and screens with a side navigation.
// Add a section: add it to SECTIONS (and SettingsSection in store.tsx) and render its panel in PANELS.
import type { ReactNode } from 'react';
import { initials } from '@ui/format';
import { LanguageSwitcher } from '@ui/LanguageSwitcher';
import { useEffect, useState } from 'react';
import { useDesk, api, type SettingsSection } from '../store';
import { IArrowL, ISpeaker, IMute } from './icons';
import { webSpeechAvailable } from '../voice/recorder';
import { ModesPanel } from './ModesPanel';
import { LlmInfo } from './LlmSettings';
import { ChatHistory } from './ChatHistory';
import { DataPanel } from './DataPanel';
import { ShortcutsList } from './ShortcutsHelp';
import { LabelsPanel } from './Labels';
import { t, tx } from '@ui/i18n';

// tx(): built at import time; group, label and desc are translated where shown.
export const SECTIONS: { group: string; items: { id: SettingsSection; label: string; desc: string }[] }[] = [
  { group: tx('Bàn làm việc'), items: [
    { id: 'general', label: tx('Chung'), desc: tx('Tên hiển thị và ngôn ngữ giao diện.') },
    { id: 'modes', label: tx('Chế độ'), desc: tx('Cả 5 chế độ dùng chung việc, ghi chú, lối tắt và trợ lý — đổi chế độ không làm mất gì. Chế độ mặc định sẽ mở mỗi khi bạn vào bàn làm việc.') },
    { id: 'labels', label: tx('Nhãn'), desc: tx('Nhãn do bạn tự đặt để phân loại việc và ghi chú, bên cạnh 4 không gian. Một việc / ghi chú có thể có nhiều nhãn; xoá nhãn chỉ gỡ nó khỏi các mục, không xoá việc hay ghi chú.') },
    { id: 'shortcuts', label: tx('Phím tắt'), desc: tx('Phím tắt bàn phím ở mọi chế độ. Nhấn ? ở bất kỳ đâu (khi không gõ chữ) để mở nhanh bảng này.') },
    { id: 'data', label: tx('Dữ liệu'), desc: tx('Dữ liệu chỉ nằm trong trình duyệt này. Xuất file JSON để sao lưu hoặc chuyển sang máy khác.') },
  ] },
  { group: tx('Trợ lý'), items: [
    { id: 'llm', label: tx('Mô hình AI'), desc: tx('Trợ lý chạy bằng API key của bạn (Claude, OpenAI, Gemini). Không có key thì trợ lý chỉ hiểu vài lệnh đơn giản.') },
    { id: 'voice', label: tx('Giọng nói'), desc: tx('Nhận dạng giọng nói và đọc to câu trả lời.') },
    { id: 'history', label: tx('Lịch sử hội thoại'), desc: tx('Các phiên trò chuyện cũ: xem lại, tiếp tục hoặc xoá.') },
  ] },
];

const PANELS: Record<SettingsSection, () => ReactNode> = {
  general: () => <GeneralPanel />,
  modes: () => <ModesPanel />,
  labels: () => <LabelsPanel />,
  shortcuts: () => <div className="card" style={{ padding: '18px 22px' }}><ShortcutsList /></div>,
  data: () => <DataPanel />,
  llm: () => <LlmInfo />,
  voice: () => <VoicePanel />,
  history: () => <ChatHistory />,
};

export function SettingsScreen() {
  const { go, mode, route, state } = useDesk();
  const section: SettingsSection = route.page === 'settings' ? route.section : 'modes';
  const current = SECTIONS.flatMap((g) => g.items).find((i) => i.id === section)!;
  useEffect(() => { document.title = `${t(current.label)} · ${t('Cài đặt')} — ${t('Bàn làm việc')}`; }, [current.label]);
  return (
    <div className="admin">
      <aside className="admin-side">
        <a href={'#/' + mode} onClick={(e) => { e.preventDefault(); go(mode); }} className="btn" style={{ fontWeight: 500, textDecoration: 'none', borderColor: 'var(--line-3)', alignSelf: 'flex-start' }}><IArrowL />{t('Về bàn làm việc')}</a>
        <nav aria-label={t('Cài đặt')} className="admin-nav">
          {SECTIONS.map((g) => (
            <div key={g.group} className="admin-group">
              <span className="admin-group-label">{t(g.group)}</span>
              {g.items.map((i) => (
                <a key={i.id} href={'#/settings/' + i.id} aria-current={i.id === section ? 'page' : undefined}
                  onClick={(e) => { e.preventDefault(); go({ page: 'settings', section: i.id }); }}>{t(i.label)}</a>
              ))}
            </div>
          ))}
        </nav>
        {state && (
          <div className="admin-user">
            <span className="avatar" aria-hidden>{initials(state.user.name)}</span>
            <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <b className="clamp1" style={{ fontSize: 14 }}>{state.user.name}</b>
              <span className="clamp1" style={{ fontSize: 13, color: 'var(--muted)' }}>{t('Dữ liệu cục bộ')}</span>
            </span>
          </div>
        )}
      </aside>
      <main className="admin-main">
        <header style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{t('Cài đặt')}</span>
          <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.2, fontWeight: 700, letterSpacing: '-0.02em' }}>{t(current.label)}</h1>
          <p style={{ margin: 0, color: 'var(--ink-3)', maxWidth: 760 }}>{t(current.desc)}</p>
        </header>
        {state && PANELS[section]()}
      </main>
    </div>
  );
}

function GeneralPanel() {
  const { state, toast, reload } = useDesk();
  const [name, setName] = useState(state?.user.name ?? '');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try { await api('PATCH', '/api/me', { name }); toast(t('Đã đổi tên hiển thị')); reload(); } catch (err) { toast((err as Error).message); }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form className="card" onSubmit={save} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 }}>
        <label style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 500 }}>{t('Tên hiển thị')}
          <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} style={{ height: 44, padding: '0 12px', border: '1px solid var(--line)', borderRadius: 12, fontWeight: 400 }} />
        </label>
        <button type="submit" className="btn btn-primary" disabled={!name.trim()}>{t('Lưu')}</button>
      </form>
      <section className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Ngôn ngữ')}</h2>
        <LanguageSwitcher />
      </section>
    </div>
  );
}

function VoicePanel() {
  const { state, act } = useDesk();
  if (!state) return null;
  const speakOn = String(state.settings['desk.speak'] ?? '1') !== '0';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="card" aria-labelledby="stt-h" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 id="stt-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Nhận dạng giọng nói')}</h2>
        <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: 14 }}>
          {webSpeechAvailable()
            ? t('Dùng nhận dạng giọng nói của trình duyệt. Một số trình duyệt (như Chrome) gửi âm thanh về máy chủ của hãng để xử lý.')
            : t('Trình duyệt này không hỗ trợ nhận dạng giọng nói. Hãy dùng Chrome, Edge hoặc Safari.')}
        </p>
      </section>
      <section className="card" aria-labelledby="speak-h" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 id="speak-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Đọc to câu trả lời')}</h2>
          <span style={{ fontSize: 14, color: 'var(--ink-3)' }}>{t('Khi bạn nói với trợ lý, câu trả lời được đọc to. Cũng bật/tắt được bằng nút loa trên ngăn Trợ lý.')}</span>
        </div>
        <button type="button" role="switch" aria-checked={speakOn} aria-labelledby="speak-h" className="btn" onClick={() => act.setSetting('desk.speak', speakOn ? '0' : '1')}>
          {speakOn ? <ISpeaker /> : <IMute />}{speakOn ? t('Đang bật') : t('Đang tắt')}
        </button>
      </section>
    </div>
  );
}
