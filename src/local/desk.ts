// Changes to tasks, notes, labels, links, shortcuts and focus. All take the loaded DB and change it in place.
import { t } from '../shared/i18n.js';
import { buildShortcut, parseLink, stripLink, SPACE_IDS } from '../shared/links.js';
import { cleanLabelName, labelKey, LABEL_COLOR_IDS, DEFAULT_LABEL_COLOR, LABELS_PER_ITEM_MAX } from '../shared/labels.js';
import type { Label, Link, Note, Shortcut, SpaceId, Task, TaskStatus } from '../types';
import { ApiError, FOCUS_SECONDS, linkFrom, nowIso, safeUrl, uid, type DB } from './db';

type Body = Record<string, any>;

const str = (v: unknown, max = 20000) => (typeof v === 'string' ? v.slice(0, max) : '');
const spaceOf = (v: unknown, def: SpaceId = 'me') => ((SPACE_IDS as string[]).includes(v as string) ? (v as SpaceId) : def);
const statusOf = (v: unknown, def: TaskStatus = 'todo') => (v === 'todo' || v === 'doing' || v === 'done' ? v : def);
const dueOf = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v) ? v : null);
const labelIds = (db: DB, v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((id) => db.labels.some((l) => l.id === id)))].slice(0, LABELS_PER_ITEM_MAX) as string[] : []);

function find<T extends { id?: string }>(list: T[], id: string): T {
  const x = list.find((i) => i.id === id);
  if (!x) throw new ApiError(t('Không tìm thấy mục này.'), 404);
  return x;
}

export function makeLink(body: Body): Link {
  const url = str(body.url, 4000).trim();
  const sc = buildShortcut(url);
  if (!sc || !safeUrl(sc.uri)) throw new ApiError(t('Link không hợp lệ.'));
  return { id: uid(), url: sc.uri, title: str(body.title, 300).trim() || sc.name, domain: str(body.domain, 200) || sc.name, type: sc.type };
}
const chip = (l: NonNullable<ReturnType<typeof parseLink>>): Link => ({ id: uid(), url: l.url, title: l.title, domain: l.domain, type: l.type });

export function addTask(db: DB, body: Body): Task {
  let title = str(body.title, 500).trim();
  const links: Link[] = Array.isArray(body.links) ? body.links.map(makeLink) : [];
  if (body.quick) {
    const found = linkFrom(title);
    if (found) {
      links.push(chip(found));
      title = stripLink(title) || t('Xem {target}', { target: found.type === 'web' ? found.domain : found.title });
    }
  }
  if (!title) throw new ApiError(t('Cần nhập tên việc.'));
  const at = nowIso();
  const status = statusOf(body.status);
  const positions = db.tasks.map((x) => x.pos);
  const task: Task = {
    id: uid(), title, status, space: spaceOf(body.space), due: dueOf(body.due), priority: !!body.priority,
    pos: !positions.length ? 0 : body.top ? Math.min(...positions) - 1 : Math.max(...positions) + 1,
    createdAt: at, updatedAt: at, doneAt: status === 'done' ? at : null, links,
    steps: Array.isArray(body.steps) ? body.steps.map((label: unknown) => ({ id: uid(), label: str(label, 500), done: false })) : [],
    labels: labelIds(db, body.labels),
  };
  if (body.top) db.tasks.unshift(task); else db.tasks.push(task);
  return task;
}

export function updateTask(db: DB, id: string, body: Body): Task {
  const task = find(db.tasks, id);
  if (body.title !== undefined) task.title = str(body.title, 500).trim() || task.title;
  if (body.space !== undefined) task.space = spaceOf(body.space, task.space);
  if (body.status !== undefined) {
    task.status = statusOf(body.status, task.status);
    task.doneAt = task.status === 'done' ? task.doneAt || nowIso() : null;
  }
  if (body.due !== undefined) task.due = dueOf(body.due);
  if (body.priority !== undefined) task.priority = !!body.priority;
  if (Number.isFinite(body.pos)) task.pos = body.pos;
  if (body.labels !== undefined) task.labels = labelIds(db, body.labels);
  task.updatedAt = nowIso();
  return task;
}

