// The in-browser "server": runs the real modules with a fake localStorage.
import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert';
import { createServer } from 'vite';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

let vite, api, AI_KEY, DB_KEY, HISTORY_KEY;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  ({ api } = await vite.ssrLoadModule('/src/local/api.ts'));
  ({ AI_KEY } = await vite.ssrLoadModule('/src/local/llm.ts'));
  ({ DB_KEY, HISTORY_KEY } = await vite.ssrLoadModule('/src/local/db.ts'));
});
test.after(() => vite.close());
beforeEach(() => store.clear());

const state = () => api('GET', '/api/state');

test('first visit is seeded and survives a reload', async () => {
  const a = await state();
  assert.equal(a.tasks.length, 3);
  assert.ok(store.has(DB_KEY));
  assert.deepEqual((await state()).tasks, a.tasks);
});

test('quick add pulls the link out of the title', async () => {
  await api('POST', '/api/tasks', { title: 'Đọc https://example.com/bao-gia', quick: true });
  const t = (await state()).tasks.at(-1);
  assert.equal(t.title, 'Đọc');
  assert.equal(t.links[0].url, 'https://example.com/bao-gia');
});

test('script addresses are refused', async () => {
  await assert.rejects(api('POST', '/api/shortcuts', { raw: 'javascript:alert(1)' }));
  await assert.rejects(api('POST', '/api/shortcuts', { raw: 'data:text/html,<script>1</script>' }));
});

test('focus: start, pause, finish', async () => {
  const id = (await state()).tasks[0].id;
  let f = await api('POST', '/api/focus', { action: 'start', taskId: id });
  assert.equal(f.running, true);
  f = await api('POST', '/api/focus', { action: 'pause' });
  assert.equal(f.running, false);
  f = await api('POST', '/api/focus', { action: 'finish' });
  assert.equal(f.session, 2);
  assert.equal((await state()).tasks.find((t) => t.id === id).status, 'done');
});

test('assistant without a key follows simple commands', async () => {
  await api('POST', '/api/chat', { text: 'Nhắc mình gọi nhà in 9h mai' });
  const s = await state();
  const t = s.tasks.at(-1);
  assert.equal(t.title, 'gọi nhà in');
  assert.match(t.due, /T09:00$/);
  assert.equal(s.messages.length, 2);
});

test('a pasted link gets buttons that work', async () => {
  await api('POST', '/api/chat', { text: 'https://figma.com/file/abc' });
  const msg = (await state()).messages.at(-1);
  assert.deepEqual(msg.actions, ['task', 'note', 'shortcut']);
  await api('POST', `/api/chat/${msg.id}/action`, { kind: 'shortcut' });
  assert.ok((await state()).shortcuts.some((x) => x.uri === 'https://figma.com/file/abc'));
});

test('new session moves the conversation to history and can resume it', async () => {
  await api('POST', '/api/chat', { text: 'còn việc gì?' });
  await api('POST', '/api/chat/sessions');
  assert.equal((await state()).messages[0].id, 'greeting');
  const [old] = await api('GET', '/api/chat/sessions');
  await api('POST', `/api/chat/sessions/${old.id}/resume`);
  assert.equal((await state()).messages.length, 2);
});

test('export then replace restores the desk; the key is not exported', async () => {
  await api('PUT', '/api/me/ai', { provider: 'anthropic', key: 'sk-ant-secret-1234' });
  await api('POST', '/api/labels', { name: 'Khách A', color: 'blue' });
  await api('PUT', '/api/settings', { 'desk.defaultMode': 'D' });
  const backup = await api('GET', '/api/export');
  assert.ok(!JSON.stringify(backup).includes('secret'));
  const before_ = await state();

  await api('POST', '/api/reset');
  assert.equal((await state()).tasks.length, 0);
  const dry = await api('POST', '/api/import?mode=replace&dryRun=1', backup);
  assert.equal(dry.tables.tasks.added, 3);
  assert.equal((await state()).tasks.length, 0, 'a dry run changes nothing');

  await api('POST', '/api/import?mode=replace', backup);
  const after = await state();
  for (const k of ['tasks', 'notes', 'labels', 'shortcuts', 'settings']) assert.deepEqual(after[k], before_[k], k);
  assert.ok(store.get(AI_KEY).includes('secret'), 'the key stays');
});

