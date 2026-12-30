import type { Emote, Helm } from '../shared/types';
import type { Make } from './film';
import type { Film, Frame, Pose, Stand } from './film/types';
import type { Hooks } from './playback';
import { DEPTH_F, DEPTH_V, MODEL_F, MODEL_FADE_F, MODEL_V, RUINS_F, RUINS_V, SKY_F, SKY_V, SPRITE_F, SPRITE_V } from './shaders';
import { at, boxes, carve, chain, clamp, grain, hex, look, mixN, mul, norm, ortho, part, persp, picture, program, RX, RY, RZ, S, T, TAU, texture, turn, type Mat, type Part, type Program, type V3 } from './gl';

export type SwordLook = 'idle' | 'now' | 'won' | 'lost';
export type View = 'lobby' | 'table' | 'votes' | 'gate' | 'swords' | 'close' | 'end';
/** The light of the table: dusk in the lobby, night while they talk, hushed for a vote, empty while a team is away, bright or dim after a quest. */
export type Mood = 'dusk' | 'night' | 'hushed' | 'empty' | 'bright' | 'dim' | 'blood' | 'dawn' | 'asleep';
export interface SeatLook {
  helm: Helm;
  here: boolean;
  /** Chosen for the team: a lantern stands in front of them. */
  lantern?: boolean;
  /** Walking out over the causeway. */
  away?: boolean;
  evil?: boolean;
  aimed?: boolean;
  /** Struck down: face on the table, eyes out. */
  fallen?: boolean;
  vote?: boolean | null;
  /** In the night of the roles: eyes shut, or the violet eyes that Percival sees. */
  asleep?: boolean;
  violet?: boolean;
}
export interface Look {
  seats: SeatLook[]; you: number; view: View; mood: Mood; swords: SwordLook[]; focus: number;
  /** Who holds the leader's candle; left out: nobody. */
  leader?: number;
  /** Candles of the table that have gone out. */
  out?: number[];
  /** Mist lies on the table. */
  mist?: boolean;
  /** How much of the day is still, or again, in the sky, 0 to 1: it changes with every quest. */
  hour?: number;
}
/** Where a seat is on screen, in CSS pixels: the helm, the name, and how big the helm looks. */
export interface Spot { x: number; y: number; nameY: number; size: number; shown: boolean; /** -1 or 1: off the left or right of the screen, the name waits at the edge. */ edge: number }
/** Over the shoulder of your own knight, or through its visor. */
export type Pov = 'third' | 'first';
export type Quality = 'auto' | 'high' | 'low';
export interface Stats { fps: number; ms: number; scale: number; level: number; tris: number; calls: number; width: number; height: number }

const CLOAKS: Record<Helm, [string, string, string]> = { // cloak, fur, eyes
  raven: ['#27346b', '#15171f', '#ffcf7a'], stag: ['#6b3a1c', '#b08a5c', '#ffd58a'], wolf: ['#43306e', '#8a8794', '#bfe0ff'], owl: ['#7a2f4d', '#c9ad93', '#ffb34d'], boar: ['#74201a', '#3a2620', '#ff9a5a'],
  swan: ['#8f8a7d', '#ece8de', '#bfeaff'], horse: ['#17594a', '#2b211d', '#a8ffdf'], hedgehog: ['#7d5f18', '#5a4730', '#ffe58a'], serpent: ['#2a5a26', '#27402b', '#d8ff7a'], fish: ['#1d4f74', '#8fb9c2', '#a8f0ff'],
};
const RED = hex('#ff3a30');
/** Red light in a visor. Any brighter and the picture shows it as pink. */
const EVIL_EYES: V3 = [1.5, .006, .004], VIOLET_EYES: V3 = [.40, .035, 1.25];
/** The upper half of the broken sword as it was sculpted, lying on the table. Upright, its break is at the origin and its hilt on top. */
const HALF_LIES: V3 = [.26, .03, .22], HALF_TURN = .7, HALF_ROLL = 1.5, UPRIGHT = chain(RZ(-HALF_ROLL), RY(-HALF_TURN), T(-HALF_LIES[0], -HALF_LIES[1], -HALF_LIES[2]));
/** Where a hand closes on a sword: this far from its point, or from its break. */
const GRIP = { sword: 1.08, half: .63 };
/** How far the chairs stand from the middle: more knights, a wider table. */
const RING = [3.02, 3.02, 3.02, 3.02, 3.02, 3.1, 3.28, 3.48, 3.68, 3.88, 4.08];
const WARM: V3 = [1, .332, .063];
/** Elevation, target, and how much of the scene must fit: half a width and half a height, wide and tall screens. */
const VIEWS: Record<View, { el: [number, number]; to: V3; w: [number, number]; h: number }> = {
  lobby: { el: [.22, .30], to: [0, 1.25, -.1], w: [4.6, 3.75], h: 2.9 },
  table: { el: [.265, .36], to: [0, 1.12, -.1], w: [4.15, 3.65], h: 3.05 },
  votes: { el: [.36, .46], to: [0, 1.2, 0], w: [3.9, 3.55], h: 2.9 },
  gate: { el: [.13, .17], to: [0, 1.75, -3.6], w: [3.4, 2.6], h: 2.6 },
  swords: { el: [.42, .46], to: [0, 1.25, -.5], w: [2.5, 2.1], h: 1.9 },
  close: { el: [.19, .30], to: [0, 1.35, -.2], w: [3.6, 3.2], h: 2.6 },
  end: { el: [.17, .26], to: [0, 1.45, -.2], w: [4.4, 3.75], h: 2.9 },
};
/** flame: how high the candles of the table burn. */
const MOODS: Record<Mood, { moon: V3; warm: number; fog: V3; blood: number; dawn: number; flame: number }> = {
  dusk: { moon: [1.22, .90, .80], warm: .95, fog: [.036, .036, .047], blood: 0, dawn: .42, flame: 1 },
  night: { moon: [1, 1, 1], warm: 1, fog: [.0145, .0315, .0445], blood: 0, dawn: 0, flame: 1 },
  hushed: { moon: [.86, .88, .92], warm: .50, fog: [.0125, .0275, .039], blood: 0, dawn: 0, flame: .55 },
  empty: { moon: [.94, .97, 1.02], warm: .26, fog: [.0135, .030, .0435], blood: 0, dawn: 0, flame: .34 },
  bright: { moon: [1, 1, 1], warm: 1.25, fog: [.0160, .0325, .0440], blood: 0, dawn: 0, flame: 1.25 },
  dim: { moon: [.84, .87, .93], warm: .52, fog: [.0120, .026, .037], blood: 0, dawn: 0, flame: .62 },
  blood: { moon: [.85, .27, .16], warm: .26, fog: [.042, .009, .012], blood: 1, dawn: 0, flame: 0 },
  dawn: { moon: [1.7, 1.0, .64], warm: .95, fog: [.072, .043, .036], blood: 0, dawn: 1, flame: 1 },
  asleep: { moon: [.40, .48, .60], warm: .02, fog: [.0075, .015, .022], blood: 0, dawn: 0, flame: 0 },
};
/** What is left of the sun in a night sky at hour 1. */
const SUNK = { moon: [1.30, .92, .78] as V3, fog: [.040, .037, .046] as V3, dawn: .50 };
function lightOf(l: Look): (typeof MOODS)[Mood] {
  const base = MOODS[l.mood], hour = base.blood || base.dawn || l.mood === 'asleep' ? 0 : l.hour ?? 0, tint = (a: V3, b: V3) => a.map((x, i) => mixN(x, b[i]!, hour)) as V3;
  return { ...base, moon: tint(base.moon, SUNK.moon), fog: tint(base.fog, SUNK.fog), dawn: base.dawn + SUNK.dawn * hour };
}

