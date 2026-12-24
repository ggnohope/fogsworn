import { useEffect, useState } from 'react';
import Home from './home/Home';
import Lobby from './lobby/Lobby';
import GameScreen from './game/GameScreen';
import Rules from './rules/Rules';
import { errorText, setLang, t, useLang } from './shared/i18n';
import { clearError, leaveRoom, playHere, useStore } from './shared/net';
import { toggleMute, useMuted } from './shared/sound';
import { Door, Eye, Help, Sound } from './art/icons';
import Stage, { preloadStage, togglePov, toggleStage, usePov, useStage } from './scene/Stage';

export default function App() {
  const lang = useLang();
  const muted = useMuted();
  const { connected, state, error, replaced } = useStore();
  const [rules, setRules] = useState(false);
  const playing = !!state?.game;
  const stage = useStage(), pov = usePov();
  const three = !!state && (stage === 'on' || stage === 'loading');

  useEffect(preloadStage, []);
  const [tip, setTip] = useState(false);
  useEffect(() => {
    if (!tip) return;
    const timer = setTimeout(() => setTip(false), 4000);
    return () => clearTimeout(timer);
  }, [tip]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(clearError, 5000);
    return () => clearTimeout(timer);
  }, [error]);

  return (
    <div className={`app${playing ? ' playing' : ''}${three ? ' three' : ''}${three && stage === 'on' ? ' lit' : ''}`}>
      {three && <Stage state={state} />}
      <div className="fog" aria-hidden="true"><i /><i /><i /></div>
      <header className="topbar">
        <span className="wordmark">Fogsworn</span>
        <nav>
          <button className="icon" onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')} title={t('switchLang')} aria-label={t('switchLang')}>{lang === 'vi' ? 'EN' : 'VI'}</button>
          {three && playing && state.game!.phase !== 'OVER' && state.you >= 0 && <button className="icon" aria-pressed={pov === 'first'} onClick={() => { setTip(pov !== 'first'); togglePov(); }} title={t(pov === 'first' ? 'pov.third' : 'pov.first')} aria-label={t(pov === 'first' ? 'pov.third' : 'pov.first')}><Eye /></button>}
          {state && <button className="icon" aria-pressed={three} onClick={toggleStage} title={t(three ? 'flat' : 'three')} aria-label={t(three ? 'flat' : 'three')}>3D</button>}
          <button className="icon" onClick={toggleMute} title={t(muted ? 'unmute' : 'mute')} aria-label={t(muted ? 'unmute' : 'mute')}><Sound off={muted} /></button>
          <button className="icon" onClick={() => setRules(true)} title={t('rules')} aria-label={t('rules')}><Help /></button>
          {state && <button className="icon" onClick={leaveRoom} title={t('leave')} aria-label={t('leave')}><Door /></button>}
        </nav>
      </header>
      <main>
        {!state ? <Home connected={connected} /> : state.game ? <GameScreen state={state} game={state.game} /> : <Lobby state={state} />}
      </main>
      {rules && <Rules onClose={() => setRules(false)} />}
      {state && !connected && !replaced && <div className="toast" role="status">{t('offline')}</div>}
      {tip && !error && <div className="toast" role="status">{t('pov.tip')}</div>}
      {error && <div className="toast" role="alert" key={error.id}>{errorText(error.code)}</div>}
      {replaced && (
        <div className="veil"><div className="modal small" role="alertdialog" aria-label={t('replaced')}>
          <p>{t('replaced')}</p><button className="primary" onClick={playHere}>{t('playHere')}</button>
        </div></div>
      )}
    </div>
  );
}
