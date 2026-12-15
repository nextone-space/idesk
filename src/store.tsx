// One shared data store for every mode: loaded from localStorage, refreshed after every change,
// with small optimistic updates so clicks feel instant.
import { useLocale } from '@ui/i18n';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DeskState, ModeId, Task, Note, Label, Focus, Shortcut, Link, Step } from './types';

export { api, ApiError };
import { api, ApiError } from './local/api';
import { subscribe, safeUrl } from './local/db';
import { getCanvas } from './draw/ops';
import { t, tx } from '@ui/i18n';

type ModeInfo = { id: ModeId; label: string; name: string; desc: string; fit: string };
/** Texts are Vietnamese keys (tx); the getters translate them when read, so the table follows the UI language. */
const mode = (id: ModeId, label: string, name: string, desc: string, fit: string): ModeInfo => ({
  id,
  get label() { return t(label); },
  get name() { return t(name); },
  get desc() { return t(desc); },
  get fit() { return t(fit); },
});
export const MODES: ModeInfo[] = [
  mode('A', tx('3 cột'), tx('3 cột gọn'), tx('Focus, việc, ghi chú và lối tắt cùng hiện trên một màn hình.'), tx('muốn nhìn toàn cảnh')),
  mode('B', tx('Widget'), tx('Bảng widget'), tx('Tự kéo, đổi cỡ, ẩn từng khối để bàn chỉ còn thứ cần.'), tx('thích tự sắp xếp')),
  mode('C', tx('Trợ lý'), tx('Trợ lý trung tâm'), tx('Một ô lệnh để hỏi, giao việc, ghi chú và tìm kiếm.'), tx('cần tối giản, ít phân tâm')),
  mode('D', tx('Kanban'), tx('Kanban'), tx('Kéo thẻ giữa Cần làm, Đang làm và Xong.'), tx('nhiều việc theo tiến độ')),
  mode('E', tx('Bàn tự do'), tx('Bàn tự do'), tx('Kéo mọi thứ đi đâu cũng được, như giấy tờ trên bàn.'), tx('nghĩ bằng hình, sắp đặt tự do')),
];

export const SETTINGS_SECTIONS = ['modes', 'general', 'labels', 'shortcuts', 'data', 'llm', 'voice', 'history'] as const;
export type SettingsSection = typeof SETTINGS_SECTIONS[number];
export type Route = { page: 'mode'; mode: ModeId } | { page: 'focus' } | { page: 'draw' } | { page: 'settings'; section: SettingsSection };

