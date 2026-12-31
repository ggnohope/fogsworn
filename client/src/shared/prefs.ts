import { useSyncExternalStore } from 'react';

/** How this player wants the cutscenes, on this device. */
export type Speed = 'normal' | 'fast' | 'off';
export const SPEEDS: Speed[] = ['normal', 'fast', 'off'];
const KEY = 'fs.films';
const listeners = new Set<() => void>();

let speed: Speed = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'normal';
try { const s = localStorage.getItem(KEY) as Speed; if (SPEEDS.includes(s)) speed = s; } catch { /* storage unavailable */ }

export const filmSpeed = () => ({ normal: 1, fast: 2, off: 0 })[speed];
export function setSpeed(s: Speed) {
  speed = s;
  try { localStorage.setItem(KEY, s); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
export const useSpeed = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => speed);
