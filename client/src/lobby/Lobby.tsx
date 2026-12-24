import { useEffect, useRef, useState } from 'react';
import HelmArt, { CLOAK } from '../art/Helm';
import HelmPicker from '../art/HelmPicker';
import { Check, Crown, Emblem } from '../art/icons';
import { roleName, t, type Key } from '../shared/i18n';
import { changeSettings, pickHelm, savedHelm, send } from '../shared/net';
import { seatRef, useFreeSpace, useStage } from '../scene/Stage';
import { EVIL_ROLES, HELMS, type RoleId, type SettingsJ, type StateMsg } from '../shared/types';

const OPTIONAL: RoleId[] = ['PERCIVAL', 'MORGANA', 'MORDRED', 'OBERON'];
const CLOCKS: { k: 'reveal' | 'discuss' | 'vote' | 'quest' | 'strike'; min: number; max: number; step: number }[] = [
  { k: 'reveal', min: 10, max: 60, step: 5 },
  { k: 'discuss', min: 60, max: 300, step: 30 },
  { k: 'vote', min: 10, max: 60, step: 5 },
  { k: 'quest', min: 10, max: 40, step: 5 },
  { k: 'strike', min: 60, max: 180, step: 30 },
];

export default function Lobby({ state }: { state: StateMsg }) {
  const { room, you } = state;
  const me = you >= 0 ? room.seats[you] : undefined;
  const host = you >= 0 && you === room.host;
  const [copied, setCopied] = useState(false);
  const stage = useStage(), three = stage === 'on' || stage === 'loading', head = useRef<HTMLDivElement>(null), rest = useRef<HTMLDivElement>(null);
  useFreeSpace(head, rest, true);
  const link = `${location.origin}/?room=${room.code}`;
  const waiting = room.seats.filter((s, i) => i !== room.host && !s.ready);
  const count = room.seats.length;
  const taken = room.seats.map((s) => s.helm);

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); } catch { prompt(t('lobby.copy'), link); return; }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="lobby">
      <div className="lobby-head" ref={head}>
        <div><h1>{t('lobby.title', { code: room.code })}</h1><p className="hint">{t('lobby.count', { n: count })}</p></div>
        <div className="row wrap">
          <button className="primary" onClick={copy}>{t(copied ? 'lobby.copied' : 'lobby.copy')}</button>
          {room.settings.call && <a className="button" href={room.settings.call} target="_blank" rel="noopener noreferrer">{t('lobby.callOpen')}</a>}
        </div>
      </div>

      {three && <><div className="window" /><div className="tags" aria-hidden="true">{room.seats.map((s, i) => <span key={s.helm} ref={seatRef(i)} className={`seat${i === you ? ' you' : ''}`} style={{ ['--cloak' as string]: CLOAK[s.helm] }}><span className="name">{i === room.host && <Crown size={14} />}{s.name}{(s.ready || s.bot) && i !== room.host && <Check size={14} />}</span></span>)}</div></>}
      <div className="rest" ref={rest}>
      <ol className="chairs">
        {room.seats.map((s, i) => (
          <li key={s.helm} className={`chair${s.online ? '' : ' off'}`} style={{ ['--cloak' as string]: CLOAK[s.helm] }}>
            <HelmArt helm={s.helm} size={56} />
            <strong>{s.name}</strong>
            <span className="status">
              {i === room.host ? <><Crown size={16} /> {t('lobby.host')}</> : s.bot ? t('lobby.bot') : !s.online ? t('seat.offline') : s.ready ? <><Check size={16} /> {t('lobby.ready')}</> : t('lobby.notReady')}
              {i === you && ` (${t('lobby.you')})`}
            </span>
            {host && (
              <span className="chair-tools">
                <button className="tiny" disabled={i === 0} aria-label={`${t('lobby.left')}: ${s.name}`} title={t('lobby.left')} onClick={() => send({ t: 'move', from: i, to: i - 1 })}>‹</button>
                <button className="tiny" disabled={i === count - 1} aria-label={`${t('lobby.right')}: ${s.name}`} title={t('lobby.right')} onClick={() => send({ t: 'move', from: i, to: i + 1 })}>›</button>
                {i !== you && !s.bot && <button className="tiny" aria-label={`${t('lobby.makeHost')}: ${s.name}`} title={t('lobby.makeHost')} onClick={() => send({ t: 'host', seat: i })}><Crown size={14} /></button>}
                {i !== you && <button className="tiny" aria-label={`${t('lobby.remove')}: ${s.name}`} title={t('lobby.remove')} onClick={() => send({ t: 'kick', seat: i })}>×</button>}
              </span>
            )}
          </li>
        ))}
        {Array.from({ length: Math.max(0, 5 - count) }, (_, i) => <li key={`empty${i}`} className="chair empty" aria-hidden="true" />)}
      </ol>
      {room.watchers.length > 0 && <p className="hint">{t('lobby.watchers', { names: room.watchers.join(', ') || '?' })}</p>}

      <div className="actions">
        {!me && !room.locked && count < 10 && <button className="primary" onClick={() => send({ t: 'sit', helm: savedHelm() ?? HELMS[0] })}>{t('lobby.sit')}</button>}
        {me && !host && <button className={me.ready ? '' : 'primary'} onClick={() => send({ t: 'ready', on: !me.ready })}>{t(me.ready ? 'lobby.cancelReady' : 'lobby.imReady')}</button>}
        {host && <button className="primary" disabled={count < 5 || waiting.length > 0} onClick={() => send({ t: 'start' })}>{t('lobby.start')}</button>}
        {host && count < 10 && <button onClick={() => send({ t: 'bot' })}>{t('lobby.addBot')}</button>}
        {host && <button className="quiet" onClick={() => send({ t: 'lock', on: !room.locked })}>{t(room.locked ? 'lobby.unlock' : 'lobby.lock')}</button>}
        <p className="hint">{waiting.length > 0 ? t('lobby.waitReady', { names: waiting.map((s) => s.name).join(', ') }) : !host && t('lobby.waitHost')}</p>
      </div>

      <div className="columns">
        {me && <fieldset className="panel"><legend>{t('lobby.yourHelm')}</legend><HelmPicker value={me.helm} taken={taken} onPick={pickHelm} /></fieldset>}
        <RoleSettings state={state} host={host} />
        <ClockSettings s={room.settings} host={host} />
        <Chat state={state} canTalk={!!me} />
      </div>
      </div>
    </section>
  );
}

