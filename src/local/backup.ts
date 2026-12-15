// JSON export / import. An imported file is untrusted: every field is rebuilt and checked before it is stored.
// The API key is not part of the desk and is never exported.
import { t } from '../shared/i18n.js';
import { buildShortcut, SPACE_IDS, SHORTCUT_LOOK } from '../shared/links.js';
import { cleanLabelName, labelKey, LABEL_COLOR_IDS, DEFAULT_LABEL_COLOR } from '../shared/labels.js';
import type { Label, Link, Message, Note, Shortcut, Task } from '../types';
import type { Drawing, StoredElement, StoredFile } from '../draw/storage';
import { ApiError, DB_VERSION, emptyDb, linkFrom, newFocus, nowIso, safeUrl, uid, DEFAULT_SETTINGS, type DB, type Session } from './db';

export const FORMAT = 'simple-desk';
type Table = 'labels' | 'tasks' | 'steps' | 'notes' | 'links' | 'shortcuts' | 'chat_sessions' | 'messages' | 'drawings';
export interface Report { mode: 'merge' | 'replace'; dryRun: boolean; tables: Record<Table, { inFile: number; added: number; skipped: number }>; settings: number }

export function exportData(db: DB, drawings: Drawing[]) {
  const { version: _v, rev: _r, ...data } = db;
  return {
    format: FORMAT,
    version: DB_VERSION,
    exportedAt: nowIso(),
    counts: { tasks: db.tasks.length, notes: db.notes.length, labels: db.labels.length, shortcuts: db.shortcuts.length, drawings: drawings.length },
    data: { ...data, drawings },
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const str = (v: unknown, max = 20000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
const id = (v: unknown) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : uid());
const iso = (v: unknown, def = nowIso()) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : def);
const oneOf = <T extends string>(v: unknown, all: readonly T[], def: T) => (all.includes(v as T) ? (v as T) : def);
const spaces = SPACE_IDS as Task['space'][];

function links(v: unknown): Link[] {
  return list(v).flatMap((l) => {
    const sc = buildShortcut(str(l.url, 4000));
    if (!sc || !safeUrl(sc.uri)) return [];
    return [{ id: id(l.id), url: sc.uri, title: str(l.title, 300) || sc.name, domain: str(l.domain, 200) || sc.name, type: sc.type }];
  });
}
const labelRefs = (v: unknown, known: Map<string, string>) =>
  (Array.isArray(v) ? [...new Set(v.map((x) => known.get(x as string)).filter(Boolean))] as string[] : []);

function task(x: Obj, labels: Map<string, string>): Task {
  const status = oneOf(x.status, ['todo', 'doing', 'done'] as const, 'todo');
  const createdAt = iso(x.createdAt);
  return {
    id: id(x.id), title: str(x.title, 500).trim() || t('Không tên'), space: oneOf(x.space, spaces, 'me'), status,
    due: /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(str(x.due)) ? str(x.due) : null,
    priority: !!x.priority, pos: num(x.pos, 0), createdAt, updatedAt: iso(x.updatedAt, createdAt),
    doneAt: status === 'done' ? iso(x.doneAt, createdAt) : null,
    links: links(x.links),
    steps: list(x.steps).map((s) => ({ id: id(s.id), label: str(s.label, 500), done: !!s.done })),
    labels: labelRefs(x.labels, labels),
  };
}
function note(x: Obj, labels: Map<string, string>): Note {
  const createdAt = iso(x.createdAt);
  return {
    id: id(x.id), title: str(x.title, 500).trim() || t('Không tên'), body: str(x.body), space: oneOf(x.space, spaces, 'me'),
    pinned: !!x.pinned, createdAt, updatedAt: iso(x.updatedAt, createdAt), links: links(x.links), labels: labelRefs(x.labels, labels),
  };
}
function message(x: Obj): Message {
  const raw = isObj(x.link) ? str(x.link.raw, 4000) : '';
  const l = raw ? linkFrom(raw) : null;
  return {
    id: id(x.id), role: oneOf(x.role, ['user', 'assistant'] as const, 'assistant'), text: str(x.text),
    voiceDur: typeof x.voiceDur === 'string' ? x.voiceDur.slice(0, 10) : null,
    link: l ? { type: l.type, uri: l.url, title: l.title, sub: l.type === 'web' ? l.domain : SHORTCUT_LOOK[l.type].label + ' · ' + l.raw, raw: l.raw, name: l.title } : null,
    actions: l && Array.isArray(x.actions) ? x.actions.filter((a): a is 'task' | 'note' | 'shortcut' => ['task', 'note', 'shortcut'].includes(a as string)) : [],
    resolved: !!x.resolved, spoken: false, createdAt: iso(x.createdAt),
    ...(isObj(x.ops) && Array.isArray(x.ops.actions) && Array.isArray(x.ops.draw) && { ops: { actions: x.ops.actions, draw: x.ops.draw } }),
  };
}
function session(x: Obj): Session {
  const createdAt = iso(x.createdAt);
  return { id: id(x.id), title: str(x.title, 60), createdAt, updatedAt: iso(x.updatedAt, createdAt), endedAt: typeof x.endedAt === 'string' ? iso(x.endedAt) : null, messages: list(x.messages).map(message) };
}

function settings(v: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!isObj(v)) return out;
  const modes = ['A', 'B', 'C', 'D', 'E'];
  for (const k of ['desk.defaultMode', 'desk.lastMode']) if (modes.includes(v[k] as string)) out[k] = v[k];
  if (v['desk.openMode'] === 'default' || v['desk.openMode'] === 'last') out['desk.openMode'] = v['desk.openMode'];
  for (const k of ['desk.focusOn', 'desk.speak', 'desk.assistantDock', 'desk.saveTrace', 'desk.canvasImage']) if (v[k] === '0' || v[k] === '1') out[k] = v[k];
  for (const k of ['desk.layoutB', 'desk.layoutE']) if (isObj(v[k])) out[k] = v[k]; // the modes validate layouts when reading
  return out;
}

