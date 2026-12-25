import { useEffect, useRef, useState, type RefObject } from 'react';
import { Talk } from '../art/icons';
import { t } from '../shared/i18n';
import { useStore } from '../shared/net';
import type { Phase, RoomJ } from '../shared/types';
import Conversation from './Conversation';

const KEY = 'fs.chat';
/** On a phone the chat is a sheet over the buttons; on a computer it stands beside them. */
const sheet = () => matchMedia('(max-width: 899px), (max-height: 500px)').matches;

let byHand = false;

/** Remembered on a computer. On a phone every game starts with the whole table in sight. */
export function useChatOpen(): [boolean, (on: boolean) => void] {
  const [open, setOpen] = useState(() => { try { return !sheet() && localStorage.getItem(KEY) === '1'; } catch { return false; } });
  return [open, (on) => { byHand = on; setOpen(on); if (!sheet()) try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage unavailable */ } }];
}

export function ChatButton({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const { chat, read } = useStore();
  const unread = open ? 0 : chat.filter((c) => c.id > read).length;
  const label = unread ? `${t('lobby.chat')}, ${t('chat.unread', { n: unread })}` : t('lobby.chat');
  return (
    <button className="tool chat-button" aria-expanded={open} aria-label={label} title={label} onClick={onOpen}>
      <Talk /> <span>{t('lobby.chat')}</span>{unread > 0 && <b className="count">{unread > 99 ? '99+' : unread}</b>}
    </button>
  );
}

type Turn = Extract<Phase, 'ROLES' | 'TEAM' | 'VOTE' | 'QUEST' | 'ASSASSIN'>;

export default function GameChat({ box, room, canTalk, turn, onClose }: { box: RefObject<HTMLElement>; room: RoomJ; canTalk: boolean; turn: Phase | null; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const over = sheet();

  // Opened by the player just now: write at once, or read first on a phone.
  useEffect(() => {
    if (byHand && matchMedia('(pointer: fine)').matches) input.current?.focus();
    byHand = false;
  }, []);

  /** Somebody using the keyboard finds the focus on the button that opened the chat. */
  const close = (keyboard: boolean) => {
    onClose();
    if (keyboard) requestAnimationFrame(() => document.querySelector<HTMLElement>('.chat-button')?.focus({ preventScroll: true }));
  };

  // A phone's keyboard lies over the page: lift the sheet onto it.
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const fit = () => {
      const keyboard = v.scale > 1.01 ? 0 : Math.max(0, innerHeight - v.height - v.offsetTop);
      box.current?.style.setProperty('--keyboard', `${Math.round(keyboard)}px`);
      box.current?.style.setProperty('--seen', `${Math.round(v.scale > 1.01 ? innerHeight : v.height)}px`);
      if (keyboard > 80 && scrollY) scrollTo(0, 0); // some phones push the page up as well, and the clock out of sight
    };
    fit();
    v.addEventListener('resize', fit);
    v.addEventListener('scroll', fit);
    return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit); };
  }, [box]);

  return (
    <section className="talk" ref={box} aria-label={t('lobby.chat')} onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) { e.stopPropagation(); close(true); } }}>
      <header><h2>{t('lobby.chat')}</h2><button className="quiet" onClick={(e) => close(e.detail === 0)}>{t('close')}</button></header>
      {turn && (over ? <button className="nudge" onClick={() => close(false)}>{t(`nudge.${turn as Turn}`)}</button> : <p className="nudge" role="status">{t(`nudge.${turn as Turn}`)}</p>)}
      <Conversation input={input} closed={!canTalk ? t('chat.watch') : !room.chatOn ? t('chat.off') : null} />
    </section>
  );
}
