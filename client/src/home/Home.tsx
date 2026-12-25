import { useEffect, useState } from 'react';
import HelmPicker from '../art/HelmPicker';
import { t } from '../shared/i18n';
import { createRoom, hasToken, joinRoom, roomFromUrl, savedHelm, savedName } from '../shared/net';
import { useStage } from '../scene/Stage';
import { HELMS, type Helm } from '../shared/types';

export default function Home({ connected }: { connected: boolean }) {
  const [name, setName] = useState(savedName);
  const [helm, setHelm] = useState<Helm>(() => savedHelm() ?? HELMS[Math.floor(Math.random() * HELMS.length)]!);
  const [code, setCode] = useState('');
  const [invited, setInvited] = useState(roomFromUrl);
  // Waking the server takes about a minute; after two, something else is in the way.
  const [late, setLate] = useState(false);
  useEffect(() => { setLate(false); if (connected) return; const timer = setTimeout(() => setLate(true), 120_000); return () => clearTimeout(timer); }, [connected]);
  const stage = useStage();
  const ready = connected && name.trim().length > 0;
  // Coming back to a seat needs no form: the page is already sitting down.
  if (invited && hasToken(invited)) return <p className="center-note">{t(late ? 'offlineLong' : 'offline')}</p>;

  return (
    <section className="home">
      <h1>Fogsworn</h1>
      <p className="tagline">{t('tagline')}</p>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); if (ready) invited ? joinRoom(invited, name, helm) : code.length === 5 ? joinRoom(code, name, helm) : createRoom(name, helm); }}>
        {invited && <p className="invited">{t('home.invited', { code: invited })}</p>}
        <label className="field">{t('home.name')}
          <input value={name} maxLength={14} autoComplete="nickname" autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        <fieldset><legend>{t('home.helm')}</legend><HelmPicker value={helm} onPick={setHelm} /></fieldset>
        {invited ? (
          <>
            <button className="primary" disabled={!ready}>{t('home.join')}</button>
            <button type="button" className="quiet" onClick={() => { setInvited(null); history.replaceState(null, '', location.pathname); }}>{t('home.other')}</button>
          </>
        ) : (
          <>
            <button type="button" className="primary" disabled={!ready} onClick={() => createRoom(name, helm)}>{t('home.create')}</button>
            <p className="or">{t('home.or')}</p>
            <div className="row">
              <input className="code" aria-label={t('home.code')} placeholder={t('home.code')} value={code} maxLength={5} autoCapitalize="characters" autoComplete="off"
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
              <button type="button" disabled={!ready || code.length !== 5} onClick={() => joinRoom(code, name, helm)}>{t('home.join')}</button>
            </div>
          </>
        )}
        {!connected && <p className="hint" role="status">{late ? t('offlineLong') : `${t('offline')} ${t('offlineHint')}`}</p>}
        {stage === 'failed' && <p className="hint">{t('no3d.home')}</p>}
      </form>
    </section>
  );
}
