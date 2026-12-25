import { t } from '../shared/i18n';
import { useStage } from './Stage';

/** Says why there is no table to look at. Loading the page again keeps the seat and gives the graphics a fresh start. */
export default function NoStage() {
  if (useStage() !== 'failed') return null;
  return (
    <div className="no-3d panel" role="status">
      <p><strong>{t('no3d.title')}</strong><span className="hint">{t('no3d.play')}</span></p>
      <button onClick={() => location.reload()}>{t('no3d.retry')}</button>
    </div>
  );
}