export function deleteTask(db: DB, id: string) {
  db.tasks = db.tasks.filter((x) => x.id !== id);
  if (db.focus.taskId === id) db.focus = { ...db.focus, taskId: null, running: false, endsAt: null, remaining: db.focus.total };
}

export function addStep(db: DB, taskId: string, body: Body) {
  const label = str(body.label, 500).trim();
  if (!label) throw new ApiError(t('Cần nhập nội dung bước.'));
  find(db.tasks, taskId).steps.push({ id: uid(), label, done: false });
}
export function updateStep(db: DB, id: string, body: Body) {
  for (const task of db.tasks) {
    const s = task.steps.find((x) => x.id === id);
    if (s) { s.done = !!body.done; return; }
  }
  throw new ApiError(t('Không tìm thấy mục này.'), 404);
}
export function deleteStep(db: DB, id: string) {
  for (const task of db.tasks) task.steps = task.steps.filter((x) => x.id !== id);
}

export function attachLink(db: DB, kind: 'tasks' | 'notes', id: string, body: Body) {
  const item = find<Task | Note>(db[kind], id);
  item.links.push(makeLink(body));
  item.updatedAt = nowIso();
}
export function updateLink(db: DB, id: string, body: Body) {
  for (const item of [...db.tasks, ...db.notes]) {
    const l = item.links.find((x) => x.id === id);
    if (!l) continue;
    if (body.url !== undefined && body.url !== l.url) {
      const next = makeLink({ url: body.url });
      Object.assign(l, { url: next.url, type: next.type, domain: next.domain });
    }
    if (body.title !== undefined) l.title = str(body.title, 300).trim() || buildShortcut(l.url)?.name || l.url;
    return;
  }
  throw new ApiError(t('Không tìm thấy mục này.'), 404);
}
export function deleteLink(db: DB, id: string) {
  for (const item of [...db.tasks, ...db.notes]) item.links = item.links.filter((x) => x.id !== id);
}

export function addNote(db: DB, body: Body): Note {
  const at = nowIso();
  const links: Link[] = [];
  let title = str(body.title, 500).trim();
  let text = str(body.body);
  if (body.quick) {
    const raw = str(body.text).trim();
    const found = linkFrom(raw);
    if (found) links.push(chip(found));
    const [first = '', ...rest] = (found ? stripLink(raw) || found.title : raw).split('\n');
    title = first.trim().slice(0, 500);
    text = text || rest.join('\n').trim();
  }
  if (!title) throw new ApiError(t('Cần nhập nội dung ghi chú.'));
  const note: Note = { id: uid(), title, body: text, space: spaceOf(body.space), pinned: !!body.pinned, createdAt: at, updatedAt: at, links, labels: labelIds(db, body.labels) };
  db.notes.unshift(note);
  return note;
}
export function updateNote(db: DB, id: string, body: Body) {
  const note = find(db.notes, id);
  if (body.title !== undefined) note.title = str(body.title, 500).trim() || note.title;
  if (body.body !== undefined) note.body = str(body.body);
  if (body.space !== undefined) note.space = spaceOf(body.space, note.space);
  if (body.pinned !== undefined) note.pinned = !!body.pinned;
  if (body.labels !== undefined) note.labels = labelIds(db, body.labels);
  note.updatedAt = nowIso();
}
export function deleteNote(db: DB, id: string) {
  db.notes = db.notes.filter((x) => x.id !== id);
}