function RoleSettings({ state, host }: { state: StateMsg; host: boolean }) {
  const s = state.room.settings;
  const count = state.room.seats.length;
  const on = state.room.suggested;
  const toggle = (r: RoleId) => changeSettings({ ...s, auto: false, extra: on.includes(r) ? on.filter((x) => x !== r) : [...on, r] });
  return (
    <fieldset className="panel">
      <legend>{t('lobby.roles')}</legend>
      <label className="check"><input type="checkbox" checked={s.auto} disabled={!host} onChange={(e) => changeSettings({ ...s, auto: e.target.checked, extra: on })} /> {t('lobby.auto', { n: Math.min(10, Math.max(5, count)) })}</label>
      <ul className="role-list">
        {(['MERLIN', 'ASSASSIN'] as RoleId[]).map((r) => <li key={r} className={EVIL_ROLES.includes(r) ? 'evil' : 'good'}><Emblem role={r} size={30} /><span>{roleName(r)}</span><small>{t('lobby.always')}</small></li>)}
        {OPTIONAL.map((r) => (
          <li key={r} className={EVIL_ROLES.includes(r) ? 'evil' : 'good'}>
            <Emblem role={r} size={30} />
            <label className="check"><span>{roleName(r)}</span><input type="checkbox" checked={on.includes(r)} disabled={!host} onChange={() => toggle(r)} /></label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

function ClockSettings({ s, host }: { s: SettingsJ; host: boolean }) {
  const [call, setCall] = useState(s.call);
  useEffect(() => setCall(s.call), [s.call]);
  return (
    <fieldset className="panel">
      <legend>{t('lobby.clocks')}</legend>
      {CLOCKS.map(({ k, min, max, step }) => (
        <label className="slider" key={k}>
          <span>{t(`clock.${k}` as Key)}</span>
          <input type="range" min={min} max={k === 'discuss' ? max + step : max} step={step} disabled={!host} value={k === 'discuss' && s[k] === 0 ? max + step : s[k]}
            onChange={(e) => { const v = Number(e.target.value); changeSettings({ ...s, [k]: v > max ? 0 : v }); }} />
          <output>{s[k] === 0 ? t('lobby.noClock') : s[k]}</output>
        </label>
      ))}
      {host && (
        <label className="field">{t('lobby.call')}
          <input type="url" value={call} placeholder={t('lobby.callHint')} onChange={(e) => setCall(e.target.value)} onBlur={() => changeSettings({ ...s, call: call.trim() })} />
        </label>
      )}
    </fieldset>
  );
}

export function Chat({ state, canTalk }: { state: StateMsg; canTalk: boolean }) {
  const [text, setText] = useState('');
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.scrollTo(0, list.current.scrollHeight); }, [state.chat.length]);
  return (
    <section className="panel chat" aria-label={t('lobby.chat')}>
      <h2>{t('lobby.chat')}</h2>
      <ul ref={list}>{state.chat.map((c) => <li key={c.id}><b style={{ color: CLOAK[c.helm] }}>{c.name}</b> {c.text}</li>)}</ul>
      {canTalk && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send({ t: 'chat', text }); setText(''); }}>
          <input aria-label={t('lobby.say')} placeholder={t('lobby.say')} maxLength={240} value={text} onChange={(e) => setText(e.target.value)} />
          <button disabled={!text.trim()}>{t('lobby.send')}</button>
        </form>
      )}
    </section>
  );
}
