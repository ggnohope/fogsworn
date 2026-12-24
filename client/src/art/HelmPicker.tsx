import HelmArt from './Helm';
import { t } from '../shared/i18n';
import { HELMS, type Helm } from '../shared/types';

export default function HelmPicker({ value, taken = [], onPick }: { value: Helm; taken?: Helm[]; onPick: (h: Helm) => void }) {
  return (
    <div className="helms">
      {HELMS.map((h) => (
        <button key={h} type="button" className="helm-pick" aria-pressed={h === value} aria-label={t(`helm.${h}`)} title={t(`helm.${h}`)}
          disabled={h !== value && taken.includes(h)} onClick={() => onPick(h)}>
          <HelmArt helm={h} size={44} />
        </button>
      ))}
    </div>
  );
}
