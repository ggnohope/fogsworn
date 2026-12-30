/**
 * Keeps the page in step with its cutscenes. The page shows `state`: normally the newest one from the server, but while a
 * film plays it stays on the one before, so no button, score or sound gives the ending away. If the table moves on before
 * the film is over, the film is cut and the page catches up at once.
 */
import { useSyncExternalStore } from 'react';
import { getStore, subscribe } from '../shared/net';
import { filmSpeed } from '../shared/prefs';
import { play, type Cue } from '../shared/sound';
import type { StateMsg } from '../shared/types';
import type { Make } from './film';
import type { Line } from './film/types';
import type { Look } from './scene';
import { lookOf } from './look';

export interface Hooks { cue(c: Cue): void; line(l: Line): void; done(): void }
/** The scene, once it is on screen and has its films. */
export interface Player {
  choose(before: StateMsg, after: StateMsg): Make | null;
  /** Starts a film and tells its length in seconds; it ends by itself or by cut(), and calls done() either way. */
  play(make: Make, after: Look, speed: number, on: Hooks): number;
  cut(): void;
}
interface Shown { state: StateMsg | null; /** The step whose film is playing. */ film: number | null; line: Line | null; /** The last step that was shown as a film: its short sound is not needed again. */ filmed: number }

let live: StateMsg | null = null;
let shown: Shown = { state: null, film: null, line: null, filmed: -1 };
let player: Player | null = null;
let guard: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const show = (patch: Partial<Shown>) => { shown = { ...shown, ...patch }; listeners.forEach((l) => l()); };

export function setPlayer(p: Player | null): void {
  if (!p && shown.film !== null) finish();
  player = p;
}
function finish(): void {
  if (shown.film === null) return;
  clearTimeout(guard);
  const step = shown.film;
  show({ film: null, line: null, filmed: step, state: live });
}
/** Ends the film on this page only. */
export function skip(): void { if (shown.film !== null) { player?.cut(); finish(); } }

function feed(next: StateMsg | null): void {
  if (next === live) return;
  const before = live;
  if (shown.film !== null) {
    // the same step with small news (somebody lost the link): it can wait for the end of the film
    if (next?.game?.step === shown.film && next.room.code === before?.room.code) { live = next; return; }
    skip(); // to the state before this one: what comes next may have a film of its own
  }
  live = next;
  const speed = filmSpeed(), make = player && speed && document.visibilityState === 'visible' && before && next ? player.choose(before, next) : null;
  if (!make) { show({ state: next }); return; }
  shown = { ...shown, film: next!.game!.step, line: null };
  try {
    const len = player!.play(make, lookOf(next!), speed, { cue: play, line: (line) => show({ line }), done: finish });
    // a picture that stops (a lost graphics driver, a page put to sleep) must never hold the game up
    guard = setTimeout(skip, (len / speed + 2.5) * 1000);
    show({});
  } catch (e) { console.error('This cutscene can\'t be shown:', e); show({ film: null, state: next }); }
}
subscribe(() => feed(getStore().state));
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') skip(); });

export const usePlayback = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => shown);
