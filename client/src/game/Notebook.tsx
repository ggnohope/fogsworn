import { CLOAK } from '../art/Helm';
import { SealNo, SealYes } from '../art/icons';
import { roleName, t } from '../shared/i18n';
import { EVIL_ROLES, type GameJ, type SeatJ } from '../shared/types';
import { Modal } from '../ui';
import RoleCard from './RoleCard';

export default function Notebook({ game, seats, onClose }: { game: GameJ; seats: SeatJ[]; onClose: () => void }) {
  return (
    <Modal title={t('notebook')} onClose={onClose}>
      {game.me && !game.roles && <RoleCard me={game.me} seats={seats} />}
      <h3>{t('note.inPlay')}</h3>
      <p className="chips">{game.inPlay.map((r, i) => <span key={i} className={EVIL_ROLES.includes(r) ? 'chip evil' : 'chip good'}>{roleName(r)}</span>)}</p>
      <History game={game} seats={seats} />
    </Modal>
  );
}

/** Every proposal and how each player voted: the public record of the game. */
export function History({ game, seats }: { game: GameJ; seats: SeatJ[] }) {
  const past = game.proposals.filter((p) => p.votes);
  if (!past.length) return <p className="hint">{t('note.none')}</p>;
  const name = (i: number) => <span style={{ color: CLOAK[seats[i]!.helm] }}>{seats[i]!.name}</span>;
  return (
    <>
      {game.sizes.map((_, q) => {
        const rows = past.filter((p) => p.quest === q);
        const done = game.quests[q];
        if (!rows.length) return null;
        return (
          <section key={q} className="record">
            <h3>{t('quest.n', { n: q + 1 })}{done && <span className={done.success ? 'ok' : 'bad'}> {t(done.success ? 'card.yes' : 'card.no')}{done.fails > 0 && ` (${t('card.no')} ×${done.fails})`}</span>}</h3>
            {done?.failers && done.failers.length > 0 && <p className="hint">{t('over.failed', { names: done.failers.map((i) => seats[i]!.name).join(', ') })}</p>}
            <div className="scroll"><table>
              <thead><tr><th>{t('note.leader')}</th><th>{t('note.team')}</th><th>{t('note.votes')}</th></tr></thead>
              <tbody>{rows.map((p, i) => (
                <tr key={i} className={p.approved ? 'passed' : ''}>
                  <td>{name(p.leader)}</td>
                  <td>{p.team.map((s, k) => <span key={s}>{k > 0 && ', '}{name(s)}</span>)}</td>
                  <td className="votes">{p.votes!.map((v, s) => (
                    <span key={s} className={v ? 'ok' : 'bad'} title={`${seats[s]!.name}: ${p.missed![s] ? t('vote.missed') : t(v ? 'vote.yes' : 'vote.no')}`}>
                      {v ? <SealYes size={15} /> : <SealNo size={15} />}{seats[s]!.name}
                    </span>
                  ))}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </section>
        );
      })}
    </>
  );
}
