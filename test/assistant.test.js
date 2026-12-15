// The assistant's answer parsing and actions, the drawing ops and templates, file names, and the stored-desk migrations.
import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert';
import { createServer } from 'vite';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

let vite, A, OPS, TPL, FILES, DB, LLM;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  [A, OPS, TPL, FILES, DB, LLM] = await Promise.all(['/src/local/assistant.ts', '/src/draw/ops.ts', '/src/draw/templates.ts', '/src/draw/files.ts', '/src/local/db.ts', '/src/local/llm.ts'].map((m) => vite.ssrLoadModule(m)));
});
test.after(() => vite.close());
beforeEach(() => store.clear());

// ---- parseReply: what a model may send back -------------------------------------------------------------------

test('parseReply reads plain and fenced JSON', () => {
  assert.equal(A.parseReply('{"reply":"ok","actions":[],"draw":[]}').reply, 'ok');
  assert.equal(A.parseReply('```json\n{"reply":"ok","actions":[]}\n```').reply, 'ok');
});

test('parseReply rejects an answer that is not usable', () => {
  for (const raw of ['', 'Xin chào', '[]', 'null', '{"actions":[]}', '{"reply":3}', '{"reply":"x"']) {
    assert.throws(() => A.parseReply(raw), (e) => e.status === 502, raw);
  }
});

test('parseReply tolerates missing or wrong fields', () => {
  const r = A.parseReply(JSON.stringify({ reply: 'ok', actions: 'none', draw: { op: 'add' } }));
  assert.deepEqual([r.actions, r.draw], [[], []]);
  const mixed = A.parseReply(JSON.stringify({ reply: 'ok', actions: [null, 3, { type: 'add_task', title: 'a' }, { title: 'no type' }], draw: [null, { op: 'add' }, { id: 'x' }, { op: 'add', id: 'x' }] }));
  assert.deepEqual(mixed.actions.map((a) => a.title), ['a']);
  assert.deepEqual(mixed.draw, [{ op: 'add', id: 'x' }]);
});

// ---- applyActions -----------------------------------------------------------------------------------------------

const act = (o) => ({ type: '', id: '', title: '', body: '', due: '', space: '', status: '', priority: false, ...o });

test('applyActions: creates and updates, and counts what it could not do', () => {
  const db = DB.load();
  const task = db.tasks[0];
  const { failed, pending } = A.applyActions(db, [
    act({ type: 'add_task', title: 'Gọi nhà in', due: '2026-12-15T09:00' }),
    act({ type: 'update_task', id: task.id, status: 'doing' }),
    act({ type: 'update_task', id: 'no-such-id', status: 'done' }),
    act({ type: 'fly_to_the_moon' }),
    act({ type: 'add_task', title: '   ' }),
  ]);
  assert.equal(failed, 3);
  assert.equal(pending, null);
  assert.ok(db.tasks.some((t) => t.title === 'Gọi nhà in'));
  assert.equal(db.tasks.find((t) => t.id === task.id).status, 'doing');
});

test('applyActions: deletions are only proposed — once each, and only for what exists', () => {
  const db = DB.load();
  const [t1, t2] = db.tasks;
  const before = [db.tasks.length, db.notes.length, db.shortcuts.length];
  const { failed, pending } = A.applyActions(db, [
    act({ type: 'delete_task', id: t1.id }), act({ type: 'delete_task', id: t1.id }), act({ type: 'delete_task', id: t2.id }),
    act({ type: 'delete_note', id: db.notes[0].id }), act({ type: 'delete_shortcut', id: db.shortcuts[0].id }),
    act({ type: 'delete_task', id: 'ghost' }), act({ type: 'delete_note', id: t1.id }),
  ]);
  assert.deepEqual([db.tasks.length, db.notes.length, db.shortcuts.length], before);
  assert.equal(failed, 2);
  assert.equal(pending.state, 'open');
  assert.deepEqual(pending.items.map((i) => i.kind), ['task', 'task', 'note', 'shortcut']);
});

test('applyActions: at most 20 actions in an answer', () => {
  const db = DB.load();
  const n = db.tasks.length;
  A.applyActions(db, Array.from({ length: 30 }, (_, i) => act({ type: 'add_task', title: 'v' + i })));
  assert.equal(db.tasks.length, n + 20);
});

// ---- drawing ops and templates --------------------------------------------------------------------------------

test('every field of a drawing op is in the schema, and the other way round', () => {
  const item = OPS.DRAW_SCHEMA.items;
  assert.deepEqual([...item.required].sort(), ['op', 'id', ...Object.keys(OPS.BLANK_OP)].sort());
  assert.deepEqual(Object.keys(item.properties).sort(), [...item.required].sort());
  assert.ok(item.properties.op.enum.includes('template'));
});

