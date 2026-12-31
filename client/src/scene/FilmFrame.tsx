import { useEffect, useRef } from 'react';
import { t, type Key } from '../shared/i18n';
import { skip, usePlayback } from './playback';

/** A tap this soon after a cutscene starts was meant for the button that was there before. */
const EARLY_MS = 700;

/** What lies over the picture while a cutscene plays: two dark bars, a line of text and the way out. */
export default function FilmFrame() {
  const { film, line } = usePlayback();
  const since = useRef(0);
  useEffect(() => {
    if (film === null) return;
    since.current = performance.now();
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element | null)?.closest?.('input, textarea, .talk, .modal')) return;
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); leave(); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [film]);
  const leave = () => { if (performance.now() - since.current > EARLY_MS) skip(); };
  if (film === null) return null;
  return (
    <div className="film-frame" onClick={leave}>
      <p role="status" key={line?.key}>{line && t(line.key as Key, line.vars)}</p>
      <button className="quiet" onClick={leave}>{t('film.skip')}</button>
    </div>
  );
}
