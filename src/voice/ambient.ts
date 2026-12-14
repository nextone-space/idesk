// "Mưa nhẹ": soft rain generated in the browser (filtered noise + random drops), no audio file needed.
import { useEffect } from 'react';

let ctx: AudioContext | null = null;
let nodes: { stop: () => void } | null = null;

function startRain() {
  ctx ??= new AudioContext();
  const c = ctx;
  if (c.state === 'suspended') c.resume().catch(() => {});
  const len = c.sampleRate * 2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 + w * 0.08; } // brown-ish noise
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1400;
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 200;
  const gain = c.createGain();
  gain.gain.value = 0;
  gain.gain.linearRampToValueAtTime(0.35, c.currentTime + 1.5);
  src.connect(lp).connect(hp).connect(gain).connect(c.destination);
  src.start();
  return {
    stop: () => {
      gain.gain.cancelScheduledValues(c.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, c.currentTime);
      gain.gain.linearRampToValueAtTime(0, c.currentTime + 0.6);
      setTimeout(() => { try { src.stop(); } catch { /* already stopped */ } }, 700);
    },
  };
}

/** Plays rain while `on` is true. */
export function useAmbientRain(on: boolean) {
  useEffect(() => {
    if (!on) return;
    nodes = startRain();
    return () => { nodes?.stop(); nodes = null; };
  }, [on]);
}
