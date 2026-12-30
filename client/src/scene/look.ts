import { EVIL_ROLES, type GameJ, type StateMsg } from '../shared/types';
import type { Look, Mood, SwordLook, View } from './scene';

const VIEW: Record<GameJ['phase'], View> = { ROLES: 'table', TEAM: 'table', VOTE: 'table', VOTE_RESULT: 'votes', QUEST: 'gate', QUEST_RESULT: 'swords', ASSASSIN: 'close', OVER: 'end' };
/** The candles that go out when a team is turned down, in this order. */
export const SPENT = [8, 6, 11, 4, 10];
/** In the lobby one more candle burns for everybody who sits down. */
const LIGHTS = [0, 1, 2, 3, 8, 4, 10, 6, 11, 7, 9, 5];
/** The first quest starts at dusk, the third is midnight, and on the last the sky grows pale. */
const HOURS = [.62, .26, 0, .12, .46];
const LIGHT: Record<Exclude<GameJ['phase'], 'OVER' | 'QUEST_RESULT'>, Mood> = { ROLES: 'night', TEAM: 'night', VOTE: 'hushed', VOTE_RESULT: 'night', QUEST: 'empty', ASSASSIN: 'blood' };
/** The night of the roles, while a player holds the role card: the table as that role sees it. Everybody else has shut their eyes. */
export function nightOf(state: StateMsg): Look {
  const day = lookOf(state), me = state.game?.me;
  if (state.game?.phase !== 'ROLES' || !me) return day;
  return { ...day, view: 'close', mood: 'asleep', focus: -1, seats: day.seats.map((s, i) => { const evil = me.evil.includes(i), violet = !evil && me.maybeMerlin.includes(i); return { ...s, evil, violet, asleep: i !== state.you && !evil && !violet }; }) };
}
/** What the table looks like right now. Uses only what this player is allowed to know. */
export function lookOf({ room, you, game: g }: StateMsg): Look {
  const here = (i: number) => room.seats[i]!.online || room.seats[i]!.bot || room.seats[i]!.auto;
  if (!g) return { seats: room.seats.map((s, i) => ({ helm: s.helm, here: here(i) })), you, view: 'lobby', mood: 'dusk', swords: ['idle', 'idle', 'idle', 'idle', 'idle'], focus: -1, out: LIGHTS.slice(2 + room.seats.length) };
  const last = g.proposals.at(-1), team = g.phase === 'TEAM' ? g.team : g.phase === 'VOTE' || g.phase === 'VOTE_RESULT' ? last!.team : [];
  const votes = g.phase === 'VOTE_RESULT' ? last!.votes! : null, evil = g.phase === 'ASSASSIN' ? g.evil! : g.phase === 'OVER' ? g.roles!.flatMap((r, i) => (EVIL_ROLES.includes(r) ? [i] : [])) : [];
  const mood: Mood = g.phase === 'OVER' ? (!g.winner ? 'night' : g.winner === 'GOOD' ? 'dawn' : 'blood') : g.phase === 'QUEST_RESULT' ? (g.quests.at(-1)!.success ? 'bright' : 'dim') : LIGHT[g.phase];
  const fallen = g.phase === 'OVER' && g.reason === 'MERLIN_FOUND' ? g.target : -1;
  const playing = g.phase !== 'ROLES' && g.phase !== 'ASSASSIN' && g.phase !== 'OVER', down = playing ? g.rejects : 0;
  return {
    leader: playing ? g.leader : -1, out: SPENT.slice(0, down), mist: down >= 4 || (g.phase === 'OVER' && g.winner === 'EVIL'), hour: HOURS[g.quest],
    seats: room.seats.map((s, i) => ({ helm: s.helm, here: here(i), lantern: team.includes(i), away: g.phase === 'QUEST' && g.team.includes(i), evil: evil.includes(i), aimed: g.phase === 'ASSASSIN' && g.target === i, fallen: fallen === i, vote: votes ? votes[i]! : null })),
    you, view: VIEW[g.phase], mood,
    focus: g.phase === 'TEAM' || g.phase === 'VOTE' ? g.leader : g.phase === 'ASSASSIN' ? (g.target! >= 0 ? g.target! : g.striker!) : -1,
    swords: g.sizes.map((_, i): SwordLook => { const q = g.quests[i]; return q ? (q.success ? 'won' : 'lost') : i === g.quest && g.phase !== 'OVER' && g.phase !== 'ASSASSIN' ? 'now' : 'idle'; }),
  };
}
