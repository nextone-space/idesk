// Voice input with the browser's Web Speech API, and reading answers aloud.
import { t, localeTag } from '@ui/i18n';

export interface VoiceCallbacks {
  onLevel?: (rms: number) => void;
  onText?: (text: string, final: boolean) => void;
  onError?: (msg: string) => void;
}

export interface VoiceSession {
  /** Stop recording; resolves with the full transcript and the duration in seconds. */
  stop: () => Promise<{ text: string; seconds: number }>;
  cancel: () => void;
}

// ---------------------------------------------------------------- Web Speech API

type SR = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };

export const webSpeechAvailable = () => typeof window !== 'undefined' && !!((window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition);

export async function startWebSpeech(cb: VoiceCallbacks): Promise<VoiceSession> {
  const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
  if (!Ctor) throw new Error(t('Trình duyệt không hỗ trợ nhận dạng giọng nói'));
  const rec = new Ctor();
  rec.lang = localeTag();
  rec.interimResults = true;
  rec.continuous = true;
  let text = '';
  const started = performance.now();
  let ended: () => void = () => {};
  const done = new Promise<void>((r) => { ended = r; });
  rec.onresult = (e) => {
    text = Array.from(e.results).map((r) => r[0].transcript).join(' ').trim();
    cb.onText?.(text, false);
    cb.onLevel?.(0.05 + Math.random() * 0.1);
  };
  rec.onerror = (e) => { if (e.error !== 'aborted' && e.error !== 'no-speech') cb.onError?.(t('Lỗi nhận dạng: {error}', { error: e.error })); };
  rec.onend = () => ended();
  rec.start();
  return {
    stop: async () => { rec.stop(); await Promise.race([done, new Promise((r) => setTimeout(r, 1500))]); cb.onText?.(text, true); return { text, seconds: (performance.now() - started) / 1000 }; },
    cancel: () => rec.abort(),
  };
}

/** Read text aloud with an OS voice for the UI language when there is one. */
export function speak(text: string, onEnd?: () => void) {
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const tag = localeTag();
    u.lang = tag;
    const lang = tag.slice(0, 2);
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
    if (voice) u.voice = voice;
    u.onend = () => onEnd?.();
    u.onerror = () => onEnd?.();
    synth.speak(u);
  } catch {
    onEnd?.();
  }
}
