import type { ReactNode } from 'react';
import type { Helm } from '../shared/types';

/** Each helm has its own cloak colour, also used for the player's name. */
export const CLOAK: Record<Helm, string> = {
  raven: '#8fa2d6', stag: '#d39455', wolf: '#a98fd0', owl: '#de93b4', boar: '#d0705a',
  swan: '#ece7da', horse: '#6fbd9d', hedgehog: '#d8c255', serpent: '#7cc163', fish: '#55b1d8',
};

const DARK = '#0b151d';

/** What stands out on each helm: drawn behind and in front of the same closed visor. */
const PARTS: Record<Helm, { back?: ReactNode; front?: ReactNode }> = {
  raven: {
    back: <path d="M14 22 4 12l4 14-6-2 9 12zM50 22l10-10-4 14 6-2-9 12z" />,
    front: <path d="M32 30l7 7-7 17-7-17z" fill="#e3a857" stroke={DARK} strokeWidth="1.5" />,
  },
  stag: {
    back: <path d="M22 16C16 13 13 8 13 2M16 11c-4 0-8-2-10-6M42 16c6-3 9-8 9-14M48 11c4 0 8-2 10-6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />,
  },
  wolf: {
    back: <path d="M14 26 11 5l14 11zM50 26l3-21-14 11z" />,
    front: <path d="M25 40h14l-4 13h-6z" fill={DARK} opacity=".45" />,
  },
  owl: {
    back: <path d="M13 24 10 8l12 7zM51 24l3-16-12 7z" />,
    front: <><circle cx="23" cy="30" r="7.5" fill="#ede6d6" /><circle cx="41" cy="30" r="7.5" fill="#ede6d6" /><circle cx="23" cy="30" r="3.4" fill={DARK} /><circle cx="41" cy="30" r="3.4" fill={DARK} /><path d="M32 33l3 6h-6z" fill="#e3a857" /></>,
  },
  boar: {
    front: <path d="M20 44c-6 0-8-5-7-11 2 4 5 6 9 6zM44 44c6 0 8-5 7-11-2 4-5 6-9 6z" fill="#ede6d6" stroke={DARK} strokeWidth="1.2" />,
    back: <path d="M24 12l3-8 3 7 2-9 2 9 3-7 3 8z" />,
  },
  swan: {
    back: <path d="M13 34C2 30 0 18 3 8c3 6 7 9 13 11zM51 34c11-4 13-16 10-26-3 6-7 9-13 11z" />,
    front: <path d="M32 12c-3-3-2-9 3-10 3 0 5 2 5 4l-4 1c1 2 0 4-4 5z" fill="#e3a857" />,
  },
  horse: {
    back: <path d="M27 14C27 5 31 1 40 1c-3 3-3 5-1 8 4 1 9 5 10 11zM18 20l-2-13 9 9z" />,
    front: <path d="M28 36h8l2 17h-12z" fill={DARK} opacity=".35" />,
  },
  hedgehog: {
    back: <path d="M10 32 1 27l9-2-7-8 10 2-4-10 9 6-1-11 8 9 3-11 4 10 5-10 2 11 8-8-1 11 9-6-4 10 10-2-7 8 9 2-9 5z" />,
  },
  serpent: {
    back: <path d="M32 3C12 3 3 18 6 32c2 8 7 12 12 14h28c5-2 10-6 12-14C61 18 52 3 32 3z" opacity=".6" />,
    front: <path d="M27 45l2 8 2-8zM33 45l2 8 2-8z" fill="#ede6d6" />,
  },
  fish: {
    back: <path d="M32 0c-5 4-8 9-9 15h18c-1-6-4-11-9-15zM13 28 2 22l3 11-4 9 12-4zM51 28l11-6-3 11 4 9-12-4z" />,
    front: <path d="M20 40c3 2 3 5 0 8M25 41c3 2 3 5 0 8M44 40c-3 2-3 5 0 8M39 41c-3 2-3 5 0 8" fill="none" stroke={DARK} strokeWidth="1.8" strokeLinecap="round" />,
  },
};

export default function HelmArt({ helm, size = 56, dim }: { helm: Helm; size?: number; dim?: boolean }) {
  const { back, front } = PARTS[helm];
  return (
    <svg className={`helm${dim ? ' dim' : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ color: CLOAK[helm] }}>
      <g fill="currentColor">{back}</g>
      <path d="M12 32c0-12 8-20 20-20s20 8 20 20v12c0 7-8 13-20 17-12-4-20-10-20-17z" fill="currentColor" />
      <path d="M32 12c12 0 20 8 20 20v12c0 7-8 13-20 17z" fill={DARK} opacity=".16" />
      <path d="M17 28h13v5H19zM47 28H34v5h11z" fill={DARK} />
      <path d="M32 14v44" stroke={DARK} strokeWidth="1.5" opacity=".4" />
      {front}
    </svg>
  );
}
