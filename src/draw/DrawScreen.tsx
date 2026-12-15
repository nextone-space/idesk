// #/draw — Bảng vẽ: an Excalidraw canvas over drawings kept in this browser (storage.ts), saved as you draw.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Excalidraw, MainMenu, CaptureUpdateAction, restoreElements } from '@excalidraw/excalidraw';
import { applyOps, describeElements } from './apply';
import { setCanvas, type DrawOp } from './ops';
import type { ExcalidrawImperativeAPI, AppState, BinaryFiles } from '@excalidraw/excalidraw/types';
import '@excalidraw/excalidraw/index.css';
import './draw.css';
import { useDesk, MODES } from '../store';
import { AssistantButtons } from '../components/TopBar';
import { UserMenu } from '../components/UserMenu';
import { IArrowL, IPlus } from '../components/icons';
import { t, useLocale } from '@ui/i18n';
import { allDrawings, announceDraw, compact, deleteDrawing, getDrawing, mergeElements, newDrawing, onDraw, putDrawing, renameDrawing, saveScene, type Drawing, type Scene, type StoredElement } from './storage';

// Fonts are served by the app itself (vite.config.ts), not by a CDN.
(window as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = new URL('excalidraw/', document.baseURI).href;

const LAST = 'simple-desk.draw.last';
const SAVE_DELAY = 400;

type Info = Pick<Drawing, 'id' | 'name'>;

/** Changes of what is stored (a selection or the mouse moving is not one). */
const fingerprint = (elements: readonly StoredElement[], view: Record<string, unknown>) =>
  elements.map((e) => `${e.id}:${e.version}`).join() + JSON.stringify(view);

const viewOf = (s: AppState): Record<string, unknown> => ({
  viewBackgroundColor: s.viewBackgroundColor, scrollX: s.scrollX, scrollY: s.scrollY, zoom: s.zoom, gridModeEnabled: s.gridModeEnabled,
});

/** The drawing list; on a first visit an empty drawing is made. */
let listing: Promise<Drawing[]> | null = null;
function loadList() {
  // Shared by callers that overlap (React runs effects twice in development), so only one first drawing is made.
  listing ??= (async () => {
    let list = await allDrawings();
    if (!list.length) {
      const first = newDrawing(t('Bản vẽ {n}', { n: 1 }));
      await putDrawing(first);
      list = [first];
    }
    return list;
  })().finally(() => { listing = null; });
  return listing;
}

export function DrawScreen() {
  const { mode, go, toast } = useDesk();
  const locale = useLocale();
  const [list, setList] = useState<Info[]>([]);
  const [current, setCurrent] = useState<Drawing | null>(null);

  const show = useCallback(async (id?: string | null) => {
    const all = await loadList();
    const found = all.find((d) => d.id === id) ?? all[all.length - 1]!;
    setList(all.map(({ id, name }) => ({ id, name })));
    setCurrent(compact((await getDrawing(found.id)) ?? found));
    localStorage.setItem(LAST, found.id);
  }, []);

  useEffect(() => {
    document.title = `${t('Bảng vẽ')} — ${t('Bàn làm việc')}`;
  }, [locale]);

  useEffect(() => {
    show(localStorage.getItem(LAST)).catch((e: Error) => toast(e.message));
  }, [show, toast]);

  const back = MODES.find((m) => m.id === mode);

  const create = async () => {
    const taken = new Set(list.map((d) => d.name));
    let n = list.length + 1;
    while (taken.has(t('Bản vẽ {n}', { n }))) n++;
    const all = await allDrawings();
    const d = newDrawing(t('Bản vẽ {n}', { n }), Math.max(0, ...all.map((x) => x.pos)) + 1);
    await putDrawing(d);
    announceDraw({ id: d.id, kind: 'list' });
    await show(d.id);
  };

  const remove = async () => {
    if (!current) return;
    await deleteDrawing(current.id);
    announceDraw({ id: current.id, kind: 'list' });
    toast(t('Đã xoá bản vẽ “{name}”', { name: current.name }));
    await show(null);
  };

  const rename = async (name: string) => {
    if (!current || !name.trim() || name.trim() === current.name) return;
    const d = await renameDrawing(current.id, name);
    if (!d) return;
    announceDraw({ id: d.id, kind: 'list' });
    setCurrent((c) => (c && c.id === d.id ? { ...c, name: d.name } : c));
    setList((l) => l.map((x) => (x.id === d.id ? { id: d.id, name: d.name } : x)));
  };

  // Another tab added, renamed or deleted a drawing.
  useEffect(() => onDraw((e) => {
    if (e.kind !== 'list') return;
    loadList().then((all) => {
      setList(all.map(({ id, name }) => ({ id, name })));
      const mine = all.find((d) => d.id === current?.id);
      if (!mine) return show(null);
      setCurrent((c) => (c ? { ...c, name: mine.name } : c));
    }).catch((err: Error) => toast(err.message));
  }), [current?.id, show, toast]);

  return (
    <main className="draw-screen">
      <header className="draw-top">
        <button type="button" className="btn" onClick={() => go(mode)} aria-label={t('Quay lại {mode}', { mode: back?.name ?? '' })} title={t('Quay lại {mode}', { mode: back?.name ?? '' })}>
          <IArrowL />
        </button>
        <h1>{t('Bảng vẽ')}</h1>
        {current && (
          <>
            <select aria-label={t('Chọn bản vẽ')} value={current.id} onChange={(e) => show(e.target.value)} className="draw-select">
              {list.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <NameInput key={current.id + current.name} name={current.name} onRename={rename} />
            <button type="button" className="btn" onClick={create} aria-label={t('Bản vẽ mới')} title={t('Bản vẽ mới')}><IPlus /><span className="draw-wide">{t('Bản vẽ mới')}</span></button>
            <DeleteButton key={current.id} onDelete={remove} />
          </>
        )}
        <div className="draw-right">
          <AssistantButtons />
          <UserMenu />
        </div>
      </header>
      <div className="draw-canvas">
        {/* Excalidraw offers a language once 85% of it is translated; Vietnamese is not yet, so its own menus read in English. */}
        {current && <Canvas key={current.id} drawing={current} langCode={locale === 'en' ? 'en' : 'vi-VN'} />}
      </div>
    </main>
  );
}

function NameInput({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [value, setValue] = useState(name);
  return (
    <input className="draw-name" aria-label={t('Tên bản vẽ')} value={value} maxLength={80} onChange={(e) => setValue(e.target.value)}
      onBlur={() => { if (value.trim()) onRename(value); else setValue(name); }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

/** Two clicks: the first asks. */
function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <button type="button" className="btn draw-delete" onClick={() => (asking ? onDelete() : setAsking(true))} onBlur={() => setAsking(false)}>
      {asking ? t('Xoá thật?') : t('Xoá bản vẽ')}
    </button>
  );
}

/** One drawing on the canvas. Remounted per drawing (key), so its saves never reach another one. */
function Canvas({ drawing, langCode }: { drawing: Drawing; langCode: string }) {
  const { toast } = useDesk();
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [saved, setSaved] = useState(true);
  // What the canvas holds that storage does not, and the fingerprint of the last scene seen.
  const pending = useRef<Scene | null>(null);
  const seen = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [initialData] = useState(() => ({
    elements: restoreElements(drawing.elements as never, null),
    files: drawing.files as unknown as BinaryFiles,
    appState: drawing.view as Partial<AppState>,
  }));

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const scene = pending.current;
    if (!scene) return;
    pending.current = null;
    try {
      if (await saveScene(drawing.id, scene)) announceDraw({ id: drawing.id, kind: 'scene' });
      if (!pending.current) setSaved(true);
    } catch (e) {
      pending.current ??= scene;
      toast((e as Error).message);
    }
  }, [drawing.id, toast]);

  const onChange = useCallback((_: readonly unknown[], appState: AppState, files: BinaryFiles) => {
    if (!api || appState.isLoading) return;
    const elements = api.getSceneElementsIncludingDeleted() as unknown as StoredElement[];
    const view = viewOf(appState);
    const print = fingerprint(elements, view);
    const first = seen.current === null;
    if (print === seen.current) return;
    seen.current = print;
    if (first) return; // the scene just loaded
    pending.current = { elements: elements.map((e) => ({ ...e })), files: { ...files } as unknown as Scene['files'], view };
    setSaved(false);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY);
  }, [api, flush]);

  // Leaving the page or the drawing: write now.
  useEffect(() => {
    const now = () => { void flush(); };
    window.addEventListener('pagehide', now);
    document.addEventListener('visibilitychange', now);
    return () => {
      window.removeEventListener('pagehide', now);
      document.removeEventListener('visibilitychange', now);
      now();
    };
  }, [flush]);

  // The same drawing saved in another tab: take what is newer there.
  useEffect(() => onDraw((e) => {
    if (!api || e.kind !== 'scene' || e.id !== drawing.id) return;
    getDrawing(drawing.id).then((d) => {
      if (!d) return;
      api.addFiles(Object.values(d.files) as never);
      const mine = api.getSceneElementsIncludingDeleted() as unknown as StoredElement[];
      api.updateScene({ elements: restoreElements(mergeElements(mine, d.elements) as never, null), captureUpdate: CaptureUpdateAction.NEVER });
    }).catch((err: Error) => toast(err.message));
  }), [api, drawing.id, toast]);

  // The assistant reads and changes the drawing through this.
  const name = useRef(drawing.name);
  name.current = drawing.name;
  useEffect(() => {
    if (!api) return;
    let open = true;
    const visible = () => {
      const s = api.getAppState();
      // The floating assistant panel covers the right side of the canvas (docked, it sits beside it).
      const panel = document.querySelector('.assistant-drawer:not(.docked)')?.getBoundingClientRect();
      const clear = panel ? panel.left - s.offsetLeft : s.width;
      const width = clear > 300 ? Math.min(clear, s.width) : s.width;
      return { x: Math.round(-s.scrollX), y: Math.round(-s.scrollY), width: Math.round(width / s.zoom.value), height: Math.round(s.height / s.zoom.value) };
    };
    const off = setCanvas({
      describe: () => ({
        name: name.current,
        visible: visible(),
        selected: Object.keys(api.getAppState().selectedElementIds),
        ...describeElements(api.getSceneElements()),
      }),
      apply: async (ops: DrawOp[]) => {
        // Text is measured while the changes are built, so its font has to be there.
        await document.fonts.load('20px Excalifont', ops.map((o) => o.text ?? '').join(' ') || 'a').catch(() => {});
        if (!open) return null;
        const r = applyOps(api.getSceneElementsIncludingDeleted(), ops);
        if (!r.changed.size) return r;
        if (r.files.length) api.addFiles(r.files as never);
        api.updateScene({ elements: restoreElements(r.elements as never, null), captureUpdate: CaptureUpdateAction.IMMEDIATELY });
        // Bring the changes into view only when some of them are off screen.
        const v = visible();
        const made = api.getSceneElements().filter((e) => r.changed.has(e.id));
        if (made.some((e) => e.x < v.x || e.y < v.y || e.x + e.width > v.x + v.width || e.y + e.height > v.y + v.height)) api.scrollToContent(api.getSceneElements(), { fitToContent: true });
        return r;
      },
    });
    return () => { open = false; off(); };
  }, [api]);

  return (
    <>
      <Excalidraw excalidrawAPI={setApi} initialData={initialData} onChange={onChange} langCode={langCode} name={drawing.name}
        aiEnabled={false} autoFocus UIOptions={{ canvasActions: { saveToActiveFile: false } }}>
        <MainMenu>
          <MainMenu.DefaultItems.LoadScene />
          <MainMenu.DefaultItems.Export />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.Help />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.Separator />
          <MainMenu.DefaultItems.ChangeCanvasBackground />
        </MainMenu>
      </Excalidraw>
      <span className="draw-status" role="status">{saved ? t('Đã lưu') : t('Đang lưu…')}</span>
    </>
  );
}
