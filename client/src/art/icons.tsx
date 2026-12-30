import type { ReactNode } from 'react';
import type { Emote, RoleId } from '../shared/types';

function Icon({ children, size = 22, label }: { children: ReactNode; size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {children}
    </svg>
  );
}
type P = { size?: number; label?: string };

/** A whole wax seal; the broken one is a rejection. Shapes differ so colour is never the only sign. */
export const SealYes = (p: P) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M8 12.5l3 3 5-6" /></Icon>;
export const SealNo = (p: P) => <Icon {...p}><path d="M13 3a9 9 0 0 1 8 9c0 2-.6 3.800-1.700 5.300M16 20a9 9 0 0 1-12.700-6M3 10a9 9 0 0 1 5-6M13 3l-2 5 3 3-3 4 2 5" /></Icon>;
export const Candle = (p: P) => <Icon {...p}><path d="M9 12h6v9H9zM12 9c-2-2-1.500-4 0-6 1.500 2 2 4 0 6zM6 21h12" /></Icon>;
export const Lock = (p: P) => <Icon {...p}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Icon>;
export const Check = (p: P) => <Icon {...p}><path d="M5 13l4 4L19 7" /></Icon>;
export const Book = (p: P) => <Icon {...p}><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6" /></Icon>;
export const Sound = ({ off, ...p }: P & { off?: boolean }) => <Icon {...p}><path d="M4 9v6h4l5 4V5L8 9z" />{off ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M17 9a4 4 0 0 1 0 6M20 6.500a8 8 0 0 1 0 11" />}</Icon>;
export const Help = (p: P) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.4-1 .9-1 1.700M12 16.800v.1" /></Icon>;
export const Eye = (p: P) => <Icon {...p}><path d="M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z" /><circle cx="12" cy="12" r="3" /></Icon>;
export const Talk = (p: P) => <Icon {...p}><path d="M4 5h16v11h-9l-5 4v-4H4zM8 9h8M8 12h5" /></Icon>;
export const Tune = (p: P) => <Icon {...p}><path d="M3 7h9M18 7h3M3 17h3M12 17h9" /><circle cx="15" cy="7" r="3" /><circle cx="9" cy="17" r="3" /></Icon>;
export const Door = (p: P) => <Icon {...p}><path d="M13 4H6v16h7M10 12h11M17 8l4 4-4 4" /></Icon>;
export const Crown = (p: P) => <Icon {...p}><path d="M4 18h16M5 15L4 7l5 4 3-6 3 6 5-4-1 8z" /></Icon>;
export const Bolt = (p: P) => <Icon {...p}><path d="M4 4l16 16M8.500 8.500A8 8 0 0 0 5 11M2 8a13 13 0 0 1 3-2M12 6c4 0 7.500 1.200 10 3M15 11.500a8 8 0 0 1 4 2M9.500 15a4 4 0 0 1 4 .2M12 19v.1" /></Icon>;

/** A sword of the round table: waiting, up next, shining, or rusted through. */
export function Sword({ state, size = 54 }: { state: 'idle' | 'now' | 'won' | 'lost'; size?: number }) {
  const blade = state === 'won' ? '#e3a857' : state === 'lost' ? '#6d4034' : '#3a4a55';
  const edge = state === 'now' ? '#ede6d6' : state === 'won' ? '#ffe2ad' : state === 'lost' ? '#e0607a' : '#6d8792';
  return (
    <svg className={`sword ${state}`} width={size * 0.5} height={size} viewBox="0 0 24 48" aria-hidden="true">
      <g fill={blade} stroke={edge} strokeWidth="1.500" strokeLinejoin="round">
        <path d="M11 2h2v7h-2z" /><path d="M5 9h14v3H5z" />
        {state === 'lost'
          ? <><path d="M9 12h6v11l-2 3-2-2-2 3z" /><path d="M10 31l2-2 2 2 1 6-3 8-3-8z" transform="rotate(14 12 38)" /></>
          : <path d="M9 12h6v26l-3 7-3-7z" />}
      </g>
    </svg>
  );
}

/** The emblem on each role card. */
export function Emblem({ role, size = 96 }: { role: RoleId; size?: number }) {
  const art: Record<RoleId, ReactNode> = {
    MERLIN: <><path d="M8 32c8-13 40-13 48 0-8 13-40 13-48 0z" /><circle cx="32" cy="32" r="7" /><path d="M4 48c8-4 14-4 22 0s22 4 34 0M10 15c6-3 10-3 16 0s16 3 26 0" /></>,
    PERCIVAL: <><path d="M20 8h24c0 13-4 20-12 20S20 21 20 8zM32 28v12M24 40h16" /><path d="M30 44 12 58M34 44l18 14" strokeDasharray="4 4" /></>,
    KNIGHT: <><circle cx="32" cy="32" r="22" /><circle cx="32" cy="32" r="5" /><path d="M19 22l10 6M45 38l-8 12M42 17l4 8" /></>,
    ASSASSIN: <><path d="M12 8c4 18 4 34 0 48M12 8c14 2 24 8 26 20M12 56c14-2 24-8 26-20" /><path d="M34 28h20l6 4-6 4H34zM34 24v16" /></>,
    MORGANA: <><ellipse cx="32" cy="24" rx="16" ry="19" /><path d="M32 43v15M26 58h12M34 6l-5 12 7 6-8 7 3 11" /></>,
    MORDRED: <><path d="M14 32c0-13 7-21 18-21s18 8 18 21v11c0 7-7 11-18 14-11-3-18-7-18-14z" /><path d="M20 29h24v6H20z" fill="currentColor" stroke="none" /><path d="M32 35v14" /></>,
    OBERON: <><path d="M8 44c10-6 38-6 48 0M10 42l4-20 9 12 9-22 9 22 9-12 4 20" /><path d="M14 22l-5-4M32 12V5M50 22l5-4M23 34l-5 1M41 34l5 1" /></>,
    HENCHMAN: <><path d="M18 30V18a4 4 0 0 1 8 0v-3a4 4 0 0 1 8 0v2a4 4 0 0 1 8 0v3a4 4 0 0 1 7 2v14c0 9-5 14-15 14S18 44 18 34z" /><path d="M26 18v12M34 17v13M42 20v10M20 56h26" /></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {art[role]}
    </svg>
  );
}

export function EmoteIcon({ e, size = 24 }: { e: Emote; size?: number }) {
  const art: Record<Emote, ReactNode> = {
    nod: <><circle cx="12" cy="10" r="5" /><path d="M12 17v5M9.500 19.500L12 22l2.500-2.500" /></>,
    shake: <><circle cx="12" cy="10" r="5" /><path d="M5 20h14M7 18l-2 2 2 2M17 18l2 2-2 2" /></>,
    point: <path d="M3 10h13a2 2 0 0 1 0 4h-5M11 14h1.500a1.700 1.700 0 0 1 0 3.400H7c-2.500 0-4-1.500-4-4" />,
    doubt: <><path d="M3 9c2.500-2 5.500-2 8 0M14 6.500c2.500-1 5-.500 7 1.500M5 14h3M16 14h3M9 19c2-1.500 4-1.500 6 0" /></>,
    clap: <><path d="M8 20l-4-6 3-1-2-5 2-1 3 5M12 20l6-6-1-7-2 .500.500 4" /><path d="M12 3v2M8 3.500l.700 1.500M16 3.500l-.700 1.500" /></>,
    hand: <path d="M7 13V7a1.500 1.500 0 0 1 3 0v4M10 11V4.500a1.500 1.500 0 0 1 3 0V11M13 11V6a1.500 1.500 0 0 1 3 0v7M7 13l-2-2a1.500 1.500 0 0 0-2 2l4 6c1 1.500 2.500 2 4 2h1c2.500 0 4-2 4-5" />,
  };
  return <Icon size={size}>{art[e]}</Icon>;
}
