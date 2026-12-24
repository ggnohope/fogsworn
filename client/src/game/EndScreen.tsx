import { useRef } from 'react';
import HelmArt, { CLOAK } from '../art/Helm';
import { Emblem } from '../art/icons';
import { Chat } from '../lobby/Lobby';
import { roleName, t } from '../shared/i18n';
import { send } from '../shared/net';
import { seatRef, useFreeSpace, useStage } from '../scene/Stage';
import { EVIL_ROLES, type GameJ, type StateMsg } from '../shared/types';
import { History } from './Notebook';

export default function EndScreen({ state, game }: { state: StateMsg; game: GameJ }) {
  const { room, you } = state;
  const stage = useStage(), three = stage === 'on' || stage === 'loading', head = useRef<HTMLDivElement>(null), rest = useRef<HTMLDivElement>(null);
  useFreeSpace(head, rest, true);
  const roles = game.roles!;
  const merlin = room.seats[roles.indexOf('MERLIN')]!.name;
  return (
    <section className={`end ${game.winner === 'GOOD' ? 'dawn' : game.winner === 'EVIL' ? 'dusk' : ''}`}>
      <div className="end-head" ref={head}>
      <h1>{game.winner ? t(`over.${game.winner}`) : t('over.none')}</h1>
      <p className="tagline">{t(`why.${game.reason!}`, { name: merlin })}</p>
      </div>
      {three && <><div className="window" /><div className="tags" aria-hidden="true">{room.seats.map((s, i) => <span key={s.helm} ref={seatRef(i)} className={`seat ${EVIL_ROLES.includes(roles[i]!) ? 'evil' : 'good'}`} style={{ ['--cloak' as string]: CLOAK[s.helm] }}><span className="name">{s.name}<small>{roleName(roles[i]!)}</small></span></span>)}</div></>}
      <div className="rest" ref={rest}>
      <ol className="chairs reveal">
        {room.seats.map((s, i) => {
          const evil = EVIL_ROLES.includes(roles[i]!);
          return (
            <li key={s.helm} className={`chair ${evil ? 'evil' : 'good'}`} style={{ ['--cloak' as string]: CLOAK[s.helm] }}>
              <HelmArt helm={s.helm} size={44} />
              <strong>{s.name}{i === you && ` (${t('lobby.you')})`}</strong>
              <span className="role"><Emblem role={roles[i]!} size={26} /> {roleName(roles[i]!)}</span>
              <small>{t(evil ? 'evil' : 'good')}</small>
            </li>
          );
        })}
      </ol>
      <div className="actions">
        {you === room.host ? <button className="primary" onClick={() => send({ t: 'restart' })}>{t('over.again')}</button> : <p className="hint">{t('over.wait')}</p>}
      </div>
      <div className="columns"><div className="panel"><History game={game} seats={room.seats} /></div><Chat state={state} canTalk={you >= 0} /></div>
      </div>
    </section>
  );
}
