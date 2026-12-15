// Cài đặt › Dữ liệu (#/settings/data): export everything as JSON, or import a file (merge or replace),
// with a dry run first so the user sees what will be added before anything changes.
import { useEffect, useId, useState } from 'react';
import { allDrawings } from '../draw/storage';
import { api, useDesk } from '../store';
import { ICheck } from './icons';
import { t, tx, localeTag } from '@ui/i18n';

import { download } from '../local/download';
import type { Report } from '../local/backup';
import { DB_KEY, HISTORY_KEY, STORAGE_QUOTA, storageUsage } from '../local/db';
import { AI_KEY } from '../local/llm';

interface Backup { exportedAt?: string }
type Table = keyof Report['tables'];
// tx(): translated where shown, with t(LABEL[table]).
const LABEL: Record<Table, string> = {
  labels: tx('Nhãn'), tasks: tx('Việc'), steps: tx('Bước nhỏ'), notes: tx('Ghi chú'), links: tx('Link'), shortcuts: tx('Lối tắt'),
  chat_sessions: tx('Phiên hội thoại'), messages: tx('Tin nhắn'), drawings: tx('Bản vẽ'),
};
const TABLES = Object.keys(LABEL) as Table[];
const stamp = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(localeTag(), { hour12: false }) : t('không rõ'));

export function DataPanel() {
  const { state, toast } = useDesk();
  const [busy, setBusy] = useState(false);

  const exportJson = async () => {
    setBusy(true);
    try {
      const data = await api<Backup>('GET', '/api/export');
      download(`simple-desk-${stamp()}.json`, JSON.stringify(data, null, 2));
      toast(t('Đã tải bản sao lưu'));
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };

  // How many drawings (they are not part of the desk state). Read again after an import or a reset.
  const [drawings, setDrawings] = useState(0);
  useEffect(() => { allDrawings().then((d) => setDrawings(d.length), () => {}); }, [state?.rev]);

  const counts = state ? [
    t('{n} việc', { n: state.tasks.length }), t('{n} ghi chú', { n: state.notes.length }), t('{n} nhãn', { n: state.labels.length }), t('{n} lối tắt', { n: state.shortcuts.length }), t('{n} bản vẽ', { n: drawings }),
  ].join(' · ') : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="card" aria-labelledby="exp-h" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 id="exp-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Xuất dữ liệu')}</h2>
        <span style={{ fontSize: 14, color: 'var(--ink-2)' }}>
          {t('Tải một file JSON chứa toàn bộ bàn làm việc: việc (kèm bước, link), ghi chú, nhãn, lối tắt, bản vẽ, lịch sử hội thoại và cài đặt. Không có API key hay cài đặt mô hình AI.')}
        </span>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>{t('Hiện có: {counts}.', { counts })}</span>
        <button type="button" className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={exportJson}>{t('Tải bản sao lưu')}</button>
      </section>
      <StorageCard />
      <ImportCard />
      <ResetCard />
    </div>
  );
}