test('merge adds only what is new', async () => {
  const backup = await api('GET', '/api/export');
  const same = await api('POST', '/api/import?mode=merge', backup);
  assert.equal(same.tables.tasks.added, 0);
  assert.equal((await state()).tasks.length, 3);
  await api('POST', '/api/reset');
  await api('POST', '/api/import?mode=merge', backup);
  assert.equal((await state()).tasks.length, 3);
});

test('a hostile file is cleaned up', async () => {
  await assert.rejects(api('POST', '/api/import?mode=merge', { format: 'other' }));
  await api('POST', '/api/import?mode=replace', {
    format: 'simple-desk', version: 1,
    data: {
      tasks: [{ title: 'x', space: 'nope', links: [{ url: 'javascript:alert(1)' }], steps: 'no', labels: ['ghost'] }, null, 5],
      shortcuts: [{ uri: 'javascript:alert(1)' }],
      settings: { 'desk.defaultMode': 'Z', evil: 1 },
    },
  });
  const s = await state();
  assert.equal(s.tasks.length, 1);
  assert.deepEqual([s.tasks[0].space, s.tasks[0].links, s.tasks[0].steps, s.tasks[0].labels], ['me', [], [], []]);
  assert.equal(s.shortcuts.length, 0);
  assert.equal(s.settings['desk.defaultMode'], 'A');
  assert.equal(s.settings.evil, undefined);
});

test('damaged storage is reported, not overwritten', async () => {
  store.set(DB_KEY, '{oops');
  await assert.rejects(state());
  assert.equal(store.get(DB_KEY), '{oops');
});

test('drawings travel with the backup; a LoadError reset keeps them', async () => {
  const { putDrawing, allDrawings, newDrawing, saveScene, mergeElements } = await vite.ssrLoadModule('/src/draw/storage.ts');
  const d = newDrawing('Sơ đồ');
  d.elements = [{ id: 'r1', type: 'rectangle', version: 1 }];
  await putDrawing(d);
  const file = await api('GET', '/api/export');
  assert.equal(file.data.drawings[0].name, 'Sơ đồ');

  await api('POST', '/api/reset');
  assert.equal((await allDrawings()).length, 1);
  await api('POST', '/api/reset?all=1');
  assert.equal((await allDrawings()).length, 0);
  const report = await api('POST', '/api/import?mode=merge', file);
  assert.equal(report.tables.drawings.added, 1);
  assert.deepEqual((await allDrawings())[0].elements, d.elements);

  // A backup from before there were drawings leaves them alone, even on "replace".
  delete file.data.drawings;
  await api('POST', '/api/import?mode=replace', file);
  assert.equal((await allDrawings()).length, 1);

  // Saving merges by version; a picture that is not an image data URL is not imported.
  await saveScene(d.id, { elements: [{ id: 'r1', type: 'rectangle', version: 3, isDeleted: true }], files: {}, view: {} });
  await saveScene(d.id, { elements: [{ id: 'r1', type: 'rectangle', version: 2 }], files: {}, view: {} });
  assert.equal((await allDrawings())[0].elements[0].isDeleted, true);
  assert.equal(mergeElements([{ id: 'a', type: 'line', version: 2 }], [{ id: 'b', type: 'line', version: 1 }]).length, 2);
  await api('POST', '/api/import?mode=replace', { format: 'simple-desk', version: 1, data: { drawings: [{ id: 'x', name: 'x', elements: [{ id: 'e', type: 'script' }], files: { f: { dataURL: 'javascript:alert(1)' } } }] } });
  const [x] = await allDrawings();
  assert.deepEqual([x.elements, x.files], [[], {}]);
});

