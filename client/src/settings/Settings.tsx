import { t } from '../shared/i18n';
import { setSpeed, SPEEDS, useSpeed } from '../shared/prefs';
import { Modal } from '../ui';

/** Choices of this player on this device. */
export default function Settings({ onClose }: { onClose: () => void }) {
  const speed = useSpeed();
  return (
    <Modal title={t('settings')} onClose={onClose}>
      <fieldset className="pick">
        <legend>{t('films')}</legend>
        <div className="row">{SPEEDS.map((s) => <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{t(`films.${s}`)}</button>)}</div>
        <p className="hint">{t('films.hint')}</p>
      </fieldset>
    </Modal>
  );
}
