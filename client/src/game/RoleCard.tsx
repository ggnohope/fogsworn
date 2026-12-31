import { useEffect } from 'react';
import HelmArt, { CLOAK } from '../art/Helm';
import { Emblem } from '../art/icons';
import { roleName, t } from '../shared/i18n';
import type { MeJ, SeatJ } from '../shared/types';
import { dim } from '../scene/Stage';
import { useHold } from '../ui';

/** Your secret, face down until you hold it: safe to leave open while someone looks at the screen. */
export default function RoleCard({ me, seats, night = false }: { me: MeJ; seats: SeatJ[]; /** The table goes dark with it. */ night?: boolean }) {
  const { held, bind } = useHold();
  useEffect(() => { if (!held || !night) return; dim(true); return () => dim(false); }, [held, night]);
  const seen = me.evil.length ? me.evil : me.maybeMerlin;
  const label = me.evil.length ? (me.role === 'MERLIN' ? 'see.evil' : 'see.mates') : me.maybeMerlin.length > 1 ? 'see.maybe' : 'see.merlin';
  return (
    <button type="button" className={`role-card${held ? ` open ${me.side === 'GOOD' ? 'good' : 'evil'}` : ''}`} {...bind}>
      {held ? (
        <>
          <Emblem role={me.role} size={76} />
          <strong>{roleName(me.role)}</strong>
          <em>{t(me.side === 'GOOD' ? 'good' : 'evil')}</em>
          <span className="role-do">{t(`do.${me.role}`)}</span>
          {seen.length > 0 && (
            <span className="seen"><small>{t(label)}</small>
              {seen.map((i) => <span key={i} className="who" style={{ color: CLOAK[seats[i]!.helm] }}><HelmArt helm={seats[i]!.helm} size={26} />{seats[i]!.name}</span>)}
            </span>
          )}
        </>
      ) : <span className="face-down">{t('hold.card')}</span>}
    </button>
  );
}
