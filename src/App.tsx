// Router + global pieces: ⌘K search, assistant drawer, task/note dialogs, toast, keyboard shortcuts.
import { lazy, Suspense, useEffect } from 'react';
import { MODES, useDesk, canAssistant, modesFor } from './store';
import { SearchDialog } from './components/Search';
import { AssistantDrawer } from './components/Assistant';
import { GlobalDialogs } from './components/TaskDialog';
import { ShortcutsDialog } from './components/ShortcutsHelp';
import { LoadError } from './components/LoadError';
import { typingIn, inCanvas } from './shortcuts';
import { t } from '@ui/i18n';
import { usePhone } from './usePhone';
import { loadDrawScreen } from './draw/preload';

// Code splitting: each mode, the Focus screen and Settings are their own chunks, loaded when first opened.
const ModeA = lazy(() => import('./modes/ModeA').then((m) => ({ default: m.ModeA })));
const ModeB = lazy(() => import('./modes/ModeB').then((m) => ({ default: m.ModeB })));
const ModeC = lazy(() => import('./modes/ModeC').then((m) => ({ default: m.ModeC })));
const ModeD = lazy(() => import('./modes/ModeD').then((m) => ({ default: m.ModeD })));
const ModeE = lazy(() => import('./modes/ModeE').then((m) => ({ default: m.ModeE })));
const FocusScreen = lazy(() => import('./components/FocusScreen').then((m) => ({ default: m.FocusScreen })));
const DrawScreen = lazy(() => loadDrawScreen().then((m) => ({ default: m.DrawScreen })));
const SettingsScreen = lazy(() => import('./components/SettingsScreen').then((m) => ({ default: m.SettingsScreen })));

export function App() {
  const { state, error, route, go, mode, openSearch, search, closeSearch, toastText, announced, assistant, setAssistantOpen, act, toast, shortcutsOpen, setShortcutsOpen } = useDesk();

  const phone = usePhone();
  // Phones show a single mode (the default one, if it is available); the others are hidden and not reachable.
  const phoneMode = (() => { const d = MODES.find((m) => m.id === (state?.settings['desk.defaultMode'] || 'A')); return d && modesFor(state).includes(d) ? d.id : 'A'; })();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!state) return;
      const mod = e.metaKey || e.ctrlKey;
      // On the drawing canvas Ctrl+K (link) and ? (help) are Excalidraw's.
      if (inCanvas(e.target) && ((mod && e.key.toLowerCase() === 'k') || e.key === '?')) return;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); if (search.open) closeSearch(); else openSearch(); return; }
      // ⌘1–⌘5 (where the browser lets the page have them) and Alt+1–5 switch modes.
      if ((mod || e.altKey) && !e.shiftKey && /^[1-5]$/.test(e.key)) {
        e.preventDefault();
        const m = MODES[Number(e.key) - 1];
        if (!phone && modesFor(state).includes(m)) go(m.id);
        return;
      }
      // Alt+A: open / hide the assistant (from Cài đặt: back to the desk first). Alt+N: a new assistant session.
      // e.code, not e.key: on a Mac, Option+A types "å".
      if (e.altKey && !mod && !e.shiftKey && (e.code === 'KeyA' || e.code === 'KeyN') && canAssistant(state)) {
        e.preventDefault();
        if (route.page === 'settings') go(mode);
        if (e.code === 'KeyA') { setAssistantOpen(!(assistant.open && route.page !== 'settings')); return; }
        setAssistantOpen(true);
        if (assistant.pending) { toast(t('Đợi trợ lý trả lời xong rồi hãy bắt đầu phiên mới')); return; }
        if (!state?.messages.some((m) => m.role === 'user')) { toast(t('Phiên này còn trống — cứ hỏi trợ lý')); return; }
        act.newChatSession().then(() => toast(t('Đã bắt đầu phiên mới · phiên cũ xem ở Cài đặt › Lịch sử hội thoại')));
        return;
      }
      if (e.key === '?' && !mod && !e.altKey && !typingIn(e.target)) {
        e.preventDefault();
        setShortcutsOpen(!shortcutsOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, mode, route.page, openSearch, closeSearch, search.open, assistant.open, assistant.pending, setAssistantOpen, act, toast, state, shortcutsOpen, setShortcutsOpen, phone]);

  // A title per page (WCAG 2.4.2): what is open, then the app. Settings and Focus set their own.
  const titleMode = phone ? phoneMode : route.page === 'mode' ? route.mode : mode;
  useEffect(() => {
    if (route.page === 'mode') document.title = `${t(MODES.find((m) => m.id === titleMode)?.name || '')} — ${t('Bàn làm việc')}`;
  }, [route.page, titleMode]);

  if (!state) return error ? <LoadError message={error} /> : null;

  let page;
  if (route.page === 'focus') page = <FocusScreen />;
  else if (route.page === 'draw') page = <DrawScreen />;
  else if (route.page === 'settings') page = <SettingsScreen />;
  else {
    const m = phone ? phoneMode : route.page === 'mode' ? route.mode : mode;
    // Mode C is the assistant: without the permission it opens Mode A instead.
    page = { A: <ModeA />, B: <ModeB />, C: canAssistant(state) ? <ModeC /> : <ModeA />, D: <ModeD />, E: <ModeE /> }[m];
  }

  return (
    <>
      <Suspense fallback={<div className="shell" aria-busy="true" />}>{page}</Suspense>
      {route.page !== 'settings' && canAssistant(state) && <AssistantDrawer />}
      <SearchDialog />
      <GlobalDialogs />
      <ShortcutsDialog />
      {/* Live regions exist before their text changes, so screen readers read it: the toast (visible) and announcements (not). */}
      <div className={toastText ? 'toast' : 'sr'} role="status">{toastText ?? ''}</div>
      <p className="sr" role="status" aria-live="polite">{announced}</p>
    </>
  );
}
