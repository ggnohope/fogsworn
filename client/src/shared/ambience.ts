/**
 * What the ruins sound like while nobody speaks: wind, water and candles, and one low note while the assassin thinks.
 * Quiet enough to talk over, and never a melody. What plays when is in air.ts.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { onSpeakers, speakers, type Desk } from './sound';
import { airOf, NONE, type Air } from './air';
import type { StateMsg } from './types';

export interface Bed { desk: Desk; parts: Record<keyof Air, GainNode>; stop(): void }
/** At full strength a part is this loud; the cues in sound.ts peak between .1 and .6. */
export const LEVEL: Record<keyof Air, number> = { wind: .075, water: .040, fire: .050, note: .020 };

/** Every part, silent, on a desk. */
export function lay(desk: Desk): Bed {
  const { ctx, noise } = desk, running: AudioScheduledSourceNode[] = [];
  const part = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(desk.out); return g; };
  const run = <N extends AudioScheduledSourceNode>(n: N) => { running.push(n); n.start(); return n; };
  /** Noise through a filter, swelling and turning slowly. */
  const blow = (to: AudioNode, type: BiquadFilterType, hz: number, q: number, sway: number, every: number, depth: number, rate = 1) => {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), slow = ctx.createOscillator(), a = ctx.createGain(), b = ctx.createGain();
    n.buffer = noise; n.loop = true; n.playbackRate.value = rate; f.type = type; f.frequency.value = hz; f.Q.value = q; slow.frequency.value = 1 / every; a.gain.value = sway; b.gain.value = depth; g.gain.value = 1 - depth;
    slow.connect(a).connect(f.frequency); slow.connect(b).connect(g.gain); n.connect(f).connect(g).connect(to); run(slow); run(n);
  };
  const wind = part(), water = part(), fire = part(), note = part();
  blow(wind, 'bandpass', 380, 1.6, 160, 11, .45); blow(wind, 'bandpass', 820, 3.2, 260, 17, .65, .8);
  blow(water, 'lowpass', 260, .7, 90, 7, .45, .6);
  // candles: a few seconds of small cracks, over and over
  const cracks = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate), d = cracks.getChannelData(0);
  for (let i = 0; i < 26; i++) { const at = Math.floor(Math.random() * (d.length - 2000)), k = .25 + Math.random() ** 3; for (let j = 0; j < 900; j++) d[at + j] = d[at + j]! + (Math.random() * 2 - 1) * k * Math.exp(-j / (60 + Math.random() * 60)); }
  const c = ctx.createBufferSource(), cf = ctx.createBiquadFilter(); c.buffer = cracks; c.loop = true; cf.type = 'bandpass'; cf.frequency.value = 2400; cf.Q.value = .7; c.connect(cf).connect(fire); run(c);
  for (const [hz, k] of [[55, 1], [55.4, .8], [82.4, .35]] as const) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = hz; g.gain.value = k; o.connect(g).connect(note); run(o); }
  return { desk, parts: { wind, water, fire, note }, stop: () => { for (const n of running) n.stop(); for (const g of [wind, water, fire, note]) g.disconnect(); } };
}

const KEY = 'fs.air';
let on = true, want = NONE, bed: Bed | null = null, idle: ReturnType<typeof setTimeout> | undefined;
try { on = localStorage.getItem(KEY) !== '0'; } catch { /* storage unavailable */ }

function update(): void {
  const desk = speakers(), loud = desk && on && document.visibilityState === 'visible' ? want : NONE, silent = Object.values(loud).every((v) => v === 0);
  clearTimeout(idle);
  if (!bed && silent) return;
  bed ??= lay(desk!);
  const { ctx } = bed.desk;
  for (const k of Object.keys(LEVEL) as (keyof Air)[]) bed.parts[k].gain.setTargetAtTime(loud[k] * LEVEL[k], ctx.currentTime, silent ? .25 : 1.4);
  if (silent) idle = setTimeout(() => { bed?.stop(); bed = null; }, 2500); // nothing runs while nothing is heard
}
onSpeakers(update);
document.addEventListener('visibilitychange', update);

/** What the page shows now. `haste`: how much of the assassin's time has gone, 0 to 1. */
export function setAir(air: Air, haste = 0): void { want = { ...air, note: air.note * (.25 + .75 * haste) }; update(); }
const listeners = new Set<() => void>();
export const useAirOn = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => on);
export function toggleAir(): void { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ignore */ } update(); listeners.forEach((l) => l()); }

/** Keeps the sound of the ruins in step with the page. A strike is told in silence. */
export function useAmbience(state: StateMsg | null, filming: boolean, at: number): void {
  useEffect(() => {
    const hunt = state?.game?.phase === 'ASSASSIN', clock = state?.room.clock, air = hunt && filming ? NONE : airOf(state);
    const tell = () => setAir(air, hunt && clock && clock.total > 0 ? 1 - Math.max(0, clock.left - (clock.paused || clock.waiting ? 0 : Date.now() - at)) / clock.total : 0);
    tell();
    if (!hunt || filming) return;
    const timer = setInterval(tell, 2000);
    return () => clearInterval(timer);
  }, [state, filming, at]);
}
