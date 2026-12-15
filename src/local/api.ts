// The "server", in the browser: the UI calls api(method, url, body) and it is answered from localStorage.
import { t } from '../shared/i18n.js';
import type { DeskState, Message, Settings } from '../types';
import { ApiError, rawStored, emptyDb, expireFocus, load, newSession, nowIso, save, type DB } from './db';
import * as desk from './desk';
import { chat, currentSession, messageAction } from './assistant';
import { complete, markChecked, modelOf, PROVIDERS, providerOf, readConfig, removeConfig, saveConfig } from './llm';
import { exportData, importData, importDrawings } from './backup';
import { allDrawings, replaceDrawings } from '../draw/storage';

export { ApiError };

function greeting(at: string): Message {
  return { id: 'greeting', role: 'assistant', text: t('Chào bạn! Mình có thể tạo việc, ghi chú, lối tắt hoặc trả lời về những việc đang có.'), voiceDur: null, link: null, actions: [], resolved: false, spoken: false, createdAt: at };
}

function aiStatus(): NonNullable<DeskState['llm']> {
  const c = readConfig();
  if (!c) return { source: 'none', backend: 'off', label: '', ready: false, detail: t('Chưa có API key — nhập ở Cài đặt › Mô hình AI'), model: null, effort: null };
  const p = providerOf(c.provider)!;
  return { source: 'own', backend: c.provider, label: p.label, ready: true, detail: '', model: modelOf(c), effort: c.effort };
}

function stateOf(db: DB): DeskState {
  const session = currentSession(db);
  return {
    rev: db.rev,
    user: { id: 'local', email: '', name: db.name, role: 'user', can: { assistant: true, features: false } },
    tasks: db.tasks,
    notes: db.notes,
    labels: db.labels,
    shortcuts: db.shortcuts,
    // The raw traces are for the history page only: they would bloat every state reload.
    messages: session.messages.length ? session.messages.map(({ trace: _trace, ...m }) => m) : [greeting(session.createdAt)],
    settings: db.settings as Settings,
    focus: db.focus,
    llm: aiStatus(),
    stt: null,
    credits: null,
    openLocal: false,
  };
}

const sessionInfo = (db: DB) => (s: DB['sessions'][number]) => ({
  id: s.id, title: s.title || t('Phiên mới'), createdAt: s.createdAt, updatedAt: s.updatedAt, endedAt: s.endedAt, messageCount: s.messages.length, current: s.id === db.currentSession,
});

/** Make `id` the current conversation; a conversation left empty is dropped. */
function switchSession(db: DB, id: string) {
  const old = currentSession(db);
  if (old.id === id) return;
  if (old.messages.length) old.endedAt = nowIso();
  else db.sessions = db.sessions.filter((s) => s !== old);
  db.currentSession = id;
}

const findSession = (db: DB, id: string) => {
  const s = db.sessions.find((x) => x.id === id);
  if (!s) throw new ApiError(t('Không tìm thấy mục này.'), 404);
  return s;
};

async function testAi() {
  const c = readConfig();
  if (!c) throw new ApiError(t('Chưa có API key.'));
  const started = Date.now();
  try {
    const schema = { type: 'object', additionalProperties: false, required: ['reply'], properties: { reply: { type: 'string' } } };
    const r = await complete(c, 'You are a connection test.', [{ role: 'user', content: 'Reply with the single word OK.' }], schema);
    const reply = String(JSON.parse(r.text).reply).slice(0, 80);
    markChecked(true);
    return { ok: true, reply, error: null, model: r.model, ms: Date.now() - started };
  } catch (e) {
    markChecked(false);
    return { ok: false, reply: null, error: (e as Error).message, model: null, ms: Date.now() - started };
  }
}

const myAi = () => {
  const c = readConfig();
  return {
    status: aiStatus(),
    own: c ? { provider: c.provider, label: providerOf(c.provider)!.label, keyHint: '…' + c.key.slice(-4), model: c.model, effort: c.effort, updatedAt: c.updatedAt, checkedAt: c.checkedAt, checkOk: c.checkOk } : null,
    providers: PROVIDERS,
  };
};

