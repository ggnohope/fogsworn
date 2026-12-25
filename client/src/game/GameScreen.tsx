import { useEffect, useMemo, useRef, useState } from 'react';
import HelmArt, { CLOAK } from '../art/Helm';
import { Bolt, Book, Candle, Check, Crown, EmoteIcon, Lantern, SealNo, SealYes, Sword } from '../art/icons';
import { t } from '../shared/i18n';
import { act, emote, send, useStore } from '../shared/net';
import { play } from '../shared/sound';
import type { Emote, GameJ, RoomJ, StateMsg } from '../shared/types';
import { seatRef, useFreeSpace, useStage } from '../scene/Stage';
import Bubbles from '../chat/Bubbles';
import GameChat, { ChatButton, useChatOpen } from '../chat/GameChat';
import ActionPanel from './ActionPanel';
import EndScreen from './EndScreen';
import Notebook from './Notebook';

const EMOTES: Emote[] = ['nod', 'shake', 'point', 'doubt', 'clap', 'hand'];

/** Is the table waiting for me? Drives the bell, the tab title and the glow around the panel. */
function myTurn(g: GameJ, you: number): boolean {
  if (you < 0 || !g.me) return false;
  switch (g.phase) {
    case 'ROLES': return !g.done!.includes(you);
    case 'TEAM': return g.leader === you;
    case 'VOTE': return !g.done!.includes(you);
    case 'QUEST': return g.team.includes(you) && !g.me.played;
    case 'ASSASSIN': return g.striker === you;
    default: return false;
  }
}

