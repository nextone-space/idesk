// Assistant drawer: floats over the page on the right, or docks to the right edge as a full-height
// sidebar that narrows the desk (setting desk.assistantDock; wide screens only).
// Chat by text or voice; link messages get a preview card with action buttons; answers to voice
// messages can be read aloud ("Nghe trả lời") when the speaker switch is on.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDesk, canAssistant } from '../store';
import type { Message, Pending } from '../types';
import { SHORTCUT_LOOK } from '../shared/links.js';
import { IChat, IClose, IMic, IMute, IArrowR, ISpeaker, IStop, ISliders, IPen, IDock } from './icons';
import { t, tx } from '@ui/i18n';
import { useCanDock } from '../usePhone';
import { inCanvas } from '../shortcuts';
import { startWebSpeech, speak, type VoiceSession } from '../voice/recorder';

const ACTION_LABEL: Record<string, string> = { task: tx('Gắn vào việc đang làm'), note: tx('Lưu thành ghi chú'), shortcut: tx('Lưu vào Lối tắt') };
// Vietnamese ones are catalog keys (tx), translated where shown; the vscode:// URI stays as is.
const SUGGESTIONS = [tx('Hôm nay còn việc gì?'), tx('Nhắc mình gọi nhà in 9h mai'), 'vscode://file/Users/ban/code/website'];
const DRAW_SUGGESTIONS = [tx('Vẽ sơ đồ quy trình đăng nhập'), tx('Nối các hình đang chọn'), tx('Sắp xếp lại cho gọn'), tx('Bắt đầu từ mẫu kanban'), tx('Biến sơ đồ này thành các việc')];

const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** Voice capture state machine shared by the drawer and the command box of mode C. */
export function useVoice(onDone: (text: string, dur: string) => void) {
  const { toast } = useDesk();
  const [listening, setListening] = useState(false);
  const [bars, setBars] = useState<number[]>([8, 14, 22, 30, 22, 14, 8, 12, 18]);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const session = useRef<VoiceSession | null>(null);

  const start = useCallback(async () => {
    if (session.current) return;
    setCaption('');
    setListening(true);
    const cb = {
      onLevel: (rms: number) => setBars((b) => b.map((_, i) => Math.max(6, Math.min(52, 6 + rms * 900 * (0.55 + 0.45 * Math.abs(Math.sin(Date.now() / 160 + i))))))),
      onText: (text: string) => setCaption(text),
      onError: (m: string) => toast(m),
    };
    try {
      session.current = await startWebSpeech(cb);
    } catch (e) {
      setListening(false);
      session.current = null;
      const msg = (e as Error).name === 'NotAllowedError' ? t('Chưa cho phép dùng micro.') : (e as Error).message;
      toast(msg);
    }
  }, [toast]);

  const cancel = useCallback(() => {
    session.current?.cancel();
    session.current = null;
    setListening(false);
    setCaption('');
  }, []);

  const finish = useCallback(async () => {
    const s = session.current;
    if (!s) return;
    session.current = null;
    setBusy(true);
    try {
      const { text, seconds } = await s.stop();
      if (text) onDone(text, fmtDur(seconds));
      else toast(t('Không nghe rõ, thử nói lại nhé.'));
    } finally {
      setBusy(false);
      setListening(false);
      setCaption('');
    }
  }, [onDone, toast]);

  useEffect(() => () => session.current?.cancel(), []);
  return { listening, bars, caption, busy, start, cancel, finish };
}

