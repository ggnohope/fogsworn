import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { useStore } from '../shared/net';
import { EVIL_ROLES, type GameJ, type StateMsg } from '../shared/types';
import type { Look, Mood, Pov, Scene, SwordLook, View } from './scene';

/** Until the picture is there, and when this device can't draw it, the seats are a plain list of names: see `.room:not(.lit)`. */
type Status = 'loading' | 'on' | 'failed';
let status: Status = can() ? 'loading' : 'failed';
/** A graphics driver that keeps dropping the picture: three times in a minute is enough. */
const LOST_MS = 60_000, LOST_MAX = 3;
const listeners = new Set<() => void>();
const tell = (s: Status) => { status = s; listeners.forEach((l) => l()); };
function can(): boolean { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }

export const useStage = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => status);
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
let free = { top: 0, bottom: 0, right: 0 };
const seatEls = new Map<number, HTMLElement>();
/** The scene no longer holds the seats: back to where the page puts them. */
const letGo = () => { for (const el of seatEls.values()) { el.style.transform = ''; el.classList.remove('gone', 'edge-l', 'edge-r'); } };
export const seatRef = (i: number) => (el: HTMLElement | null) => { if (el) seatEls.set(i, el); else seatEls.delete(i); };
/** Keeps the camera clear of what lies above `top`'s lower edge and below `bottom`'s upper edge, or beside it when it stands at the side. `extra` is one more box like `bottom`. */
export function useFreeSpace(top: RefObject<HTMLElement>, bottom: RefObject<HTMLElement>, scrolls = false, extra?: RefObject<HTMLElement>): void {
  useLayoutEffect(() => {
    const measure = () => {
      const t = top.current?.getBoundingClientRect().bottom ?? 0, box = bottom.current?.getBoundingClientRect(), y = scrolls ? scrollY : 0;
      free = { top: Math.max(0, t + y), bottom: 0, right: 0 };
      for (const b of [box, extra?.current?.getBoundingClientRect()]) {
        if (!b) continue;
        if (b.left > innerWidth * .3) free.right = Math.max(free.right, innerWidth - b.left);
        else free.bottom = Math.max(free.bottom, innerHeight - b.top - y);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const r of [top, bottom, extra]) if (r?.current) ro.observe(r.current);
    addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure); // a phone's keyboard moves the chat
    return () => { ro.disconnect(); removeEventListener('resize', measure); window.visualViewport?.removeEventListener('resize', measure); };
  });
}

// Lines just said float over the helms. They live in a layer of their own, so they can stay on the screen when a seat is not.
const bubbleEls = new Map<number, HTMLElement>();
export const bubbleRef = (seat: number) => (el: HTMLElement | null) => { if (el) bubbleEls.set(seat, el); else bubbleEls.delete(seat); };
interface Anchor { x: number; /** The top of the head or of the name, whichever is higher. */ y: number; shown: boolean; edge: number; tag: number; row: number }
/**
 * Puts every bubble above its helm, beside the name of a seat off the screen, or under the score when the seat is not in
 * sight at all. Bubbles never lie on each other: a newer one goes above an older one, or takes its place when there is no room.
 */
