import { useState } from 'react';
import { CLOAK } from '../art/Helm';
import { Lock, SealNo, SealYes, Sword } from '../art/icons';
import { t } from '../shared/i18n';
import { act, send } from '../shared/net';
import { play } from '../shared/sound';
import type { GameJ, StateMsg } from '../shared/types';
import RoleCard from './RoleCard';

/** One thing to do at a time. */
export default function ActionPanel({ state, game }: { state: StateMsg; game: GameJ }) {
  const { room, you } = state;
  const seats = room.seats;
  const size = game.sizes[game.quest]!;
  const names = (list: number[]) => list.map((i) => seats[i]!.name).join(', ');
  const Name = ({ i }: { i: number }) => <b style={{ color: CLOAK[seats[i]!.helm] }}>{seats[i]!.name}</b>;
  const ready = !!game.done?.includes(you);
  const [locked, setLocked] = useState(false);
  const watching = you < 0;

  switch (game.phase) {
    case 'ROLES':
      if (!game.me) return <div className="panel-in"><h2>{t('watch.title')}</h2><Claim /></div>;
      return (
        <div className="panel-in">
          <RoleCard me={game.me} seats={seats} night />
          <p className="hint">{t('hold.warn')}</p>
          {room.pin && <p className="hint">{t('roles.pin', { pin: room.pin })}</p>}
          {ready ? <p role="status">{t('roles.wait', { d: game.done!.length, n: seats.length })}</p>
            : <button className="primary" onClick={() => act({ a: 'ready' })}>{t('roles.ok')}</button>}
        </div>
      );

    case 'TEAM':
      if (game.leader === you)
        return (
          <div className="panel-in">
            <h2>{t('team.you', { n: size })}</h2>
            <button className="primary" disabled={game.team.length !== size} onClick={() => act({ a: 'propose' })}>
              {game.team.length === size ? t('team.propose') : t('team.picked', { d: game.team.length, n: size })}
            </button>
          </div>
        );
      return <div className="panel-in"><h2>{t('team.wait', { name: seats[game.leader]!.name, n: size })}</h2><p className="hint">{t('team.talk')}</p>{watching && <Claim />}</div>;

    case 'VOTE': {
      const p = game.proposals.at(-1)!;
      const mine = game.me?.vote;
      const cast = (ok: boolean) => { play('seal'); act({ a: 'vote', ok }); };
      return (
        <div className="panel-in">
          <h2>{t('vote.ask')}</h2>
          <p><Name i={p.leader} />: {p.team.map((i, k) => <span key={i}>{k > 0 && ', '}<Name i={i} /></span>)}</p>
          {!watching && (
            <div className="choices">
              <button className="choice yes" aria-pressed={mine === true} onClick={() => cast(true)}><SealYes size={34} />{t('vote.yes')}</button>
              <button className="choice no" aria-pressed={mine === false} onClick={() => cast(false)}><SealNo size={34} />{t('vote.no')}</button>
            </div>
          )}
          <p className="hint" role="status">{mine != null && `${t('vote.sent', { v: t(mine ? 'vote.yes' : 'vote.no') })} `}{t('vote.count', { d: game.done!.length, n: seats.length })}</p>
          {watching && <Claim />}
        </div>
      );
    }

    case 'VOTE_RESULT': {
      const p = game.proposals.at(-1)!;
      const yes = p.votes!.filter(Boolean).length;
      return (
        <div className="panel-in">
          <h2 className={p.approved ? 'ok' : 'bad'}>{t(p.approved ? 'vote.passed' : 'vote.failed')}</h2>
          <p>{t('vote.tally', { y: yes, n: seats.length - yes })}</p>
          <Continue />
        </div>
      );
    }

    case 'QUEST':
      if (!game.team.includes(you) || game.me?.played)
        return (
          <div className="panel-in">
            <h2>{game.me?.played ? t('card.sent') : t('card.away', { team: names(game.team) })}</h2>
            <p className="hint" role="status">{t('card.count', { d: game.cardsIn!, n: size })}</p>
            {watching && <Claim />}
          </div>
        );
      return (
        <div className="panel-in">
          <h2>{t('card.ask')}</h2>
          <div className="choices">
            <button className="card" onClick={() => { play('seal'); act({ a: 'card', ok: true }); }}><Sword state="won" size={64} />{t('card.yes')}</button>
            <button className="card" onClick={() => { if (game.me!.side === 'GOOD') setLocked(true); else { play('seal'); act({ a: 'card', ok: false }); } }}><Sword state="lost" size={64} />{t('card.no')}</button>
          </div>
          {locked && <p className="hint" role="alert"><Lock size={15} /> {t('card.locked')}</p>}
        </div>
      );

    case 'QUEST_RESULT': {
      const r = game.quests.at(-1)!;
      return (
        <div className="panel-in">
          <h2 className={r.success ? 'ok' : 'bad'}>{t(r.success ? 'result.ok' : 'result.bad')}</h2>
          <div className="flipped" aria-hidden="true">
            {r.team.map((_, i) => <span key={i} style={{ animationDelay: `${i * 0.35}s` }}><Sword state={i < r.team.length - r.fails ? 'won' : 'lost'} size={44} /></span>)}
          </div>
          <p>{r.fails ? t('result.fails', { n: r.fails }) : t('result.none')}</p>
          <Continue />
        </div>
      );
    }

    case 'ASSASSIN': {
      const aimed = game.target! >= 0 ? seats[game.target!]!.name : null;
      if (game.striker === you)
        return (
          <div className="panel-in">
            <h2>{t('strike.title')}</h2><p>{t('strike.you')}</p>
            <button className="primary blood" disabled={!aimed} onClick={() => act({ a: 'strike' })}>{aimed ? t('strike.go', { name: aimed }) : t('strike.pick')}</button>
          </div>
        );
      return (
        <div className="panel-in">
          <h2>{t('strike.title')}</h2><p>{t('strike.wait', { name: seats[game.striker!]!.name })}</p>
          {aimed ? <p role="status">{t('strike.aim', { name: aimed })}</p> : game.me?.side === 'GOOD' && <p className="hint">{t('strike.hush')}</p>}
          {watching && <Claim />}
        </div>
      );
    }
    default: return null;
  }

  function Continue() {
    return ready || watching ? <p className="hint" role="status">{t('continue.wait', { d: game.done!.length, n: seats.length })}</p>
      : <button onClick={() => act({ a: 'ready' })}>{t('continue')}</button>;
  }
}

/** A player who changed devices types the code shown with their role. */
function Claim() {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  if (!open) return <button className="quiet" onClick={() => setOpen(true)}>{t('watch.claim')}</button>;
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); send({ t: 'claim', pin }); setPin(''); }}>
      <input className="code" inputMode="numeric" autoFocus maxLength={4} aria-label={t('watch.pin')} placeholder={t('watch.pin')} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
      <button disabled={pin.length !== 4}>{t('watch.enter')}</button>
    </form>
  );
}
