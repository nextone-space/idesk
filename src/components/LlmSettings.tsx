// Mô hình AI (Cài đặt › Mô hình AI): the user's own API key (Claude API, OpenAI, Gemini): provider, key, model,
// effort, test, remove. The key is stored in this browser's localStorage and sent only to that provider.
import { useEffect, useId, useState } from 'react';
import { useDesk, api } from '../store';
import { ICheck, IClose } from './icons';
import { IArrowUR } from '@ui/icons';
import type { Provider } from '../local/llm';
import { t } from '@ui/i18n';

interface Status { source: 'own' | 'system' | 'none'; label?: string; ready: boolean; model?: string | null }
interface Own { provider: string; label: string; keyHint: string; model: string | null; effort: string | null; updatedAt: string; checkedAt: string | null; checkOk: boolean | null }
interface MyAi { status: Status; own: Own | null; providers: Provider[] }
interface TestResult { ok: boolean; reply: string | null; error: string | null; model: string | null; ms: number }

/** Effort names in the current language (getters: read when shown). */
const EFFORT_LABEL: Record<string, string> = {
  get low() { return t('Thấp'); }, get medium() { return t('Vừa'); }, get high() { return t('Cao'); },
  get xhigh() { return t('Rất cao'); }, get max() { return t('Tối đa'); },
};
const DEFAULT = '';
const CUSTOM = '__custom__';

export function LlmInfo() {
  const { toast, state } = useDesk();
  const [ai, setAi] = useState<MyAi | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<TestResult | 'running' | null>(null);
  const rev = state?.llm?.source; // reload when the source changes elsewhere (permission granted, another tab)
  useEffect(() => { api<MyAi>('GET', '/api/me/ai').then(setAi, (e: Error) => setErr(e.message)); }, [rev]);

  const send = async (method: 'PUT' | 'DELETE', body: object | undefined, msg: string) => {
    setBusy(true); setTest(null);
    try { setAi(await api<MyAi>(method, '/api/me/ai', body)); setErr(null); toast(msg); return true; }
    catch (e) { setErr((e as Error).message); return false; }
    finally { setBusy(false); }
  };
  const runTest = async () => {
    setTest('running');
    try { setTest(await api<TestResult>('POST', '/api/me/ai/test')); } catch (e) { setTest({ ok: false, reply: null, error: (e as Error).message, model: null, ms: 0 }); }
    api<MyAi>('GET', '/api/me/ai').then(setAi, () => {});
  };

  if (err && !ai) return <p role="alert" style={{ margin: 0, color: '#8A1F1F' }}>{err}</p>;
  if (!ai) return <p style={{ margin: 0, color: 'var(--muted)' }}>{t('Đang tải…')}</p>;
  return (
    <>
      <SourceCard ai={ai} />
      {err && <div role="alert" style={{ padding: '10px 14px', borderRadius: 12, background: '#FDECEC', color: '#8A1F1F' }}>{err}</div>}
      <OwnKeyForm key={ai.own ? ai.own.provider + ai.own.keyHint + (ai.own.model || '') + (ai.own.effort || '') : 'none'} ai={ai} busy={busy}
        onSave={(body) => send('PUT', body, t('Đã lưu API key của bạn'))}
        onRemove={() => send('DELETE', undefined, t('Đã xoá API key của bạn'))}
        test={test} onTest={runTest} />
    </>
  );
}

function SourceCard({ ai }: { ai: MyAi }) {
  const s = ai.status;
  const ok = s.source === 'own';
  return (
    <section className="card" aria-labelledby="llm-info-h" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 id="llm-info-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Trợ lý đang dùng')}</h2>
      <span role="status" style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8, minHeight: 32, padding: '0 12px', borderRadius: 999, background: ok ? '#E7F4EC' : '#FDF1DC', color: ok ? '#17552F' : '#8A4A06', fontWeight: 500, fontSize: 14 }}>
        {ok && <ICheck size={14} sw={2.4} />}{ok ? t('API key của bạn · {name}', { name: s.label ?? '' }) + (s.model ? ' · ' + s.model : '') : t('Chưa có mô hình AI')}
      </span>
      <span style={{ fontSize: 14, color: 'var(--ink-2)' }}>
        {ok ? t('Câu hỏi cùng danh sách việc, ghi chú và lối tắt được gửi tới nhà cung cấp này (ở Bảng vẽ: cả hình và chữ trên bản vẽ đang mở); chi phí tính vào tài khoản của bạn ở đó.') : t('Chưa có key thì trợ lý chỉ hiểu vài lệnh đơn giản. Nhập API key bên dưới để dùng mô hình AI.')}
      </span>
    </section>
  );
}

