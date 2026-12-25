export type RoleId = 'MERLIN' | 'PERCIVAL' | 'KNIGHT' | 'ASSASSIN' | 'MORGANA' | 'MORDRED' | 'OBERON' | 'HENCHMAN';
export type Side = 'GOOD' | 'EVIL';
export type Phase = 'ROLES' | 'TEAM' | 'VOTE' | 'VOTE_RESULT' | 'QUEST' | 'QUEST_RESULT' | 'ASSASSIN' | 'OVER';
export type Reason = 'QUESTS' | 'REJECTS' | 'MERLIN_FOUND' | 'MERLIN_SAFE' | 'ABORTED';
export type Helm = 'raven' | 'stag' | 'wolf' | 'owl' | 'boar' | 'swan' | 'horse' | 'hedgehog' | 'serpent' | 'fish';
export const HELMS: Helm[] = ['raven', 'stag', 'wolf', 'owl', 'boar', 'swan', 'horse', 'hedgehog', 'serpent', 'fish'];
export const EVIL_ROLES: RoleId[] = ['ASSASSIN', 'MORGANA', 'MORDRED', 'OBERON', 'HENCHMAN'];
export type Emote = 'nod' | 'shake' | 'point' | 'doubt' | 'clap' | 'hand';

export interface SeatJ {
  name: string;
  helm: Helm;
  bot: boolean;
  online: boolean;
  away: boolean;
  auto: boolean;
  ready: boolean;
}

export interface SettingsJ {
  auto: boolean;
  extra: RoleId[];
  reveal: number;
  discuss: number;
  vote: number;
  quest: number;
  strike: number;
  call: string;
}

export interface ClockJ {
  /** Milliseconds left when the message was sent; -1 = no clock. */
  left: number;
  total: number;
  paused: boolean;
  waiting: boolean;
}

export interface RoomJ {
  code: string;
  host: number;
  seats: SeatJ[];
  watchers: string[];
  locked: boolean;
  /** Is the chat open while a game is running? The host decides. */
  chatOn: boolean;
  settings: SettingsJ;
  suggested: RoleId[];
  clock?: ClockJ;
  pin?: string;
}

export interface ProposalJ {
  quest: number;
  leader: number;
  team: number[];
  approved?: boolean;
  votes?: boolean[];
  missed?: boolean[];
}

export interface QuestJ {
  team: number[];
  fails: number;
  success: boolean;
  failers?: number[];
}

export interface MeJ {
  role: RoleId;
  side: Side;
  evil: number[];
  maybeMerlin: number[];
  vote?: boolean | null;
  played?: boolean;
}

export interface GameJ {
  phase: Phase;
  step: number;
  quest: number;
  leader: number;
  rejects: number;
  sizes: number[];
  needs: number[];
  inPlay: RoleId[];
  team: number[];
  quests: QuestJ[];
  proposals: ProposalJ[];
  done?: number[];
  cardsIn?: number;
  evil?: number[];
  striker?: number;
  target?: number;
  winner?: Side | null;
  reason?: Reason;
  roles?: RoleId[];
  /** Missing for spectators. */
  me?: MeJ;
}

/** One line of talk. `part`: 0 the lobby, 1 to 5 that quest, 6 the strike, 7 after the game. */
export interface ChatJ { id: number; name: string; helm: Helm; text: string; game: number; part: number }
/** The newest line of a seat, floating over its helm for a few seconds. */
export interface BubbleJ { id: number; seat: number; name: string; helm: Helm; text: string }

export interface StateMsg {
  t: 'state';
  /** Your seat, or -1 when watching. */
  you: number;
  room: RoomJ;
  game: GameJ | null;
}

export interface EmoteJ { seat: number; e: Emote; at: number; id: number }
