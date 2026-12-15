// Drawings live in IndexedDB, not in the localStorage desk: pasted pictures would fill its few megabytes.
// A save merges element by element (the higher version wins), so two tabs on one drawing lose nothing.
import { t } from '../shared/i18n.js';
import { ApiError, nowIso, uid } from '../local/db';

export const DRAW_DB = 'simple-desk.draw';
const STORE = 'drawings';

/** An Excalidraw element, as far as storage cares. Deleted ones are kept (isDeleted) so that a merge sees the deletion. */
export type StoredElement = { id: string; type: string; version?: number; versionNonce?: number; updated?: number; isDeleted?: boolean; index?: string | null; [k: string]: unknown };
export type StoredFile = { id: string; dataURL: string; mimeType: string; created: number };
export interface Scene { elements: StoredElement[]; files: Record<string, StoredFile>; view: Record<string, unknown> }
/** pos: place in the drawing list. */
export interface Drawing extends Scene { id: string; name: string; pos: number; createdAt: string; updatedAt: string }

export const newDrawing = (name: string, pos = 0): Drawing => {
  const at = nowIso();
  return { id: uid(), name, pos, createdAt: at, updatedAt: at, elements: [], files: {}, view: {} };
};

// Outside a browser (node tests) a Map stands in.
const memory = new Map<string, Drawing>();
const hasIdb = () => typeof indexedDB !== 'undefined';
const blocked = () => new ApiError(t('Trình duyệt không cho lưu bản vẽ (IndexedDB).'), 500);

let opened: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DRAW_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); resolve(req.result); };
    req.onerror = () => reject(blocked());
  }).catch((e) => { opened = null; throw e; });
  return opened;
}

/** One transaction; `run` may only await the requests it makes itself. */
async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, done: (value: T) => void) => void): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    let value: T;
    run(tx.objectStore(STORE), (v) => { value = v; });
    tx.oncomplete = () => resolve(value);
    tx.onerror = tx.onabort = () => reject(new ApiError(t('Không lưu được: bộ nhớ trình duyệt đã đầy hoặc bị chặn.'), 507));
  });
}

export async function allDrawings(): Promise<Drawing[]> {
  const list = hasIdb()
    ? await transaction<Drawing[]>('readonly', (s, done) => { const r = s.getAll(); r.onsuccess = () => done(r.result as Drawing[]); })
    : [...memory.values()].map((d) => structuredClone(d));
  return list.sort((a, b) => a.pos - b.pos || a.createdAt.localeCompare(b.createdAt));
}

export async function getDrawing(id: string): Promise<Drawing | null> {
  if (!hasIdb()) return structuredClone(memory.get(id) ?? null);
  return transaction<Drawing | null>('readonly', (s, done) => { const r = s.get(id); r.onsuccess = () => done((r.result as Drawing) ?? null); });
}

/** Create or overwrite. */
export async function putDrawing(d: Drawing): Promise<void> {
  if (!hasIdb()) { memory.set(d.id, structuredClone(d)); return; }
  await transaction<void>('readwrite', (s) => { s.put(d); });
}

/** Change a stored drawing inside one transaction. A drawing deleted meanwhile stays deleted. */
async function change(id: string, fn: (d: Drawing) => Drawing): Promise<Drawing | null> {
  if (!hasIdb()) {
    const old = memory.get(id);
    if (!old) return null;
    const next = fn(structuredClone(old));
    memory.set(id, next);
    return structuredClone(next);
  }
  return transaction<Drawing | null>('readwrite', (s, done) => {
    done(null);
    const r = s.get(id);
    r.onsuccess = () => {
      if (!r.result) return;
      const next = fn(r.result as Drawing);
      s.put(next);
      done(next);
    };
  });
}

const newer = (a: StoredElement, b: StoredElement) => {
  const d = (a.version ?? 0) - (b.version ?? 0);
  // Same version from two tabs: the lower nonce wins everywhere, so both settle on the same one.
  return d > 0 || (d === 0 && (a.versionNonce ?? 0) < (b.versionNonce ?? 0));
};

/** Elements of both scenes, the newer of each, in drawing order. */
export function mergeElements<T extends StoredElement>(mine: readonly T[], theirs: readonly T[]): T[] {
  const byId = new Map(mine.map((e) => [e.id, e]));
  for (const e of theirs) {
    const old = byId.get(e.id);
    if (!old || newer(e, old)) byId.set(e.id, e);
  }
  return [...byId.values()].sort((a, b) => (a.index && b.index && a.index !== b.index ? (a.index < b.index ? -1 : 1) : 0));
}

export const saveScene = (id: string, scene: Scene) => change(id, (d) => ({
  ...d, elements: mergeElements(d.elements, scene.elements), files: { ...d.files, ...scene.files }, view: scene.view, updatedAt: nowIso(),
}));

export const renameDrawing = (id: string, name: string) => change(id, (d) => ({ ...d, name: name.trim().slice(0, 80) || d.name, updatedAt: nowIso() }));

export async function deleteDrawing(id: string): Promise<void> {
  if (!hasIdb()) { memory.delete(id); return; }
  await transaction<void>('readwrite', (s) => { s.delete(id); });
}

export async function replaceDrawings(list: Drawing[]): Promise<void> {
  if (!hasIdb()) { memory.clear(); list.forEach((d) => memory.set(d.id, structuredClone(d))); return; }
  await transaction<void>('readwrite', (s) => { s.clear(); list.forEach((d) => s.put(d)); });
}

/** What is worth keeping when a drawing is opened: day-old deletions and pictures nothing shows are dropped. */
export function compact(d: Drawing): Drawing {
  const elements = d.elements.filter((e) => !e.isDeleted || Date.now() - (e.updated ?? 0) < 86_400_000);
  const used = new Set(elements.map((e) => e.fileId as string | undefined).filter(Boolean));
  return { ...d, elements, files: Object.fromEntries(Object.entries(d.files).filter(([k]) => used.has(k))) };
}

// ---------------------------------------------------------------- other tabs

export type DrawEvent = { id: string; kind: 'scene' | 'list' };
const channel = typeof window !== 'undefined' && 'BroadcastChannel' in window ? new BroadcastChannel(DRAW_DB) : null;
export const announceDraw = (e: DrawEvent) => channel?.postMessage(e);
export function onDraw(fn: (e: DrawEvent) => void) {
  const listen = (m: MessageEvent<DrawEvent>) => fn(m.data);
  channel?.addEventListener('message', listen);
  return () => channel?.removeEventListener('message', listen);
}