interface Knight {
  look: SeatLook; ang: number; fade: number; place: 'seat' | 'gate'; walk: number; lane: number; gone: boolean; seed: number;
  yaw: number; hy: number; hp: number; hr: number; ar: number; ary: number; al: number; aly: number; lean: number; lantern: number; evil: number;
  palms: number; emote?: { e: Emote; at: number; t0: number };
  slump: number; eyes: number; violet: number; at?: Mat; hold?: Pose['hold'];
}
/** What a film may set on a knight. */
const JOINTS = ['ar', 'ary', 'al', 'aly', 'hy', 'hp', 'hr', 'yaw', 'lean', 'evil', 'eyes', 'slump', 'fade', 'lantern'] as const;
interface Assets { buf: ArrayBuffer; head: { parts: Record<string, [number, number]>; flames: [number, number, number, number][]; pools: [number, number][]; onTable: number; floor: [number, number] }; base: number; moon: HTMLImageElement; warm: HTMLImageElement; sky: HTMLImageElement; floor: HTMLImageElement }

let loading: Promise<Assets> | null = null;
export let sceneBase = '/scene/';
export const setSceneBase = (s: string) => { sceneBase = s; };
function load(small: boolean): Promise<Assets> {
  return (loading ??= (async () => {
    const pic = (n: string) => picture(`${sceneBase}${n}.webp`) as Promise<HTMLImageElement>, s = small ? '-s' : '';
    const [res, moon, warm, sky, floor] = await Promise.all([fetch(`${sceneBase}models.bin`), pic(`moon${s}`), pic(`warm${s}`), pic('sky'), pic('floor')]);
    if (!res.ok) throw new Error(`models ${res.status}`);
    const buf = await res.arrayBuffer(), n = new DataView(buf).getUint32(0, true);
    return { buf, head: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base: 4 + n, moon, warm, sky, floor };
  })().catch((e) => { loading = null; throw e; }));
}