function parseHash(): Route | null {
  const h = window.location.hash.replace(/^#\/?/, '');
  if (h === 'focus') return { page: 'focus' };
  if (h === 'draw') return { page: 'draw' };
  // #/settings/<section>
  const a = /^settings(?:\/([a-z]+))?$/.exec(h);
  if (a) return { page: 'settings', section: (SETTINGS_SECTIONS as readonly string[]).includes(a[1]) ? a[1] as SettingsSection : 'modes' };
  const m = /^([A-E])$/.exec(h);
  return m ? { page: 'mode', mode: m[1] as ModeId } : null;
}

interface Ctx {
  state: DeskState | null;
  error: string | null;
  route: Route;
  /** The mode the user is on (or came from, on the focus/modes pages). */
  mode: ModeId;
  go: (r: Route | ModeId) => void;
  reload: () => Promise<void>;
  toast: (text: string) => void;
  toastText: string | null;
  /** Read out by screen readers only (a polite live region in App): what an action did. */
  announce: (text: string) => void;
  announced: string;
  // UI shared across components
  search: { open: boolean; query: string };
  openSearch: (query?: string) => void;
  closeSearch: () => void;
  assistant: { open: boolean; voiceSignal: number; pending: boolean };
  setAssistantOpen: (open: boolean) => void;
  /** The "?" keyboard shortcuts dialog. */
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  startVoice: () => void;
  // data actions
  act: Actions;
}

/** What the task dialog edits: a new step has id '', a new link has no id. */
export interface TaskDraft extends Pick<Task, 'title' | 'status' | 'space' | 'due' | 'priority' | 'labels'> { steps: Step[]; links: Link[] }

export interface Actions {
  addTask: (text: string, opts?: Partial<Pick<Task, 'space' | 'status' | 'due' | 'priority'>> & { top?: boolean }) => Promise<void>;
  /** Save the task dialog: create a task from the draft, or apply the draft's changes to `orig`. true when saved. */
  saveTask: (d: TaskDraft, orig?: Task) => Promise<boolean>;
  updateTask: (id: string, patch: Partial<Pick<Task, 'title' | 'space' | 'status' | 'due' | 'priority' | 'pos' | 'labels'>>) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  attachLink: (taskId: string, link: { url: string; title: string; domain: string; type?: string }) => Promise<void>;
  removeLink: (id: string) => Promise<void>;
  /** Attach a link (URL, folder or app URI) to a note. */
  attachNoteLink: (noteId: string, link: { url: string; title: string; domain: string; type?: string }) => Promise<void>;
  /** Change a link chip's address (type re-detected) and/or title. Resolves false when refused. */
  updateLink: (id: string, patch: { url?: string; title?: string }) => Promise<boolean>;
  addStep: (taskId: string, label: string) => Promise<void>;
  toggleStep: (id: string, done: boolean) => Promise<void>;
  addNote: (text: string, opts?: { space?: string; body?: string }) => Promise<void>;
  createNote: (n: Partial<Note> & { title: string }) => Promise<void>;
  updateNote: (id: string, patch: Partial<Pick<Note, 'title' | 'body' | 'space' | 'pinned' | 'labels'>>) => Promise<void>;
  /** Labels (Nhãn). createLabel resolves the new label, or null when refused (the reason is toasted). */
  createLabel: (l: { name: string; color?: string }) => Promise<Label | null>;
  updateLabel: (id: string, patch: { name?: string; color?: string; pos?: number }) => Promise<boolean>;
  deleteLabel: (id: string) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  addShortcut: (raw: string) => Promise<boolean>;
  deleteShortcut: (id: string) => Promise<void>;
  /** Change a shortcut's name and/or address (type re-detected). Resolves false when refused. */
  updateShortcut: (id: string, patch: { name?: string; uri?: string }) => Promise<boolean>;
  moveShortcut: (id: string, pos: number) => Promise<void>;
  openShortcut: (s: Pick<Shortcut, 'id' | 'type' | 'uri'>) => void;
  setSetting: (key: string, value: unknown) => Promise<void>;
  focus: (action: 'start' | 'pause' | 'resume' | 'toggle' | 'add5' | 'reset' | 'finish' | 'sound' | 'note', arg?: Record<string, unknown>) => Promise<void>;
  chat: (text: string, voiceDur?: string | null) => Promise<void>;
  messageAction: (id: string, kind: string) => Promise<void>;
  /** Answer a proposed removal: apply (all, or only `ids`), dismiss, undo. */
  resolveProposal: (id: string, kind: 'apply' | 'dismiss' | 'undo', ids?: string[]) => Promise<void>;
  /** "Phiên mới": the current conversation moves to history, the assistant starts fresh. */
  newChatSession: () => Promise<void>;
}

const DeskContext = createContext<Ctx | null>(null);

export function useDesk(): Ctx {
  const c = useContext(DeskContext);
  if (!c) throw new Error('useDesk outside DeskProvider');
  return c;
}

export function DeskProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DeskState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const locale = useLocale();
  const [route, setRoute] = useState<Route>(() => parseHash() || { page: 'mode', mode: 'A' });
  const [toastText, setToastText] = useState<string | null>(null);
  const [announced, setAnnounced] = useState('');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [search, setSearch] = useState({ open: false, query: '' });
  const [assistant, setAssistant] = useState({ open: false, voiceSignal: 0, pending: false });
  const lastMode = useRef<ModeId>('A');
  const initialRouteDone = useRef(!!parseHash());
  const toastTimer = useRef<number | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      setState(await api<DeskState>('GET', '/api/state'));
      setError(null);
    } catch (e) {
      setState(null);
      setError((e as Error).message);
    }
  }, []);

  // The same text twice in a row is still read: alternate a zero-width space at the end.
  const announce = useCallback((text: string) => setAnnounced((cur) => (cur === text ? text + '\u200b' : text)), []);
  const toast = useCallback((text: string) => {
    setToastText(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastText(null), 3200);
  }, []);

  // Some texts (the chat greeting, assistant status…) are written in the current language: reload on a switch.
  useEffect(() => { reload(); }, [reload, locale]);
  // Every write, in this tab or another one.
  useEffect(() => subscribe(() => { reload(); }), [reload]);

  // Opening mode: default mode or last used (settings), once data is loaded and no #hash was given.
  useEffect(() => {
    if (!state || initialRouteDone.current) return;
    initialRouteDone.current = true;
    const s = state.settings;
    const m = (s['desk.openMode'] === 'last' ? s['desk.lastMode'] : s['desk.defaultMode']) || 'A';
    setRoute({ page: 'mode', mode: m });
    window.history.replaceState(null, '', '#/' + m);
  }, [state]);

  useEffect(() => {
    const onHash = () => {
      const r = parseHash();
      if (!r) return;
      setRoute(r);
      if (r.page === 'settings' && window.location.hash !== '#/settings/' + r.section) window.history.replaceState(null, '', '#/settings/' + r.section); // old #/settings… links
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (route.page === 'mode') lastMode.current = route.mode;
  const mode = lastMode.current;

  const go = useCallback((r: Route | ModeId) => {
    const next: Route = typeof r === 'string' ? { page: 'mode', mode: r } : r;
    const hash = next.page === 'mode' ? '#/' + next.mode : next.page === 'settings' ? '#/settings/' + next.section : '#/' + next.page;
    if (window.location.hash !== hash) window.location.hash = hash;
    setRoute(next);
    if (next.page === 'mode') api('PUT', '/api/settings', { 'desk.lastMode': next.mode }).catch(() => {});
  }, []);

  // Optimistic patch, then the write; the change notification reloads the stored truth.
  const patch = useCallback((fn: (s: DeskState) => DeskState) => setState((s) => (s ? fn(s) : s)), []);
  const run = useCallback(async (p: Promise<unknown>) => {
    try { await p; } catch (e) { toast((e as Error).message); reload(); }
  }, [reload, toast]);

  const act = useMemo<Actions>(() => ({
    addTask: (text, opts = {}) => run(api('POST', '/api/tasks', { title: text, quick: true, ...opts }).then(() => announce(t('Đã thêm việc “{title}”', { title: text })))),
    saveTask: async (d, orig) => {
      const linkBody = ({ url, title, domain, type }: Link) => ({ url, title, domain, type });
      try {
        if (!orig) {
          await api('POST', '/api/tasks', { title: d.title, status: d.status, space: d.space, due: d.due, priority: d.priority, steps: d.steps.map((s) => s.label), links: d.links.map(linkBody), labels: d.labels });
          announce(t('Đã thêm việc “{title}”', { title: d.title }));
          return true;
        }
        const p: Partial<Pick<Task, 'title' | 'space' | 'status' | 'due' | 'priority' | 'labels'>> = {};
        for (const k of ['title', 'space', 'status', 'due', 'priority'] as const) if (d[k] !== orig[k]) (p as Record<string, unknown>)[k] = d[k];
        if (d.labels.join() !== orig.labels.join()) p.labels = d.labels;
        if (Object.keys(p).length) await api('PATCH', `/api/tasks/${orig.id}`, p);
        const kept = new Set(d.steps.map((s) => s.id).filter(Boolean));
        for (const s of orig.steps) if (!kept.has(s.id)) await api('DELETE', `/api/steps/${s.id}`);
        for (const s of d.steps) {
          const was = orig.steps.find((x) => x.id === s.id);
          if (!s.id) await api('POST', `/api/tasks/${orig.id}/steps`, { label: s.label });
          else if (was && was.done !== s.done) await api('PATCH', `/api/steps/${s.id}`, { done: s.done });
        }
        const keptLinks = new Set(d.links.map((l) => l.id).filter(Boolean));
        for (const l of orig.links) if (l.id && !keptLinks.has(l.id)) await api('DELETE', `/api/links/${l.id}`);
        for (const l of d.links) if (!l.id) await api('POST', `/api/tasks/${orig.id}/links`, linkBody(l));
        announce(t('Đã lưu việc “{title}”', { title: d.title }));
        return true;
      } catch (e) { toast((e as Error).message); reload(); return false; }
    },
    updateTask: (id, p) => {
      patch((s) => ({ ...s, tasks: s.tasks.map((t) => {
        if (t.id !== id) return t;
        const doneAt = p.status === undefined ? t.doneAt : p.status === 'done' ? t.doneAt || new Date().toISOString() : null;
        return { ...t, ...p, doneAt };
      }) }));
      return run(api('PATCH', `/api/tasks/${id}`, p));
    },
    toggleTask: (id) => {
      let status: Task['status'] = 'done';
      let title = '';
      patch((s) => ({ ...s, tasks: s.tasks.map((t) => {
        if (t.id !== id) return t;
        status = t.status === 'done' ? 'todo' : 'done';
        title = t.title;
        return { ...t, status, doneAt: status === 'done' ? new Date().toISOString() : null };
      }) }));
      announce(status === 'done' ? t('Đã xong “{title}”', { title }) : t('Chưa xong “{title}”', { title }));
      return run(api('PATCH', `/api/tasks/${id}`, { status }));
    },
    deleteTask: (id) => {
      patch((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== id) }));
      return run(api('DELETE', `/api/tasks/${id}`));
    },
    attachLink: (taskId, link) => run(api('POST', `/api/tasks/${taskId}/links`, link)),
    removeLink: (id) => run(api('DELETE', `/api/links/${id}`)),
    attachNoteLink: (noteId, link) => run(api('POST', `/api/notes/${noteId}/links`, link)),
    updateLink: (id, body) => api('PATCH', `/api/links/${id}`, body).then(() => true, (e: Error) => { toast(e.message); return false; }),
    updateShortcut: (id, body) => api('PATCH', `/api/shortcuts/${id}`, body).then(() => true, (e: Error) => { toast(e.message); return false; }),
    addStep: (taskId, label) => run(api('POST', `/api/tasks/${taskId}/steps`, { label })),
    toggleStep: (id, done) => {
      patch((s) => ({ ...s, tasks: s.tasks.map((t) => ({ ...t, steps: t.steps.map((x) => (x.id === id ? { ...x, done } : x)) })) }));
      return run(api('PATCH', `/api/steps/${id}`, { done }));
    },
    addNote: (text, opts = {}) => run(api('POST', '/api/notes', { text, quick: true, ...opts }).then(() => announce(t('Đã thêm ghi chú')))),
    createNote: (n) => run(api('POST', '/api/notes', n)),
    updateNote: (id, p) => {
      patch((s) => ({ ...s, notes: s.notes.map((n) => (n.id === id ? { ...n, ...p } : n)) }));
      return run(api('PATCH', `/api/notes/${id}`, p));
    },
    deleteNote: (id) => {
      patch((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== id) }));
      return run(api('DELETE', `/api/notes/${id}`));
    },
    createLabel: async (l) => {
      try {
        const made = await api<Label>('POST', '/api/labels', l);
        patch((s) => (s.labels.some((x) => x.id === made.id) ? s : { ...s, labels: [...s.labels, made] }));
        announce(t('Đã tạo nhãn “{name}”', { name: made.name }));
        return made;
      } catch (e) { toast((e as Error).message); return null; }
    },
    updateLabel: async (id, body) => {
      try {
        const l = await api<Label>('PATCH', `/api/labels/${id}`, body);
        patch((s) => ({ ...s, labels: s.labels.map((x) => (x.id === id ? l : x)).sort((a, b) => a.pos - b.pos) }));
        return true;
      } catch (e) { toast((e as Error).message); return false; }
    },
    deleteLabel: (id) => {
      const off = (ids: string[]) => ids.filter((x) => x !== id);
      patch((s) => ({ ...s, labels: s.labels.filter((x) => x.id !== id), tasks: s.tasks.map((x) => ({ ...x, labels: off(x.labels) })), notes: s.notes.map((x) => ({ ...x, labels: off(x.labels) })) }));
      return run(api('DELETE', `/api/labels/${id}`));
    },
    addShortcut: async (raw) => {
      try { await api('POST', '/api/shortcuts', { raw }); return true; } catch (e) { toast((e as Error).message); return false; }
    },
    deleteShortcut: (id) => {
      patch((s) => ({ ...s, shortcuts: s.shortcuts.filter((x) => x.id !== id) }));
      return run(api('DELETE', `/api/shortcuts/${id}`));
    },
    moveShortcut: (id, pos) => {
      patch((s) => ({ ...s, shortcuts: s.shortcuts.map((x) => (x.id === id ? { ...x, pos } : x)).sort((a, b) => a.pos - b.pos) }));
      return run(api('PATCH', `/api/shortcuts/${id}`, { pos }));
    },
    openShortcut: (sc) => {
      if (sc.type === 'web') { window.open(sc.uri, '_blank', 'noopener'); return; }
      if (!safeUrl(sc.uri)) return;
      if (sc.type === 'app') { window.location.href = sc.uri; return; }
      // A web page cannot open a folder on this computer: hand over the path instead.
      Promise.resolve(navigator.clipboard?.writeText(sc.uri)).then(
        () => toast(t('Trình duyệt không mở được thư mục. Đã chép đường dẫn.')),
        () => toast(t('Trình duyệt không mở được thư mục.')));
    },
    setSetting: (key, value) => {
      patch((s) => ({ ...s, settings: { ...s.settings, [key]: value } }));
      return run(api('PUT', '/api/settings', { [key]: value }));
    },
    focus: async (action, arg = {}) => {
      try {
        const f = await api<Focus>('POST', '/api/focus', { action, ...arg });
        patch((s) => ({ ...s, focus: f }));
      } catch (e) { toast((e as Error).message); }
    },
    chat: async (text, voiceDur = null) => {
      const tmp = { id: 'tmp' + Date.now(), role: 'user' as const, text, voiceDur, link: null, actions: [], resolved: false, spoken: false, createdAt: new Date().toISOString() };
      patch((s) => ({ ...s, messages: [...s.messages, tmp] }));
      setAssistant((a) => ({ ...a, pending: true }));
      try {
        const r = await api<{ llm?: { error?: string | null } }>('POST', '/api/chat', { text, voiceDur, canvas: getCanvas() });
        if (r.llm?.error) console.warn('Trợ lý dùng luật dự phòng:', r.llm.error);
        await reload();
      } catch (e) {
        toast((e as Error).message);
        reload();
      } finally {
        setAssistant((a) => ({ ...a, pending: false }));
      }
    },
    messageAction: (id, kind) => {
      patch((s) => ({ ...s, messages: s.messages.map((m) => (m.id === id ? { ...m, resolved: true } : m)) }));
      return run(api('POST', `/api/chat/${id}/action`, { kind }));
    },
    resolveProposal: (id, kind, ids) => run(api('POST', `/api/chat/${id}/action`, { kind, ids }).then(reload)),
    newChatSession: () => run(api('POST', '/api/chat/sessions').then(() => reload())),
  }), [patch, run, toast, announce, reload]);

  const value: Ctx = {
    state, error, route, mode, go, reload, toast, toastText, announce, announced, act,
    search,
    openSearch: (query = '') => setSearch({ open: true, query }),
    closeSearch: () => setSearch((s) => ({ ...s, open: false })),
    assistant,
    setAssistantOpen: (open) => setAssistant((a) => ({ ...a, open })),
    shortcutsOpen, setShortcutsOpen,
    startVoice: () => setAssistant((a) => ({ ...a, open: true, voiceSignal: a.voiceSignal + 1 })),
  };
  return <DeskContext.Provider value={value}>{children}</DeskContext.Provider>;
}

