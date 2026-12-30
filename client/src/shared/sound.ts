import { useSyncExternalStore } from 'react';

/** Every sound is made on the spot, no files to load. Quiet by default: friends are talking over them. */
export type Cue =
  | 'turn' | 'seal' | 'flip' | 'success' | 'fail' | 'end' | 'chosen' | 'soon'
  // the night of the roles: the same two for every role, because friends are listening
  | 'hush' | 'wake'
  // the cutscenes
  | 'bell' | 'light' | 'lantern' | 'step' | 'low'
  | 'card' | 'good' | 'crack' | 'blaze' | 'break' | 'puff' | 'gust' | 'eyes' | 'draw' | 'heart' | 'swing' | 'drum' | 'dawn';

/** Where a sound goes: the speakers, or a recording. `out` is as loud as the player likes it. */
export interface Desk { ctx: BaseAudioContext; out: GainNode; noise: AudioBuffer }
/** What a new player hears: 30 of 100. Every sound below is balanced at this volume. */
const VOLUME = 30;
export function openDesk(ctx: BaseAudioContext): Desk {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const out = ctx.createGain(), limit = ctx.createDynamicsCompressor();
  out.connect(limit).connect(ctx.destination);
  return { ctx, out, noise };
}

const KEY = 'fs.muted', VOLUME_KEY = 'fs.volume';
let live: { ctx: AudioContext; desk: Desk } | null = null;
let muted = false, volume = VOLUME;
try { muted = localStorage.getItem(KEY) === '1'; const v = parseFloat(localStorage.getItem(VOLUME_KEY) ?? ''); if (v >= 0 && v <= 100) volume = v; } catch { /* storage unavailable */ }
const listeners = new Set<() => void>();

const tell = () => listeners.forEach((l) => l());
/** The speakers, once the player has touched the page and wants to hear anything. */
export const speakers = (): Desk | null => (live && !muted && volume > 0 ? live.desk : null);
export const onSpeakers = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

// Browsers only allow sound after a touch or a key.
const unlock = () => {
  try {
    if (!live) { const ctx = new AudioContext(); live = { ctx, desk: openDesk(ctx) }; live.desk.out.gain.value = volume / VOLUME; tell(); }
    void live.ctx.resume();
  } catch { /* no audio on this device */ }
};
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);

/** A gain that jumps to `peak` and dies away in `length` seconds. */
function fade(d: Desk, at: number, peak: number, length: number, attack = 0.012): GainNode {
  const g = d.ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(length, attack + 0.02));
  g.connect(d.out);
  return g;
}
function tone(d: Desk, freq: number, at: number, length: number, gain: number, type: OscillatorType = 'sine', slide = 1, attack?: number) {
  const o = d.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, at + length);
  o.connect(fade(d, at, gain * 0.3, length, attack));
  o.start(at);
  o.stop(at + length + 0.05);
}
/** Noise behind a filter that slides from one pitch to another: air, dust, a blade. */
function hiss(d: Desk, kind: BiquadFilterType, from: number, to: number, at: number, length: number, gain: number, q = 0.8, attack = 0.004) {
  const n = d.ctx.createBufferSource(), f = d.ctx.createBiquadFilter();
  n.buffer = d.noise;
  n.loop = true;
  f.type = kind;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + length);
  n.connect(f).connect(fade(d, at, gain * 0.3, length, attack));
  n.start(at, (at * 7.31) % 2);
  n.stop(at + length + 0.05);
}
/** Struck metal: partials that are not in tune with each other. */
const metal = (d: Desk, base: number, at: number, length: number, gain: number) => [1, 2.76, 5.4, 8.93].forEach((r, i) => tone(d, base * r, at, length / (1 + i * 0.7), gain / (1 + i), 'sine', 1, 0.002));

