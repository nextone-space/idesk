// Full-screen Focus: dark, big ring timer, steps to tick, quick note, "Tiếp theo", ambient sound,
// and a quick assistant box that answers without leaving focus.
import { useEffect, useRef, useState } from 'react';
import { useDesk, useFocusClock, useFocusTask, canAssistant } from '../store';
import { dueLabel } from '../shared/dates.js';
import { SpacePill } from './Tasks';
import { IArrowL, IArrowR, IBellOff, IChat, ICheck, IPause, IPlay, IRain, IPlus } from './icons';
import { useAmbientRain } from '../voice/ambient';
import { t } from '@ui/i18n';

export function FocusScreen() {
  const { state, act, go, mode } = useDesk();
  const clock = useFocusClock();
  const task = useFocusTask();
  const [ask, setAsk] = useState('');
  const [newStep, setNewStep] = useState('');
  const [note, setNote] = useState(state?.focus.quickNote ?? '');
  const noteTimer = useRef<number | undefined>(undefined);
  const sound = !!state?.focus.sound;
  useAmbientRain(sound && clock.running);

  // Esc (outside a text field) goes back to the desk.
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('input,textarea')) go(mode); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [go, mode]);

  useEffect(() => { document.title = `${clock.text} · ${task?.title ?? t('Tập trung')}`; return () => { document.title = t('Bàn làm việc'); }; }, [clock.text, task?.title]);

  if (!state) return null;
  const f = state.focus;
  const C = 2 * Math.PI * 140;
  const frac = Math.max(0, Math.min(1, clock.secs / (clock.total || 1500)));
  const steps = task?.steps ?? [];
  const stepsDone = steps.filter((s) => s.done).length;
  const next = state.tasks.find((t) => t.status !== 'done' && t.id !== task?.id && t.status === 'doing') || state.tasks.find((t) => t.status === 'todo' && t.id !== task?.id);
  const sessionDots = [1, 2, 3, 4].map((i) => (i < (f.session % 4 || 4) ? 'done' : i === (f.session % 4 || 4) ? 'cur' : 'todo'));

  const sendAsk = async () => {
    const text = ask.trim();
    if (!text) return;
    setAsk('');
    await act.chat(text);
  };

  return (
    <div className="dark" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#121316', color: '#F3F2EE' }}>
      <style>{`.focus-step:hover{background:#22242A} .dark input::placeholder,.dark textarea::placeholder{color:#8E9098}`}</style>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '20px 32px' }}>
        <a href={'#/' + mode} onClick={(e) => { e.preventDefault(); go(mode); }} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 14px', border: '1px solid #2C2E35', borderRadius: 12, textDecoration: 'none', fontWeight: 500, color: '#F3F2EE' }}>
          <IArrowL />{t('Về bàn làm việc')}
        </a>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, height: 36, padding: '0 12px', borderRadius: 999, background: '#1B1C21', color: '#C9CBD2', fontSize: 13 }}>
            <IBellOff />{t('Thông báo đang tắt')}
          </span>
          <button type="button" onClick={() => act.focus('sound', { sound: sound ? null : 'rain' })} aria-pressed={sound}
            style={{ display: 'flex', alignItems: 'center', gap: 8, height: 36, padding: '0 12px', borderRadius: 999, fontSize: 13, border: `1px solid ${sound ? '#4A3B1A' : '#2C2E35'}`, background: sound ? '#2A2416' : 'transparent', color: sound ? '#F8D08A' : '#C9CBD2' }}>
            <IRain />{sound ? t('Âm thanh: Mưa nhẹ') : t('Âm thanh: Tắt')}
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#C9CBD2' }}>
          {t('Phiên {n}', { n: f.session })}
          <span aria-hidden style={{ display: 'flex', gap: 5 }}>
            {sessionDots.map((d, i) => <span key={i} style={{ width: 8, height: 8, borderRadius: '50%', background: d === 'done' ? 'var(--amber)' : d === 'todo' ? '#3A3C44' : 'transparent', border: d === 'cur' ? '2px solid var(--amber)' : 0 }} />)}
          </span>
        </div>
      </header>

      <main style={{ flex: 1, width: '100%', maxWidth: 1160, margin: '0 auto', padding: '16px 32px 24px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 48 }}>
        <section aria-label={t('Đồng hồ tập trung')} style={{ flex: '1 1 360px', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28 }}>
          <div style={{ position: 'relative', width: 320, maxWidth: '100%', aspectRatio: '1 / 1' }}>
            <svg role="img" aria-label={t('Thời gian còn lại của phiên')} viewBox="0 0 320 320" style={{ width: '100%', height: '100%', display: 'block' }}>
              <circle cx="160" cy="160" r="140" fill="none" stroke="#26282E" strokeWidth="12" />
              <circle cx="160" cy="160" r="140" fill="none" stroke="#F5A524" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(C * frac).toFixed(1)} ${C.toFixed(1)}`} transform="rotate(-90 160 160)" style={{ transition: 'stroke-dasharray 900ms linear' }} />
            </svg>
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <span className="tabnum" role="timer" style={{ fontSize: 76, fontWeight: 600, lineHeight: 1, letterSpacing: '-0.03em' }}>{clock.text}</span>
              <span style={{ fontSize: 13, color: '#A3A5AD' }}>{clock.running ? t('đang chạy · phiên {n} phút', { n: Math.round(clock.total / 60) }) : clock.secs === 0 ? t('hết giờ — nghỉ 5 phút nhé') : t('đã tạm dừng')}</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
            <button type="button" onClick={() => act.focus(clock.running ? 'pause' : clock.secs === 0 ? 'start' : 'resume')} disabled={!task}
              style={{ height: 48, padding: '0 24px', display: 'flex', alignItems: 'center', gap: 8, border: 0, borderRadius: 14, background: 'var(--amber)', color: 'var(--dark)', fontWeight: 600 }}>
              {clock.running ? <IPause /> : <IPlay />}{clock.running ? t('Tạm dừng') : clock.secs === (clock.total || 1500) ? t('Bắt đầu') : t('Tiếp tục')}
            </button>
            <button type="button" onClick={() => act.focus('add5')} style={{ height: 48, padding: '0 18px', border: '1px solid #2C2E35', borderRadius: 14, background: 'transparent', fontWeight: 500 }}>{t('+5 phút')}</button>
            <button type="button" onClick={() => act.focus('reset')} style={{ height: 48, padding: '0 18px', border: '1px solid #2C2E35', borderRadius: 14, background: 'transparent', fontWeight: 500 }}>{t('Đặt lại')}</button>
            <button type="button" onClick={() => act.focus('finish')} disabled={!task} style={{ height: 48, padding: '0 18px', display: 'flex', alignItems: 'center', gap: 8, border: '1px solid #2C2E35', borderRadius: 14, background: 'transparent', fontWeight: 500 }}><ICheck size={15} />{t('Xong việc')}</button>
          </div>
        </section>

        <section aria-labelledby="h-focus-task" style={{ flex: '1 1 420px', minWidth: 0, background: '#1B1C21', border: '1px solid #2C2E35', borderRadius: 24, padding: 28, display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#A3A5AD' }}>{t('Việc đang làm')}</span>
            <h1 id="h-focus-task" style={{ margin: 0, fontSize: 28, lineHeight: 1.25, fontWeight: 700, letterSpacing: '-0.01em', textWrap: 'balance' } as React.CSSProperties}>{task?.title ?? t('Chưa chọn việc')}</h1>
            {task && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 12 }}>
                <SpacePill id={task.space} dark />
                {task.priority && <span style={{ padding: '3px 10px', borderRadius: 999, background: '#3A2626', color: '#FFC9C2', fontWeight: 500 }}>{t('Ưu tiên')}</span>}
                <span style={{ padding: '3px 10px', borderRadius: 999, background: '#26282E', color: '#D5D6DC' }}>{t('Hạn: {due}', { due: dueLabel(task.due).toLowerCase() })}</span>
              </div>
            )}
          </div>

          {task && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                <span style={{ fontWeight: 600 }}>{t('Các bước nhỏ')}</span>
                <span className="tabnum" style={{ color: '#A3A5AD' }}>{stepsDone}/{steps.length}</span>
              </div>
              <div style={{ height: 4, borderRadius: 999, background: '#26282E', overflow: 'hidden', marginBottom: 4 }}>
                <div style={{ height: '100%', borderRadius: 999, background: 'var(--amber)', width: steps.length ? `${Math.round((stepsDone / steps.length) * 100)}%` : 0 }} />
              </div>
              {steps.map((st) => (
                <button key={st.id} type="button" className="focus-step" onClick={() => act.toggleStep(st.id, !st.done)} aria-pressed={st.done}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 46, padding: '0 10px', border: 0, borderRadius: 12, background: 'transparent', textAlign: 'left' }}>
                  <span style={{ width: 20, height: 20, flex: '0 0 20px', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1.5px solid ${st.done ? 'var(--amber)' : '#5A5C64'}`, background: st.done ? 'var(--amber)' : 'transparent', color: 'var(--dark)' }}>
                    {st.done && <ICheck size={13} sw={3.2} />}
                  </span>
                  <span style={{ flex: 1, fontSize: 14, color: st.done ? '#A3A5AD' : '#F3F2EE', textDecoration: st.done ? 'line-through' : 'none' }}>{st.label}</span>
                </button>
              ))}
              <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 42, padding: '0 10px', color: '#8E9098' }}>
                <IPlus size={16} />
                <span className="sr">{t('Thêm bước')}</span>
                <input value={newStep} onChange={(e) => setNewStep(e.target.value)} placeholder={t('Thêm bước nhỏ…')}
                  onKeyDown={(e) => { if (e.key === 'Enter' && newStep.trim()) { act.addStep(task.id, newStep.trim()); setNewStep(''); } }}
                  style={{ flex: 1, border: 0, outline: 'none', background: 'transparent', fontSize: 14 }} />
              </label>
            </div>
          )}

          <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t('Ghi chú nhanh')}</span>
            <textarea rows={3} value={note} placeholder={t('Viết ra mọi thứ chợt nghĩ đến để đầu óc nhẹ nhõm…')}
              onChange={(e) => { setNote(e.target.value); window.clearTimeout(noteTimer.current); const v = e.target.value; noteTimer.current = window.setTimeout(() => act.focus('note', { text: v }), 600); }}
              style={{ width: '100%', resize: 'none', padding: '12px 14px', border: '1px solid #2C2E35', borderRadius: 12, background: '#141519', color: '#F3F2EE', fontSize: 14, lineHeight: 1.5, outline: 'none' }} />
            {note.trim() && (
              <button type="button" onClick={() => { act.createNote({ title: note.trim().split(/\s+/).slice(0, 7).join(' '), body: note.trim(), space: task?.space }); setNote(''); act.focus('note', { text: '' }); }}
                style={{ alignSelf: 'flex-start', height: 32, padding: '0 12px', border: '1px solid #2C2E35', borderRadius: 10, background: 'transparent', fontSize: 12 }}>{t('Lưu thành ghi chú')}</button>
            )}
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 16, borderTop: '1px solid #2C2E35', fontSize: 13, color: '#A3A5AD' }}>
            <span style={{ fontWeight: 600, color: '#F3F2EE' }}>{t('Tiếp theo')}</span>
            <span className="clamp1" style={{ flex: 1, minWidth: 0 }}>{next ? `${next.title} · ${dueLabel(next.due)}` : t('Không còn việc nào')}</span>
            {next && <button type="button" onClick={() => act.focus('start', { taskId: next.id })} style={{ border: 0, background: 'transparent', color: '#F8D08A', fontSize: 13 }}>{t('Chuyển sang')}</button>}
          </div>
        </section>
      </main>

      {canAssistant(state) && <div style={{ width: '100%', maxWidth: 760, margin: '0 auto', padding: '0 32px 32px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <FocusAnswer />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 6px 6px 18px', border: '1px solid #2C2E35', borderRadius: 18, background: '#1B1C21' }}>
          <IChat size={18} style={{ flex: '0 0 18px', color: '#A3A5AD' }} />
          <label style={{ flex: 1, minWidth: 0, display: 'flex' }}>
            <span className="sr">{t('Hỏi nhanh trợ lý')}</span>
            <input type="text" value={ask} onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') sendAsk(); }} placeholder={t('Hỏi nhanh hoặc ghi lại ý — vẫn giữ Focus')}
              style={{ flex: 1, minWidth: 0, height: 44, border: 0, outline: 'none', background: 'transparent', fontSize: 14 }} />
          </label>
          <button type="button" aria-label={t('Gửi cho trợ lý')} onClick={sendAsk} style={{ width: 44, height: 44, flex: '0 0 44px', border: 0, borderRadius: 12, background: '#F3F2EE', color: 'var(--dark)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <IArrowR size={18} />
          </button>
        </div>
      </div>}
    </div>
  );
}

/** Last assistant answer to a quick question asked from the focus screen. */
function FocusAnswer() {
  const { state, assistant } = useDesk();
  const [since] = useState(() => new Date().toISOString());
  if (!state) return null;
  if (assistant.pending) return <p role="status" style={{ margin: 0, padding: '10px 14px', borderRadius: 14, background: '#1B1C21' }} className="typing" aria-label={t('Trợ lý đang trả lời')}><span /><span /><span /></p>;
  const last = [...state.messages].reverse().find((m) => m.role === 'assistant' && m.createdAt > since);
  if (!last) return null;
  return <p role="status" style={{ margin: 0, padding: '10px 14px', borderRadius: 14, background: '#1B1C21', color: '#D5D6DC', fontSize: 14 }}>{last.text}</p>;
}