const SHAPES = ['rectangle', 'diamond', 'ellipse', 'arrow', 'line', 'freedraw', 'text', 'image', 'frame', 'magicframe', 'embeddable', 'iframe'];

/** Excalidraw repairs elements and sanitizes their links when a drawing is opened; here only what would break storage is dropped. */
function drawing(x: Obj): Drawing {
  const createdAt = iso(x.createdAt);
  const elements = list(x.elements).filter((e) => typeof e.id === 'string' && SHAPES.includes(e.type as string)) as StoredElement[];
  const files = Object.entries(isObj(x.files) ? x.files : {}).flatMap(([k, f]) =>
    (isObj(f) && typeof f.dataURL === 'string' && /^data:image\/[\w.+-]+[;,]/.test(f.dataURL) ? [[k, f as unknown as StoredFile] as const] : []));
  const view = isObj(x.view) ? x.view : {};
  return { id: id(x.id), name: str(x.name, 80).trim() || t('Không tên'), pos: num(x.pos, 0), createdAt, updatedAt: iso(x.updatedAt, createdAt), elements, files: Object.fromEntries(files), view };
}

/** null: the drawings stay as they are (a backup made before there were drawings). */
export function importDrawings(current: Drawing[], file: unknown, mode: 'merge' | 'replace') {
  const data = isObj(file) && isObj(file.data) ? file.data : {};
  const inFile = list(data.drawings).map(drawing);
  const added = mode === 'replace' ? inFile : inFile.filter((d) => !current.some((c) => c.id === d.id));
  const next = !Array.isArray(data.drawings) ? null : mode === 'replace' ? added : [...current, ...added];
  return { next, count: { inFile: inFile.length, added: added.length, skipped: inFile.length - added.length } };
}

