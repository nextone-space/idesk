// C — Trợ lý trung tâm: one big command box (Hỏi trợ lý / Tạo việc / Ghi chú / Tìm) with live suggestions,
// link preview + actions and voice input; three "Hôm nay" cards under it (two when focus is off); shortcut chips at the bottom.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDesk, focusOn, useFocusTask } from '../store';
import type { DeskState, Message } from '../types';
import { Brand, ModeSwitcher, FocusSwitch, AssistantButtons } from '../components/TopBar';
import { UserMenu } from '../components/UserMenu';
import { useVoice, VoicePanel } from '../components/Assistant';
import { Shortcuts } from '../components/Shortcuts';
import { openNote, openTask } from '../components/TaskDialog';
import { IChat, ICheck, IClose, IMic } from '../components/icons';
import { matches as matchText, parseLink, stripLink, space, SHORTCUT_LOOK } from '../shared/links.js';
import { dueLabel, longDate } from '../shared/dates.js';
import { parseDueText } from '../local/due';
import { CFocusCard, CNotesCard, CTasksCard } from './ModeCCards';
import { t, tx } from '@ui/i18n';

type CmdMode = 'ask' | 'task' | 'note' | 'find';
const CMD_MODES: [CmdMode, string, string][] = [
  ['ask', tx('Hỏi trợ lý'), tx('Hỏi bất cứ điều gì về việc và ghi chú của bạn…')],
  ['task', tx('+ Tạo việc'), tx('Việc cần làm… ví dụ: gửi báo giá mai 17h')],
  ['note', tx('+ Ghi chú'), tx('Ghi lại một ý tưởng…')],
  ['find', tx('Tìm'), tx('Tìm việc, ghi chú, liên kết…')],
];

type Parsed = NonNullable<ReturnType<typeof parseLink>>;
interface Hit { key: string; kind: string; title: string; sub: string; open: () => void }
type UndoKind = 'task' | 'note' | 'shortcut' | 'link';
interface Result { text: string; undo?: { kind: UndoKind; before: Set<string>; taskId?: string } }

const linkSub = (lk: Parsed) => (lk.type === 'web' ? lk.domain : SHORTCUT_LOOK[lk.type as 'folder' | 'app'].label + ' · ' + lk.raw);

// ---------------------------------------------------------------- the screen

