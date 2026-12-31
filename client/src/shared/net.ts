import { useSyncExternalStore } from 'react';
import type { BubbleJ, ChatJ, Emote, EmoteJ, Helm, SettingsJ, StateMsg } from './types';

interface Store {
  connected: boolean;
  state: StateMsg | null;
  /** A message for the player: an error code or a notice from the table. */
  error: { code: string; id: number } | null;
  /** When the last state arrived, to run the clock between messages. */
  at: number;
  /** Gestures still showing on the table. */
  emotes: EmoteJ[];
  /** The talk at this table, oldest first, and the last line this player has seen. */
  chat: ChatJ[];
  read: number;
  bubbles: BubbleJ[];
  /** Why the last line was not sent; its text is back in the draft. */
  chatNote: { code: string; id: number } | null;
  /** The seat was opened in another tab or on another device: this page stopped reconnecting. */
  replaced: boolean;
}

const TOKENS_KEY = 'fs.tokens';
let store: Store = { connected: false, state: null, error: null, at: 0, emotes: [], chat: [], read: 0, bubbles: [], chatNote: null, replaced: false };
const listeners = new Set<() => void>();
let ws: WebSocket | null = null;
let retry = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let errorSeq = 0;
/** When the server was last heard from (pongs included) and when the current socket was opened. */
let lastHeard = 0;
let openedAt = 0;
const PING_MS = 20000;
/** Three pings without an answer: the link is dead even if the browser still says open. */
const SILENT_MS = 45000;

function set(patch: Partial<Store>) {
  store = { ...store, ...patch };
  listeners.forEach((l) => l());
}

function tokens(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(TOKENS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveToken(code: string, token: string | null) {
  const all = tokens();
  if (token) all[code] = token;
  else delete all[code];
  try {
    localStorage.setItem(TOKENS_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable */
  }
}

export function roomFromUrl(): string | null {
  return new URLSearchParams(location.search).get('room')?.toUpperCase() || null;
}

function setUrlRoom(code: string | null) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

export function hasToken(code: string) {
  return !!tokens()[code];
}

export function savedName(): string {
  try {
    return localStorage.getItem('fs.name') || '';
  } catch {
    return '';
  }
}

function rememberName(name: string) {
  try {
    localStorage.setItem('fs.name', name);
  } catch {
    /* ignore */
  }
}

export function connect() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const sock = new WebSocket(`${proto}://${location.host}/ws`);
  ws = sock;
  openedAt = Date.now();
  // Every handler checks it is still the current socket: one given up on may still fire late.
  sock.onopen = () => {
    if (ws !== sock) return;
    retry = 0;
    lastHeard = Date.now();
    set({ connected: true });
    rejoin();
  };
  sock.onmessage = (ev) => {
    if (ws !== sock) return;
    lastHeard = Date.now();
    const msg = JSON.parse(ev.data);
    if (msg.t === 'joined') {
      if (msg.token) saveToken(msg.code, msg.token);
      if (msg.code !== talkOf) { talkOf = msg.code; waiting = []; draft = ''; heard = false; set({ chat: [], read: 0, bubbles: [], chatNote: null }); }
      setUrlRoom(msg.code);
    } else if (msg.t === 'chat') {
      hear(msg);
    } else if (msg.t === 'chatlog') {
      catchUp(msg.chat);
    } else if (msg.t === 'state') {
      set({ state: msg, at: Date.now() });
    } else if (msg.t === 'emote') {
      showEmote(msg);
    } else if (msg.t === 'notice') {
      set({ error: { code: msg.code, id: ++errorSeq } });
    } else if (msg.t === 'replaced') {
      // Another tab or device has the seat now. Close this socket ourselves: a proxy can keep it open
      // well after the server let go, and anything sent on it would make us take the seat back.
      set({ replaced: true });
      sock.close();
    } else if (msg.t === 'kicked') {
      dropRoom('kicked');
    } else if (msg.t === 'error') {
      const code = roomFromUrl();
      if (msg.code === 'not_joined') {
        rejoin(); // the server lost track of this socket (a restart, a race with a reconnect): sit down again
        return;
      }
      if (store.state && (msg.code === 'no_room' || msg.code === 'room_broken' || msg.code === 'kicked')) {
        // The table is gone (the server restarted without it) or the host removed us: back to the home page.
        dropRoom(msg.code === 'no_room' ? 'room_gone' : msg.code);
        return;
      }
      if (msg.code === 'no_room' && code && !store.state) saveToken(code, null);
      if (msg.code === 'chat_fast' || msg.code === 'chat_off') {
        giveBack(waiting.splice(0, 1));
        set({ chatNote: { code: msg.code, id: ++errorSeq } });
        return;
      }
      set({ error: { code: msg.code, id: ++errorSeq } });
    }
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    set({ connected: false });
    if (store.replaced) return;
    const delay = Math.min(8000, 500 * 2 ** retry++);
    retryTimer = setTimeout(connect, delay);
  };
}

/** Sits back down (or goes on watching) at the table in the address bar on a fresh socket. */
function rejoin() {
  if (store.replaced) return; // the seat is in another tab until the player presses Play here
  const code = roomFromUrl();
  const token = code ? tokens()[code] : null;
  if (code && token) send({ t: 'join', code, token });
  else if (code && store.state) send({ t: 'join', code, name: savedName() });
}

/** Leaves the table on this page only (the server already let us go) and says why. */
function dropRoom(reason: string) {
  const code = store.state?.room.code ?? roomFromUrl();
  if (code) saveToken(code, null);
  setUrlRoom(null);
  set({ state: null, error: { code: reason, id: ++errorSeq } });
}

/** Drops the current socket, even one the browser still thinks is open, and connects again at once. */
function reconnectNow() {
  if (store.replaced) return;
  const old = ws;
  ws = null;
  if (old) {
    old.onopen = old.onmessage = old.onclose = null;
    try { old.close(); } catch { /* already closed */ }
  }
  retry = 0;
  if (store.connected) set({ connected: false });
  connect();
}

/** This page takes the seat back from the other tab or device. */
export function playHere() {
  set({ replaced: false });
  reconnectNow();
}

/**
 * Back on the page (from another app, the lock screen, a train tunnel): a phone often keeps a dead
 * socket that still says open, so ask the server and reconnect unless it answers quickly.
 */
function checkLink() {
  if (store.replaced) return;
  if (!ws || ws.readyState === WebSocket.CLOSING || ws.readyState === WebSocket.CLOSED) {
    reconnectNow();
    return;
  }
  if (ws.readyState !== WebSocket.OPEN) return;
  const asked = Date.now();
  send({ t: 'ping' });
  setTimeout(() => {
    if (ws && ws.readyState === WebSocket.OPEN && lastHeard < asked) reconnectNow();
  }, 4000);
}

setInterval(() => send({ t: 'ping' }), PING_MS);
setInterval(() => {
  if (!ws) return;
  const now = Date.now();
  if (ws.readyState === WebSocket.OPEN && now - lastHeard > SILENT_MS) reconnectNow();
  else if (ws.readyState === WebSocket.CONNECTING && now - openedAt > 10000) reconnectNow();
}, 5000);
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkLink(); });
  window.addEventListener('online', checkLink);
  window.addEventListener('pageshow', (e) => { if (e.persisted) checkLink(); });
}

