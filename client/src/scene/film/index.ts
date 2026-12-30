/** Which cutscene belongs to a step of the game, if any. Films only show what both states already told this page. */
import type { GameJ, StateMsg } from '../../shared/types';
import { EVIL_ROLES } from '../../shared/types';
import { lookOf, SPENT } from '../look';
import { end, join, type EndFacts } from './end';
import { gate } from './gate';
import { moon } from './moon';
import { open } from './open';
import { quest } from './quest';
import { strike } from './strike';
import { vote } from './vote';
import type { Film, Stand } from './types';

export type Make = (c: Stand) => Film;

export function filmFor(before: StateMsg, after: StateMsg): Make | null {
  const a = before.game, b = after.game, clock = after.room.clock;
  // somebody who comes back finds the table as it is now
  if (!b || before.room.code !== after.room.code || (clock && clock.left >= 0 && clock.total - clock.left > LATE_MS)) return null;
  if (!a) return b.phase === 'ROLES' ? (c) => open(c, { evil: b.inPlay.filter((r) => EVIL_ROLES.includes(r)).length }) : null;
  if (b.step !== a.step + 1) return null;
  if (b.phase === 'VOTE_RESULT') {
    const p = b.proposals.at(-1)!;
    return (c) => vote(c, { votes: p.votes!, team: p.team, approved: p.approved!, rejects: b.rejects, candle: SPENT[Math.max(0, b.rejects - 1)]!, short: b.proposals.length > 1 });
  }
  if (a.phase === 'VOTE_RESULT' && b.phase === 'QUEST') return (c) => gate(c, { team: b.team });
  if (a.phase === 'QUEST' && b.phase === 'QUEST_RESULT') {
    const q = b.quests.at(-1)!;
    return (c) => quest(c, { quest: b.quest, team: q.team, fails: q.fails, needs: b.needs[b.quest]!, success: q.success, before: lookOf(before).swords });
  }
  if (b.phase === 'ASSASSIN') return (c) => moon(c, { evil: b.evil!, striker: b.striker!, swords: lookOf(after).swords });
  if (b.phase !== 'OVER') return null;
  const evil = b.roles!.flatMap((r, i) => (EVIL_ROLES.includes(r) ? [i] : [])), last = (how: EndFacts['how'], from: number, more?: Partial<EndFacts>): EndFacts => ({ how, evil, from, fallen: -1, ...more });
  if (b.reason === 'QUESTS') return (c) => end(c, last('mist', 0, { why: 'why.QUESTS' }));
  if (b.reason === 'REJECTS') return (c) => end(c, last('empty', 0, { why: 'why.REJECTS' }));
  if (a.phase === 'ASSASSIN' && (b.reason === 'MERLIN_FOUND' || b.reason === 'MERLIN_SAFE')) {
    const target = b.target ?? -1, found = b.reason === 'MERLIN_FOUND';
    return (c) => join(strike(c, { striker: b.striker ?? a.striker!, target, merlin: merlinOf(b), found, evil: a.evil!, names: after.room.seats.map((s) => s.name) }), (shot) => end(c, found ? last('mist', target, { fallen: target }) : last('dawn', merlinOf(b)), shot));
  }
  return null;
}
/** A step this old when its news arrives was missed, not awaited. */
const LATE_MS = 3_000;
const merlinOf = (g: GameJ) => g.roles!.indexOf('MERLIN');
