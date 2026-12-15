// The user's own AI provider and API key, stored in localStorage only (never in the JSON export).
// Requests go straight from the browser to the provider.
import { t } from '../shared/i18n.js';
import { ApiError, nowIso } from './db';

export const AI_KEY = 'simple-desk.ai';
export type ProviderId = 'anthropic' | 'openai' | 'gemini';
export interface Provider { id: ProviderId; label: string; defaultModel: string; efforts: string[]; models: { id: string; label: string }[]; placeholder: string; url: string }

export const PROVIDERS: Provider[] = [
  {
    id: 'anthropic', label: 'Claude API', defaultModel: 'claude-sonnet-5-5', efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
    models: [
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
      { id: 'claude-fable-5-2', label: 'Claude Fable 5.2' },
    ],
    placeholder: 'sk-ant-…', url: 'https://console.anthropic.com/settings/keys',
  },
  { id: 'openai', label: 'OpenAI', defaultModel: 'gpt-5.1', efforts: ['low', 'medium', 'high'], models: [], placeholder: 'sk-…', url: 'https://platform.openai.com/api-keys' },
  { id: 'gemini', label: 'Google Gemini', defaultModel: 'gemini-flash-latest', efforts: [], models: [], placeholder: 'AIza…', url: 'https://aistudio.google.com/apikey' },
];

export interface AiConfig { provider: ProviderId; key: string; model: string | null; effort: string | null; updatedAt: string; checkedAt: string | null; checkOk: boolean | null }

export const providerOf = (id: string) => PROVIDERS.find((p) => p.id === id);
export const modelOf = (c: AiConfig) => c.model || providerOf(c.provider)!.defaultModel;

export function readConfig(): AiConfig | null {
  try {
    const c = JSON.parse(localStorage.getItem(AI_KEY) || 'null') as AiConfig | null;
    return c && providerOf(c.provider) && c.key ? c : null;
  } catch { return null; }
}
function writeConfig(c: AiConfig | null) {
  if (c) localStorage.setItem(AI_KEY, JSON.stringify(c));
  else localStorage.removeItem(AI_KEY);
}

export function saveConfig(body: { provider?: string; key?: string; model?: string | null; effort?: string | null }) {
  const p = providerOf(body.provider || '');
  if (!p) throw new ApiError(t('Nhà cung cấp không hợp lệ.'));
  const old = readConfig();
  const key = body.key?.trim() || (old?.provider === p.id ? old.key : '');
  if (!key) throw new ApiError(t('Cần nhập API key.'));
  writeConfig({ provider: p.id, key, model: body.model?.trim() || null, effort: body.effort && p.efforts.includes(body.effort) ? body.effort : null, updatedAt: nowIso(), checkedAt: null, checkOk: null });
}
export const removeConfig = () => writeConfig(null);

export function markChecked(ok: boolean) {
  const c = readConfig();
  if (c) writeConfig({ ...c, checkedAt: nowIso(), checkOk: ok });
}

/** A picture sent along with a turn: base64 data, no "data:" prefix. */
export interface TurnImage { mediaType: string; data: string }
export interface ChatTurn { role: 'user' | 'assistant'; content: string; images?: TurnImage[] }

/** Pictures are big: the saved raw exchange keeps only their size. */
export function withoutImages<T>(v: T): T {
  return JSON.parse(JSON.stringify(v, (k, x) => (k === 'data' && typeof x === 'string' && x.length > 2000 ? `<${x.length} base64 chars>` : typeof x === 'string' && x.startsWith('data:image') && x.length > 2000 ? `<image, ${x.length} chars>` : x)));
}
/** The exact exchange with the provider (never the API key), kept for the history's raw view. */
export interface Trace { provider: ProviderId; request: unknown; response: unknown; error: string | null }
export interface Completion { text: string; model: string; trace: Trace }

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<Record<string, any>> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) });
  } catch (e) {
    throw new ApiError(t('Không kết nối được nhà cung cấp AI: {error}', { error: (e as Error).message }), 502);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data?.error?.message || t('Lỗi {status}', { status: res.status }), res.status);
  return data;
}