export function send(msg: Record<string, unknown>) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

export function act(a: Record<string, unknown>) {
  send({ t: 'act', a });
}

// ---------------------------------------------------------------- the talk

/** What is being typed. It outlives the panel, so closing it or a new phase never loses a word. */
let draft = '';
export const getDraft = () => draft;
export const setDraft = (text: string) => { draft = text; };
/** The room the talk belongs to, and the lines sent but not heard back yet, in order. */
let talkOf = '';
let waiting: string[] = [];
/** Has this page seen this room's talk before? */
let heard = false;
const KEPT = 200;

/** Sends a line. False when the link is down: then the text stays where it is. */
export function say(text: string): boolean {
  const line = text.trim();
  if (!line || !ws || ws.readyState !== WebSocket.OPEN) return false;
  waiting.push(line);
  if (store.chatNote) set({ chatNote: null });
  send({ t: 'chat', text: line });
  return true;
}

function giveBack(lines: string[]) {
  if (lines.length) draft = [...lines, draft].filter(Boolean).join(' ').slice(0, 240);
}

function hear({ seat, ...line }: ChatJ & { seat: number }) {
  if (seat === store.state?.you) waiting.shift();
  const { id, name, helm, text } = line;
  if (id <= (store.chat.at(-1)?.id ?? 0)) return;
  set({
    chat: [...store.chat, { id, name, helm, text, game: line.game, part: line.part }].slice(-KEPT),
    bubbles: [...store.bubbles.filter((b) => b.seat !== seat), { id, seat, name, helm, text }],
  });
  setTimeout(() => set({ bubbles: store.bubbles.filter((b) => b.id !== id) }), 4000 + Math.min(1500, Math.max(0, text.length - 40) * 15));
}

/** The whole talk, on sitting down or after a lost link. A fresh page has read it all; a returning one sees what it missed. */
function catchUp(chat: ChatJ[]) {
  const newest = chat.at(-1)?.id ?? 0;
  const before = store.chat.at(-1)?.id ?? 0;
  const lost = waiting.filter((line) => !chat.some((c) => c.id > before && c.text === line));
  waiting = [];
  giveBack(lost);
  const again = heard;
  heard = true;
  set({ chat, read: again ? Math.min(store.read, newest) : newest, chatNote: lost.length ? { code: 'chat_lost', id: ++errorSeq } : null });
}

export function markRead() {
  const newest = store.chat.at(-1)?.id ?? 0;
  if (newest !== store.read) set({ read: newest });
}

function showEmote(msg: Omit<EmoteJ, 'id'>) {
  const id = ++errorSeq;
  set({ emotes: [...store.emotes.filter((e) => e.seat !== msg.seat), { ...msg, id }] });
  setTimeout(() => set({ emotes: store.emotes.filter((e) => e.id !== id) }), 3000);
}

export function savedHelm(): Helm | null {
  try {
    return localStorage.getItem('fs.helm') as Helm | null;
  } catch {
    return null;
  }
}

function rememberHelm(helm: Helm) {
  try {
    localStorage.setItem('fs.helm', helm);
  } catch {
    /* ignore */
  }
}

export function createRoom(name: string, helm: Helm) {
  rememberName(name);
  rememberHelm(helm);
  send({ t: 'create', name, helm });
}

export function joinRoom(code: string, name: string, helm: Helm) {
  rememberName(name);
  rememberHelm(helm);
  const c = code.trim().toUpperCase();
  send({ t: 'join', code: c, name, helm, token: tokens()[c] });
}

export function pickHelm(helm: Helm) {
  rememberHelm(helm);
  send({ t: 'helm', helm });
}

export function changeSettings(s: SettingsJ) {
  send({ t: 'settings', settings: s });
}

export function emote(e: Emote, at = -1) {
  send({ t: 'emote', e, at });
}

export function clearError() {
  set({ error: null });
}

export function leaveRoom() {
  const code = store.state?.room.code;
  send({ t: 'leave' });
  if (code) saveToken(code, null);
  setUrlRoom(null);
  set({ state: null });
}

export const getStore = (): Store => store;
export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
export function useStore(): Store {
  return useSyncExternalStore(subscribe, getStore);
}
