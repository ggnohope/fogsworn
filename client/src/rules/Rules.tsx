import { Emblem } from '../art/icons';
import { roleName, t } from '../shared/i18n';
import { EVIL_ROLES, type RoleId } from '../shared/types';
import { Modal } from '../ui';

const ROLES: RoleId[] = ['MERLIN', 'PERCIVAL', 'KNIGHT', 'ASSASSIN', 'MORGANA', 'MORDRED', 'OBERON', 'HENCHMAN'];
/** Players, good, evil, then the size of each team. The server has the same table in Rules.java. */
const SIZES = [
  [5, 3, 2, 2, 3, 2, 3, 3], [6, 4, 2, 2, 3, 4, 3, 4], [7, 4, 3, 2, 3, 3, 4, 4],
  [8, 5, 3, 3, 4, 4, 5, 5], [9, 6, 3, 3, 4, 4, 5, 5], [10, 6, 4, 3, 4, 4, 5, 5],
];

export default function Rules({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={t('rules')} onClose={onClose}>
      <h3>{t('rule.goal')}</h3>
      <p>{t('rule.goal1')}</p><p>{t('rule.goal2')}</p>
      <h3>{t('rule.turn')}</h3>
      <ol><li>{t('rule.turn1')}</li><li>{t('rule.turn2')}</li><li>{t('rule.turn3')}</li><li>{t('rule.turn4')}</li></ol>
      <h3>{t('rule.roles')}</h3>
      <ul className="role-list wide">
        {ROLES.map((r) => <li key={r} className={EVIL_ROLES.includes(r) ? 'evil' : 'good'}><Emblem role={r} size={40} /><div><strong>{roleName(r)}</strong><p>{t(`do.${r}`)}</p></div></li>)}
      </ul>
      <h3>{t('rule.sizes')}</h3>
      <div className="scroll"><table>
        <thead><tr><th>{t('rule.players')}</th><th>{t('rule.sides')}</th>{[1, 2, 3, 4, 5].map((q) => <th key={q}>{q}</th>)}</tr></thead>
        <tbody>{SIZES.map(([n, g, e, ...q]) => <tr key={n}><td>{n}</td><td>{g} / {e}</td>{q.map((x, i) => <td key={i}>{x}{n! >= 7 && i === 3 ? '*' : ''}</td>)}</tr>)}</tbody>
      </table></div>
      <p className="hint">* {t('quest.two')}</p>
    </Modal>
  );
}