/** Models that accept the server-side refusal fallback. */
const FALLBACK = /^claude-(opus-5-5|sonnet-5-5|fable-5)/;

type Sink = Trace;
async function anthropic(c: AiConfig, system: string, turns: ChatTurn[], schema: object, trace: Sink): Promise<Omit<Completion, 'trace'>> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  // The key is the user's own, typed into their own browser: that is what this flag acknowledges.
  const client = new Anthropic({ apiKey: c.key, dangerouslyAllowBrowser: true, timeout: 120_000 });
  const model = modelOf(c);
  try {
    const params = {
      model,
      max_tokens: 16000,
      system,
      messages: turns.map((m) => (m.images?.length
        ? { role: m.role, content: [...m.images.map((i) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: i.mediaType as 'image/png', data: i.data } })), { type: 'text' as const, text: m.content }] }
        : { role: m.role, content: m.content })),
      output_config: {
        format: { type: 'json_schema' as const, schema: schema as Record<string, unknown> },
        ...(c.effort ? { effort: c.effort as 'low' | 'medium' | 'high' | 'xhigh' | 'max' } : {}),
      },
      ...(FALLBACK.test(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    };
    trace.request = withoutImages(params);
    const r = await client.beta.messages.create(params);
    trace.response = r;
    if (r.stop_reason === 'refusal') throw new ApiError(t('Mô hình từ chối trả lời yêu cầu này.'), 422);
    if (r.stop_reason === 'max_tokens') throw new ApiError(t('Câu trả lời bị cắt vì quá dài.'), 422);
    const text = r.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    return { text, model: r.model };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new ApiError(t('API key không đúng.'), 401);
    if (e instanceof Anthropic.RateLimitError) throw new ApiError(t('Đang bị giới hạn tốc độ, thử lại sau.'), 429);
    if (e instanceof Anthropic.APIError) throw new ApiError(e.message, e.status ?? 502);
    throw new ApiError((e as Error).message, 502);
  }
}

async function openai(c: AiConfig, system: string, turns: ChatTurn[], schema: object, trace: Sink): Promise<Omit<Completion, 'trace'>> {
  const body = {
    model: modelOf(c),
    messages: [{ role: 'system', content: system }, ...turns.map((m) => (m.images?.length
      ? { role: m.role, content: [...m.images.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mediaType};base64,${i.data}` } })), { type: 'text', text: m.content }] }
      : { role: m.role, content: m.content }))],
    response_format: { type: 'json_schema', json_schema: { name: 'reply', strict: true, schema } },
    ...(c.effort ? { reasoning_effort: c.effort } : {}),
  };
  trace.request = withoutImages({ url: 'https://api.openai.com/v1/chat/completions', body });
  const data = await post('https://api.openai.com/v1/chat/completions', { Authorization: `Bearer ${c.key}` }, body);
  trace.response = data;
  return { text: data.choices?.[0]?.message?.content ?? '', model: data.model || modelOf(c) };
}

async function gemini(c: AiConfig, system: string, turns: ChatTurn[], schema: object, trace: Sink): Promise<Omit<Completion, 'trace'>> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelOf(c))}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: turns.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [...(m.images ?? []).map((i) => ({ inlineData: { mimeType: i.mediaType, data: i.data } })), { text: m.content }] })),
    generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
  };
  trace.request = withoutImages({ url, body });
  const data = await post(url, { 'x-goog-api-key': c.key }, body);
  trace.response = data;
  const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
  return { text, model: data.modelVersion || modelOf(c) };
}

const RUN = { anthropic, openai, gemini };
/** One request that must answer with JSON matching `schema`. */
export async function complete(c: AiConfig, system: string, turns: ChatTurn[], schema: object): Promise<Completion> {
  const trace: Trace = { provider: c.provider, request: null, response: null, error: null };
  try {
    return { ...(await RUN[c.provider](c, system, turns, schema, trace)), trace };
  } catch (e) {
    trace.error = (e as Error).message;
    throw Object.assign(e as Error, { trace });
  }
}