export function VoicePanel({ v, dark = true }: { v: ReturnType<typeof useVoice>; dark?: boolean }) {
  return (
    <div role="status" aria-live="polite" style={{ padding: '20px 20px 24px', background: dark ? 'var(--dark)' : '#fff', color: dark ? '#fff' : 'var(--ink)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: dark ? '#F8D08A' : '#8A4A06' }}>
        <span className="dot" style={{ background: 'var(--amber)', animation: 'pulse 1.2s infinite' }} />
        {v.busy ? t('Đang chuyển thành chữ…') : v.caption ? t('Đang nghe') : t('Đang nghe… hãy nói')}
      </div>
      <div aria-hidden style={{ display: 'flex', alignItems: 'center', gap: 5, height: 56 }}>
        {v.bars.map((h, i) => <span key={i} style={{ width: 6, borderRadius: 3, background: 'var(--amber)', height: h, transition: 'height 140ms' }} />)}
      </div>
      <p style={{ margin: 0, minHeight: 48, textAlign: 'center', fontSize: 15, lineHeight: 1.5, color: dark ? '#F3F2EE' : 'var(--ink)' }}>
        {v.caption ? `“${v.caption}”` : t('Ví dụ: “Nhắc mình gửi báo giá lúc 4 giờ chiều mai”')}
      </p>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" onClick={v.cancel} style={{ height: 44, padding: '0 16px', border: `1px solid ${dark ? '#3A3C44' : 'var(--line)'}`, borderRadius: 12, background: 'transparent', color: 'inherit', fontWeight: 500 }}>{t('Hủy')}</button>
        <button type="button" onClick={v.finish} disabled={v.busy} style={{ height: 44, padding: '0 18px', display: 'flex', alignItems: 'center', gap: 8, border: 0, borderRadius: 12, background: 'var(--amber)', color: 'var(--dark)', fontWeight: 600 }}>
          <IStop />{t('Dừng & gửi')}
        </button>
      </div>
    </div>
  );
}

const KIND_LABEL = { task: tx('việc'), note: tx('ghi chú'), shortcut: tx('lối tắt') };

/** Removals the assistant proposes: a list to tick, "Áp dụng" to remove them, "Hoàn tác" to bring them back. */
function Proposal({ id, p }: { id: string; p: Pending }) {
  const { act } = useDesk();
  const [off, setOff] = useState<Set<string>>(new Set());
  const chosen = p.items.filter((i) => !off.has(i.id));
  const btn = (primary: boolean) => ({ height: 36, padding: '0 12px', borderRadius: 10, fontSize: 13, fontWeight: 500, border: `1px solid ${primary ? 'var(--ink)' : '#D4D1C7'}`, background: primary ? 'var(--ink)' : '#fff', color: primary ? '#fff' : 'var(--ink)' }) as const;
  const open = p.state === 'open';
  const status = p.state === 'applied' ? t('Đã xoá {n} mục', { n: p.items.length }) : p.state === 'undone' ? t('Đã hoàn tác') : p.state === 'dismissed' ? t('Đã giữ nguyên') : '';
  return (
    <div role="group" aria-label={t('Đề xuất xoá')} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 10px', border: '1px solid var(--line)', borderRadius: 12, background: '#fff', color: 'var(--ink)' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>{t('Đề xuất xoá')}</span>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {p.items.map((i) => (
          <li key={i.kind + i.id}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              {open && <input type="checkbox" checked={!off.has(i.id)} onChange={() => setOff((o) => { const n = new Set(o); if (!n.delete(i.id)) n.add(i.id); return n; })} />}
              <span style={{ fontSize: 11, color: 'var(--muted)', flex: '0 0 auto' }}>{t(KIND_LABEL[i.kind])}</span>
              <span className="clamp1" style={p.state === 'applied' ? { textDecoration: 'line-through' } : undefined}>{i.title}</span>
            </label>
          </li>
        ))}
      </ul>
      {open ? (
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" disabled={!chosen.length} onClick={() => act.resolveProposal(id, 'apply', chosen.map((i) => i.id))} style={btn(true)}>{t('Áp dụng')} ({chosen.length})</button>
          <button type="button" onClick={() => act.resolveProposal(id, 'dismiss')} style={btn(false)}>{t('Không xoá')}</button>
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)' }}>
          <span role="status">{status}</span>
          {p.state === 'applied' && <button type="button" onClick={() => act.resolveProposal(id, 'undo')} style={btn(false)}>{t('Hoàn tác')}</button>}
        </div>
      )}
    </div>
  );
}

