// The desk lives in two localStorage entries: DB_KEY (tasks, notes, settings…) and HISTORY_KEY (the assistant's
// chat sessions, which are big and change often). Every request reads them fresh, changes them and writes them back
// synchronously, so two tabs cannot overwrite each other's work. API keys are kept in a separate entry (llm.ts).
import { t, currentLocale } from '../shared/i18n.js';
import { ymd } from '../shared/dates.js';
import { buildShortcut, parseLink } from '../shared/links.js';
import type { Focus, Label, Message, Note, Shortcut, Task } from '../types';

export const DB_KEY = 'simple-desk.db';
export const HISTORY_KEY = 'simple-desk.history';
/** Bump it when the stored shape changes, and add the step from the old version to MIGRATIONS. */
export const DB_VERSION = 1;
export const FOCUS_SECONDS = 25 * 60;

export interface Session { id: string; title: string; createdAt: string; updatedAt: string; endedAt: string | null; messages: Message[] }
export interface DB {
  version: number;
  rev: number;
  name: string;
  tasks: Task[];
  notes: Note[];
  labels: Label[];
  shortcuts: Shortcut[];
  sessions: Session[];
  currentSession: string;
  settings: Record<string, unknown>;
  focus: Focus;
}

export class ApiError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export const uid = () => (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).replace(/-/g, '').slice(0, 20);
export const nowIso = () => new Date().toISOString();

export const DEFAULT_SETTINGS = { 'desk.defaultMode': 'A', 'desk.openMode': 'default', 'desk.lastMode': 'A', 'desk.focusOn': '1', 'desk.speak': '1', 'desk.assistantDock': '0', 'desk.saveTrace': '0', 'desk.canvasImage': '0' };

export const newFocus = (): Focus => ({ taskId: null, total: FOCUS_SECONDS, remaining: FOCUS_SECONDS, endsAt: null, running: false, session: 1, sound: null, quickNote: '' });

export function newSession(): Session {
  const at = nowIso();
  return { id: uid(), title: '', createdAt: at, updatedAt: at, endedAt: null, messages: [] };
}

export function emptyDb(): DB {
  const session = newSession();
  return { version: DB_VERSION, rev: 0, name: t('Bạn'), tasks: [], notes: [], labels: [], shortcuts: [], sessions: [session], currentSession: session.id, settings: { ...DEFAULT_SETTINGS }, focus: newFocus() };
}

/** Sample data for the first visit, in the language of that moment. */
function seed(): DB {
  const db = emptyDb();
  const at = nowIso();
  const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  const urgent: Label = { id: uid(), name: t('Gấp'), color: 'red', pos: 0 };
  db.labels = [urgent];
  const task = (title: string, p: Partial<Task>, pos: number): Task => ({ id: uid(), title, space: 'me', status: 'todo', due: null, priority: false, pos, createdAt: at, updatedAt: at, doneAt: null, links: [], steps: [], labels: [], ...p });
  db.tasks = [
    task(t('Thử kéo việc này sang “Đang làm” ở chế độ Kanban'), { space: 'learn', due: day(0) }, 0),
    task(t('Lên kế hoạch tuần'), { space: 'me', due: day(0), priority: true, labels: [urgent.id], steps: [{ id: uid(), label: t('Ghi 3 việc quan trọng nhất'), done: false }, { id: uid(), label: t('Chọn giờ tập trung'), done: false }] }, 1),
    task(t('Thêm API key cho trợ lý ở Cài đặt › Mô hình AI'), { space: 'web', due: day(1) }, 2),
  ];
  db.notes = [{ id: uid(), title: t('Chào mừng đến Bàn làm việc'), body: t('Mọi dữ liệu nằm trong trình duyệt này. Vào Cài đặt › Dữ liệu để xuất file JSON sao lưu.'), space: 'me', pinned: true, createdAt: at, updatedAt: at, links: [], labels: [] }];
  db.shortcuts = ['https://github.com', 'https://mail.google.com', 'https://calendar.google.com'].map((raw, pos) => ({ id: uid(), pos, ...buildShortcut(raw)! }));
  db.focus.taskId = db.tasks[1]!.id;
  return db;
}

const listeners = new Set<(rev: number) => void>();
/** Called after every write, here or in another tab. */
export function subscribe(fn: (rev: number) => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
const emit = (rev: number) => listeners.forEach((f) => f(rev));
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === DB_KEY || e.key === HISTORY_KEY) emit(Date.now()); });