test('templates: unknown names give nothing, known ones are self-consistent', () => {
  assert.equal(TPL.expandTemplate('pie-chart', 'p'), null);
  assert.equal(TPL.expandTemplate(undefined, 'p'), null);
  for (const name of TPL.TEMPLATE_NAMES) {
    const ops = TPL.expandTemplate(name, 'p', 100, 50);
    const ids = ops.map((o) => o.id);
    assert.equal(new Set(ids).size, ids.length, name + ': unique ids');
    assert.ok(ids.every((id) => /^[\w-]{1,40}$/.test(id) && id.startsWith('p-')), name + ': ids the canvas accepts');
    for (const o of ops) {
      assert.deepEqual(Object.keys(o).sort(), ['op', 'id', ...Object.keys(OPS.BLANK_OP)].sort(), o.id);
      assert.ok(OPS.SHAPE_TYPES.includes(o.type), o.id);
      for (const ref of [o.from, o.to, ...o.children].filter(Boolean)) assert.ok(ids.includes(ref), `${name}: ${o.id} points at ${ref}`);
    }
    const placed = ops.filter((o) => o.x !== null);
    assert.equal(Math.min(...placed.map((o) => o.x)), 100, name + ': left edge');
    assert.equal(Math.min(...ops.filter((o) => o.y !== null).map((o) => o.y)), 50, name + ': top edge');
  }
});

test('the template guide names every template', () => {
  for (const name of TPL.TEMPLATE_NAMES) assert.match(TPL.templateGuide(), new RegExp(`"${name}"`));
});

// ---- file names and saved requests -------------------------------------------------------------------------------

test('fileName is safe on every system', () => {
  assert.equal(FILES.fileName('Sơ đồ: đăng nhập/đăng ký?', 'png'), 'Sơ đồ- đăng nhập-đăng ký-.png');
  assert.equal(FILES.fileName('  ..hidden. ', 'svg'), 'hidden.svg');
  assert.equal(FILES.fileName('***', 'excalidraw'), 'drawing.excalidraw');
  assert.equal(FILES.fileName('', 'png'), 'drawing.png');
  assert.ok(FILES.fileName('x'.repeat(500), 'png').length <= 84);
});

test('a saved request keeps the size of a picture, not the picture', () => {
  const big = 'A'.repeat(50_000);
  const out = LLM.withoutImages({ messages: [{ content: [{ type: 'image', source: { type: 'base64', data: big } }, { type: 'text', text: 'hi' }] }], tiny: { data: 'abc' } });
  assert.match(out.messages[0].content[0].source.data, /^<50000 base64 chars>$/);
  assert.equal(out.messages[0].content[1].text, 'hi');
  assert.equal(out.tiny.data, 'abc');
});

// ---- migrations --------------------------------------------------------------------------------------------------

test('a desk saved before versions existed is upgraded and stored', () => {
  store.set(DB.DB_KEY, JSON.stringify({ tasks: [{ id: 't1', title: 'Cũ', status: 'todo', space: 'me' }], notes: [{ id: 'n1', title: 'Ghi' }] }));
  const db = DB.load();
  assert.equal(db.version, DB.DB_VERSION);
  assert.deepEqual(db.tasks[0].steps, []);
  assert.deepEqual(db.notes[0].labels, []);
  assert.equal(db.settings['desk.defaultMode'], 'A');
  assert.equal(db.focus.total, DB.FOCUS_SECONDS);
  assert.equal(JSON.parse(store.get(DB.DB_KEY)).version, DB.DB_VERSION); // written back
  assert.equal(db.tasks[0].title, 'Cũ'); // nothing of theirs lost
});

test('a desk from a newer app is refused and left untouched', () => {
  const raw = JSON.stringify({ version: DB.DB_VERSION + 1, tasks: [], sessions: [], future: true });
  store.set(DB.DB_KEY, raw);
  assert.throws(() => DB.load(), (e) => e.status === 500);
  assert.equal(store.get(DB.DB_KEY), raw);
});

test('migrate runs each missing step once, in order', () => {
  const seen = [];
  const steps = { 1: (d) => { seen.push(1); d.a = 1; }, 2: (d) => { seen.push(2); d.b = d.a + 1; }, 3: (d) => { seen.push(3); } };
  const d = { version: 1, a: 1 };
  assert.equal(DB.migrate(d, steps, 3), true);
  assert.deepEqual(seen, [2, 3]);
  assert.deepEqual(d, { version: 3, a: 1, b: 2 });
  assert.equal(DB.migrate(d, steps, 3), false); // already there: nothing runs
  assert.deepEqual(seen, [2, 3]);
});

test('migrate stops on a missing step instead of skipping it', () => {
  const d = { version: 0 };
  assert.throws(() => DB.migrate(d, { 1: () => {}, 3: () => {} }, 3), /2/);
  assert.equal(d.version, 1); // the step that did run is recorded; it is not repeated next time
});