/** Merge or replace. Returns the new desk and what changed; `db` itself is not touched. */
export function importData(db: DB, file: unknown, mode: 'merge' | 'replace'): { db: DB; report: Omit<Report, 'dryRun' | 'tables'> & { tables: Omit<Report['tables'], 'drawings'> } } {
  if (!isObj(file) || file.format !== FORMAT || !isObj(file.data)) throw new ApiError(t('File này không phải bản sao lưu của Bàn làm việc.'));
  if (num(file.version, 0) > DB_VERSION) throw new ApiError(t('Bản sao lưu được tạo bởi phiên bản mới hơn.'));
  const data = file.data;

  const next: DB = mode === 'merge' ? structuredClone(db) : { ...emptyDb(), name: str(data.name, 80) || db.name, sessions: [], rev: db.rev };
  const tables = Object.fromEntries((['labels', 'tasks', 'steps', 'notes', 'links', 'shortcuts', 'chat_sessions', 'messages'] as Table[])
    .map((k) => [k, { inFile: 0, added: 0, skipped: 0 }])) as Record<Exclude<Table, 'drawings'>, Report['tables'][Table]>;
  const count = (k: Exclude<Table, 'drawings'>, inFile: number, added: number) => { tables[k].inFile += inFile; tables[k].added += added; tables[k].skipped += inFile - added; };

  // Labels: the same name counts as the same label; `ids` maps file ids to desk ids.
  const ids = new Map<string, string>(next.labels.map((l) => [l.id, l.id]));
  for (const x of list(data.labels)) {
    const name = cleanLabelName(x.name);
    const same = next.labels.find((l) => l.id === x.id || labelKey(l.name) === labelKey(name));
    if (same) ids.set(str(x.id), same.id);
    else if (name) {
      const label: Label = { id: id(x.id), name, color: oneOf(x.color, LABEL_COLOR_IDS as string[], DEFAULT_LABEL_COLOR), pos: num(x.pos, next.labels.length) };
      next.labels.push(label);
      ids.set(str(x.id), label.id);
    }
    count('labels', 1, same || !name ? 0 : 1);
  }
  next.labels.sort((a, b) => a.pos - b.pos);

  const add = <T extends { id: string }>(k: Exclude<Table, 'drawings'>, target: T[], incoming: T[], same?: (a: T, b: T) => boolean) => {
    const added: T[] = [];
    for (const item of incoming) {
      if (target.some((x) => x.id === item.id || same?.(x, item))) continue;
      target.push(item);
      added.push(item);
    }
    count(k, incoming.length, added.length);
    return added;
  };
  const rawCount = (items: Obj[], key: string) => items.reduce((n, x) => n + list(x[key]).length, 0);

  const rawTasks = list(data.tasks);
  const rawNotes = list(data.notes);
  const addedTasks = add('tasks', next.tasks, rawTasks.map((x) => task(x, ids)));
  const addedNotes = add('notes', next.notes, rawNotes.map((x) => note(x, ids)));
  count('steps', rawCount(rawTasks, 'steps'), addedTasks.reduce((n, x) => n + x.steps.length, 0));
  count('links', rawCount(rawTasks, 'links') + rawCount(rawNotes, 'links'), [...addedTasks, ...addedNotes].reduce((n, x) => n + x.links.length, 0));

  const shortcuts: Shortcut[] = list(data.shortcuts).flatMap((x) => {
    const sc = buildShortcut(str(x.uri, 4000));
    if (!sc || !safeUrl(sc.uri)) return [];
    return [{ id: id(x.id), pos: num(x.pos, 0), ...sc, name: str(x.name, 200) || sc.name }];
  });
  add('shortcuts', next.shortcuts, shortcuts, (a, b) => a.uri === b.uri);
  next.shortcuts.sort((a, b) => a.pos - b.pos);

  const rawSessions = list(data.sessions).filter((s) => list(s.messages).length);
  const addedSessions = add('chat_sessions', next.sessions, rawSessions.map((x) => ({ ...session(x), endedAt: iso(x.endedAt) })));
  count('messages', rawCount(rawSessions, 'messages'), addedSessions.reduce((n, x) => n + x.messages.length, 0));

  let applied = 0;
  if (mode === 'replace') {
    const incoming = settings(data.settings);
    applied = Object.keys(incoming).length;
    next.settings = { ...DEFAULT_SETTINGS, ...incoming };
    // The session that was open stays open; older ones stay in history.
    const current = next.sessions.find((s) => s.id === data.currentSession);
    if (current) { current.endedAt = null; next.currentSession = current.id; }
    else { const s = emptyDb().sessions[0]!; next.sessions.push(s); next.currentSession = s.id; }
    const f = isObj(data.focus) ? data.focus : {};
    const base = newFocus();
    const total = Math.max(60, num(f.total, base.total));
    next.focus = {
      ...base, total, remaining: Math.min(total, Math.max(0, num(f.remaining, total))), session: Math.max(1, Math.round(num(f.session, 1))),
      taskId: next.tasks.some((x) => x.id === f.taskId) ? (f.taskId as string) : null, quickNote: str(f.quickNote), sound: f.sound === 'rain' ? 'rain' : null,
    };
  }
  return { db: next, report: { mode, tables, settings: applied } };
}
