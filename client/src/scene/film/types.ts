/**
 * How the table and its cutscenes fit together. A film lies over the living scene: for as long as it plays it may take the
 * camera, hold knights in a pose, blow out candles or recolour the light. What it does not name goes on by itself, and when
 * it ends the table eases on from where the film left it. A film knows only what the player's own page was sent.
 */
import type { Cue } from '../../shared/sound';
import type { SwordLook } from '../scene';
import type { Mat, V3 } from '../gl';

/** Where the picture is taken from. w: half the width that must stay in view, as a tangent, so a tall screen sees both sides. */
export interface Shot { eye: V3; to: V3; fov: number; w?: number; roll?: number }

/** What a knight does. Joints as in Scene; anything left out goes on by itself. */
export interface Pose {
  ar?: number; ary?: number; al?: number; aly?: number; hy?: number; hp?: number; hr?: number; yaw?: number; lean?: number;
  /** Red light in the visor and on the edges, 0 to 1. */
  evil?: number;
  /** How brightly the eyes burn, 1 as always. */
  eyes?: number;
  /** Face down on the table, 0 to 1. */
  slump?: number;
  /** How solid the knight is: 0 gone into the mist. */
  fade?: number;
  /** Out on the causeway, this many seconds from the gate. */
  walk?: number;
  /** The lantern of a chosen knight, 0 to 1. */
  lantern?: number;
  /** Stands here instead of at the chair. */
  at?: Mat;
  /** A sword in the right hand, or what is left of one. tilt: the angle between arm and blade. */
  hold?: { part: 'sword' | 'half'; tilt: number; glow?: number };
  /** How fast the joints follow, per second; left out: at once. */
  rate?: number;
}
export interface Thing { part: string; m: Mat; glow?: number; fade?: number }
/** Place, how quickly it fades with distance, colour. */
export type Lamp = [V3, number, V3];
/** Place, width, height, kind (2 a glow, 3 a bank of mist, 5 the red moon), phase, colour, alpha: see SPRITE_F. */
export type Spark = [V3, number, number, number, number, V3, number?];
export interface Mood { moon: V3; warm: number; fog: V3; blood: number; dawn: number }

export interface Frame {
  shot?: Shot;
  /** How much of the camera the film has: 0 the player's own, 1 the shot. */
  k?: number;
  /** 0 as it is, 1 black. */
  dim?: number;
  knights?: Record<number, Pose>;
  mood?: Partial<Mood>;
  /** How high each candle burns; the first `onTable` stand on the table. */
  flame?: (candle: number) => number;
  swords?: SwordLook[];
  glow?: number[];
  /** How far the swords of the table are gone: true or 1 altogether. */
  hideSwords?: boolean | number;
  /** Candles taken off the table because they stand before the lens. */
  away?: readonly number[];
  /** One sword of the table that trembles, or is just breaking: drop goes from 0 (whole) to 1 (its upper half lies there). */
  sword?: { i: number; shake?: number; drop?: number };
  things?: Thing[];
  lamps?: Lamp[];
  sparks?: Spark[];
  /** Turns the sky and its light, in radians. */
  sky?: number;
  /** The lens is outside the ruins, whose walls were only made to be seen from within. */
  outside?: boolean;
  /** Mist that rises from the floor: 0 none, 1 over everybody's head. */
  veil?: number;
}

/** A line of text under the picture: a key of i18n.ts and its values. */
export interface Line { at: number; key: string; vars?: Record<string, string | number> }

export interface Film {
  kind: 'open' | 'vote' | 'gate' | 'quest' | 'moon' | 'strike' | 'end';
  /** Seconds at normal speed. */
  len: number;
  /** The last seconds, in which the camera goes back to the player: another film may start instead. */
  tail?: number;
  /** From this second on the table under the film is the one after the event. */
  turn: number;
  cues: readonly (readonly [number, Cue])[];
  lines: readonly Line[];
  frame(s: number): Frame;
}

/** The measures of the table a film plays on. */
export interface Stand {
  /** The light as it was when the film began, and how high each candle burned: a film starts from there. */
  now: Mood;
  lit(candle: number): number;
  /** The light of the table after it. It depends on the outcome: to be used only once that is told. */
  then: Mood;
  n: number;
  you: number;
  /** Half of the table, compared with one for five. */
  wide: number;
  /** A chair: its place, turned so that z points at the middle of the table. */
  seat(i: number): Mat;
  /** Where a quest's sword stands. */
  sword(i: number): V3;
  /** Candles on the table; the ones after these stand on the floor. */
  onTable: number;
  candle(i: number): V3;
}