const CUES: Record<Cue, (d: Desk, t: number) => void> = {
  turn: (d, t) => { tone(d, 784, t, 1.4, 0.5); tone(d, 1571, t, 0.8, 0.16); tone(d, 2350, t, 0.4, 0.08); },
  seal: (d, t) => tone(d, 190, t, 0.12, 0.5, 'triangle', 0.6),
  flip: (d, t) => { tone(d, 95, t, 0.35, 0.9, 'sine', 0.6); tone(d, 62, t + 0.05, 0.5, 0.7, 'sine', 0.7); },
  success: (d, t) => [294, 370, 440, 587].forEach((f, i) => tone(d, f, t + i * 0.09, 1.3, 0.35, 'triangle')),
  fail: (d, t) => { tone(d, 233, t, 0.9, 0.35, 'sawtooth', 0.5); tone(d, 247, t + 0.02, 0.7, 0.25, 'square', 0.45); },
  end: (d, t) => [147, 220, 294].forEach((f) => tone(d, f, t, 2.4, 0.4, 'triangle')),
  chosen: (d, t) => { metal(d, 980, t, 0.9, 0.34); metal(d, 1310, t + 0.09, 1.1, 0.26); },
  soon: (d, t) => [0, 0.09, 0.21, 0.26, 0.47, 0.61, 0.66, 0.9, 1.15].forEach((at, i) => { hiss(d, 'bandpass', 2600 + (i * 977) % 2400, 1500, t + at, 0.035, 1.5 - (i % 3) * 0.4, 2.4, 0.002); if (i % 3 === 0) hiss(d, 'lowpass', 900, 200, t + at, 0.09, 0.9); }),
  hush: (d, t) => { hiss(d, 'lowpass', 1500, 240, t, 0.3, 0.8, 0.7, 0.02); hiss(d, 'lowpass', 1300, 220, t + 0.13, 0.3, 0.6, 0.7, 0.02); tone(d, 65, t + 0.1, 2.6, 0.36, 'sine', 0.94, 0.5); tone(d, 98, t + 0.1, 2.4, 0.13, 'triangle', 0.95, 0.6); },
  wake: (d, t) => { hiss(d, 'bandpass', 500, 1700, t, 0.4, 0.5, 0.8, 0.12); tone(d, 294, t + 0.05, 1.0, 0.16, 'triangle', 1, 0.08); },

  bell: (d, t) => { [196, 392.5, 467, 588, 784].forEach((f, i) => tone(d, f, t, 3.6 / (1 + i * 0.35), [0.55, 0.4, 0.26, 0.16, 0.1][i]!, 'sine', 1, 0.004)); hiss(d, 'bandpass', 2200, 900, t, 0.06, 0.25); },
  light: (d, t) => { hiss(d, 'bandpass', 700, 2600, t, 0.26, 0.55, 0.9, 0.05); tone(d, 440, t + 0.04, 0.9, 0.13, 'triangle', 1, 0.05); tone(d, 660, t + 0.06, 0.7, 0.07, 'sine', 1, 0.05); },
  lantern: (d, t) => { hiss(d, 'bandpass', 420, 2100, t, 0.6, 0.6, 0.8, 0.12); [294, 440, 587].forEach((f, i) => tone(d, f, t + 0.05 + i * 0.06, 1.5, 0.26, 'triangle', 1, 0.05)); metal(d, 1240, t + 0.02, 0.5, 0.1); },
  step: (d, t) => { hiss(d, 'lowpass', 520, 130, t, 0.11, 1.9, 0.8, 0.006); hiss(d, 'bandpass', 1500, 900, t + 0.02, 0.07, 0.22); tone(d, 84, t, 0.12, 0.5, 'sine', 0.6, 0.004); metal(d, 1900, t + 0.05, 0.12, 0.035); },
  low: (d, t) => { tone(d, 49, t, 3.4, 0.62, 'sine', 0.92, 0.9); tone(d, 73.4, t, 3.2, 0.27, 'triangle', 0.94, 0.9); tone(d, 77.8, t + 0.3, 2.8, 0.17, 'triangle', 0.94, 0.9); hiss(d, 'bandpass', 260, 420, t, 3.0, 1.2, 1.2, 1.1); },
  card: (d, t) => hiss(d, 'bandpass', 900, 3200, t, 0.22, 1.1, 0.9, 0.07),
  good: (d, t) => { tone(d, 587, t, 0.9, 0.36, 'triangle'); tone(d, 1174, t, 0.6, 0.12); hiss(d, 'highpass', 5000, 7000, t, 0.12, 0.12); },
  crack: (d, t) => { hiss(d, 'bandpass', 2600, 500, t, 0.16, 1.7, 1.4); metal(d, 410, t, 0.5, 0.4); tone(d, 92, t, 0.5, 1.1, 'sine', 0.45); },
  blaze: (d, t) => { hiss(d, 'bandpass', 300, 2400, t, 1.1, 0.7, 0.7, 0.25); [294, 370, 440, 587, 880].forEach((f, i) => tone(d, f, t + 0.10 + i * 0.05, 2.0, 0.30, 'triangle', 1, 0.05)); tone(d, 73, t, 1.2, 0.8); },
  break: (d, t) => { hiss(d, 'bandpass', 3400, 300, t, 0.35, 1.8, 1.1); metal(d, 330, t, 1.6, 0.6); metal(d, 262, t + 0.42, 1.1, 0.5); hiss(d, 'bandpass', 1800, 700, t + 0.42, 0.14, 1.0, 1.2); tone(d, 110, t, 1.3, 1.1, 'sine', 0.35); },
  puff: (d, t) => hiss(d, 'lowpass', 1500, 260, t, 0.24, 0.7, 0.7, 0.02),
  gust: (d, t) => { hiss(d, 'bandpass', 240, 620, t, 2.8, 2.2, 1.1, 1.0); hiss(d, 'bandpass', 520, 300, t + 0.9, 2.6, 1.3, 2.2, 0.9); },
  eyes: (d, t) => { tone(d, 55, t, 1.6, 0.8, 'sine', 0.9, 0.05); tone(d, 116, t, 1.5, 0.55, 'triangle', 0.9, 0.05); tone(d, 123, t, 1.5, 0.45, 'triangle', 0.88, 0.05); hiss(d, 'lowpass', 500, 90, t, 0.5, 0.8); },
  draw: (d, t) => { hiss(d, 'bandpass', 1700, 6200, t, 0.55, 0.9, 3.0, 0.12); metal(d, 720, t + 0.38, 2.0, 0.4); },
  heart: (d, t) => { tone(d, 62, t, 0.24, 1.5, 'sine', 0.6, 0.006); tone(d, 128, t, 0.14, 0.5, 'triangle', 0.6, 0.006); tone(d, 52, t + 0.21, 0.3, 1.1, 'sine', 0.6, 0.006); tone(d, 108, t + 0.21, 0.14, 0.35, 'triangle', 0.6, 0.006); },
  swing: (d, t) => hiss(d, 'bandpass', 700, 4200, t, 0.2, 1.8, 1.3, 0.09),
  drum: (d, t) => { tone(d, 118, t, 1.2, 2.0, 'sine', 0.36, 0.003); tone(d, 190, t, 0.3, 0.7, 'triangle', 0.5, 0.003); hiss(d, 'lowpass', 1100, 90, t, 0.2, 1.5); },
  dawn: (d, t) => [147, 220, 294, 370, 440].forEach((f, i) => tone(d, f, t + i * 0.22, 3.4 - i * 0.2, 0.34, 'triangle', 1, 0.5)),
};
/** Puts a sound on a desk at a second of that desk's own clock. */
export const cueOn = (d: Desk, cue: Cue, at: number) => CUES[cue](d, at);

export function play(cue: Cue) {
  if (!muted && live?.ctx.state === 'running') CUES[cue](live.desk, live.ctx.currentTime + 0.005);
}

export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* ignore */ }
  tell();
}
/** 0 to 100. Moving it also undoes the mute button, or nothing would happen. */
export function setVolume(v: number) {
  volume = v;
  if (muted && v > 0) toggleMute();
  if (live) live.desk.out.gain.setTargetAtTime(v / VOLUME, live.ctx.currentTime, 0.04);
  try { localStorage.setItem(VOLUME_KEY, String(v)); } catch { /* ignore */ }
  tell();
}
export const useVolume = () => useSyncExternalStore(onSpeakers, () => volume);

export function useMuted(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => muted);
}