test('chat sessions live in their own entry; an old single-entry desk is moved over', async () => {
  await api('POST', '/api/chat/sessions');
  assert.deepEqual(JSON.parse(store.get(DB_KEY)).sessions, []);
  assert.ok(JSON.parse(store.get(HISTORY_KEY)).length >= 1);
  // Old layout: sessions inside DB_KEY, no history entry.
  const old = JSON.parse(store.get(DB_KEY));
  old.sessions = JSON.parse(store.get(HISTORY_KEY));
  old.sessions[0].messages = [{ id: 'm1', role: 'user', text: 'xin chào', voiceDur: null, link: null, actions: [], resolved: false, spoken: false, createdAt: new Date().toISOString() }];
  store.set(DB_KEY, JSON.stringify(old));
  store.delete(HISTORY_KEY);
  await api('POST', '/api/tasks', { title: 'x' });
  assert.deepEqual(JSON.parse(store.get(DB_KEY)).sessions, []);
  assert.equal(JSON.parse(store.get(HISTORY_KEY))[0].messages[0].text, 'xin chào');
  // A damaged history entry is reported, not overwritten.
  store.set(HISTORY_KEY, '[oops');
  await assert.rejects(state());
  assert.equal(store.get(HISTORY_KEY), '[oops');
});

test('assistant removals wait for the user, can be partial, and can be undone', async () => {
  const { load, save } = await vite.ssrLoadModule('/src/local/db.ts');
  const s0 = await state();
  const [t1, t2] = s0.tasks;
  const note = s0.notes[0];
  await api('POST', '/api/focus', { action: 'start', taskId: t1.id });
  await api('POST', '/api/chat', { text: 'còn việc gì?' });
  const db = load();
  const msg = db.sessions.at(-1).messages.at(-1);
  msg.pending = { state: 'open', items: [{ kind: 'task', id: t1.id, title: t1.title }, { kind: 'task', id: t2.id, title: t2.title }, { kind: 'note', id: note.id, title: note.title }] };
  save(db);
  assert.equal((await state()).tasks.length, s0.tasks.length); // proposing removes nothing

  await api('POST', `/api/chat/${msg.id}/action`, { kind: 'apply', ids: [t1.id, note.id] });
  let s = await state();
  assert.ok(!s.tasks.some((x) => x.id === t1.id) && s.tasks.some((x) => x.id === t2.id));
  assert.ok(!s.notes.some((x) => x.id === note.id));
  assert.equal(s.focus.taskId, null);
  assert.equal(s.messages.at(-1).pending.state, 'applied');
  await assert.rejects(api('POST', `/api/chat/${msg.id}/action`, { kind: 'apply' })); // not twice

  await api('POST', `/api/chat/${msg.id}/action`, { kind: 'undo' });
  s = await state();
  assert.deepEqual(s.tasks.map((x) => x.id), s0.tasks.map((x) => x.id)); // same place in the list
  assert.ok(s.notes.some((x) => x.id === note.id));
  assert.equal(s.focus.taskId, t1.id);
  assert.equal(s.messages.at(-1).pending.state, 'undone');
});

test('dismissing a proposed removal keeps everything', async () => {
  const { load, save } = await vite.ssrLoadModule('/src/local/db.ts');
  await api('POST', '/api/chat', { text: 'còn việc gì?' });
  const db = load();
  const msg = db.sessions.at(-1).messages.at(-1);
  const task = db.tasks[0];
  msg.pending = { state: 'open', items: [{ kind: 'task', id: task.id, title: task.title }] };
  save(db);
  await api('POST', `/api/chat/${msg.id}/action`, { kind: 'dismiss' });
  const s = await state();
  assert.ok(s.tasks.some((x) => x.id === task.id));
  assert.equal(s.messages.at(-1).pending.state, 'dismissed');
});