/** Starts the downloads early. */
export const preload = () => load(((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3);

const ease = (dt: number, k: number) => 1 - Math.exp(-dt * k);
const wobble = (t: number, s: number) => Math.sin(t * .9 + s * 7) * .6 + Math.sin(t * .37 + s * 13) * .4;

export class Scene {
  stats: Stats = { fps: 0, ms: 0, scale: 1, level: 0, tris: 0, calls: 0, width: 0, height: 0 };
  /** Called after every frame with the place of each seat on screen. */
  onSpots: ((s: Spot[]) => void) | null = null;
  /** Saves the battery by drawing half the frames while nothing happens. */
  calm = false;
  pov: Pov = 'third';
  still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private gl!: WebGL2RenderingContext;
  private prog!: Record<'ruins' | 'model' | 'faded' | 'depth' | 'sky' | 'sprite', Program>;
  private parts: Record<string, Part> = {};
  private tex!: Record<'moon' | 'warm' | 'sky' | 'floor' | 'grain' | 'shadow', WebGLTexture>;
  private shadowFbo!: WebGLFramebuffer;
  private spriteVao!: WebGLVertexArrayObject; private spriteBuf!: WebGLBuffer; private empty!: WebGLVertexArrayObject;
  private sprites = new Float32Array(11 * 260); private nSprites = 0;
  private assets!: Assets;
  private want: Look = { seats: [], you: -1, view: 'lobby', mood: 'night', swords: ['idle', 'idle', 'idle', 'idle', 'idle'], focus: -1 };
  private knights = new Map<Helm, Knight>();
  private cam = { el: .22, x: 0, y: 1.25, z: -.1, w: 5.4, h: 3.4, top: 0, bottom: 0, right: 0, az: 0 };
  private ring = 3.02; private inside = 0; private gazeYaw = 0; private gazePitch = -.16;
  private drag = { on: false, id: -1, x: 0, y: 0, yaw: 0, pitch: 0, back: false };
  private inset = { top: 0, bottom: 0, right: 0, side: 0 };
  private mood = { ...MOODS.night, moon: [...MOODS.night.moon] as V3, fog: [...MOODS.night.fog] as V3 };
  private swordGlow = [0, 0, 0, 0, 0];
  /** How high each candle burns. */
  private flame = new Float32Array(64).fill(1);
  /** 1 in the night of the roles, which comes and goes quickly. */
  private dusk = 0;
  /** Mist on the table, and the leader's candle on its way round it. */
  private mist = 0; private taper = { ang: 0, lift: 0, lit: 0 };
  private reel: { film: Film; s: number; speed: number; after: Look; on: Hooks; cue: number; line: number } | null = null; private frame: Frame | null = null;
  private time = 0; private last = 0; private raf = 0; private frameNo = 0; private busyUntil = 0; private first = true;
  private lag = 0; private filmEma = 16.7; private thrift = 1;
  private slow = 0; private ema = 16.7; private warmup = 0; private drawn = 0; private fpsAt = 0; private pointer = 0;
  private dead = false; private touch = matchMedia('(pointer: coarse)').matches; private raised = false; private good = 0;

  constructor(private canvas: HTMLCanvasElement, private quality: Quality = 'auto') {}

  /** Rejects when the device can't do it; the caller then shows the flat table. */
  async start(): Promise<void> {
    const gl = this.canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
    const small = this.quality === 'low' || (this.quality === 'auto' && (memory <= 3 || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096));
    if (this.quality === 'low') this.stats.level = 2;
    if (this.quality === 'auto') this.recall(gl);
    this.assets = await load(small);
    if (this.dead) return;
    this.setup();
    this.resize();
    addEventListener('pointermove', this.onPointer, { passive: true });
    addEventListener('pointerdown', this.onDown, { passive: true });
    addEventListener('pointerup', this.onUp, { passive: true });
    addEventListener('pointercancel', this.onUp, { passive: true });
    this.wake(3000);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    removeEventListener('pointermove', this.onPointer); removeEventListener('pointerdown', this.onDown); removeEventListener('pointerup', this.onUp); removeEventListener('pointercancel', this.onUp);
    this.onSpots = null;
    if (this.gl && !this.gl.isContextLost()) this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  pause(on: boolean): void {
    if (this.dead || !this.prog) return;
    cancelAnimationFrame(this.raf);
    if (!on) { this.last = performance.now(); this.warmup = 0; this.raf = requestAnimationFrame(this.tick); }
  }
  /** Space that the interface covers, in CSS pixels. On a phone held sideways the panel stands on the right. `side`: what stays there during a cutscene. */
  insets(top: number, bottom: number, right = 0, side = 0): void { const i = this.inset; if (top !== i.top || bottom !== i.bottom || right !== i.right || side !== i.side) { this.inset = { top, bottom, right, side }; this.wake(1500); } }
  /** The right edge of the free part of the screen, for keeping names inside it. */
  get width(): number { return this.canvas.clientWidth - this.cam.right; }
  set(l: Look): void { if (l.view !== this.want.view || l.focus !== this.want.focus) this.drag.back = true; this.want = l; this.wake(20000); }
  emote(seat: number, e: Emote, at0: number): void { const k = this.knights.get(this.want.seats[seat]?.helm as Helm); if (k) k.emote = { e, at: at0, t0: this.time }; this.wake(3000); }
  resize(): void { this.wake(500); }
  /** For pictures: runs the clock forward, then draws one frame. */
  snap(seconds: number): void { cancelAnimationFrame(this.raf); const n = Math.ceil(seconds * 30 - 1e-6); for (let i = 0; i < n; i++) { if (this.reel) this.roll(seconds / n); this.move(seconds / n); } this.draw(); }

  // ------------------------------------------------------------------ cutscenes
  /** Plays a film over the table; from its turning point on, `after` is the table underneath. Gives its length in seconds. */
  play(make: Make, after: Look, speed: number, on: Hooks): number {
    const film = make(this.measure(after));
    this.reel = { film, s: 0, speed, after, on, cue: 0, line: 0 };
    this.drag.back = true;
    this.wake((film.len / speed + 2) * 1000);
    return film.len;
  }
  /** Below this a film is a row of still pictures: then the table simply moves on. */
  get able(): boolean { return this.quality !== 'auto' || !this.stats.fps || this.stats.fps >= 9; }
  /** The film stops here, and the table is as it will be after it. */
  cut(): void { const r = this.reel; if (!r) return; this.reel = this.frame = null; this.set(r.after); }
  private measure(l: Look): Stand {
    const n = Math.max(l.seats.length, 1), you = Math.max(l.you, 0), ring = RING[Math.min(10, n)]!, wide = (ring - .62) / 2.4, burn = this.flame.slice(), q = this.mood;
    return {
      now: { moon: [...q.moon], warm: q.warm, fog: [...q.fog], blood: q.blood, dawn: q.dawn }, then: lightOf(l), lit: (i) => burn[i] ?? 1,
      n, you: l.you, wide, onTable: this.assets.head.onTable,
      candle: (i) => { const [x, y, z] = this.assets.head.flames[i]!, k = i < this.assets.head.onTable ? wide : 1; return [x * k, y, z * k]; },
      seat: (i) => { const a = (-(i - you) / n) * TAU; return chain(T(Math.sin(a) * ring, 0, Math.cos(a) * ring), RY(a + Math.PI)); },
      sword: (i) => { const a = Math.PI - (i - 2) * .7; return [Math.sin(a) * .9 * wide, .98, Math.cos(a) * .9 * wide]; },
    };
  }
  private roll(dt: number) {
    const r = this.reel!, { film, on } = r;
    r.s += dt * r.speed;
    if (r.s >= film.turn && this.want !== r.after) this.want = r.after;
    while (r.cue < film.cues.length && film.cues[r.cue]![0] <= r.s) on.cue(film.cues[r.cue++]![1]);
    while (r.line < film.lines.length && film.lines[r.line]!.at <= r.s) on.line(film.lines[r.line++]!);
    if (r.s < film.len) { this.frame = film.frame(r.s); return; }
    this.reel = this.frame = null;
    on.done();
  }

  private wake(ms: number) { this.busyUntil = Math.max(this.busyUntil, performance.now() + ms); }
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !this.still) this.pointer = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1);
    const d = this.drag; if (!d.on || e.pointerId !== d.id) return;
    const k = 2.4 / Math.min(innerWidth, 900);
    d.yaw = clamp(d.yaw + (e.clientX - d.x) * k, -1.9, 1.9); d.pitch = clamp(d.pitch + (e.clientY - d.y) * k * .6, -.5, .6); d.x = e.clientX; d.y = e.clientY; d.back = false; this.wake(1500);
  };
  /** In first person, dragging anywhere that is not a control looks around. */
  private onDown = (e: PointerEvent) => { if (this.pov !== 'first' || (e.target as Element | null)?.closest?.('button, a, input, select, textarea, label, .modal, .panel, .dock')) return; Object.assign(this.drag, { on: true, id: e.pointerId, x: e.clientX, y: e.clientY }); };
  private onUp = (e: PointerEvent) => { if (e.pointerId === this.drag.id) this.drag.on = false; };
  private get mine(): Knight | undefined { return this.knights.get(this.want.seats[this.want.you]?.helm as Helm); }

  private setup() {
    const gl = this.gl, a = this.assets;
    this.prog = { ruins: program(gl, RUINS_V, RUINS_F), model: program(gl, MODEL_V, MODEL_F), faded: program(gl, MODEL_V, MODEL_FADE_F), depth: program(gl, DEPTH_V, DEPTH_F), sky: program(gl, SKY_V, SKY_F), sprite: program(gl, SPRITE_V, SPRITE_F) };
    for (const [k, [off]] of Object.entries(a.head.parts)) this.parts[k] = part(gl, a.buf, a.base + off, k === 'ruins' || k === 'table' ? 'ruins' : 'model');
    // for the cutscenes: the broken sword in its two halves, and a card
    const stump = (t: V3[]) => t.every((p) => Math.abs(p[0]) < .075 && Math.abs(p[2]) < .03), broken = a.base + a.head.parts.broken![0], made = (b: ArrayBuffer) => part(gl, b, 0, 'model');
    this.parts.stump = made(carve(a.buf, broken, stump)); this.parts.half = made(carve(a.buf, broken, (t) => !stump(t)));
    const card = (face: string) => made(boxes([[[0, 0, 0], [.17, .25, .010], '#a97a30', 2], [[0, 0, .004], [.156, .236, .009], face, 5], [[0, 0, -.004], [.156, .236, .009], '#15202b', 5],
      ...([[0, .16, .10, .006], [0, -.16, .10, .006], [.094, 0, .006, .16], [-.094, 0, .006, .16], [0, 0, .030, .030]] as const).map(([x, y, w, h]): [V3, V3, string, number] => [[x, y, -.006], [w, h, .009], '#c9953f', 2])]));
    this.parts.taper = made(boxes([0, Math.PI / 4].flatMap((r): [V3, V3, string, number, number][] => [[[0, .015, 0], [.075, .015, .075], '#8a6428', 2, r], [[0, .14, 0], [.036, .13, .036], '#e8d9b4', 7, r]])));
    this.parts.success = card('#2c4152'); this.parts.fail = card('#5a1220');
    const shadow = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, shadow);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT16, 1024, 1024, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, null);
    for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]] as const) gl.texParameteri(gl.TEXTURE_2D, p, v);
    this.shadowFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.tex = { moon: texture(gl, a.moon, { mips: 2 }), warm: texture(gl, a.warm, { mips: 2 }), sky: texture(gl, a.sky), floor: texture(gl, a.floor, { mips: 4 }), grain: grain(gl), shadow };
    this.empty = gl.createVertexArray()!;
    this.spriteVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.spriteVao);
    this.spriteBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.sprites.byteLength, gl.DYNAMIC_DRAW);
    for (const [i, n, off] of [[0, 3, 0], [1, 4, 12], [2, 4, 28]] as const) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, off); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  private tick = (now: number) => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.tick);
    this.frameNo++;
    if (this.calm && now > this.busyUntil && this.frameNo % 2) return;
    const raw = Math.max(0, now - this.last);
    this.last = now;
    const t0 = performance.now();
    if (this.reel) this.roll(Math.min(raw / 1000, 1)); // a film keeps time with its sound, however slow the machine
    this.move(Math.min(raw / 1000, .05));
    this.draw();
    this.stats.ms = mixN(this.stats.ms, performance.now() - t0, .1);
    this.drawn++;
    if (now - this.fpsAt > 500) { this.stats.fps = Math.round((this.drawn * 1000) / (now - this.fpsAt)); this.drawn = 0; this.fpsAt = now; }
    if (this.quality !== 'high') { if (this.reel) { this.warmup = 0; this.spare(raw); } else this.adapt(raw, now); } // a film says nothing about the table
  };
  /** A film must not run slower than the table on the same device: if it does, it is drawn with fewer pixels, and so are the ones after it. */
  private spare(raw: number) {
    if (raw > 400) return;
    this.filmEma = mixN(this.filmEma, raw, .12);
    if (this.filmEma < Math.max(21, this.ema * 1.15)) { this.lag = 0; return; }
    if (++this.lag < 10) return;
    this.lag = 0; this.filmEma = this.ema; this.thrift = Math.max(.62, this.thrift * .88);
  }
  /** Starts at the level this device settled on last time; a new phone starts a little below full sharpness. */
  private recall(gl: WebGL2RenderingContext) {
    try { const f = JSON.parse(localStorage.getItem('fs.fit') ?? 'null') as { s: number; l: number } | null; if (f && f.s >= .5 && f.s <= 1) { this.stats.scale = f.s; this.stats.level = f.l; return; } } catch { /* storage unavailable */ }
    const name = String(gl.getParameter(gl.RENDERER));
    if (this.touch && !/apple/i.test(name)) this.stats.scale = .8;
  }
  /** Too slow for a while: first draw fewer pixels, then drop the moving shadows, then fewer pixels again. Fast for long: try one step up, once. */
  private adapt(raw: number, now: number) {
    if (raw > 250 || ++this.warmup < 45 || (this.calm && now > this.busyUntil)) return;
    this.ema = mixN(this.ema, raw, .08);
    const s = this.stats, keep = () => { try { localStorage.setItem('fs.fit', JSON.stringify({ s: +s.scale.toFixed(3), l: s.level })); } catch { /* ignore */ } };
    if (this.ema < 21) {
      this.slow = 0;
      if (this.ema < 17.6 && !this.raised && s.scale < 1 && ++this.good > 400) { this.raised = true; this.good = 0; s.scale = Math.min(1, s.scale / .85); keep(); }
      return;
    }
    this.good = 0;
    if (++this.slow < 30) return;
    this.slow = 0; this.warmup = 15; this.ema = 17; this.raised = true;
    if (s.scale > .8 || (s.level >= 2 && s.scale > .55)) s.scale *= .85;
    else if (s.level < 2) s.level++;
    keep();
  }

  // ------------------------------------------------------------------ what moves
  private move(dt: number) {
    const w = this.want, t = (this.time += dt), n = Math.max(w.seats.length, 1), tall = this.canvas.clientWidth - this.inset.right < this.canvas.clientHeight ? 1 : 0;
    const v = VIEWS[w.view], c = this.cam, k = this.first || this.still ? 1 : ease(dt, w.view === 'gate' ? 1.1 : 1.9), tr = this.want.seats.length ? RING[Math.min(10, n)]! : 3.02;
    this.ring = mixN(this.ring, tr, this.first ? 1 : ease(dt, 2.2)); const SEAT_R = this.ring, more = tr - 3.02, close = w.view === 'swords' || w.view === 'gate' ? .55 : 1;
    c.el = mixN(c.el, v.el[tall], k); c.x = mixN(c.x, v.to[0], k); c.y = mixN(c.y, v.to[1], k); c.z = mixN(c.z, v.to[2], k); c.w = mixN(c.w, v.w[tall] + more * close * (tall ? .82 : 1), k); c.h = mixN(c.h, v.h + more * close * .4, k);
    // first person: look where the table looks, unless the player is looking around
    const d = this.drag, own = this.mine, inside = this.pov === 'first' && own && w.view !== 'lobby' && w.view !== 'end' ? 1 : 0; this.inside = this.first || this.still ? inside : clamp(this.inside + Math.sign(inside - this.inside) * dt * 1.25);
    if (d.back && !d.on) { d.yaw = mixN(d.yaw, 0, ease(dt, 2.5)); d.pitch = mixN(d.pitch, 0, ease(dt, 2.5)); }
    const ki = this.first ? 1 : ease(dt, 5); c.top = mixN(c.top, this.inset.top, ki); c.bottom = mixN(c.bottom, this.inset.bottom, ki); c.right = mixN(c.right, this.inset.right, ki);
    c.az = this.still ? 0 : mixN(c.az, Math.sin(t * .11) * .035 + this.pointer * .07 + (w.view === 'lobby' || w.view === 'end' ? Math.sin(t * .07) * .09 : 0), ease(dt, 1.5));
    const m = lightOf(w), q = this.mood; this.dusk = this.first ? 0 : mixN(this.dusk, w.mood === 'asleep' ? 1 : 0, ease(dt, 6)); const quick = this.dusk > .02 ? 5 : 0, km = this.first ? 1 : ease(dt, 1.3 + quick);
    for (let i = 0; i < 3; i++) { q.moon[i] = mixN(q.moon[i]!, m.moon[i]!, km); q.fog[i] = mixN(q.fog[i]!, m.fog[i]!, km); }
    q.warm = mixN(q.warm, m.warm, km); q.blood = mixN(q.blood, m.blood, km); q.dawn = mixN(q.dawn, m.dawn, km);
    const F = this.frame; if (F?.mood) { const o = F.mood; if (o.moon) q.moon = [...o.moon]; if (o.fog) q.fog = [...o.fog]; q.warm = o.warm ?? q.warm; q.blood = o.blood ?? q.blood; q.dawn = o.dawn ?? q.dawn; }
    w.swords.forEach((s, i) => { this.swordGlow[i] = F?.glow?.[i] ?? mixN(this.swordGlow[i]!, s === 'won' ? 1 : 0, this.first ? 1 : ease(dt, 1.6)); });
    // under the red moon the table's own candles are out
    for (let i = 0; i < this.flame.length; i++) {
      const table = i < this.assets.head.onTable, out = table && w.out?.includes(i), film = F?.flame?.(i);
      // after a failed quest every third one has gone out, and the rest never settle
      const high = out || (w.mood === 'dim' && table && i % 3 === 1) ? 0 : table ? m.flame * (w.mood === 'dim' && !this.still ? 1 + Math.sin(t * 7.3 + i * 2.1) * .22 : 1) : w.mood === 'asleep' ? 0 : 1;
      this.flame[i] = film === undefined ? mixN(this.flame[i]!, high, this.first ? 1 : ease(dt, 1.8 + quick)) : mixN(this.flame[i]!, out ? 0 : film, ease(dt, 16));
    }
    this.mist = mixN(this.mist, w.mist ? 1 : 0, this.first ? 1 : ease(dt, .7));

    const angOf = (i: number) => (-(i - Math.max(w.you, 0)) / n) * TAU, seatAt = (i: number): V3 => { const a = angOf(i); return [Math.sin(a) * SEAT_R, 1.7, Math.cos(a) * SEAT_R]; };
    for (const kn of this.knights.values()) kn.gone = true;
    let lane = 0;
    w.seats.forEach((s, i) => {
      let kn = this.knights.get(s.helm);
      if (!kn) { kn = { look: s, ang: angOf(i), fade: this.first ? 1 : 0, place: 'seat', walk: 0, lane: 0, palms: 0, gone: false, seed: s.helm.charCodeAt(0) * .37 + s.helm.length * 1.7 + s.helm.charCodeAt(1) * .11, yaw: 0, hy: 0, hp: .05, hr: 0, ar: 0, ary: 0, al: 0, aly: 0, lean: 0, lantern: 0, evil: 0, slump: 0, eyes: 1, violet: 0 }; this.knights.set(s.helm, kn); }
      kn.look = s; kn.gone = false;
      kn.ang += turn(kn.ang, angOf(i)) * (this.first ? 1 : ease(dt, 3));
      if (s.away) { kn.lane = lane++; }
      // leaving: the mist takes them from the chair, then they are on the causeway
      const target = s.away === (kn.place === 'gate') || (!s.away && kn.place === 'seat') ? 1 : 0;
      kn.fade = clamp(kn.fade + Math.sign(target - kn.fade) * dt * 1.5);
      if (target === 0 && kn.fade <= 0) { kn.place = s.away ? 'gate' : 'seat'; kn.walk = 0; }
      if (kn.place === 'gate') kn.walk = Math.min(kn.walk + dt, 6.5);

      const me = seatAt(i), facing = kn.ang + Math.PI, sd = kn.seed;
      const toward = (j: number): number => { const o = j === i ? ([0, 0, 0] as V3) : seatAt(j); return turn(facing, Math.atan2(o[0] - me[0], o[2] - me[2])); };
      let gaze = w.focus >= 0 && w.focus !== i ? toward(w.focus) : 0;
      // now and then a knight looks at somebody else
      const slot = Math.floor(t / 4.6 + sd), pick = Math.abs(Math.sin(slot * 91.7 + sd * 31.3)); if (pick > (w.focus >= 0 ? .72 : .42)) gaze = toward(Math.floor(pick * 977) % n);
      let hy = clamp(gaze, -1.25, 1.25) * .82, hp = .06, hr = wobble(t, sd) * .03, yaw = clamp(gaze, -1, 1) * .16, ar = 0, ary = 0, al = 0, aly = 0, lean = 0;
      if (s.vote === true) { ar = 1.42; ary = .16; hp = -.02; } else if (s.vote === false) { hy = Math.sin(t * 2.2 + sd) * .22; hp = .2; ar = -.05; al = -.05; }
      if (s.evil && w.mood === 'blood') { hp = -.03; lean = .05; }
      if (!s.here) { hp = .5; hy = 0; lean = .1; }
      if (s.asleep) { hp = .46; hy = 0; yaw = 0; } else if (this.dusk > .5 && i !== w.you) { hp = -.02; hy = 0; yaw = 0; }
      if (s.fallen) { hy = 0; hp = .1; hr = .12; yaw = 0; ar = al = -.75; ary = .35; aly = .2; }
      if (kn.place === 'gate') { hy = 0; hp = .05; yaw = 0; ar = -.12; ary = -.25; al = -.75; lean = .05; }
      const e = kn.emote;
      let palms = 0;
      if (e) {
        const u = t - e.t0, on = Math.sin(clamp(u / 2.2) * Math.PI) ** .5; if (u > 2.2) kn.emote = undefined;
        if (e.e === 'nod') hp = .1 + Math.sin(u * 9) * .26 * on; else if (e.e === 'shake') { hy = Math.sin(u * 9) * .5 * on; hp = .05; }
        else if (e.e === 'point' && e.at >= 0) { const g = toward(e.at); yaw = clamp(g, -.9, .9) * .8 * on; hy = clamp(g, -1.1, 1.1) * .6; ar = .2 * on; ary = -.12 * on; al = -.1; }
        else if (e.e === 'doubt') { hr = .3 * on; ar = .78 * on; ary = -.62 * on; hp = .1; } else if (e.e === 'clap') { const gap = .05 + .07 * (1 + Math.cos(u * 15)); ar = al = .42 * on; ary = aly = Math.asin((gap - .31) / .86) * on; palms = on; hp = .1; } else if (e.e === 'hand') { ar = 1.3 * on; ary = .1 + Math.sin(u * 7) * .16 * on; hp = -.08; }
      }
      const pose = F?.knights?.[i], was = pose && JOINTS.map((j) => kn[j]); // a film moves a knight from where he was, not from where he would have gone
      const f = this.first ? 1 : ease(dt, e ? 30 : 7), sl = this.first ? 1 : ease(dt, 3.2);
      kn.yaw = mixN(kn.yaw, yaw, sl); kn.hy = mixN(kn.hy, hy, e ? f : sl); kn.hp = mixN(kn.hp, hp, f); kn.hr = mixN(kn.hr, hr, f); kn.lean = mixN(kn.lean, lean, sl);
      kn.ar = mixN(kn.ar, ar, f); kn.ary = mixN(kn.ary, ary, f); kn.palms = mixN(kn.palms, palms, f); kn.al = mixN(kn.al, al, f); kn.aly = mixN(kn.aly, aly, f);
      kn.lantern = mixN(kn.lantern, s.lantern || kn.place === 'gate' ? 1 : 0, this.first ? 1 : ease(dt, 5)); kn.evil = mixN(kn.evil, s.evil ? 1 : 0, ease(dt, 2 + quick)); kn.violet = mixN(kn.violet, s.violet ? 1 : 0, ease(dt, 2 + quick));
      kn.slump = mixN(kn.slump, s.fallen ? 1 : 0, this.first ? 1 : ease(dt, 3)); kn.eyes = mixN(kn.eyes, s.fallen || s.asleep ? 0 : 1, this.first ? 1 : ease(dt, 3 + quick));
      kn.at = pose?.at; kn.hold = pose?.hold;
      if (pose?.walk !== undefined) { kn.place = 'gate'; kn.walk = pose.walk; }
      if (pose) JOINTS.forEach((j, q) => { if (pose[j] !== undefined) kn[j] = mixN(was![q]!, pose[j]!, pose.rate ? ease(dt, pose.rate) : 1); });
    });
    for (const [h, kn] of this.knights) if (kn.gone && (kn.fade -= dt * 2) <= 0) this.knights.delete(h);
    if (own) {
      const face = own.ang + Math.PI, o = w.focus >= 0 && w.focus !== w.you ? seatAt(w.focus) : null, me = seatAt(w.you), gate = own.place === 'gate', kg = this.first ? 1 : ease(dt, 1.8);
      this.gazeYaw = mixN(this.gazeYaw, gate || !o || w.view === 'gate' ? 0 : clamp(turn(face, Math.atan2(o[0] - me[0], o[2] - me[2])), -1.2, 1.2) * .7, kg);
      this.gazePitch = mixN(this.gazePitch, gate ? -.03 : w.view === 'swords' ? -.24 : w.view === 'gate' ? -.02 : tall ? -.10 : -.13, kg);
    }
    // the leader's candle goes from hand to hand along the edge of the table
    const lead = w.leader ?? -1, tp = this.taper, to = lead >= 0 ? angOf(lead) : tp.ang, far = turn(tp.ang, to);
    if (tp.lit < .03 || this.first || this.still) tp.ang = to; else tp.ang += far * ease(dt, 3.2);
    tp.lift = Math.min(1, Math.abs(far) * 1.4); tp.lit = mixN(tp.lit, lead >= 0 ? 1 : 0, this.first ? 1 : ease(dt, 5));
    this.first = this.first && w.seats.length === 0;
  }

  // ------------------------------------------------------------------ what you see
  private sprite(p: V3, w: number, h: number, kind: number, phase: number, c: V3, a = 0) { if (this.nSprites < 260) this.sprites.set([p[0], p[1], p[2], w, h, kind, phase, c[0], c[1], c[2], a], this.nSprites++ * 11); }

  /** Where a knight stands: at their chair, or out on the causeway. You walk last, so you see the others. */
  private stand(kn: Knight): Mat {
    const t = this.time, a = kn.ang;
    if (kn.at) return kn.at;
    if (kn.place === 'seat') { const m = chain(T(Math.sin(a) * this.ring, 0, Math.cos(a) * this.ring), RY(a + Math.PI)); return kn.slump < .005 ? m : chain(m, T(0, .62, .12), RX(.85 * kn.slump), T(0, -.62, 0)); }
    const j = kn.lane, walking = kn.walk < 6.5, x = (j % 2 ? .62 : -.62) * (j === 4 ? 0 : 1), z = -6.6 - Math.floor(j / 2) * 1.35 - 1.05 * kn.walk + (kn === this.mine ? 1.9 + Math.floor(j / 2) * 1.35 : 0);
    return chain(T(x, walking ? Math.abs(Math.sin(t * 5 + j)) * .035 : 0, z), RY(Math.PI), RZ(walking ? Math.sin(t * 5 + j) * .02 : 0));
  }

  private draw() {
    const gl = this.gl, cv = this.canvas, W = cv.clientWidth || 1, H = cv.clientHeight || 1, touch = this.touch;
    const dpr = Math.min(devicePixelRatio || 1, this.quality === 'low' ? 1.25 : touch ? 2 : 2) * this.stats.scale * (this.reel ? this.thrift : 1), pw = Math.max(1, Math.round(W * dpr)), ph = Math.max(1, Math.round(H * dpr));
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    this.stats.width = pw; this.stats.height = ph; this.stats.tris = 0; this.stats.calls = 0;
    const SEAT_R = this.ring, wide = (SEAT_R - .62) / 2.4, own1 = this.mine;
    const F = this.frame, film = F?.shot ? F.k ?? 1 : 0; // how much of the camera a cutscene has
    const c = this.cam, t = this.time, q = this.mood, asp = W / H, aside = mixN(c.right, this.inset.side, film), free = (W - aside) / H;
    const b0 = this.inside * this.inside * (3 - 2 * this.inside), b = own1 ? b0 * (1 - film) : 0, inFov = free > 1 ? clamp(2 * Math.atan(1.03 / free), .85, 1.25) : 1.36;
    const fov = mixN(mixN(.803, inFov, b), F?.shot ? Math.min(1.85, Math.max(F.shot.fov, 2 * Math.atan((F.shot.w ?? 0) / free))) : 0, film), t2 = Math.tan(fov / 2), tThird = Math.tan(.803 / 2);
    const cb = Math.min(c.bottom, H * .52 - c.top * .5), hv = clamp(1 - (c.top + cb) / H, .2, 1), dist = Math.max(c.w / (tThird * free), c.h / (tThird * hv)), to: V3 = [c.x, c.y, c.z];
    const eye: V3 = [to[0] + Math.sin(c.az) * Math.cos(c.el) * dist, to[1] + Math.sin(c.el) * dist, to[2] + Math.cos(c.az) * Math.cos(c.el) * dist];
    let seen = 1;
    if (own1 && b > 0) { // slide from behind the shoulder into the helm
      const M = this.stand(own1), yaw = (own1.place === 'gate' ? Math.PI : own1.ang + Math.PI) + clamp(this.drag.yaw + this.gazeYaw - this.pointer * .22 * (this.drag.on ? 0 : 1), -1.75, 1.75), pitch = this.gazePitch + this.drag.pitch, e1 = at(M, [0, 1.84, .10]);
      const aim: V3 = [e1[0] + Math.sin(yaw) * Math.cos(pitch) * 4, e1[1] + Math.sin(pitch) * 4, e1[2] + Math.cos(yaw) * Math.cos(pitch) * 4];
      for (let i = 0; i < 3; i++) { eye[i] = mixN(eye[i]!, e1[i]!, b); to[i] = mixN(to[i]!, aim[i]!, b); }
      seen = mixN(1, .06 + .94 * own1.fade, b);
    }
    if (film) for (let i = 0; i < 3; i++) { eye[i] = mixN(eye[i]!, F!.shot!.eye[i]!, film); to[i] = mixN(to[i]!, F!.shot!.to[i]!, film); }
    seen *= 1 - (F?.dim ?? 0);
    const V = film && F!.shot!.roll ? mul(RZ(F!.shot!.roll * film), look(eye, to)) : look(eye, to), P = persp(fov, asp, mixN(mixN(.4, .14, b), .2, film), 140); P[9] = -(1 - 2 * (c.top / H + hv / 2)) * (1 - film); P[8] = aside / W; const VP = mul(P, V);
    const right: V3 = [V[0]!, V[4]!, V[8]!], up: V3 = [V[1]!, V[5]!, V[9]!], fwd: V3 = [-V[2]!, -V[6]!, -V[10]!];
    const sky = F?.sky ?? 0, moon = norm([-.42 * Math.cos(sky) - .68 * Math.sin(sky), .60, -.68 * Math.cos(sky) + .42 * Math.sin(sky)]), sun = mul(ortho(SEAT_R + 1.95, 1, 30), look([moon[0] * 14, moon[1] * 14, moon[2] * 14], [0, .4, 0]));
    const flick = this.still ? 1 : 1 + (Math.sin(t * 9.1) * .5 + Math.sin(t * 14.7 + 2) * .3 + Math.sin(t * 5.3) * .5) * .035, warm = q.warm * flick;

    // knights, chairs, lanterns
    type Item = { p: Part; m: Mat; helm?: Helm; arm?: [number, number, number, number]; breath?: number; fade?: number; glow?: number; rim?: number; bump?: number; cast?: boolean; evil?: number; violet?: number; eyes?: number; palms?: number; arms?: boolean };
    const items: Item[] = [], lamps: [V3, number, V3][] = [], P_ = this.parts; this.nSprites = 0;
    const order = [...this.knights.values()], low = this.stats.level > 0;
    for (const kn of order) {
      const a = kn.ang, x = Math.sin(a) * SEAT_R, z = Math.cos(a) * SEAT_R, base = chain(T(x, 0, z), RY(a + Math.PI)), own = kn === own1, hid = own && b > .75, melt = own && !hid ? 1 - clamp((b - .3) / .45) : 1, // your own knight melts away as you slip into its helm
         chairFade = kn.gone ? kn.fade : 1, near = clamp((Math.cos(a) + .1) / .75), back = .86 - .33 * near * near * (3 - 2 * near); // chairs close to you are lower, so they hide nobody
      if (!hid) items.push({ p: P_.chair!, m: mul(base, own ? chain(T(0, 0, -.09), S(1.04, .5, 1.08)) : S(1.05, back, 1.02)), fade: chairFade * melt, cast: true, bump: .45 });
      this.sprite([x, .05, z], 1.15, 1.15, 0, 0, [0, 0, 0], .62 * chairFade);
      let f: Mat = this.stand(kn);
      if (kn.place === 'gate') this.sprite([f[12]!, .06, f[14]!], .75, .75, 0, 0, [0, 0, 0], .5 * kn.fade);
      f = chain(f, RY(kn.yaw), RX(kn.lean), kn.place === 'seat' ? S(.94, 1, .97) : S(1));
      const col = kn.look.helm, breath = this.still ? 0 : Math.sin(t * 1.25 + kn.seed * 5) * .012, fade = kn.look.here || kn.place === 'gate' ? kn.fade : Math.min(kn.fade, 1);
      items.push({ p: P_.body!, m: f, helm: col, arm: [kn.ar, kn.ary, kn.al, kn.aly], breath, fade: fade * melt, cast: true, bump: 1, rim: Math.max(kn.evil, kn.violet), violet: kn.violet, palms: kn.palms, arms: hid });
      const h = chain(f, T(0, 1.62 + breath * .6, .05), RY(kn.hy), RX(kn.hp), RZ(kn.hr), S(1.12));
      if (!hid) items.push({ p: P_[`helm-${col}`]!, m: h, helm: col, fade: fade * melt, cast: true, bump: .8, evil: kn.evil, violet: kn.violet, rim: Math.max(kn.evil, kn.violet), eyes: kn.eyes });
      const seen1 = this.dusk * Math.max(kn.evil, kn.violet); if (seen1 > .02) { const e = at(h, [0, .08, .30]), g = seen1 * 1.1; this.sprite(e, .62, .40, 2, 0, kn.violet > kn.evil ? [.42 * g, .10 * g, 1.1 * g] : [1.3 * g, .05 * g, .03 * g]); }
      if (kn.hold) { // the hand is where the arm has turned it: see bend() in shaders.ts
        const { part: what, tilt, glow } = kn.hold, blade = chain(f, T(.40, 1.14, 0), RY(kn.ary), RX(-kn.ar), T(-.09, -.105, .86), RX(tilt), T(0, -GRIP[what], 0), S(1.05));
        items.push({ p: P_[what]!, m: what === 'half' ? mul(blade, UPRIGHT) : blade, glow: glow ?? 0, cast: true });
      }
      if (kn.lantern > .03) {
        const gate = kn.place === 'gate', L = gate ? chain(f, T(.66 - 1.32 * (kn.lane % 2), .5, .3)) : chain(base, T(hid ? 1.0 : .74, 1.01 + (1 - kn.lantern) * .3, hid ? 1.5 : 1.06)), g = Math.min(kn.lantern, kn.fade) * flick, k = 2.4 * g * (1 + .9 * clamp(1.1 - q.warm) * (1 - q.blood)); // they count for more when the candles are low
        items.push({ p: P_.lantern!, m: mul(L, S(1.12)), fade: Math.min(kn.lantern, kn.fade), glow: g, cast: !gate });
        const p = at(L, [0, .19, 0]); lamps.push([p, 1.5, [WARM[0] * k, WARM[1] * k, WARM[2] * k]]);
        this.sprite(p, gate ? 1.5 : .62, gate ? 1.5 : .62, 2, 0, [.55 * g, .29 * g, .10 * g]);
      }
      if (kn.look.aimed) { const m1 = mixN(.2, 1, q.blood); lamps.unshift([[x * .72, 2.75, z * .72], 1.1, [7.5 * m1, 4.6 * m1, 3.4 * m1]]); }
    }
    const tp = this.taper; if (tp.lit > .03) {
      const near = own1 && b > .75 && Math.abs(turn(tp.ang, own1.ang)) < .3, m = chain(T(Math.sin(tp.ang) * SEAT_R, 0, Math.cos(tp.ang) * SEAT_R), RY(tp.ang + Math.PI), T(near ? -1.0 : -.66, 1.0 + tp.lift * .16, near ? 1.5 : 1.04)), top = at(m, [0, .30, 0]), k = tp.lit * flick;
      items.push({ p: P_.taper!, m, fade: tp.lit, cast: true });
      this.sprite([top[0], top[1] + .075, top[2]], .06, .105 * k, 1, .41, [1, 1, 1]); this.sprite(top, .55, .55, 2, 0, [.36 * k, .18 * k, .06 * k]);
      lamps.push([[top[0], top[1] + .1, top[2]], 2.4, [WARM[0] * 1.5 * k, WARM[1] * 1.5 * k, WARM[2] * 1.5 * k]]);
    }
    // the five swords
    let shine = 0;
    const there = 1 - Number(F?.hideSwords ?? 0); if (there > .01) (F?.swords ?? this.want.swords).forEach((s, i) => {
      const a = Math.PI - (i - 2) * .7, x = Math.sin(a) * .9 * wide, z = Math.cos(a) * .9 * wide, g = this.swordGlow[i]! * there, now = s === 'now' ? .10 + .07 * Math.sin(t * 2.2) : 0; shine += g;
      const own = F?.sword?.i === i ? F.sword : null, m = chain(T(x, s === 'lost' ? .99 : .98, z), RY(a * .5 + .7), RZ((2 - i) * .045 + (own?.shake ?? 0)), S(1.14)), u = own?.drop;
      if (u === undefined || u >= 1) items.push({ p: P_[s === 'lost' ? 'broken' : 'sword']!, m, glow: g * .8 + now, fade: there, cast: true });
      else items.push({ p: P_.stump!, m, cast: true }, { p: P_.half!, m: chain(m, T(HALF_LIES[0] * u, mixN(.38, HALF_LIES[1], u) + Math.sin(u * Math.PI) * .10, HALF_LIES[2] * u), RY(HALF_TURN * u), RZ(HALF_ROLL * u), UPRIGHT), cast: true });
      if (g > .02) this.sprite([x, 1.55, z], .42, .85, 2, 0, [.75 * g, .43 * g, .14 * g]);
    });
    for (const x of F?.things ?? []) items.push({ p: P_[x.part]!, m: x.m, glow: x.glow ?? 0, fade: x.fade ?? 1, cast: true });
    if (F?.lamps) lamps.unshift(...F.lamps); for (const x of F?.sparks ?? []) this.sprite(...x);
    if (shine > .02) lamps.push([[0, 1.75, -.75 * wide], 1.4, [WARM[0] * 1.5 * shine, .43 * 1.5 * shine, .07 * 1.5 * shine]]);
    if (q.blood > .03) for (const e of [-1, 1]) lamps.unshift([[0, .5, e * 1.7 * wide], .7, [6.5 * q.blood, .16 * q.blood, .11 * q.blood]]);
    const nl = Math.min(lamps.length, low ? 3 : 6), lampAt = new Float32Array(24), lampCol = new Float32Array(24);
    for (let i = 0; i < nl; i++) { lampAt.set([...lamps[i]![0], lamps[i]![1]], i * 4); lampCol.set(lamps[i]![2], i * 3); }

    // mist and light
    this.sprite([0, .13, 0], 15, 15, 6, .1, [1.3, 1.3, 1.3], .5); this.sprite([0, .34, 0], 15, 15, 6, .6, [1.3, 1.3, 1.3], .4); if (!low) this.sprite([0, .62, 0], 15, 15, 6, .3, [1.3, 1.3, 1.3], .3);
    if (this.mist > .02) for (const [y, p, a] of [[1.05, .1, .5], [1.14, .55, .38], [1.25, .3, .26]] as const) this.sprite([0, y, 0], 2.55 * wide, 2.55 * wide, 7, p, [2.6, 2.6, 2.6], a * this.mist);
    for (const [x, y, z, w, h, a, p] of [[0, 3, -26, 34, 5, .55, .2], [0, 1.6, -18.5, 17, 3, .8, .5], [-7, 1.3, -13, 7, 2.2, .6, .8], [7, 1.2, -14, 7, 2.2, .6, .35], [1, .9, -12, 7, 1.7, .5, .65], [-1, .7, -9.8, 5, 1.1, .4, .15]] as const) this.sprite([x + Math.sin(t * .05 + p * 9) * .8, y, z], w, h, 3, p, [1.15, 1.15, 1.15], a);
    const shaft = .055 * (1 - q.blood * .6) * (1 - q.dawn * .3); if (!low && !sky) for (const [x, w, p] of [[-.7, .8, .1], [.5, .55, .5], [1.25, .3, .8]] as const) this.sprite([x - .5, 2.4, -7.2], w, 3.1, 4, p, [.75 * shaft, 1.13 * shaft, 1.45 * shaft]);
    const fl = Math.max(q.warm, .35); this.assets.head.flames.forEach(([x0, y, z0, r], i) => { const kx = i < this.assets.head.onTable ? wide : 1, x = x0 * kx, z = z0 * kx, up = this.flame[i]!; if (up < .03 || F?.away?.includes(i)) return; const big = r > .06 ? 1.25 : 1, k = (this.still ? 1 : 1 + Math.sin(t * 11 + i * 1.7) * .06 + Math.sin(t * 6.3 + i * 4.1) * .06) * Math.min(1.35, up), halo = (r > .06 ? 1.05 : .42) * k; this.sprite([x, y + .03, z], halo, halo, 2, 0, [.30 * fl * up, .145 * fl * up, .045 * fl * up]); this.sprite([x, y + .075 * big * k, z], .052 * big * Math.min(1, .4 + up * .6), .092 * big * k, 1, i * .173, [1, 1, 1]); });

    // moving shadows from the moon
    const shade = this.stats.level < 2 && this.quality !== 'low';
    const box = (p: Program, a: Part) => gl.uniform4f(p.u.uBox!, a.lo[0], a.lo[1], a.lo[2], a.size), mesh = (a: Part) => { gl.bindVertexArray(a.vao); gl.drawElements(gl.TRIANGLES, a.n, gl.UNSIGNED_SHORT, 0); this.stats.tris += a.tris; this.stats.calls++; };
    const bend = (p: Program, it: Item) => { gl.uniform4f(p.u.uArm!, ...(it.arm ?? [0, 0, 0, 0])); gl.uniform1f(p.u.uBreath!, it.breath ?? 0); gl.uniform1f(p.u.uPalms!, it.palms ?? 0); };
    if (shade && (this.stats.level === 0 ? !this.touch || this.frameNo % 2 === 0 : this.frameNo % 3 === 0)) {
      const p = this.prog.depth; gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uSun!, false, sun); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      for (const it of items) if (it.cast && (it.fade ?? 1) > .5) { gl.uniformMatrix4fv(p.u.uW!, false, it.m); box(p, it.p); bend(p, it); mesh(it.p); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, pw, ph);
    // the dark bars of a cutscene (.film-frame in styles.css) hide this much above and below: nothing is drawn there
    const bars = this.reel && this.reel.s / this.reel.speed > .75 ? Math.floor((clamp(H * .09, 38, 92) - 2) * dpr) : 0;
    if (bars) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, bars, pw, ph - bars * 2); }
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    const use = (p: Program, maps: Record<string, WebGLTexture>) => {
      gl.useProgram(p.p); const u = p.u, f3 = (k: string, a: ArrayLike<number>) => u[k] && gl.uniform3f(u[k]!, a[0]!, a[1]!, a[2]!);
      let i = 0; for (const [k, tx] of Object.entries(maps)) if (u[k]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1i(u[k]!, i++); }
      if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, VP); if (u.uSun) gl.uniformMatrix4fv(u.uSun, false, sun); if (u.uShade) gl.uniform1f(u.uShade, shade ? 1 : 0);
      f3('uEye', eye); f3('uMoonDir', moon); f3('uMoon', q.moon); f3('uWarm', [warm, warm, warm]); f3('uFog', q.fog); if (u.uMood) gl.uniform4f(u.uMood, q.blood, q.dawn, t, seen); if (u.uTable) gl.uniform2f(u.uTable, 2.4 * wide, 1 + (wide - 1) * 1.5);
      if (u.uVeil) gl.uniform1f(u.uVeil, F?.veil ?? 0);
      if (u.uLamps) { gl.uniform1i(u.uLamps, nl); gl.uniform4fv(u.uLampAt!, lampAt); gl.uniform3fv(u.uLampCol!, lampCol.subarray(0, 18)); }
    };
    const tx = this.tex, two = new Float32Array(8), twoCol = new Float32Array(6);
    const solid = items.filter((it) => (it.fade ?? 1) >= 1 && !it.arms), misty = items.filter((it) => ((it.fade ?? 1) < 1 && (it.fade ?? 1) > .01) || it.arms);
    for (const [p, list] of [[this.prog.model, solid], [this.prog.faded, misty]] as const) {
      if (!list.length) continue;
      const u = p.u; use(p, { uGrain: tx.grain, uShadow: tx.shadow });
      for (const it of list) {
        // only the two lamps that matter most to this one
        const x = it.m[12]!, y = it.m[13]! + 1, z = it.m[14]!, near = lamps.slice(0, nl).map(([a, f, col]) => [col[0] / (1 + ((a[0] - x) ** 2 + (a[1] - y) ** 2 + (a[2] - z) ** 2) * f * 2.2), a, f, col] as const).sort((a, b) => b[0] - a[0]).slice(0, 2);
        near.forEach(([, a, f, col], i) => { two.set([a[0], a[1], a[2], f], i * 4); twoCol.set(col, i * 3); }); gl.uniform1i(u.uLamps!, near.length); if (near.length) { gl.uniform4fv(u.uLampAt!, two); gl.uniform3fv(u.uLampCol!, twoCol); }
        const k = it.helm ? CLOAKS[it.helm] : null, eyes = k ? hex(k[2]).map((c1, i) => mixN(mixN(c1 * 2.3, EVIL_EYES[i]!, it.evil ?? 0), VIOLET_EYES[i]!, it.violet ?? 0) * (it.eyes ?? 1)) : [0, 0, 0];
        gl.uniformMatrix4fv(u.uW!, false, it.m); box(p, it.p); bend(p, it); gl.uniform3fv(u.uCloak!, k ? hex(k[0]) : [0, 0, 0]); gl.uniform3fv(u.uFur!, k && it.p === P_.body ? hex(k[1]) : [-1, 0, 0]); gl.uniform3fv(u.uEyes!, it.p === P_.body ? RED.map((c1, i) => mixN(c1 * 2, VIOLET_EYES[i]! * 1.6, it.violet ?? 0)) : eyes);
        if (u.uFade) gl.uniform1f(u.uFade, it.fade ?? 1); if (u.uOnlyArms) gl.uniform1f(u.uOnlyArms, it.arms ? 1 : 0);
        gl.uniform1f(u.uGlow!, it.glow ?? 0); gl.uniform1f(u.uRim!, it.rim ?? 0); gl.uniform1f(u.uBump!, low ? 0 : (it.bump ?? .6)); if (it.arms) gl.disable(gl.CULL_FACE); mesh(it.p); if (it.arms) gl.enable(gl.CULL_FACE);
      }
    }
    if (F?.outside) gl.disable(gl.CULL_FACE);
    use(this.prog.ruins, { uMoonMap: tx.moon, uWarmMap: tx.warm, uFloor: tx.floor, uShadow: tx.shadow });
    { const p = this.prog.ruins, [fo, fs] = this.assets.head.floor; gl.uniform2f(p.u.uFloorMap!, fo + 3 / 104, 1 / fs); gl.uniform3fv(p.u.uPools!, [...this.assets.head.pools.flatMap(([x, z]) => [x, .55, z]), 0, 1.5, 0]); gl.uniform1f(p.u.uWide!, 1); box(p, P_.ruins!); mesh(P_.ruins!);
      const move = new Float32Array(26); this.assets.head.flames.slice(0, this.assets.head.onTable).forEach(([x, , z], i) => move.set(F?.away?.includes(i) ? [0, 99] : [x * (wide - 1), z * (wide - 1)], (i + 1) * 2)); gl.uniform1f(p.u.uWide!, wide); gl.uniform2fv(p.u.uShift!, move); box(p, P_.table!); mesh(P_.table!); }
    if (F?.outside) gl.enable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL); use(this.prog.sky, { uSky: tx.sky, uGrain: tx.grain });
    { const u = this.prog.sky.u, k = t2 * asp; const mid = -P[9]!; gl.uniform3f(u.uRight!, right[0] * k, right[1] * k, right[2] * k); gl.uniform3f(u.uUp!, up[0] * t2, up[1] * t2, up[2] * t2); const side = P[8]! * k; gl.uniform1f(u.uTurn!, sky); gl.uniform3f(u.uFwd!, fwd[0] - up[0] * t2 * mid + right[0] * side, fwd[1] - up[1] * t2 * mid + right[1] * side, fwd[2] - up[2] * t2 * mid + right[2] * side); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    use(this.prog.sprite, { uGrain: tx.grain }); { const u = this.prog.sprite.u; gl.uniform3f(u.uRight!, ...right); gl.uniform3f(u.uUp!, ...up); }
    // shadows first, then mist from far to near, then light
    const rank = [0, 4, 3, 1, 2, -1, 2, 2.5], idx = Array.from({ length: this.nSprites }, (_, i) => i).sort((a, b) => rank[this.sprites[a * 11 + 5]!]! - rank[this.sprites[b * 11 + 5]!]!), out = new Float32Array(this.nSprites * 11); idx.forEach((i, j) => out.set(this.sprites.subarray(i * 11, i * 11 + 11), j * 11));
    gl.bindVertexArray(this.spriteVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, out); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nSprites);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.LESS); gl.bindVertexArray(null); if (bars) gl.disable(gl.SCISSOR_TEST);

    if (this.onSpots) {
      const scr = (p: V3): [number, number, number] => { const w = VP[3]! * p[0] + VP[7]! * p[1] + VP[11]! * p[2] + VP[15]!, s = at(VP, p); return [(s[0] / w * .5 + .5) * W, (.5 - s[1] / w * .5) * H, w]; };
      let left = 0, rightN = 0;
      this.onSpots(this.want.seats.map((s) => {
        const kn = this.knights.get(s.helm); if (!kn) return { x: 0, y: 0, nameY: 0, size: 0, shown: false, edge: 0 };
        const x = Math.sin(kn.ang) * SEAT_R, z = Math.cos(kn.ang) * SEAT_R, h = scr([x, 1.75, z]), size = (.95 * H) / (2 * t2 * h[2]), own = z > SEAT_R - .3, near = z > .2;
        const at_ = kn.place === 'seat' && !s.away;
        if (b > .5) {
          if (own1!.place === 'gate') return { shown: false, edge: 0, x: h[0], y: h[1], nameY: h[1], size };
          const behind = h[2] < .5, side = behind ? Math.sign((x - eye[0]) * right[0] + (z - eye[2]) * right[2]) : h[0] < 24 ? -1 : h[0] > W - c.right - 24 ? 1 : 0;
          if (side && at_ && kn !== own1) { const row = side < 0 ? left++ : rightN++; const y = c.top + (H - c.top - cb) * .5 + row * 34; return { shown: true, edge: side, x: side < 0 ? 8 : W - c.right - 8, y, nameY: y, size: 60 }; }
          return { shown: at_ && kn !== own1, edge: 0, x: h[0], y: h[1], nameY: Math.max(c.top + 14, scr([x, 2.32, z])[1]), size };
        }
        return { shown: at_ && h[0] > -20 && h[0] < W + 20, edge: 0, x: h[0], y: h[1], nameY: own ? scr([x, .62, z + .95])[1] : near ? scr([x, .62, z])[1] : scr([x, 2.36, z])[1], size };
      }));
    }
  }
}