export function ModeC() {
  const desk = useDesk();
  const { state, act, assistant, openSearch, setAssistantOpen } = desk;
  const focusTask = useFocusTask();
  const showFocus = focusOn(state);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState<CmdMode>('ask');
  const [sel, setSel] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [ask, setAsk] = useState<{ before: Set<string>; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef<DeskState | null>(state);
  stateRef.current = state;
  const now = useClock();

  const cur = CMD_MODES.find((m) => m[0] === mode)!;
  const query = q.trim();
  const qLink = query ? (parseLink(query) as Parsed | null) : null;
  const qText = qLink ? stripLink(query) : query;
  const dueInfo = mode === 'task' && query ? parseDueText(query) : null;

  // Matching tasks, notes, links and shortcuts (accent-insensitive).
  const hits = useMemo<Hit[]>(() => {
    if (!state || !query) return [];
    const needle = qLink ? qLink.domain : query;
    const out: Hit[] = [];
    for (const tk of state.tasks) {
      if (tk.status !== 'done' && matchText(needle, tk.title, space(tk.space).label)) out.push({ key: 't' + tk.id, kind: tx('Việc'), title: tk.title, sub: dueLabel(tk.due), open: () => openTask(tk.id) });
    }
    for (const n of state.notes) {
      if (matchText(needle, n.title, n.body)) out.push({ key: 'n' + n.id, kind: tx('Ghi chú'), title: n.title, sub: space(n.space).label, open: () => openNote(n.id) });
    }
    for (const s of state.shortcuts) {
      if (matchText(needle, s.name, s.display)) out.push({ key: 's' + s.id, kind: tx('Lối tắt'), title: s.name, sub: s.display, open: () => act.openShortcut(s) });
    }
    for (const tk of state.tasks) for (const l of tk.links) {
      if (matchText(needle, l.title, l.domain)) out.push({ key: 'tl' + tk.id + (l.id || l.url), kind: tx('Liên kết'), title: l.title, sub: l.domain, open: () => act.openShortcut({ id: '', type: l.type || 'web', uri: l.url }) });
    }
    for (const n of state.notes) for (const l of n.links) {
      if (matchText(needle, l.title, l.domain)) out.push({ key: 'nl' + n.id + (l.id || l.url), kind: tx('Liên kết'), title: l.title, sub: l.domain, open: () => act.openShortcut({ id: '', type: l.type || 'web', uri: l.url }) });
    }
    return out.slice(0, 4);
  }, [state, query, qLink?.domain, act]);

  const actionText = (() => {
    if (!query) return '';
    if (qLink) {
      const where = qLink.type === 'web' ? qLink.domain : qLink.title;
      return {
        ask: focusTask ? t('Gửi link cho trợ lý — gắn vào việc đang làm') : t('Gửi link cho trợ lý'),
        task: dueInfo?.due
          ? t('Tạo việc “{title}” kèm link · hạn {due}', { title: (dueInfo ? stripLink(dueInfo.title) : qText) || t('Xem {target}', { target: where }), due: dueLabel(dueInfo.due) })
          : t('Tạo việc “{title}” kèm link', { title: (dueInfo ? stripLink(dueInfo.title) : qText) || t('Xem {target}', { target: where }) }),
        note: t('Lưu ghi chú kèm link {link}', { link: where }),
        find: t('Tìm việc và ghi chú có link {link}', { link: where }),
      }[mode];
    }
    return {
      ask: t('Hỏi trợ lý: “{query}”', { query }),
      task: dueInfo?.due
        ? t('Tạo việc “{title}” · hạn {due}', { title: dueInfo.title || query, due: dueLabel(dueInfo.due) })
        : t('Tạo việc “{title}”', { title: dueInfo?.title || query }),
      note: t('Lưu ghi chú “{text}”', { text: query }),
      find: t('Tìm “{query}” trong mọi nơi', { query }),
    }[mode];
  })();

  const ids = (list: { id?: string }[]) => new Set(list.map((x) => x.id || ''));
  const done = (text: string, undo?: Result['undo']) => { setQ(''); setSel(0); setAsk(null); setResult({ text, undo }); };

  // ---- actions on a pasted link (preview card)
  const attachToFocus = (lk: Parsed) => {
    if (!focusTask || !state) return;
    const before = ids(focusTask.links);
    act.attachLink(focusTask.id, { url: lk.url, title: lk.title, domain: lk.domain, type: lk.type });
    done(t('Đã gắn link {link} vào việc “{task}”.', { link: lk.type === 'web' ? lk.domain : lk.title, task: focusTask.title }), { kind: 'link', before, taskId: focusTask.id });
  };
  const linkToNote = (text: string, lk: Parsed) => {
    if (!state) return;
    const before = ids(state.notes);
    act.addNote(text);
    done(t('Đã lưu ghi chú kèm link {link} vào Cá nhân.', { link: lk.type === 'web' ? lk.domain : lk.title }), { kind: 'note', before });
  };
  const linkToShortcut = async (lk: Parsed) => {
    if (!state) return;
    const before = ids(state.shortcuts);
    if (await act.addShortcut(lk.raw)) done(t('Đã lưu “{name}” vào Lối tắt.', { name: lk.title }), { kind: 'shortcut', before });
  };

  // ---- submit per mode (Enter, send button, voice)
  const submit = useCallback((raw: string, voiceDur: string | null = null) => {
    const text = raw.trim();
    const s = stateRef.current;
    if (!text || !s) return;
    const lk = parseLink(text) as Parsed | null;
    const ft = s.tasks.find((x) => x.id === s.focus.taskId) || null;
    if (mode === 'task') {
      const { title, due } = parseDueText(text);
      const where = lk ? (lk.type === 'web' ? lk.domain : lk.title) : '';
      const shown = (lk ? stripLink(title) : title) || t('Xem {target}', { target: where });
      const before = ids(s.tasks);
      act.addTask(title, due ? { due } : {});
      const p = { title: shown, due: due ? dueLabel(due) : '', link: where };
      done(due
        ? (lk ? t('Đã tạo việc “{title}” · hạn {due} kèm link {link}.', p) : t('Đã tạo việc “{title}” · hạn {due}.', p))
        : (lk ? t('Đã tạo việc “{title}” kèm link {link}.', p) : t('Đã tạo việc “{title}”.', p)), { kind: 'task', before });
    } else if (mode === 'note') {
      const before = ids(s.notes);
      act.addNote(text);
      done(lk
        ? t('Đã lưu ghi chú kèm link {link} vào Cá nhân.', { link: lk.type === 'web' ? lk.domain : lk.title })
        : t('Đã lưu ghi chú “{text}” vào Cá nhân.', { text }), { kind: 'note', before });
    } else if (mode === 'find') {
      openSearch(lk ? lk.domain : text);
    } else if (lk && ft && !voiceDur) {
      const before = ids(ft.links);
      act.attachLink(ft.id, { url: lk.url, title: lk.title, domain: lk.domain, type: lk.type });
      done(t('Trợ lý: đã gắn link {link} vào việc “{task}”.', { link: lk.type === 'web' ? lk.domain : lk.title, task: ft.title }), { kind: 'link', before, taskId: ft.id });
    } else {
      setQ('');
      setSel(0);
      setResult(null);
      setAsk({ before: ids(s.messages), text });
      act.chat(text, voiceDur);
    }
  }, [mode, act, openSearch]);

  const voice = useVoice(useCallback((text: string, dur: string) => submit(text, mode === 'ask' ? dur : null), [submit, mode]));

  const undo = () => {
    const s = stateRef.current;
    const u = result?.undo;
    setResult(null);
    if (!s || !u) return;
    const fresh = <T extends { id?: string; createdAt?: string }>(list: T[]) => list.filter((x) => !u.before.has(x.id || '')).sort((a, b) => Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '') || 0).pop();
    if (u.kind === 'task') { const tk = fresh(s.tasks); if (tk) act.deleteTask(tk.id); }
    else if (u.kind === 'note') { const n = fresh(s.notes); if (n) act.deleteNote(n.id); }
    else if (u.kind === 'shortcut') { const x = fresh(s.shortcuts); if (x) act.deleteShortcut(x.id); }
    else { const task = s.tasks.find((x) => x.id === u.taskId); const l = task && fresh(task.links); if (l?.id) act.removeLink(l.id); }
  };

  // The newest assistant answer to what was asked from this box.
  const answer: Message | null = ask && state ? state.messages.filter((m) => m.role === 'assistant' && !ask.before.has(m.id)).pop() || null : null;

  const options = query ? 1 + hits.length : 0;
  const curSel = Math.min(sel, Math.max(options - 1, 0));
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && options) { e.preventDefault(); setSel((curSel + 1) % options); }
    else if (e.key === 'ArrowUp' && options) { e.preventDefault(); setSel((curSel - 1 + options) % options); }
    else if (e.key === 'Enter') { e.preventDefault(); if (curSel > 0 && hits[curSel - 1]) hits[curSel - 1].open(); else submit(q); }
    else if (e.key === 'Escape' && q) { e.preventDefault(); setQ(''); setSel(0); }
  };

  useEffect(() => { if (!voice.listening) return; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') voice.cancel(); }; document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [voice]);

  if (!state) return <div className="shell" />;

  const typing = query.length > 0 && !voice.listening;
  const idle = !typing && !voice.listening;
  const timeText = `${longDate(now)} · ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const lkLook = qLink ? SHORTCUT_LOOK[qLink.type as 'web' | 'folder' | 'app'] : null;
  const linkActions = qLink ? (qLink.type === 'web'
    ? [['attach', t('Gắn vào việc đang làm')], ['note', t('Lưu thành ghi chú')], ['shortcut', t('Lưu vào Lối tắt')]]
    : [['shortcut', t('Lưu vào Lối tắt')], ['attach', t('Gắn vào việc đang làm')]]) as [string, string][] : [];

  return (
    <div className="shell c-shell">
      <style>{`.c-opt:hover{background:#F4F3EF}
@media (max-width:900px){.c-cards{grid-template-columns:1fr !important;flex:none !important}.c-cards>section{min-height:220px !important}.c-hint{display:none}}`}</style>
      <header className="topbar" style={{ padding: '16px 28px', justifyContent: 'space-between' }}>
        <Brand showDate={false} />
        <div className="topbar-right" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 10 }}>
          <span className="c-time" style={{ fontSize: 13, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{timeText}</span>
          <ModeSwitcher current="C" />
          <FocusSwitch />
          <AssistantButtons />
          <UserMenu />
        </div>
      </header>

      <main style={{ flex: 1, minHeight: 0, width: '100%', maxWidth: 860, margin: '0 auto', padding: '24px 28px 28px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 'clamp(26px, 4vw, 36px)', lineHeight: 1.2, fontWeight: 700, letterSpacing: '-0.02em' }}>{greeting(now)}</h2>
          <p style={{ margin: 0, color: 'var(--muted)' }}>{t('Một ô duy nhất để hỏi, giao việc, ghi chú và tìm kiếm.')}</p>
        </div>

        {/* Command box */}
        <div style={{ flex: '0 0 auto', background: '#fff', border: '1px solid #E1DED5', borderRadius: 22, boxShadow: '0 12px 32px rgba(40,36,24,0.08)', padding: '8px 8px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 0 14px' }}>
            <IChat size={20} style={{ color: 'var(--muted)', flex: '0 0 20px' }} />
            <label style={{ flex: 1, minWidth: 0, display: 'flex' }}>
              <span className="sr">{t(cur[1]).replace('+ ', '')}</span>
              <input ref={inputRef} type="text" value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={onKey} placeholder={t(cur[2])} autoFocus
                role="combobox" aria-expanded={typing} aria-controls="c-suggest" aria-autocomplete="list" aria-activedescendant={typing ? 'c-opt-' + curSel : undefined}
                style={{ flex: 1, minWidth: 0, height: 56, border: 0, outline: 'none', background: 'transparent', fontSize: 18 }} />
            </label>
            <button type="button" onClick={() => (voice.listening ? voice.finish() : voice.start())} aria-label={voice.listening ? t('Dừng và gửi') : t('Nói với trợ lý')} aria-pressed={voice.listening} title={t('Nói với trợ lý')}
              style={{ width: 48, height: 48, flex: '0 0 48px', border: 0, borderRadius: 14, background: voice.listening ? 'var(--amber)' : '#F0EEE8', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <IMic size={19} />
            </button>
            <button type="button" onClick={() => submit(q)} aria-label={t('Gửi')} disabled={!query}
              style={{ width: 48, height: 48, flex: '0 0 48px', border: 0, borderRadius: 14, background: 'var(--ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: query ? 1 : 0.85 }}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
            </button>
          </div>
          <div role="group" aria-label={t('Chế độ')} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: '0 6px' }}>
            {CMD_MODES.map(([id, label]) => {
              const on = mode === id;
              return (
                <button key={id} type="button" aria-pressed={on} onClick={() => { setMode(id); inputRef.current?.focus(); }}
                  style={{ height: 36, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 6, borderRadius: 999, fontSize: 13, fontWeight: 500, border: `1px solid ${on ? 'var(--ink)' : 'var(--line-3)'}`, background: on ? 'var(--ink)' : '#fff', color: on ? '#fff' : 'var(--ink)' }}>
                  {t(label)}
                </button>
              );
            })}
            <span className="c-hint" style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--muted)', paddingRight: 6 }}>{t('Mẹo: dán link để đính kèm · “mai 9h” để đặt hạn')}</span>
          </div>
        </div>

        {/* Result of the last command */}
        {result && (
          <div role="status" style={{ flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 12px 12px 16px', borderRadius: 16, background: '#E7F4EC', border: '1px solid #C6E6D2', color: '#17552F' }}>
            <ICheck size={18} sw={2.2} />
            <span style={{ flex: 1, minWidth: 0 }}>{result.text}</span>
            {result.undo && <button type="button" onClick={undo} style={{ height: 36, padding: '0 12px', border: 0, borderRadius: 10, background: 'transparent', color: '#17552F', fontWeight: 600 }}>{t('Hoàn tác')}</button>}
            <button type="button" className="iconbtn" onClick={() => setResult(null)} aria-label={t('Đóng thông báo')} style={{ color: '#17552F' }}><IClose size={16} /></button>
          </div>
        )}

        {/* Inline answer of the assistant */}
        {ask && !typing && !voice.listening && (
          <div role="status" aria-live="polite" style={{ flex: '0 1 auto', minHeight: 0, maxHeight: 220, display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 12px 12px 16px', borderRadius: 16, background: '#F3F6FE', border: '1px solid #D9E1F8', color: 'var(--ink)' }}>
            <span style={{ width: 28, height: 28, flex: '0 0 28px', borderRadius: 8, background: '#E9EEFC', color: 'var(--cobalt-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IChat size={15} /></span>
            <div className="scroll" style={{ flex: 1, minWidth: 0, maxHeight: 196, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="clamp1" style={{ fontSize: 12, color: 'var(--muted)' }}>{t('Bạn: {text}', { text: ask.text })}</span>
              {answer ? (
                <>
                  <span style={{ whiteSpace: 'pre-line', wordBreak: 'break-word' }}>{answer.text}</span>
                  {answer.link && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', border: '1px solid var(--line)', borderRadius: 12, background: '#fff', alignSelf: 'flex-start', maxWidth: '100%' }}>
                      <span style={{ width: 28, height: 28, flex: '0 0 28px', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, background: SHORTCUT_LOOK[answer.link.type].bg, color: SHORTCUT_LOOK[answer.link.type].fg }}>{SHORTCUT_LOOK[answer.link.type].letter}</span>
                      <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3, minWidth: 0 }}>
                        <span className="clamp1" style={{ fontWeight: 500 }}>{answer.link.title}</span>
                        <span className="clamp1" style={{ fontSize: 12, color: 'var(--muted)' }}>{answer.link.sub}</span>
                      </span>
                    </span>
                  )}
                  {answer.actions.length > 0 && !answer.resolved && (
                    <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {answer.actions.map((a, j) => (
                        <button key={a} type="button" className="btn btn-sm" onClick={() => act.messageAction(answer.id, a)}
                          style={j === 0 ? { background: 'var(--ink)', color: '#fff', borderColor: 'var(--ink)' } : undefined}>
                          {{ task: t('Gắn vào việc đang làm'), note: t('Lưu thành ghi chú'), shortcut: t('Lưu vào Lối tắt') }[a]}
                        </button>
                      ))}
                    </span>
                  )}
                </>
              ) : assistant.pending ? (
                <span className="typing" aria-label={t('Trợ lý đang trả lời')}><span /><span /><span /></span>
              ) : null}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAssistantOpen(true)} style={{ color: 'var(--cobalt-ink)' }}>{t('Mở hội thoại')}</button>
              <button type="button" className="iconbtn" onClick={() => setAsk(null)} aria-label={t('Đóng câu trả lời')}><IClose size={16} /></button>
            </div>
          </div>
        )}

        {/* Listening */}
        {voice.listening && (
          <div style={{ flex: '0 0 auto', borderRadius: 18, overflow: 'hidden', border: '1px solid #E1DED5' }}>
            <VoicePanel v={voice} dark={false} />
          </div>
        )}

        {/* Suggestions while typing */}
        {typing && (
          <div id="c-suggest" role="listbox" aria-label={t('Gợi ý')} className="scroll" style={{ flex: '0 1 auto', minHeight: 0, background: '#fff', border: '1px solid #E1DED5', borderRadius: 18, padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {qLink && lkLook && (
              <div style={{ padding: '4px 4px 6px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <a href={qLink.url} target="_blank" rel="noopener noreferrer"
                  onClick={(e) => { if (qLink.type !== 'web') { e.preventDefault(); act.openShortcut({ id: '', type: qLink.type as 'folder' | 'app', uri: qLink.url }); } }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', border: '1px solid var(--line)', borderRadius: 12, background: '#fff', color: 'var(--ink)', textDecoration: 'none' }}>
                  <span style={{ width: 32, height: 32, flex: '0 0 32px', borderRadius: 8, background: lkLook.bg, color: lkLook.fg, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {qLink.type === 'web' ? (qLink.domain.charAt(0) || 'W').toUpperCase() : lkLook.letter}
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3, minWidth: 0 }}>
                    <span className="clamp1" style={{ fontWeight: 500 }}>{qLink.title}</span>
                    <span className="clamp1" style={{ fontSize: 12, color: 'var(--muted)' }}>{linkSub(qLink)}</span>
                  </span>
                </a>
                <div role="group" aria-label={t('Làm gì với link này')} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {linkActions.map(([k, label], j) => {
                    const disabled = k === 'attach' && !focusTask;
                    return (
                      <button key={k} type="button" className="btn btn-sm" disabled={disabled} title={disabled ? t('Chưa có việc đang tập trung') : k === 'attach' ? t('Gắn vào “{title}”', { title: focusTask?.title }) : undefined}
                        onClick={() => (k === 'attach' ? attachToFocus(qLink) : k === 'note' ? linkToNote(query, qLink) : linkToShortcut(qLink))}
                        style={{ ...(j === 0 && !disabled ? { background: 'var(--ink)', color: '#fff', borderColor: 'var(--ink)' } : {}), opacity: disabled ? 0.5 : 1 }}>
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <button type="button" id="c-opt-0" role="option" aria-selected={curSel === 0} className="c-opt" onClick={() => submit(q)} onMouseMove={() => curSel !== 0 && setSel(0)}
              style={{ flex: '0 0 auto', minHeight: 48, display: 'flex', alignItems: 'center', gap: 12, padding: '0 12px', border: 0, borderRadius: 12, background: curSel === 0 ? '#F4F3EF' : 'transparent', textAlign: 'left' }}>
              <span className="clamp1" style={{ fontWeight: 600, minWidth: 0 }}>{actionText}</span>
              <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--muted)' }}>Enter</span>
            </button>
            {hits.map((r, i) => (
              <button key={r.key} type="button" id={'c-opt-' + (i + 1)} role="option" aria-selected={curSel === i + 1} className="c-opt" onClick={r.open} onMouseMove={() => curSel !== i + 1 && setSel(i + 1)}
                style={{ flex: '0 0 auto', minHeight: 48, display: 'flex', alignItems: 'center', gap: 12, padding: '0 12px', border: 0, borderRadius: 12, background: curSel === i + 1 ? '#F4F3EF' : 'transparent', textAlign: 'left' }}>
                <span style={{ fontSize: 12, fontWeight: 600, padding: '1px 8px', borderRadius: 6, background: '#F0EEE8', color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{t(r.kind)}</span>
                <span className="clamp1" style={{ flex: 1, minWidth: 0 }}>{r.title}</span>
                <span className="clamp1" style={{ fontSize: 12, color: 'var(--muted)', maxWidth: '35%' }}>{r.sub}</span>
              </button>
            ))}
            {!hits.length && <p style={{ margin: 0, padding: '6px 12px 4px', fontSize: 12, color: 'var(--muted)' }}>{t('Không có việc, ghi chú hay liên kết nào khớp.')}</p>}
          </div>
        )}

        {/* Hôm nay */}
        {idle && (
          <div className="c-cards" aria-label={t('Hôm nay')} role="region"
            style={{ flex: '0 1 300px', minHeight: 200, display: 'grid', gridTemplateColumns: `repeat(${showFocus ? 3 : 2}, minmax(0, 1fr))`, gap: 16 }}>
            {showFocus && <CFocusCard />}
            <CTasksCard />
            <CNotesCard />
          </div>
        )}

        <div style={{ marginTop: 'auto', flex: '0 0 auto' }}>
          <Shortcuts variant="chips" limit={6} chipsJustify="center" />
        </div>
      </main>
    </div>
  );
}

function greeting(d: Date) {
  const h = d.getHours();
  if (h < 11) return t('Sáng nay bạn muốn xong việc gì?');
  if (h < 14) return t('Trưa nay bạn muốn xong việc gì?');
  if (h < 18) return t('Chiều nay bạn muốn xong việc gì?');
  return t('Tối nay bạn muốn xong việc gì?');
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 15000); return () => window.clearInterval(t); }, []);
  return now;
}