function checkLabelName(db: DB, name: string, except?: string) {
  if (!name) throw new ApiError(t('Cần nhập tên nhãn.'));
  if (db.labels.some((l) => l.id !== except && labelKey(l.name) === labelKey(name))) throw new ApiError(t('Đã có nhãn “{name}”.', { name }), 409);
}
const colorOf = (v: unknown, def: string) => ((LABEL_COLOR_IDS as string[]).includes(v as string) ? (v as string) : def);
export function addLabel(db: DB, body: Body): Label {
  const name = cleanLabelName(body.name);
  checkLabelName(db, name);
  const label: Label = { id: uid(), name, color: colorOf(body.color, DEFAULT_LABEL_COLOR), pos: db.labels.length ? Math.max(...db.labels.map((l) => l.pos)) + 1 : 0 };
  db.labels.push(label);
  return label;
}
export function updateLabel(db: DB, id: string, body: Body): Label {
  const label = find(db.labels, id);
  if (body.name !== undefined) {
    const name = cleanLabelName(body.name);
    checkLabelName(db, name, id);
    label.name = name;
  }
  if (body.color !== undefined) label.color = colorOf(body.color, label.color);
  if (Number.isFinite(body.pos)) label.pos = body.pos;
  db.labels.sort((a, b) => a.pos - b.pos);
  return label;
}
export function deleteLabel(db: DB, id: string) {
  db.labels = db.labels.filter((l) => l.id !== id);
  for (const item of [...db.tasks, ...db.notes]) item.labels = item.labels.filter((x) => x !== id);
}

function shortcutFrom(raw: unknown) {
  const sc = buildShortcut(str(raw, 4000));
  if (!sc || !safeUrl(sc.uri)) throw new ApiError(t('Không nhận ra địa chỉ này. Dán URL, đường dẫn thư mục hoặc URI ứng dụng.'));
  return sc;
}
export function addShortcut(db: DB, body: Body): Shortcut {
  const sc = shortcutFrom(body.raw);
  if (db.shortcuts.some((x) => x.uri === sc.uri)) throw new ApiError(t('Lối tắt này đã có.'), 409);
  const s: Shortcut = { id: uid(), pos: db.shortcuts.length ? Math.max(...db.shortcuts.map((x) => x.pos)) + 1 : 0, ...sc };
  db.shortcuts.push(s);
  return s;
}
export function updateShortcut(db: DB, id: string, body: Body) {
  const s = find(db.shortcuts, id);
  if (body.uri !== undefined && body.uri !== s.uri) {
    const sc = shortcutFrom(body.uri);
    Object.assign(s, { uri: sc.uri, type: sc.type, display: sc.display, name: sc.name });
  }
  if (body.name !== undefined) s.name = str(body.name, 200).trim() || buildShortcut(s.uri)?.name || s.name;
  if (Number.isFinite(body.pos)) s.pos = body.pos;
  db.shortcuts.sort((a, b) => a.pos - b.pos);
}
export function deleteShortcut(db: DB, id: string) {
  db.shortcuts = db.shortcuts.filter((x) => x.id !== id);
}

export function focusAction(db: DB, body: Body) {
  const f = db.focus;
  const now = Date.now();
  const left = () => (f.running && f.endsAt ? Math.max(0, Math.round((f.endsAt - now) / 1000)) : f.remaining);
  const run = (seconds: number) => Object.assign(f, { running: true, remaining: seconds, endsAt: now + seconds * 1000 });
  const stop = (seconds: number) => Object.assign(f, { running: false, remaining: seconds, endsAt: null });
  switch (body.action) {
    case 'start':
      if (body.taskId) f.taskId = find(db.tasks, String(body.taskId)).id;
      f.total = FOCUS_SECONDS;
      run(FOCUS_SECONDS);
      break;
    case 'pause': stop(left()); break;
    case 'resume': case 'toggle':
      if (body.action === 'toggle' && f.running) { stop(left()); break; }
      if (!left()) f.total = FOCUS_SECONDS;
      run(left() || FOCUS_SECONDS);
      break;
    case 'add5': {
      const seconds = left() + 300;
      f.total += 300;
      if (f.running) run(seconds); else stop(seconds);
      break;
    }
    case 'reset': f.total = FOCUS_SECONDS; stop(FOCUS_SECONDS); break;
    case 'finish':
      if (f.taskId && db.tasks.some((x) => x.id === f.taskId)) updateTask(db, f.taskId, { status: 'done' });
      f.taskId = null;
      f.session += 1;
      f.total = FOCUS_SECONDS;
      stop(FOCUS_SECONDS);
      break;
    case 'sound': f.sound = body.sound === 'rain' ? 'rain' : null; break;
    case 'note': f.quickNote = str(body.text); break;
    default: throw new ApiError(t('Thao tác không hợp lệ.'));
  }
}
