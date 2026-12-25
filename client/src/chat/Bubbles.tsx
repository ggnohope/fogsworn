import { useLayoutEffect } from 'react';
import { CLOAK } from '../art/Helm';
import { bubbleRef, placeFlatBubbles } from '../scene/Stage';
import { useStore } from '../shared/net';

/** What was just said, over the helm of whoever said it. The chat itself is what a screen reader reads. */
export default function Bubbles({ flat }: { flat: boolean }) {
  const { bubbles } = useStore();
  useLayoutEffect(() => { if (flat) placeFlatBubbles(); }, [flat, bubbles]);
  return (
    <div className="bubbles" aria-hidden="true">
      {bubbles.map((b) => <p key={b.id} ref={bubbleRef(b.seat)} className="bubble"><span><b style={{ color: CLOAK[b.helm] }}>{b.name}</b> {b.text}</span></p>)}
    </div>
  );
}