export default function GameScreen({ state, game }: { state: StateMsg; game: GameJ }) {
  const { room, you } = state;
  const { emotes } = useStore();
  const [book, setBook] = useState(false);
  const [pointing, setPointing] = useState(false);
  const [hostMenu, setHostMenu] = useState(false);
  const turn = myTurn(game, you) && !room.clock?.paused;
  const stage = useStage(), three = stage === 'on' || stage === 'loading';
  const hud = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null);
  const talk = useRef<HTMLElement>(null);
  const [chatting, setChatting] = useChatOpen();
  useFreeSpace(hud, foot, false, talk);

  useCues(game, turn);
  useEffect(() => {
    document.title = turn ? `● ${t('team.you', { n: game.sizes[game.quest]! }).split('.')[0]}` : 'Fogsworn';
    if (turn && game.phase !== 'TEAM') document.title = '● Fogsworn';
    return () => { document.title = 'Fogsworn'; };
  }, [turn, game.phase, game.quest, game.sizes]);
  useEffect(() => { setPointing(false); }, [game.step]);

  if (game.phase === 'OVER') return <EndScreen state={state} game={game} />;

  const picking = game.phase === 'TEAM' && game.leader === you;
  const striking = game.phase === 'ASSASSIN' && game.striker === you;
  const team = game.phase === 'VOTE_RESULT' || game.phase === 'VOTE' ? game.proposals.at(-1)!.team : game.phase === 'QUEST_RESULT' ? game.quests.at(-1)!.team : game.team;
  const tap = (i: number) => {
    if (pointing) { if (i !== you) emote('point', i); setPointing(false); return; }
    if (picking) act({ a: 'pick', seat: i });
    else if (striking && !game.evil!.includes(i)) act({ a: 'aim', seat: i });
  };

  return (
    <section className={`game phase-${game.phase.toLowerCase()}${chatting ? ' chatting' : ''}`}>
      <div className="hud" ref={hud}>{three && <TableTop game={game} room={room} />}</div>
      <div className="ring">
        {!three && <TableTop game={game} room={room} />}
        {room.seats.map((s, i) => {
          // Your own seat is always nearest to you.
          const turnBy = (i - Math.max(you, 0) + room.seats.length) / room.seats.length;
          const e = emotes.find((x) => x.seat === i);
          const vote = game.phase === 'VOTE_RESULT' ? game.proposals.at(-1)! : null;
          const isEvil = game.phase === 'ASSASSIN' && game.evil!.includes(i);
          const can = pointing ? i !== you : picking || (striking && !isEvil);
          const marks = [
            game.leader === i && t('seat.leader'), team.includes(i) && t('seat.onTeam'), !s.online && t('seat.offline'), s.auto && t('seat.auto'), s.away && t('seat.away'),
            isEvil && t('evil'), vote && (vote.missed![i] ? t('vote.missed') : t(vote.votes![i] ? 'vote.yes' : 'vote.no')),
          ].filter(Boolean).join(', ');
          return (
            <button key={s.helm} ref={seatRef(i)} type="button" disabled={!can} onClick={() => tap(i)}
              aria-pressed={picking ? game.team.includes(i) : striking ? game.target === i : undefined}
              aria-label={`${s.name}${marks ? `: ${marks}` : ''}`}
              className={['seat', team.includes(i) && 'on-team', game.leader === i && 'leader', i === you && 'you', !s.online && 'off', isEvil && 'evil', game.target === i && 'aimed', can && 'can'].filter(Boolean).join(' ')}
              style={{ ['--cloak' as string]: CLOAK[s.helm], ['--x' as string]: Math.sin(-turnBy * 2 * Math.PI).toFixed(4), ['--y' as string]: Math.cos(turnBy * 2 * Math.PI).toFixed(4) }}>
              <span className="helm-wrap">
                <HelmArt helm={s.helm} size={60} dim={!s.online} />
                {game.leader === i && <span className="mark lead"><Candle size={18} /></span>}
                {team.includes(i) && <span className="mark team"><Lantern size={18} /></span>}
                {!s.online && <span className="mark lost"><Bolt size={16} /></span>}
                {vote && <span className={`mark vote ${vote.votes![i] ? 'ok' : 'bad'}`}>{vote.votes![i] ? <SealYes size={24} /> : <SealNo size={24} />}</span>}
                {(game.phase === 'VOTE' || game.phase === 'ROLES') && game.done!.includes(i) && <span className="mark done"><Check size={16} /></span>}
                {e && <span className="gesture" key={e.id}><EmoteIcon e={e.e} size={26} />{e.at >= 0 && <b style={{ color: CLOAK[room.seats[e.at]!.helm] }}>{room.seats[e.at]!.name}</b>}</span>}
              </span>
              <span className="name">{three && vote && <span className={`cast ${vote.votes![i] ? 'ok' : 'bad'}`}>{vote.votes![i] ? <SealYes size={18} /> : <SealNo size={18} />}</span>}{three ? game.leader === i && <Candle size={15} /> : room.host === i && <Crown size={13} />}{s.name}{three && (s.auto || s.away || s.bot) && <small>{t(s.auto ? 'seat.auto' : s.bot ? 'lobby.bot' : 'seat.away')}</small>}{three && (game.phase === 'VOTE' || game.phase === 'ROLES') && game.done!.includes(i) && <Check size={14} />}</span>
              {!three && (s.auto || s.away || s.bot) && <small>{t(s.auto ? 'seat.auto' : s.bot ? 'lobby.bot' : 'seat.away')}</small>}
            </button>
          );
        })}
      </div>

      <Bubbles flat={!three} />

      <div className="foot" ref={foot}>
      <div className={`dock${turn ? ' mine' : ''}`}>
        <ActionPanel key={game.step} state={state} game={game} />
        {three && (picking || striking || pointing) && (
          <div className="names" role="group">{room.seats.map((s, i) => (striking && game.evil!.includes(i)) || (pointing && i === you) ? null
            : <button key={i} aria-pressed={striking ? game.target === i : !pointing && game.team.includes(i)} style={{ color: CLOAK[s.helm] }} onClick={() => tap(i)}>{s.name}</button>)}</div>
        )}
      </div>

      <div className="tools">
        <button className="tool" onClick={() => setBook(true)}><Book /> <span>{t('notebook')}</span></button>
        {you === room.host && <button className="tool" aria-expanded={hostMenu} onClick={() => setHostMenu(!hostMenu)}><Crown /> <span>{t('host')}</span></button>}
        <ChatButton open={chatting} onOpen={() => setChatting(true)} />
        {you >= 0 && (
          <div className="emotes" role="group" aria-label={pointing ? t('emote.pick') : undefined}>
            {pointing ? <button className="tool" onClick={() => setPointing(false)}>{t('emote.pick')} ×</button>
              : EMOTES.map((e) => <button key={e} className="icon" title={t(`emote.${e}`)} aria-label={t(`emote.${e}`)} onClick={() => (e === 'point' ? setPointing(true) : emote(e))}><EmoteIcon e={e} /></button>)}
          </div>
        )}
      </div>
      {hostMenu && you === room.host && <HostMenu room={room} you={you} />}
      </div>
      {chatting && <GameChat box={talk} room={room} canTalk={you >= 0} turn={turn ? game.phase : null} onClose={() => setChatting(false)} />}
      {book && <Notebook game={game} seats={room.seats} onClose={() => setBook(false)} />}
    </section>
  );
}

