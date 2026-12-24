import { useSyncExternalStore } from 'react';

/** Short synthesised cues. Quiet by default: friends are talking over them. */
type Cue = 'turn' | 'seal' | 'flip' | 'success' | 'fail' | 'end';
const KEY = 'fs.muted';
let ctx: AudioContext | null = null;
let muted = false;
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage unavailable */ }
const listeners = new Set<() => void>();

// Browsers only allow sound after a touch or a key.
const unlock = () => {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch { /* no audio on this device */ }
};
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);

function tone(freq: number, at: number, length: number, gain: number, type: OscillatorType = 'sine', slide = 1) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(gain * 0.3, t + 0.012);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(vol).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.05);
}

const CUES: Record<Cue, () => void> = {
  turn: () => { tone(784, 0, 1.4, 0.5); tone(1571, 0, 0.8, 0.16); tone(2350, 0, 0.4, 0.08); },
  seal: () => tone(190, 0, 0.12, 0.5, 'triangle', 0.6),
  flip: () => { tone(95, 0, 0.35, 0.9, 'sine', 0.6); tone(62, 0.05, 0.5, 0.7, 'sine', 0.7); },
  success: () => [294, 370, 440, 587].forEach((f, i) => tone(f, i * 0.09, 1.3, 0.35, 'triangle')),
  fail: () => { tone(233, 0, 0.9, 0.35, 'sawtooth', 0.5); tone(247, 0.02, 0.7, 0.25, 'square', 0.45); },
  end: () => [147, 220, 294].forEach((f) => tone(f, 0, 2.4, 0.4, 'triangle')),
};

export function play(cue: Cue) {
  if (!muted && ctx?.state === 'running') CUES[cue]();
}

export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

export function useMuted(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => muted);
}
