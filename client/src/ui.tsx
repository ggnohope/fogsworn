import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from './shared/i18n';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); before?.focus?.(); };
    // Only when it opens: onClose changes with every message from the server.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // On the body, so nothing of the table can lie on top of it.
  return createPortal(
    <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <header><h2>{title}</h2><button className="quiet" onClick={onClose}>{t('close')}</button></header>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** Shows something only while it is held down, by finger, mouse, Space or Enter. */
export function useHold() {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!held) return;
    const off = () => setHeld(false);
    for (const e of ['pointerup', 'pointercancel', 'blur', 'keyup'] as const) addEventListener(e, off);
    document.addEventListener('visibilitychange', off);
    return () => {
      for (const e of ['pointerup', 'pointercancel', 'blur', 'keyup'] as const) removeEventListener(e, off);
      document.removeEventListener('visibilitychange', off);
    };
  }, [held]);
  return {
    held,
    bind: {
      onPointerDown: () => setHeld(true),
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setHeld(true); } },
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    },
  };
}