async function handle(method: string, path: string, query: URLSearchParams, body: any): Promise<unknown> {
  const [, root = '', a = '', b = '', c = ''] = path.split('/').slice(1);
  const route = `${method} ${root}`;

  if (root === 'me' && a === 'ai') {
    if (method === 'GET') return myAi();
    if (method === 'PUT') { saveConfig(body); save(load()); return myAi(); }
    if (method === 'DELETE') { removeConfig(); save(load()); return myAi(); }
    if (method === 'POST' && b === 'test') { const r = await testAi(); save(load()); return r; }
  }
  if (route === 'POST chat' && !a) return chat(body);

  // Recovery: must work even when the stored desk cannot be read.
  // ?all=1 also removes the drawings; a damaged desk (LoadError) is reset without touching them.
  if (route === 'POST reset') {
    if (query.get('all') === '1') await replaceDrawings([]);
    save({ ...emptyDb(), rev: Date.now() });
    return {};
  }

  // Drawings are read first: nothing else may wait between load() and save().
  const drawings = route === 'GET export' || route === 'POST import' ? await allDrawings() : [];

  const db = load();
  if (route === 'GET state') {
    if (expireFocus(db)) save(db);
    return stateOf(db);
  }
  if (route === 'GET export') return exportData(db, drawings);
  if (route === 'POST import') {
    const mode = query.get('mode') === 'replace' ? 'replace' : 'merge';
    const dryRun = query.get('dryRun') === '1';
    const r = importData(db, body, mode);
    const d = importDrawings(drawings, body, mode);
    if (!dryRun) {
      save(r.db);
      if (d.next) await replaceDrawings(d.next);
    }
    return { ...r.report, tables: { ...r.report.tables, drawings: d.count }, dryRun };
  }
  if (root === 'chat' && a === 'traces' && method === 'DELETE') {
    let removed = 0;
    for (const m of db.sessions.flatMap((s) => s.messages)) if (m.trace) { delete m.trace; removed++; }
    if (removed) save(db);
    return { removed };
  }
  if (root === 'chat' && a === 'sessions') {
    if (method === 'GET' && !b) return db.sessions.filter((s) => s.messages.length).sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)).map(sessionInfo(db));
    if (method === 'GET') { const s = findSession(db, b); return { session: sessionInfo(db)(s), messages: s.messages }; }
    if (method === 'POST' && !b) {
      const s = newSession();
      db.sessions.push(s);
      switchSession(db, s.id);
    } else if (method === 'POST' && c === 'resume') {
      findSession(db, b).endedAt = null;
      switchSession(db, b);
    } else if (method === 'DELETE') {
      findSession(db, b);
      db.sessions = db.sessions.filter((s) => s.id !== b);
      if (db.currentSession === b) {
        const s = newSession();
        db.sessions.push(s);
        db.currentSession = s.id;
      }
    }
    save(db);
    return {};
  }

  // Everything below changes the desk and saves it.
  const result = ((): unknown => {
    switch (route) {
      case 'POST tasks':
        if (!a) return desk.addTask(db, body);
        if (b === 'steps') return desk.addStep(db, a, body);
        if (b === 'links') return desk.attachLink(db, 'tasks', a, body);
        break;
      case 'PATCH tasks': return desk.updateTask(db, a, body);
      case 'DELETE tasks': return desk.deleteTask(db, a);
      case 'PATCH steps': return desk.updateStep(db, a, body);
      case 'DELETE steps': return desk.deleteStep(db, a);
      case 'POST notes': return b === 'links' ? desk.attachLink(db, 'notes', a, body) : desk.addNote(db, body);
      case 'PATCH notes': return desk.updateNote(db, a, body);
      case 'DELETE notes': return desk.deleteNote(db, a);
      case 'PATCH links': return desk.updateLink(db, a, body);
      case 'DELETE links': return desk.deleteLink(db, a);
      case 'POST labels': return desk.addLabel(db, body);
      case 'PATCH labels': return desk.updateLabel(db, a, body);
      case 'DELETE labels': return desk.deleteLabel(db, a);
      case 'POST shortcuts': return desk.addShortcut(db, body);
      case 'PATCH shortcuts': return desk.updateShortcut(db, a, body);
      case 'DELETE shortcuts': return desk.deleteShortcut(db, a);
      case 'PUT settings': return void Object.assign(db.settings, body);
      case 'PATCH me': return void (db.name = String(body.name ?? '').trim().slice(0, 80) || db.name);
      case 'POST focus': desk.focusAction(db, body); return db.focus;
      case 'POST chat': if (b === 'action') return messageAction(db, a, body.kind, body.ids); break;
    }
    throw new ApiError(`${method} ${path}: 404`, 404);
  })();
  save(db);
  return result ?? {};
}

export async function api<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
  const u = new URL(url, 'http://local');
  const data = await handle(method, u.pathname, u.searchParams, body ?? {});
  // Callers get a copy, as they would over HTTP.
  return JSON.parse(JSON.stringify(data ?? {})) as T;
}

/** The stored text as it is, for rescuing a desk that no longer loads. */
export const rawData = rawStored;