const size = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1024 / 1024).toFixed(2)} MB`);
const KEY_LABEL: Record<string, string> = { [DB_KEY]: tx('Việc, ghi chú, nhãn, lối tắt, cài đặt'), [HISTORY_KEY]: tx('Lịch sử hội thoại'), [AI_KEY]: tx('Mô hình AI (API key)') };

function StorageCard() {
  const { state } = useDesk();
  const [rows, setRows] = useState(storageUsage);
  useEffect(() => { setRows(storageUsage()); }, [state?.rev]); // changes after every save
  // Drawings live in IndexedDB: their size is that of what is stored (JSON, UTF-8); the whole site's use and room come from the browser.
  const [idb, setIdb] = useState<{ count: number; bytes: number } | null>(null);
  const [site, setSite] = useState<{ usage: number; quota: number } | null>(null);
  useEffect(() => {
    let live = true;
    allDrawings().then((l) => { if (live) setIdb({ count: l.length, bytes: l.reduce((a, d) => a + new Blob([JSON.stringify(d)]).size, 0) }); }, () => {});
    navigator.storage?.estimate?.().then((e) => { if (live && e.quota) setSite({ usage: e.usage ?? 0, quota: e.quota }); }, () => {});
    return () => { live = false; };
  }, [state?.rev]);
  const total = rows.reduce((a, r) => a + r.bytes, 0);
  const pct = Math.min(100, (total / STORAGE_QUOTA) * 100);
  const cell = { padding: '6px 10px', borderBottom: '1px solid var(--line)' } as const;
  return (
    <section className="card" aria-labelledby="sto-h" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 id="sto-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Dung lượng đã lưu')}</h2>
      <span style={{ fontSize: 14, color: 'var(--ink-2)' }}>{t('Dữ liệu nằm trong localStorage của trình duyệt này (mỗi trang được khoảng 5 MB). Bản vẽ lưu riêng trong IndexedDB, xem bên dưới.')}</span>
      <div role="progressbar" aria-label={t('Dung lượng đã lưu')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} style={{ height: 8, borderRadius: 999, background: 'var(--line)', overflow: 'hidden', maxWidth: 560 }}>
        <div style={{ width: `${pct}%`, height: '100%', background: pct > 80 ? '#A12020' : 'var(--cobalt)' }} />
      </div>
      <span style={{ fontSize: 13, color: 'var(--muted)' }}>{t('{used} / khoảng {quota} ({pct}%)', { used: size(total), quota: size(STORAGE_QUOTA), pct: pct.toFixed(1) })}</span>
      <table style={{ borderCollapse: 'collapse', fontSize: 14, maxWidth: 560 }}>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>{KEY_LABEL[r.key] ? t(KEY_LABEL[r.key]!) : r.key}<br /><code style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 400 }}>{r.key}</code></th>
              <td style={{ ...cell, textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>{size(r.bytes)}</td>
            </tr>
          ))}
          {idb && (
            <tr>
              <th scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>{t('Bản vẽ ({n})', { n: idb.count })}<br /><code style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 400 }}>IndexedDB · simple-desk.draw</code></th>
              <td style={{ ...cell, textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>{size(idb.bytes)}</td>
            </tr>
          )}
        </tbody>
      </table>
      {site && <span style={{ fontSize: 13, color: 'var(--muted)' }}>{t('Cả trang này trong trình duyệt (gồm IndexedDB, cache…): {used} / {quota}', { used: size(site.usage), quota: size(site.quota) })}</span>}
    </section>
  );
}

function ImportCard() {
  const { toast } = useDesk();
  const id = useId();
  const [file, setFile] = useState<{ name: string; data: Backup } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [preview, setPreview] = useState<Report | null>(null);
  const [done, setDone] = useState<Report | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  // Dry run whenever the file or the mode changes.
  useEffect(() => {
    setPreview(null);
    setConfirm(false);
    if (!file) return;
    let live = true;
    api<Report>('POST', `/api/import?mode=${mode}&dryRun=1`, file.data)
      .then((r) => { if (live) { setPreview(r); setErr(null); } }, (e: Error) => { if (live) setErr(e.message); });
    return () => { live = false; };
  }, [file, mode]);

  const pick = async (f: File | undefined) => {
    setDone(null);
    setErr(null);
    setFile(null);
    if (!f) return;
    try {
      const data = JSON.parse(await f.text()) as Backup;
      setFile({ name: f.name, data });
    } catch {
      setErr(t('File không phải JSON hợp lệ.'));
    }
  };

  const run = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await api<Report>('POST', `/api/import?mode=${mode}`, file.data);
      setDone(r);
      setFile(null);
      const added = Object.values(r.tables).reduce((a, x) => a + x.added, 0);
      toast(t('Đã nhập {n} mục', { n: added }));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const total = preview ? Object.values(preview.tables).reduce((a, x) => a + x.added, 0) : 0;

  return (
    <section className="card" aria-labelledby="imp-h" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 id="imp-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Nhập dữ liệu')}</h2>
      <span style={{ fontSize: 14, color: 'var(--ink-2)' }}>{t('Chọn một file sao lưu của Bàn làm việc. Bạn sẽ thấy trước những gì được thêm, trước khi nhập.')}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <label htmlFor={id} className="btn" style={{ cursor: 'pointer' }}>{t('Chọn file sao lưu…')}</label>
        <input id={id} type="file" accept="application/json,.json" className="sr" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        {file && <span style={{ fontSize: 14 }}><b>{file.name}</b> · {t('xuất lúc {date}', { date: when(file.data.exportedAt) })}</span>}
      </div>
      {err && <div role="alert" style={{ padding: '10px 14px', borderRadius: 12, background: '#FDECEC', color: '#8A1F1F' }}>{err}</div>}

      {file && (
        <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <legend style={{ fontWeight: 500, marginBottom: 6 }}>{t('Cách nhập')}</legend>
          {([['merge', t('Gộp vào dữ liệu hiện có'), t('Chỉ thêm những mục chưa có; mục trùng được bỏ qua. Giữ cài đặt hiện tại.')],
            ['replace', t('Thay thế toàn bộ'), t('Xoá việc, ghi chú, lối tắt, bản vẽ, hội thoại và cài đặt hiện có rồi nạp bản sao lưu. API key được giữ.')]] as const).map(([v, label, hint]) => (
            <label key={v} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', padding: '4px 0' }}>
              <input type="radio" name="import-mode" checked={mode === v} onChange={() => setMode(v)} style={{ width: 18, height: 18, marginTop: 2, accentColor: 'var(--cobalt)' }} />
              <span style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontWeight: 500 }}>{label}</span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {preview && <ReportTable r={preview} caption={t('Xem trước')} />}

      {file && preview && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {mode === 'replace' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#8A1F1F', fontWeight: 500 }}>
              <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} style={{ width: 18, height: 18 }} />
              {t('Tôi hiểu dữ liệu hiện có sẽ bị xoá')}
            </label>
          )}
          <button type="button" className="btn btn-primary" disabled={busy || (mode === 'replace' ? !confirm : total === 0)} onClick={run}>
            {mode === 'replace' ? t('Thay thế và nhập') : total ? t('Nhập {n} mục', { n: total }) : t('Không có gì mới để nhập')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setFile(null)}>{t('Huỷ')}</button>
        </div>
      )}

      {done && (
        <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#17552F', fontWeight: 500 }}><ICheck size={16} sw={2.4} />{done.mode === 'replace' ? t('Đã nhập xong (thay thế toàn bộ).') : t('Đã nhập xong.')}</span>
          <ReportTable r={done} caption={t('Kết quả nhập')} />
        </div>
      )}
    </section>
  );
}

function ResetCard() {
  const { toast } = useDesk();
  const [confirm, setConfirm] = useState(false);
  const reset = async () => {
    await api('POST', '/api/reset?all=1');
    setConfirm(false);
    toast(t('Đã xoá toàn bộ dữ liệu'));
  };
  return (
    <section className="card" aria-labelledby="reset-h" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 id="reset-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Xoá toàn bộ dữ liệu')}</h2>
      <span style={{ fontSize: 14, color: 'var(--ink-2)' }}>{t('Xoá việc, ghi chú, nhãn, lối tắt, bản vẽ, hội thoại và cài đặt trong trình duyệt này. API key được giữ (xoá ở Cài đặt › Mô hình AI).')}</span>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} style={{ width: 18, height: 18 }} />
        {t('Tôi hiểu dữ liệu hiện có sẽ bị xoá')}
      </label>
      <button type="button" className="btn" disabled={!confirm} onClick={reset} style={{ alignSelf: 'flex-start', color: '#A12020', borderColor: '#E7B9B9' }}>{t('Xoá dữ liệu')}</button>
    </section>
  );
}

function ReportTable({ r, caption }: { r: Report; caption: string }) {
  const cell = { padding: '6px 10px', borderBottom: '1px solid var(--line)', textAlign: 'right' } as const;
  return (
    <table style={{ borderCollapse: 'collapse', fontSize: 14, maxWidth: 560 }}>
      <caption style={{ textAlign: 'left', fontWeight: 500, marginBottom: 6 }}>{caption}</caption>
      <thead>
        <tr style={{ color: 'var(--muted)' }}>
          <th scope="col" style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>{t('Mục')}</th>
          <th scope="col" style={{ ...cell, fontWeight: 500 }}>{t('Trong file')}</th>
          <th scope="col" style={{ ...cell, fontWeight: 500 }}>{r.dryRun ? t('Sẽ thêm') : t('Đã thêm')}</th>
          <th scope="col" style={{ ...cell, fontWeight: 500 }}>{t('Bỏ qua')}</th>
        </tr>
      </thead>
      <tbody>
        {TABLES.filter((tb) => r.tables[tb]?.inFile).map((tb) => (
          <tr key={tb}>
            <th scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>{t(LABEL[tb])}</th>
            <td style={cell}>{r.tables[tb].inFile}</td>
            <td style={{ ...cell, fontWeight: 600 }}>{r.tables[tb].added}</td>
            <td style={{ ...cell, color: 'var(--muted)' }}>{r.tables[tb].skipped}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
