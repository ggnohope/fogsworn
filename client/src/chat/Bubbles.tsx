import { CLOAK } from '../art/Helm';
import { bubbleRef } from '../scene/Stage';
import { useStore } from '../shared/net';

/** What was just said, over the helm of whoever said it. The chat itself is what a screen reader reads. */
export default function Bubbles() {
  const { bubbles } = useStore();
  return (
    <div className="bubbles" aria-hidden="true">
      {bubbles.map((b) => <p key={b.id} ref={bubbleRef(b.seat)} className="bubble"><span><b style={{ color: CLOAK[b.helm] }}>{b.name}</b> {b.text}</span></p>)}
    </div>
  );
}
