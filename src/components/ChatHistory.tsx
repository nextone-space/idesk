// Cài đặt › Lịch sử hội thoại (#/settings/history): past assistant sessions, read-only transcript, continue or delete.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, useDesk } from '../store';
import type { Message } from '../types';
import { IMic, ITrash } from './icons';
import { download } from '../local/download';
import { t, localeTag } from '@ui/i18n';

export interface ChatSession {
  id: string; title: string; createdAt: string; updatedAt: string; endedAt: string | null; messageCount: number; current: boolean;
}

const when = (iso: string) => {
  const d = new Date(iso);
  const day = d.toLocaleDateString(localeTag(), { weekday: 'long', day: 'numeric', month: 'numeric' });
  const time = d.toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${time}`;
};

export function ChatHistory() {
  const { state, act, go, mode, setAssistantOpen, toast } = useDesk();
  const saveTrace = String(state?.settings['desk.saveTrace'] ?? '0') === '1';
  const [list, setList] = useState<ChatSession[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState<{ session: ChatSession; messages: Message[] } | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [raw, setRaw] = useState(false);
  const exportJson = (v: { session: ChatSession; messages: Message[] }) => {
    const slug = v.session.title.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'chat';
    download(`simple-desk-chat-${slug}-${v.session.id.slice(0, 8)}.json`, JSON.stringify(v, null, 2));
    toast(t('Đã xuất JSON'));
  };

  // Only the latest request may set the list: an older answer arriving late would bring back a deleted session.
  const seq = useRef(0);
  const load = useCallback(() => {
    const n = ++seq.current;
    return api<ChatSession[]>('GET', '/api/chat/sessions').then((l) => { if (n === seq.current) { setList(l); setErr(null); } }, (e: Error) => { if (n === seq.current) setErr(e.message); });
  }, []);
  useEffect(() => { load(); }, [load, state?.rev]); // refresh when anything changes (new message, new session…)

  const selected = sel && list?.some((s) => s.id === sel) ? sel : list?.[0]?.id || null;
  useEffect(() => {
    setConfirmDel(false);
    if (!selected) { setView(null); return; }
    // Ignore an answer that arrives after the user picked another session (else the older one would show — and be
    // the one "Xoá phiên" deletes).
    let stale = false;
    api<{ session: ChatSession; messages: Message[] }>('GET', `/api/chat/sessions/${selected}`)
      .then((v) => { if (!stale) setView(v); }, () => { if (!stale) setView(null); });
    return () => { stale = true; };
  }, [selected, state?.rev]);

  const resume = async (s: ChatSession) => {
    try {
      if (!s.current) await api('POST', `/api/chat/sessions/${s.id}/resume`);
      go(mode);
      setAssistantOpen(true);
      if (!s.current) toast(t('Đã mở lại phiên “{title}”', { title: s.title }));
    } catch (e) { toast((e as Error).message); }
  };
  const remove = async (s: ChatSession) => {
    try {
      await api('DELETE', `/api/chat/sessions/${s.id}`);
      toast(t('Đã xoá phiên'));
      setSel(null);
      load();
    } catch (e) { toast((e as Error).message); }
  };

  if (err) return <div role="alert" style={{ padding: '10px 14px', borderRadius: 12, background: '#FDECEC', color: '#8A1F1F' }}>{err}</div>;
  if (!list) return <p>{t('Đang tải…')}</p>;
  if (!list.length) return <p style={{ color: 'var(--muted)' }}>{t('Chưa có phiên nào. Hỏi trợ lý một câu để bắt đầu; bấm “Phiên mới” trên ngăn Trợ lý để cất phiên vào đây.')}</p>;

  const clearTraces = async () => {
    try { const r = await api<{ removed: number }>('DELETE', '/api/chat/traces'); toast(t('Đã xoá raw trace của {n} tin', { n: r.removed })); } catch (e) { toast((e as Error).message); }
  };

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
      <section className="card" aria-labelledby="trace-h" style={{ flex: '1 1 100%', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 id="trace-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Lưu raw trace')}</h2>
          <span style={{ fontSize: 14, color: 'var(--ink-3)' }}>{t('Khi bật, mỗi câu trả lời lưu kèm request/response gửi tới mô hình (system prompt, dữ liệu bàn làm việc, bản vẽ…) để xem ở “Xem JSON”. Chỉ giữ 20 tin gần nhất; tắt thì không lưu thêm.')}</span>
        </div>
        <button type="button" role="switch" aria-checked={saveTrace} aria-labelledby="trace-h" className="btn" onClick={() => act.setSetting('desk.saveTrace', saveTrace ? '0' : '1')}>{saveTrace ? t('Đang bật') : t('Đang tắt')}</button>
        <button type="button" className="btn btn-ghost" onClick={clearTraces}>{t('Xoá trace đã lưu')}</button>
      </section>
      <ul aria-label={t('Các phiên')} className="card" style={{ listStyle: 'none', margin: 0, padding: 8, flex: '1 1 280px', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {list.map((s) => {
          const on = s.id === selected;
          return (
            <li key={s.id}>
              <button type="button" aria-current={on ? 'true' : undefined} onClick={() => setSel(s.id)}
                style={{ width: '100%', textAlign: 'left', border: 0, borderRadius: 12, padding: '10px 12px', background: on ? '#E9EEFC' : 'transparent', color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: 2, cursor: 'pointer' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="clamp1" style={{ fontWeight: 600, flex: 1, minWidth: 0 }}>{s.title}</span>
                  {s.current && <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: 'var(--cobalt)', color: '#fff', whiteSpace: 'nowrap' }}>{t('Đang dùng')}</span>}
                </span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{when(s.updatedAt)} · {t('{n} tin nhắn', { n: s.messageCount })}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {view && (
        <section className="card" aria-label={t('Phiên: {title}', { title: view.session.title })} style={{ flex: '2 1 420px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: '1 1 220px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{view.session.title}</h2>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>{t('Bắt đầu {date}', { date: when(view.session.createdAt) })}{view.session.endedAt ? ' · ' + t('kết thúc {date}', { date: when(view.session.endedAt) }) : ' · ' + t('đang dùng')}</span>
            </div>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => resume(view.session)}>{view.session.current ? t('Mở trợ lý') : t('Tiếp tục phiên này')}</button>
            <button type="button" className="btn btn-sm" aria-pressed={raw} onClick={() => setRaw((v) => !v)}>{raw ? t('Xem hội thoại') : t('Xem JSON')}</button>
            <button type="button" className="btn btn-sm" onClick={() => exportJson(view)}>{t('Xuất JSON')}</button>
            {confirmDel ? (
              <>
                <button type="button" className="btn btn-sm" style={{ color: '#A12020', borderColor: '#E7B9B9' }} onClick={() => remove(view.session)}>{t('Xoá vĩnh viễn')}</button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirmDel(false)}>{t('Huỷ')}</button>
              </>
            ) : (
              <button type="button" className="btn btn-sm" onClick={() => setConfirmDel(true)} aria-label={t('Xoá phiên')}><ITrash size={15} />{t('Xoá')}</button>
            )}
          </div>
          {raw ? (
            <pre aria-label={t('JSON thô')} tabIndex={0} style={{ margin: 0, padding: 12, borderRadius: 12, background: 'var(--paper)', color: 'var(--ink)', fontSize: 12, lineHeight: 1.5, overflow: 'auto', maxHeight: '60vh', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{JSON.stringify(view, null, 2)}</pre>
          ) : (
          <ol aria-label={t('Tin nhắn')} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {view.messages.map((m) => {
              const user = m.role === 'user';
              return (
                <li key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: user ? 'flex-end' : 'flex-start', gap: 2 }}>
                  <span style={{ maxWidth: '85%', padding: '8px 12px', borderRadius: 14, background: user ? 'var(--cobalt)' : 'var(--paper)', color: user ? '#fff' : 'var(--ink)', whiteSpace: 'pre-line', wordBreak: 'break-word' }}>
                    {m.voiceDur && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, opacity: 0.85, marginRight: 6 }}><IMic size={12} />{m.voiceDur}</span>}
                    <span className="sr">{user ? t('Bạn: ') : t('Trợ lý: ')}</span>{m.text}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>{new Date(m.createdAt).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                </li>
              );
            })}
          </ol>
          )}
        </section>
      )}
    </div>
  );
}