// ---------------------------------------------------------------- derived data hooks

/** Remaining seconds of the focus session, ticking every second. */
export function useFocusClock() {
  const { state } = useDesk();
  const f = state?.focus;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!f?.running) return;
    const t = window.setInterval(() => setTick((x) => x + 1), 1000);
    return () => window.clearInterval(t);
  }, [f?.running]);
  if (!f) return { secs: 1500, total: 1500, running: false, text: '25:00' };
  const secs = f.running && f.endsAt ? Math.max(0, Math.round((f.endsAt - Date.now()) / 1000)) : f.remaining;
  const text = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  return { secs, total: f.total, running: f.running && secs > 0, text };
}

/** The task in focus (or null). */
export function useFocusTask(): Task | null {
  const { state } = useDesk();
  if (!state) return null;
  return state.tasks.find((t) => t.id === state.focus.taskId) || null;
}

/** May this user use the assistant (chat, voice, mode C, AI settings)? An admin grants it; admins always may. */
export const canAssistant = (s: DeskState | null) => !!s?.user.can?.assistant;

/** The modes this user can open: C (Trò chuyện) is the assistant, so only with the assistant permission. */
export const modesFor = (s: DeskState | null) => MODES.filter((m) => m.id !== 'C' || canAssistant(s));

export const focusOn = (s: DeskState | null) => (s ? String(s.settings['desk.focusOn']) !== '0' : true);