function OwnKeyForm({ ai, busy, onSave, onRemove, test, onTest }: {
  ai: MyAi; busy: boolean; onSave: (b: object) => Promise<boolean>; onRemove: () => void; test: TestResult | 'running' | null; onTest: () => void;
}) {
  const own = ai.own;
  const [provider, setProvider] = useState(own?.provider || ai.providers[0]?.id || '');
  const p = ai.providers.find((x) => x.id === provider) || ai.providers[0];
  const sameProvider = own?.provider === provider;
  const startModel = (sameProvider && own?.model) || DEFAULT;
  const known = startModel === DEFAULT || p!.models.some((m) => m.id === startModel);
  const [pick, setPick] = useState(known ? startModel : CUSTOM);
  const [custom, setCustom] = useState(known ? '' : startModel);
  const [effort, setEffort] = useState(sameProvider ? own?.effort || '' : '');
  const [key, setKey] = useState('');
  const ids = { key: useId(), model: useId() };
  const needKey = !sameProvider;
  const model = pick === CUSTOM ? custom.trim() : pick;
  const canSave = !busy && (key.trim() || !needKey) && (pick !== CUSTOM || !!model);

  const switchProvider = (id: string) => { setProvider(id); setPick(DEFAULT); setCustom(''); setEffort(''); };
  return (
    <form className="card" aria-labelledby="own-key-h" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
      onSubmit={async (e) => { e.preventDefault(); if (!canSave) return; if (await onSave({ provider, ...(key.trim() ? { key: key.trim() } : {}), model: model || null, effort: effort || null })) setKey(''); }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h2 id="own-key-h" style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('API key của bạn')}</h2>
        <span style={{ fontSize: 14, color: 'var(--ink-2)' }}>{t('Dùng tài khoản của chính bạn ở Anthropic, OpenAI hoặc Google. Key lưu trong localStorage của trình duyệt này (không mã hoá): đừng nhập trên máy dùng chung. Key không nằm trong file xuất JSON.')}</span>
      </div>

      <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <legend style={{ padding: 0, marginBottom: 8, fontWeight: 500 }}>{t('Nhà cung cấp')}</legend>
        <div role="radiogroup" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {ai.providers.map((x) => {
            const on = x.id === provider;
            return (
              <label key={x.id} className="btn btn-sm" style={{ cursor: 'pointer', background: on ? 'var(--cobalt)' : '#fff', color: on ? '#fff' : 'var(--ink)', borderColor: on ? 'var(--cobalt)' : 'var(--line)' }}>
                <input type="radio" name="own-provider" className="sr" checked={on} disabled={busy} onChange={() => switchProvider(x.id)} />
                {x.label}{own?.provider === x.id ? ' ✓' : ''}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label htmlFor={ids.key} style={{ fontWeight: 500 }}>API key</label>
        <input id={ids.key} type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)}
          placeholder={sameProvider ? t('Đã lưu {key} — nhập key mới để thay', { key: own!.keyHint }) : p.placeholder}
          style={{ height: 44, padding: '0 12px', border: '1px solid var(--line)', borderRadius: 12, fontFamily: 'ui-monospace, monospace', minWidth: 0 }} />
        <span style={{ fontSize: 13, color: 'var(--muted)', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {own && !sameProvider && <span>{t('Đổi nhà cung cấp thì cần key mới (key {name} đang lưu sẽ được thay).', { name: own.label })}</span>}
          {p.url && <a href={p.url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>{t('Lấy API key {name}', { name: p.label })}<IArrowUR /></a>}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label htmlFor={ids.model} style={{ fontWeight: 500 }}>Model</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <select id={ids.model} value={pick} disabled={busy} onChange={(e) => setPick(e.target.value)}
            style={{ height: 44, padding: '0 12px', border: '1px solid var(--line)', borderRadius: 12, background: '#fff', minWidth: 0, flex: '1 1 240px' }}>
            <option value={DEFAULT}>{t('Mặc định ({model})', { model: p.defaultModel })}</option>
            {p.models.map((m) => <option key={m.id} value={m.id}>{m.label} — {m.id}</option>)}
            <option value={CUSTOM}>{t('Model khác…')}</option>
          </select>
          {pick === CUSTOM && (
            <input aria-label={t('Tên model')} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={t('ví dụ gpt-5.1 hoặc gemini-3-pro')}
              style={{ flex: '1 1 240px', minWidth: 0, height: 44, padding: '0 12px', border: '1px solid var(--line)', borderRadius: 12 }} />
          )}
        </div>
      </div>

      {p.efforts.length > 0 && (
        <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <legend style={{ padding: 0, marginBottom: 8, fontWeight: 500 }}>{t('Mức suy nghĩ (effort)')}</legend>
          <div role="radiogroup" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {['', ...p.efforts].map((e) => {
              const on = effort === e;
              return (
                <label key={e || 'default'} className="btn btn-sm" style={{ cursor: 'pointer', background: on ? 'var(--cobalt)' : '#fff', color: on ? '#fff' : 'var(--ink)', borderColor: on ? 'var(--cobalt)' : 'var(--line)' }}>
                  <input type="radio" name="own-effort" className="sr" checked={on} disabled={busy} onChange={() => setEffort(e)} />
                  {e ? EFFORT_LABEL[e] || e : t('Mặc định')}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <button type="submit" className="btn btn-primary" disabled={!canSave}>{busy ? t('Đang lưu…') : t('Lưu')}</button>
        {own && <button type="button" className="btn btn-dark" onClick={onTest} disabled={busy || test === 'running'}>{test === 'running' ? t('Đang thử…') : t('Thử kết nối')}</button>}
        {own && <button type="button" className="btn" style={{ color: '#A12020', borderColor: '#E7B9B9' }} disabled={busy} onClick={onRemove}>{t('Xoá key')}</button>}
        {test && test !== 'running' && (
          <span role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, color: test.ok ? '#17552F' : '#8A1F1F' }}>
            {test.ok ? <ICheck size={16} sw={2.4} /> : <IClose size={16} />}
            {test.ok ? `“${test.reply}” · ${test.model} · ${(test.ms / 1000).toFixed(1)} s` : test.error}
          </span>
        )}
        {!test && own?.checkedAt && (
          <span style={{ fontSize: 13, color: own.checkOk ? '#17552F' : '#8A1F1F' }}>{own.checkOk ? t('Lần thử gần nhất: kết nối được') : t('Lần thử gần nhất: lỗi')}</span>
        )}
      </div>
    </form>
  );
}
