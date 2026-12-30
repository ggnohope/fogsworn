/** Which cutscene belongs to a step of the game, if any. Films only show what both states already told this page. */
import type { GameJ, StateMsg } from '../../shared/types';
import { lookOf } from '../look';
import { moon } from './moon';
import { quest } from './quest';
import { strike } from './strike';
import type { Film, Stand } from './types';

export type Make = (c: Stand) => Film;

export function filmFor(before: StateMsg, after: StateMsg): Make | null {
  const a = before.game, b = after.game;
  if (!a || !b || before.room.code !== after.room.code || b.step !== a.step + 1) return null;
  if (a.phase === 'QUEST' && b.phase === 'QUEST_RESULT') {
    const q = b.quests.at(-1)!;
    return (c) => quest(c, { quest: b.quest, team: q.team, fails: q.fails, needs: b.needs[b.quest]!, success: q.success, before: lookOf(before).swords });
  }
  if (b.phase === 'ASSASSIN') return (c) => moon(c, { evil: b.evil!, striker: b.striker!, swords: lookOf(after).swords });
  if (a.phase === 'ASSASSIN' && b.phase === 'OVER' && (b.reason === 'MERLIN_FOUND' || b.reason === 'MERLIN_SAFE')) {
    const target = b.target ?? -1;
    return (c) => strike(c, { striker: b.striker ?? a.striker!, target, merlin: merlinOf(b), found: b.reason === 'MERLIN_FOUND', evil: a.evil!, names: after.room.seats.map((s) => s.name) });
  }
  return null;
}
const merlinOf = (g: GameJ) => g.roles!.indexOf('MERLIN');
