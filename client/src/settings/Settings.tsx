import { t } from '../shared/i18n';
import { setSpeed, SPEEDS, useSpeed } from '../shared/prefs';
import { toggleAir, useAirOn } from '../shared/ambience';
import { play, setVolume, useMuted, useVolume } from '../shared/sound';
import { Modal } from '../ui';

/** Choices of this player on this device. */
export default function Settings({ onClose }: { onClose: () => void }) {
  const speed = useSpeed(), volume = useVolume(), muted = useMuted(), air = useAirOn();
  const sample = () => play('good');
  return (
    <Modal title={t('settings')} onClose={onClose}>
      <fieldset className="pick">
        <legend>{t('volume')}</legend>
        <label className="volume"><input type="range" min={0} max={100} step={5} value={muted ? 0 : volume} aria-label={t('volume')} onChange={(e) => setVolume(+e.target.value)} onPointerUp={sample} onKeyUp={sample} /><output>{muted ? 0 : volume}%</output></label>
        <label className="check"><input type="checkbox" checked={air} onChange={toggleAir} /> {t('air')}</label>
      </fieldset>
      <fieldset className="pick">
        <legend>{t('films')}</legend>
        <div className="row">{SPEEDS.map((s) => <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{t(`films.${s}`)}</button>)}</div>
        <p className="hint">{t('films.hint')}</p>
      </fieldset>
      <p className="hint">{t('settings.hint')}</p>
    </Modal>
  );
}
