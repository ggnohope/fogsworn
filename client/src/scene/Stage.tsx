import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { useStore } from '../shared/net';
import { EVIL_ROLES, type GameJ, type StateMsg } from '../shared/types';
import type { Look, Mood, Pov, Scene, SwordLook, View } from './scene';

/** 3D is on unless the player turned it off or the device can't do it. */
type Status = 'off' | 'loading' | 'on' | 'failed';
const KEY = 'fs.3d';
let status: Status = 'loading';
try { if (localStorage.getItem(KEY) === '0') status = 'off'; } catch { /* storage unavailable */ }
if (status === 'loading' && !can()) status = 'failed';
const listeners = new Set<() => void>();
const tell = (s: Status) => { status = s; listeners.forEach((l) => l()); };
function can(): boolean { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }

export const useStage = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => status);
export function toggleStage(): void {
  const on = status === 'off' || status === 'failed';
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ignore */ }
  tell(on ? (can() ? 'loading' : 'failed') : 'off');
}
/** Third person sees the whole table; first person sits in your chair. Remembered on this device. */
const POV_KEY = 'fs.pov';
let pov: Pov = 'third';
try { if (localStorage.getItem(POV_KEY) === 'first') pov = 'first'; } catch { /* storage unavailable */ }
export const usePov = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => pov);
export function togglePov(): void { pov = pov === 'first' ? 'third' : 'first'; try { localStorage.setItem(POV_KEY, pov); } catch { /* ignore */ } listeners.forEach((l) => l()); }
/** For slow or strong machines: localStorage fs.q = low | high. Normally the scene finds its own level. */
function quality(): 'auto' | 'high' | 'low' { try { const q = localStorage.getItem('fs.q'); return q === 'low' || q === 'high' ? q : 'auto'; } catch { return 'auto'; } }
const code = () => import('./scene');
/** Fetches the castle while the player is still typing a name. */
export function preloadStage(): void { if (status === 'loading') void code().then((m) => m.preload()).catch(() => {}); }

// The interface tells the camera which part of the screen is free, and lends it the seat buttons to move.
let free = { top: 0, bottom: 0 };
const seatEls = new Map<number, HTMLElement>();
export const seatRef = (i: number) => (el: HTMLElement | null) => { if (el) seatEls.set(i, el); else seatEls.delete(i); };
/** Keeps the camera clear of what lies above `top`'s lower edge and below `bottom`'s upper edge. */
export function useFreeSpace(top: RefObject<HTMLElement>, bottom: RefObject<HTMLElement>, scrolls = false): void {
  useLayoutEffect(() => {
    const measure = () => {
      const t = top.current?.getBoundingClientRect().bottom ?? 0, b = bottom.current?.getBoundingClientRect().top ?? innerHeight, y = scrolls ? scrollY : 0;
      free = { top: Math.max(0, t + y), bottom: Math.max(0, innerHeight - b - y) };
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const r of [top, bottom]) if (r.current) ro.observe(r.current);
    addEventListener('resize', measure);
    return () => { ro.disconnect(); removeEventListener('resize', measure); };
  });
}

export default function Stage({ state }: { state: StateMsg }) {
  const box = useRef<HTMLDivElement>(null), scene = useRef<Scene | null>(null), seen = useRef(0);
  const { emotes } = useStore(), view = usePov();
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    let live = true, again: ReturnType<typeof setTimeout>, s: Scene | null = null;
    const open = async () => {
      const cv = document.createElement('canvas');
      box.current!.replaceChildren(cv);
      try {
        const m = await code();
        if (!live) return;
        s = new m.Scene(cv, quality());
        s.calm = matchMedia('(pointer: coarse)').matches;
        s.pov = pov;
        s.set(lookOf(latest.current));
        s.insets(free.top, free.bottom);
        await s.start();
      } catch (e) { console.warn('3D is off:', e); if (live) tell('failed'); return; }
      if (!live) { s.stop(); return; }
      scene.current = s;
      s.onSpots = (spots) => {
        s!.insets(free.top, free.bottom);
        spots.forEach((p, i) => {
          const el = seatEls.get(i);
          if (!el) return;
          el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
          el.style.setProperty('--s', `${Math.round(p.size)}px`);
          el.style.setProperty('--nx', `${(p.nameX - p.x).toFixed(1)}px`);
          el.style.setProperty('--ny', `${(p.nameY - p.y).toFixed(1)}px`);
          el.classList.toggle('gone', !p.shown);
          el.classList.toggle('edge-l', p.edge < 0);
          el.classList.toggle('edge-r', p.edge > 0);
        });
      };
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); s?.stop(); scene.current = null; again = setTimeout(() => live && void open(), 800); });
      cv.classList.add('ready');
      tell('on');
    };
    void open();
    const size = () => scene.current?.resize();
    addEventListener('resize', size);
    return () => { live = false; clearTimeout(again); removeEventListener('resize', size); s?.stop(); scene.current = null; };
  }, []);

  useEffect(() => { scene.current?.set(lookOf(state)); }, [state]);
  useEffect(() => { if (scene.current) scene.current.pov = view; }, [view]);
  useEffect(() => { for (const e of emotes) if (e.id > seen.current) { seen.current = e.id; scene.current?.emote(e.seat, e.e, e.at); } }, [emotes]);
  return <div className="stage" ref={box} aria-hidden="true" />;
}

const VIEW: Record<GameJ['phase'], View> = { ROLES: 'table', TEAM: 'table', VOTE: 'table', VOTE_RESULT: 'votes', QUEST: 'gate', QUEST_RESULT: 'swords', ASSASSIN: 'close', OVER: 'end' };
/** What the table looks like right now. Uses only what this player is allowed to know. */
export function lookOf({ room, you, game: g }: StateMsg): Look {
  const here = (i: number) => room.seats[i]!.online || room.seats[i]!.bot || room.seats[i]!.auto;
  if (!g) return { seats: room.seats.map((s, i) => ({ helm: s.helm, here: here(i) })), you, view: 'lobby', mood: 'night', swords: ['idle', 'idle', 'idle', 'idle', 'idle'], focus: -1 };
  const last = g.proposals.at(-1), team = g.phase === 'TEAM' ? g.team : g.phase === 'VOTE' || g.phase === 'VOTE_RESULT' ? last!.team : [];
  const votes = g.phase === 'VOTE_RESULT' ? last!.votes! : null, evil = g.phase === 'ASSASSIN' ? g.evil! : g.phase === 'OVER' ? g.roles!.flatMap((r, i) => (EVIL_ROLES.includes(r) ? [i] : [])) : [];
  const mood: Mood = g.phase === 'ASSASSIN' ? 'blood' : g.phase !== 'OVER' || !g.winner ? 'night' : g.winner === 'GOOD' ? 'dawn' : 'blood';
  return {
    seats: room.seats.map((s, i) => ({ helm: s.helm, here: here(i), lantern: team.includes(i), away: g.phase === 'QUEST' && g.team.includes(i), evil: evil.includes(i), aimed: g.phase === 'ASSASSIN' && g.target === i, vote: votes ? votes[i]! : null })),
    you, view: VIEW[g.phase], mood,
    focus: g.phase === 'TEAM' || g.phase === 'VOTE' ? g.leader : g.phase === 'ASSASSIN' ? (g.target! >= 0 ? g.target! : g.striker!) : -1,
    swords: g.sizes.map((_, i): SwordLook => { const q = g.quests[i]; return q ? (q.success ? 'won' : 'lost') : i === g.quest && g.phase !== 'OVER' && g.phase !== 'ASSASSIN' ? 'now' : 'idle'; }),
  };
}