/** Steps that bring a stored desk from version n-1 to n, in place. A desk saved before versions existed counts as 0. */
export type Migrations = Record<number, (db: any) => void>;
export const MIGRATIONS: Migrations = {
  // 1: the shape this app has had since the first release. Anything missing in an older save gets its empty value.
  1: (db) => {
    db.rev = Number.isFinite(db.rev) ? db.rev : 0;
    db.name = typeof db.name === 'string' && db.name ? db.name : t('Bạn');
    for (const k of ['tasks', 'notes', 'labels', 'shortcuts', 'sessions']) if (!Array.isArray(db[k])) db[k] = [];
    db.settings = { ...DEFAULT_SETTINGS, ...(db.settings && typeof db.settings === 'object' ? db.settings : {}) };
    db.focus = { ...newFocus(), ...(db.focus && typeof db.focus === 'object' ? db.focus : {}) };
    for (const task of db.tasks) {
      task.steps ??= []; task.links ??= []; task.labels ??= [];
      task.doneAt ??= null; task.due ??= null;
    }
    for (const note of db.notes) { note.links ??= []; note.labels ??= []; note.pinned ??= false; }
  },
};

/** Runs the steps from the desk's version up to `target`; a desk from a newer app is refused, not guessed at. Returns whether anything changed. */
export function migrate(db: { version?: number }, steps: Migrations = MIGRATIONS, target = DB_VERSION): boolean {
  const from = Number.isFinite(db.version) ? db.version! : 0;
  if (from > target) throw new ApiError(t('Dữ liệu được lưu bởi phiên bản mới hơn của app, chưa bị ghi đè.'), 500);
  for (let v = from + 1; v <= target; v++) {
    const step = steps[v];
    if (!step) throw new ApiError(t('Thiếu bước nâng cấp dữ liệu lên phiên bản {version}.', { version: v }), 500);
    step(db);
    db.version = v;
  }
  return from < target;
}

const CORRUPT = () => new ApiError(t('Dữ liệu trong trình duyệt bị hỏng, chưa bị ghi đè.'), 500);
const read = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { throw new ApiError(t('Trình duyệt đang chặn bộ nhớ cục bộ (localStorage).'), 500); }
};

export function load(): DB {
  const raw = read(DB_KEY);
  if (raw === null) {
    const db = seed();
    write(db);
    return db;
  }
  let db: DB;
  try { db = JSON.parse(raw) as DB; } catch { throw CORRUPT(); }
  if (!db || typeof db !== 'object' || !Array.isArray(db.tasks)) throw CORRUPT();
  const migrated = migrate(db);
  // Sessions live in their own entry; an older desk still carries them inside DB_KEY (moved on the next write).
  const h = read(HISTORY_KEY);
  if (h !== null) {
    let sessions: unknown;
    try { sessions = JSON.parse(h); } catch { throw CORRUPT(); }
    if (!Array.isArray(sessions)) throw CORRUPT();
    db.sessions = sessions as Session[];
  }
  if (!db.sessions.length) { // history missing: start an empty chat
    const s = newSession();
    db.sessions = [s];
    db.currentSession = s.id;
  }
  if (migrated) write(db); // the upgraded desk is stored now; the first request after an update does not repeat it
  return db;
}

/** The stored text as it is, for rescuing a desk that no longer loads. */
export const rawStored = () => JSON.stringify({ [DB_KEY]: read(DB_KEY), [HISTORY_KEY]: read(HISTORY_KEY) });

/** What each of our localStorage entries takes. Browsers count UTF-16, two bytes a character, and allow about 5 MB an origin. */
export const STORAGE_QUOTA = 5 * 1024 * 1024;
export function storageUsage(): { key: string; bytes: number }[] {
  const out: { key: string; bytes: number }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('simple-desk.')) out.push({ key, bytes: (key.length + (localStorage.getItem(key)?.length ?? 0)) * 2 });
    }
  } catch { /* blocked: nothing to show */ }
  return out.sort((a, b) => b.bytes - a.bytes);
}

function put(key: string, text: string) {
  try { if (localStorage.getItem(key) !== text) localStorage.setItem(key, text); } catch { throw new ApiError(t('Không lưu được: bộ nhớ trình duyệt đã đầy hoặc bị chặn.'), 507); }
}
function write(db: DB) {
  const { sessions, ...rest } = db;
  // History first: if the browser is full, nothing half-saved says the chat exists while it does not.
  put(HISTORY_KEY, JSON.stringify(sessions));
  put(DB_KEY, JSON.stringify({ ...rest, sessions: [] }));
}

/** Save and tell the UI to reload. */
export function save(db: DB) {
  db.rev += 1;
  write(db);
  const rev = db.rev;
  queueMicrotask(() => emit(rev));
}

/** The running session ran out while nobody was looking: count it as finished. */
export function expireFocus(db: DB): boolean {
  const f = db.focus;
  if (!f.running || !f.endsAt || f.endsAt > Date.now()) return false;
  db.focus = { ...f, running: false, remaining: 0, endsAt: null, session: f.session + 1 };
  return true;
}

const UNSAFE_URL = /^[\u0000- ]*(javascript|data|vbscript|blob):/i;
/** Addresses that would run script when opened are refused (they can arrive in an imported file). */
export const safeUrl = (url: string) => !UNSAFE_URL.test(url.replace(/[\t\r\n]/g, ''));

export const linkFrom = (text: string) => {
  const l = parseLink(text);
  return l && safeUrl(l.url) ? l : null;
};

export const locale = () => currentLocale();
