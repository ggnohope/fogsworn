import { useEffect, useState } from 'react';
import Home from './home/Home';
import Lobby from './lobby/Lobby';
import GameScreen from './game/GameScreen';
import Rules from './rules/Rules';
import Settings from './settings/Settings';
import { errorText, setLang, t, useLang } from './shared/i18n';
import { clearError, leaveRoom, playHere, useStore } from './shared/net';
import { useAmbience } from './shared/ambience';
import { toggleMute, useMuted } from './shared/sound';
import { Door, Eye, Help, Sound, Tune } from './art/icons';
import FilmFrame from './scene/FilmFrame';
import { usePlayback } from './scene/playback';
import Stage, { preloadStage, togglePov, usePov, useStage } from './scene/Stage';

export default function App() {
  const lang = useLang();
  const muted = useMuted();
  const { connected, error, replaced, at } = useStore();
  const { state, film } = usePlayback(); // the newest state, or the one before while its cutscene plays
  useAmbience(state, film !== null, at);
  const [rules, setRules] = useState(false);
  const [settings, setSettings] = useState(false);
  const playing = !!state?.game;
  const stage = useStage(), pov = usePov();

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
    <div className={`app${playing ? ' playing' : ''}${state ? ` room${stage === 'on' ? ' lit' : stage === 'failed' ? ' failed' : ''}` : ''}${film !== null ? ' filming' : ''}`}>
      {state && <Stage state={state} />}
      <div className="fog" aria-hidden="true"><i /><i /><i /></div>
      <header className="topbar">
        <span className="wordmark">Fogsworn</span>
        <nav>
          <button className="icon" onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')} title={t('switchLang')} aria-label={t('switchLang')}>{lang === 'vi' ? 'EN' : 'VI'}</button>
          {playing && stage !== 'failed' && state.game!.phase !== 'OVER' && state.you >= 0 && <button className="icon" aria-pressed={pov === 'first'} onClick={() => { setTip(pov !== 'first'); togglePov(); }} title={t(pov === 'first' ? 'pov.third' : 'pov.first')} aria-label={t(pov === 'first' ? 'pov.third' : 'pov.first')}><Eye /></button>}
          <button className="icon" onClick={toggleMute} title={t(muted ? 'unmute' : 'mute')} aria-label={t(muted ? 'unmute' : 'mute')}><Sound off={muted} /></button>
          <button className="icon" onClick={() => setSettings(true)} title={t('settings')} aria-label={t('settings')}><Tune /></button>
          <button className="icon" onClick={() => setRules(true)} title={t('rules')} aria-label={t('rules')}><Help /></button>
          {state && <button className="icon" onClick={leaveRoom} title={t('leave')} aria-label={t('leave')}><Door /></button>}
        </nav>
      </header>
      <main>
        {!state ? <Home connected={connected} /> : state.game ? <GameScreen state={state} game={state.game} /> : <Lobby state={state} />}
      </main>
      <FilmFrame />
      {rules && <Rules onClose={() => setRules(false)} />}
      {settings && <Settings onClose={() => setSettings(false)} />}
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