function TableTop({ game, room }: { game: GameJ; room: RoomJ }) {
  const q = game.quest;
  return (
    <div className="table-top">
      <div className="swords">
        {game.sizes.map((n, i) => {
          const done = game.quests[i];
          const state = done ? (done.success ? 'won' : 'lost') : i === q ? 'now' : 'idle';
          return (
            <span key={i} className={`blade ${state}`} title={`${t('quest.n', { n: i + 1 })}: ${t('quest.size', { n })}`}>
              <Sword state={state} /><b>{n}{game.needs[i]! > 1 && <i aria-label={t('quest.two')}>×2</i>}</b>
            </span>
          );
        })}
      </div>
      <p className="quest-now">{t('quest.n', { n: q + 1 })}, {t('quest.size', { n: game.sizes[q]! }).toLowerCase()}{game.needs[q]! > 1 && <small>{t('quest.two')}</small>}</p>
      <p className={`rejects${game.rejects >= 4 ? ' danger' : ''}`}>
        <span className="pips" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i < game.rejects ? 'on' : ''} />)}</span>
        {game.rejects >= 4 && game.phase !== 'VOTE_RESULT' ? t('rejects.last') : t('rejects', { n: game.rejects })}
      </p>
      <Clock room={room} step={game.step} />
    </div>
  );
}

function Clock({ room, step }: { room: RoomJ; step: number }) {
  const { at } = useStore();
  const [, redraw] = useState(0);
  useEffect(() => { const id = setInterval(() => redraw((x) => x + 1), 250); return () => clearInterval(id); }, [step]);
  const c = room.clock;
  if (!c) return null;
  if (c.paused) return <p className="clock still">{t('paused')}</p>;
  if (c.left < 0) return null;
  const left = c.waiting ? c.left : Math.max(0, c.left - (Date.now() - at));
  const secs = Math.ceil(left / 1000);
  return (
    <p className={`clock${secs <= 10 && !c.waiting ? ' soon' : ''}`} role="timer">
      <span>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>
      <i style={{ transform: `scaleX(${c.total > 0 ? left / c.total : 0})` }} />
      {c.waiting && <small>{t('waiting')}</small>}
    </p>
  );
}

function HostMenu({ room, you }: { room: RoomJ; you: number }) {
  const [sure, setSure] = useState(false);
  const gone = useMemo(() => room.seats.map((s, i) => ({ s, i })).filter(({ s, i }) => i !== you && !s.bot && !s.auto && (!s.online || s.away)), [room, you]);
  return (
    <div className="host-menu panel">
      <div className="row wrap">
        <button onClick={() => send({ t: 'pause', on: !room.clock?.paused })}>{t(room.clock?.paused ? 'host.resume' : 'host.pause')}</button>
        <button onClick={() => send({ t: 'extend' })} disabled={(room.clock?.left ?? -1) < 0}>{t('host.extend')}</button>
        <button onClick={() => send({ t: 'chatOn', on: !room.chatOn })}>{t(room.chatOn ? 'host.chatOff' : 'host.chatOn')}</button>
        <button className="danger" onClick={() => (sure ? send({ t: 'end' }) : setSure(true))}>{t(sure ? 'host.endSure' : 'host.end')}</button>
      </div>
      {gone.map(({ s, i }) => <button key={i} onClick={() => send({ t: 'hold', seat: i })}>{t('host.hold', { name: s.name })}</button>)}
      <p className="hint">{t('host.holdHint')}</p>
    </div>
  );
}

function useCues(game: GameJ, turn: boolean) {
  const last = useRef({ step: -1, turn: false });
  useEffect(() => {
    const before = last.current;
    last.current = { step: game.step, turn };
    if (before.step === -1) return;
    if (before.step !== game.step) {
      if (game.phase === 'VOTE_RESULT') play('flip');
      else if (game.phase === 'QUEST_RESULT') play(game.quests.at(-1)!.success ? 'success' : 'fail');
      else if (game.phase === 'OVER') play('end');
    }
    if (turn && (!before.turn || before.step !== game.step)) play('turn');
  }, [game, turn]);
}