function Bubble({ m, speakOn, speakingId, onListen }: { m: Message; speakOn: boolean; speakingId: string | null; onListen: (m: Message) => void }) {
  const { act } = useDesk();
  const user = m.role === 'user';
  const lk = m.link;
  const l = lk ? SHORTCUT_LOOK[lk.type] : null;
  return (
    <div style={{ display: 'flex', justifyContent: user ? 'flex-end' : 'flex-start' }}>
      <div style={{ maxWidth: '90%', padding: '9px 12px', borderRadius: 16, background: user ? 'var(--cobalt)' : 'var(--paper)', color: user ? '#fff' : 'var(--ink)', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {m.voiceDur && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, opacity: 0.9 }}>
            <IMic size={14} />
            <span aria-hidden style={{ display: 'flex', alignItems: 'center', gap: 2, height: 16 }}>
              {[6, 12, 16, 9, 13, 7].map((h, i) => <span key={i} style={{ width: 3, height: h, borderRadius: 2, background: 'currentColor' }} />)}
            </span>
            {t('{duration} · tin nhắn thoại', { duration: m.voiceDur })}
          </span>
        )}
        <span style={{ wordBreak: 'break-word', whiteSpace: 'pre-line' }}>{m.text}</span>
        {lk && l && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', border: '1px solid var(--line)', borderRadius: 12, background: '#fff', color: 'var(--ink)' }}>
            <span style={{ width: 32, height: 32, flex: '0 0 32px', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, background: l.bg, color: l.fg }}>{l.letter}</span>
            <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3, minWidth: 0 }}>
              <span className="clamp1" style={{ fontWeight: 500 }}>{lk.title}</span>
              <span className="clamp1" style={{ fontSize: 12, color: 'var(--muted)' }}>{lk.sub}</span>
            </span>
          </span>
        )}
        {m.pending && <Proposal id={m.id} p={m.pending} />}
        {m.actions.length > 0 && !m.resolved && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {m.actions.map((a, j) => (
              <button key={a} type="button" onClick={() => act.messageAction(m.id, a)}
                style={{ height: 36, padding: '0 12px', borderRadius: 10, fontSize: 13, fontWeight: 500, border: `1px solid ${j === 0 ? 'var(--ink)' : '#D4D1C7'}`, background: j === 0 ? 'var(--ink)' : '#fff', color: j === 0 ? '#fff' : 'var(--ink)' }}>
                {t(ACTION_LABEL[a])}
              </button>
            ))}
          </div>
        )}
        {!user && m.spoken && speakOn && (
          <button type="button" onClick={() => onListen(m)} style={{ alignSelf: 'flex-start', height: 32, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 6, border: '1px solid #D4D1C7', borderRadius: 999, background: '#fff', fontSize: 12, fontWeight: 500, color: 'var(--ink)' }}>
            <ISpeaker size={13} sw={2} />{speakingId === m.id ? t('Đang đọc…') : t('Nghe trả lời')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Is the assistant taking up the right edge of the screen now (open, docked, and the screen is wide enough)? */
export function useDocked(): boolean {
  const { state, assistant } = useDesk();
  const canDock = useCanDock();
  return canDock && assistant.open && canAssistant(state) && String(state?.settings['desk.assistantDock'] ?? '0') === '1';
}

/** The drawer itself; rendered once by App, opened from the header buttons of every mode. */
export function AssistantDrawer() {
  const { state, act, assistant, setAssistantOpen, go, toast, route } = useDesk();
  const [msg, setMsg] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const lastSignal = useRef(assistant.voiceSignal);
  const lastCount = useRef(state?.messages.length ?? 0);
  const speakOn = String(state?.settings['desk.speak'] ?? '1') !== '0';
  const canvasImage = String(state?.settings['desk.canvasImage'] ?? '0') === '1';

  const canDock = useCanDock();
  const docked = useDocked();

  // The desk makes room for the docked panel (styles.css, .assistant-docked).
  useEffect(() => {
    if (!docked) return;
    const root = document.documentElement;
    root.classList.add('assistant-docked');
    return () => root.classList.remove('assistant-docked');
  }, [docked]);

  const voice = useVoice(useCallback((text: string, dur: string) => { act.chat(text, dur); }, [act]));

  // Mic button in any header -> open and listen.
  useEffect(() => {
    if (assistant.voiceSignal !== lastSignal.current) {
      lastSignal.current = assistant.voiceSignal;
      voice.start();
    }
  }, [assistant.voiceSignal, voice]);

  // Read the answer to a voice message aloud automatically when the speaker switch is on.
  useEffect(() => {
    const list = state?.messages ?? [];
    if (list.length > lastCount.current) {
      const last = list[list.length - 1];
      if (assistant.open && speakOn && last.role === 'assistant' && last.spoken && Date.now() - Date.parse(last.createdAt) < 15000) {
        setSpeakingId(last.id);
        speak(last.text, () => setSpeakingId(null));
      }
    }
    lastCount.current = list.length;
  }, [state?.messages, assistant.open, speakOn]);

  useEffect(() => {
    if (!assistant.open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inCanvas(e.target)) { if (voice.listening) voice.cancel(); else if (!docked) setAssistantOpen(false); } };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [assistant.open, voice, setAssistantOpen, docked]);

  if (!assistant.open || !state) return null;

  const send = (value = msg) => {
    const text = value.trim();
    if (!text) return;
    setMsg('');
    act.chat(text);
  };
  const listen = (m: Message) => { setSpeakingId(m.id); speak(m.text, () => setSpeakingId(null)); };
  const llm = state.llm ?? { backend: 'off', ready: false, detail: '', label: '', model: null };
  const llmNote = llm.ready ? null : t('Chưa có API key — nhập ở Cài đặt › Mô hình AI');
  const llmLine = llm.ready ? `${llm.label || llm.backend}${llm.model ? ' · ' + llm.model : ''} · ${t('key của bạn')}` : null;

  return (
    <aside aria-label={t('Trợ lý')} className={docked ? 'assistant-drawer docked' : 'assistant-drawer'}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '12px 10px 12px 16px', borderBottom: '1px solid var(--line-2)' }}>
        <span style={{ width: 34, height: 34, flex: '0 0 34px', marginRight: 6, borderRadius: 10, background: '#E9EEFC', color: 'var(--cobalt-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IChat /></span>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{t('Trợ lý')}</span>
          <span className="clamp1" style={{ fontSize: 12, color: 'var(--muted)' }} title={llm.detail}>{llmNote || llmLine || t('Gõ hoặc nói · tạo việc, ghi chú, lối tắt')}</span>
        </div>
        <button type="button" role="switch" aria-checked={speakOn} onClick={() => act.setSetting('desk.speak', speakOn ? '0' : '1')} aria-label={t('Đọc to câu trả lời')} title={t('Đọc to câu trả lời')}
          style={{ width: 36, height: 36, border: 0, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', background: speakOn ? '#FDF1DC' : 'transparent', color: speakOn ? '#8A4A06' : 'var(--muted)' }}>
          {speakOn ? <ISpeaker /> : <IMute />}
        </button>
        <button type="button" className="iconbtn" style={{ width: 36, height: 36 }} aria-label={t('Phiên mới')} title={t('Phiên mới — cất hội thoại này vào lịch sử (Alt+N)')} aria-keyshortcuts="Alt+N"
          disabled={!state.messages.some((m) => m.role === 'user') || assistant.pending}
          onClick={() => { voice.cancel(); act.newChatSession().then(() => toast(t('Đã bắt đầu phiên mới · phiên cũ xem ở Cài đặt › Lịch sử hội thoại'))); }}>
          <IPen />
        </button>
        <a href="#/settings/llm" onClick={(e) => { e.preventDefault(); voice.cancel(); setAssistantOpen(false); go({ page: 'settings', section: 'llm' }); }} aria-label={t('Cài đặt trợ lý')} title={t('Cài đặt trợ lý (model, API key)')} className="iconbtn" style={{ width: 36, height: 36 }}><ISliders /></a>
        {canDock && (
          <button type="button" aria-pressed={docked} onClick={() => act.setSetting('desk.assistantDock', docked ? '0' : '1')} aria-label={t('Ghim vào cạnh phải')} title={docked ? t('Bỏ ghim (trở lại khung nổi)') : t('Ghim vào cạnh phải')} className="iconbtn" style={{ width: 36, height: 36, ...(docked ? { background: '#E9EEFC', color: 'var(--cobalt-ink)' } : {}) }}>
            <IDock />
          </button>
        )}
        <button type="button" onClick={() => { voice.cancel(); setAssistantOpen(false); }} title={docked ? t('Ẩn trợ lý (Alt+A)') : t('Ẩn trợ lý (Esc · Alt+A)')} aria-label={t('Ẩn trợ lý')} className="iconbtn" style={{ width: 36, height: 36 }}><IClose /></button>
      </div>

      <div role="log" aria-label={t('Hội thoại')} className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column-reverse', padding: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {state.messages.map((m) => <Bubble key={m.id} m={m} speakOn={speakOn} speakingId={speakingId} onListen={listen} />)}
          {assistant.pending && <div className="typing" aria-label={t('Trợ lý đang trả lời')} style={{ padding: '10px 12px', borderRadius: 16, background: 'var(--paper)', alignSelf: 'flex-start' }}><span /><span /><span /></div>}
        </div>
      </div>

      {voice.listening ? (
        <div style={{ borderTop: '1px solid var(--line-2)' }}><VoicePanel v={voice} /></div>
      ) : (
        <div style={{ padding: '12px 16px 16px', borderTop: '1px solid var(--line-2)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {route.page === 'draw' && llm.ready && (
            <label title={t('Gửi kèm ảnh chụp bản vẽ (kể cả hình dán vào) tới nhà cung cấp AI để trợ lý nhìn được bố cục')} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)' }}>
              <input type="checkbox" checked={canvasImage} onChange={() => act.setSetting('desk.canvasImage', canvasImage ? '0' : '1')} />
              {t('Cho trợ lý nhìn ảnh bản vẽ')}
            </label>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {(route.page === 'draw' ? DRAW_SUGGESTIONS : SUGGESTIONS).map((raw) => t(raw)).map((s) => (
              <button key={s} type="button" onClick={() => send(s)} title={s} style={{ height: 32, padding: '0 10px', border: '1px solid var(--line-3)', borderRadius: 999, background: '#fff', fontSize: 12 }}>
                {s.length > 26 ? s.slice(0, 24) + '…' : s}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 4px 4px 12px', border: '1px solid #D4D1C7', borderRadius: 14 }}>
            <label style={{ flex: 1, minWidth: 0, display: 'flex' }}>
              <span className="sr">{t('Nhắn cho trợ lý')}</span>
              <input type="text" autoFocus value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }} placeholder={t('Hỏi, giao việc, dán link…')}
                style={{ flex: 1, minWidth: 0, height: 40, border: 0, outline: 'none', background: 'transparent' }} />
            </label>
            <button type="button" onClick={voice.start} aria-label={t('Chuyển sang nói')} style={{ width: 40, height: 40, border: 0, borderRadius: 10, background: '#F0EEE8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IMic size={17} /></button>
            <button type="button" onClick={() => send()} aria-label={t('Gửi')} style={{ width: 40, height: 40, border: 0, borderRadius: 10, background: 'var(--cobalt)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IArrowR /></button>
          </div>
        </div>
      )}
    </aside>
  );
}
