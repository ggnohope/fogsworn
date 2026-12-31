/** The sound of the ruins in each phase. It follows only what the whole table knows, so it gives nobody away. */
import type { StateMsg } from './types';

/** How loud each part is, 0 to 1. */
export interface Air { wind: number; water: number; fire: number; note: number }
export const NONE: Air = { wind: 0, water: 0, fire: 0, note: 0 };

export function airOf(state: StateMsg | null): Air {
  if (!state) return NONE;
  const g = state.game;
  if (!g) return { wind: .7, water: .7, fire: .5, note: 0 };
  switch (g.phase) {
    case 'VOTE': return { wind: .30, water: .35, fire: .30, note: 0 };
    case 'QUEST': return { wind: 1, water: .7, fire: .12, note: 0 };
    case 'ASSASSIN': return { wind: .45, water: .15, fire: 0, note: 1 };
    case 'OVER': return g.winner === 'GOOD' ? { wind: .25, water: 1, fire: .3, note: 0 } : { wind: .9, water: .3, fire: 0, note: 0 };
    default: return { wind: g.rejects >= 4 ? .95 : .5, water: .5, fire: .5, note: 0 };
  }
}