function placeBubbles(at: (seat: number) => Anchor | undefined, width: number, top: number): void {
  const put: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
  const sides = [...bubbleEls.keys()].map(at).filter((a) => a?.shown && a.edge);
  let adrift = top + 10;
  for (const [seat, el] of bubbleEls) {
    const a = at(seat), kind = !a || !a.shown ? 'adrift' : a.edge ? 'beside' : 'above';
    if (el.dataset.kind !== kind) el.dataset.kind = kind;
    // somebody across the table is talking on the same line: half the screen each
    const shared = kind === 'beside' && sides.some((o) => o!.edge !== a!.edge && Math.abs(o!.row - a!.row) < 20);
    const most = shared ? `${Math.max(60, width / 2 - a!.tag - 20)}px` : '';
    if (el.style.maxWidth !== most) el.style.maxWidth = most;
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = 10 + w / 2, y = adrift + h / 2;
    if (kind === 'adrift') adrift += h + 6;
    else if (kind === 'beside') { x = a!.edge < 0 ? a!.tag + 14 + w / 2 : width - a!.tag - 14 - w / 2; y = a!.row; }
    else {
      x = Math.min(Math.max(a!.x, w / 2 + 8), width - w / 2 - 8);
      y = a!.y - h / 2 - 9;
      const meets = (o: { x: number; y: number; w: number; h: number }) => Math.abs(o.x - x) < (o.w + w) / 2 + 4 && Math.abs(o.y - y) < (o.h + h) / 2 + 4;
      const own = Math.max(y, top + h / 2 + 4);
      for (const o of [...put].sort((p, q) => q.y - p.y)) if (meets(o)) y = o.y - (o.h + h) / 2 - 6;
      if (y < top + h / 2 + 4) y = own;
      for (let i = put.length - 1; i >= 0; i--) if (meets(put[i]!)) put.splice(i, 1);
      el.style.setProperty('--tail', `${Math.min(Math.max(a!.x - x, 16 - w / 2), w / 2 - 16).toFixed(1)}px`);
    }
    put.push({ el, x, y, w, h });
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
  }
  for (const el of bubbleEls.values()) el.classList.toggle('placed', put.some((p) => p.el === el));
}
export default function Stage({ state }: { state: StateMsg }) {
  const box = useRef<HTMLDivElement>(null), scene = useRef<Scene | null>(null), seen = useRef(0);
  const { emotes } = useStore(), view = usePov();
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    let live = true, again: ReturnType<typeof setTimeout>, s: Scene | null = null;
    const lost: number[] = [];
    const drop = (next: Status) => { s?.stop(); scene.current = null; letGo(); tell(next); };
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
        s.insets(free.top, free.bottom, free.right);
        await s.start();
      } catch (e) { console.warn('The 3D table can\'t be drawn:', e); if (live) drop('failed'); return; }
      if (!live) { s.stop(); return; }
      scene.current = s;
      const sizes = new WeakMap<HTMLElement, [number, number]>(); // names are measured now and then, not every frame
      let turn = 0;
      s.onSpots = (spots) => {
        s!.insets(free.top, free.bottom, free.right);
        // the names waiting at the edge stay clear of the panel below
        const last = Math.max(0, ...spots.map((p) => (p.shown && p.edge ? p.y : 0))), first = Math.min(...spots.map((p) => (p.shown && p.edge ? p.y : last)));
        const lift = Math.min(Math.max(0, last + 22 - (innerHeight - free.bottom)), Math.max(0, first - free.top - 20));
        if (lift > 0) for (const p of spots) if (p.edge) { p.y -= lift; p.nameY -= lift; }
        const again = turn++ % 20 === 0, edge = s!.width;
        const names = spots.flatMap((p, i) => {
          const el = seatEls.get(i);
          if (!el) return [];
          const tag = el.querySelector<HTMLElement>('.name');
          if (tag && (again || !sizes.has(el))) sizes.set(el, [tag.offsetWidth, tag.offsetHeight]);
          const [w, h] = sizes.get(el) ?? [60, 24], half = w / 2 + 5;
          return [{ i, el, p, w, h, x: p.edge ? p.x : Math.min(Math.max(p.x, half), edge - half), y: p.nameY }];
        });
        // two names never lie on top of each other: the lower one makes room
        const put = names.filter((n) => n.p.shown && !n.p.edge).sort((a, b) => a.y - b.y);
        put.forEach((n, i) => { for (const o of put.slice(0, i)) if (Math.abs(n.x - o.x) < (n.w + o.w) / 2 && n.y - o.y < (n.h + o.h) / 2 + 1) n.y = o.y + (n.h + o.h) / 2 + 1; });
        for (const { el, p, x, y } of names) {
          el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
          el.style.setProperty('--s', `${Math.round(p.size)}px`);
          el.style.setProperty('--nx', `${(x - p.x).toFixed(1)}px`);
          el.style.setProperty('--ny', `${(y - p.y).toFixed(1)}px`);
          el.classList.toggle('gone', !p.shown);
          el.classList.toggle('edge-l', p.edge < 0);
          el.classList.toggle('edge-r', p.edge > 0);
        }
        if (bubbleEls.size) placeBubbles((seat) => {
          const n = names.find((o) => o.i === seat);
          return n && { x: n.p.x, y: Math.min(n.p.y - n.p.size * .5, n.y - n.h / 2) - (n.el.querySelector('.gesture') ? 34 : 0), shown: n.p.shown, edge: n.p.edge, tag: n.p.edge ? n.el.querySelector<HTMLElement>('.name')?.offsetWidth ?? n.w : n.w, row: n.y };
        }, edge, free.top);
      };
      cv.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (!live) return;
        const now = performance.now();
        lost.push(now);
        const over = lost.filter((t) => now - t < LOST_MS).length >= LOST_MAX;
        drop(over ? 'failed' : 'loading');
        if (!over) again = setTimeout(() => live && void open(), 800);
      });
      cv.classList.add('ready');
      tell('on');
    };
    void open();
    const size = () => scene.current?.resize();
    addEventListener('resize', size);
    return () => { live = false; clearTimeout(again); removeEventListener('resize', size); drop(status === 'failed' ? 'failed' : 'loading'); };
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
