import { Fragment, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { CLOAK } from '../art/Helm';
import { errorText, t } from '../shared/i18n';
import { getDraft, markRead, say, setDraft, useStore } from '../shared/net';
import type { ChatJ } from '../shared/types';

function partName({ part }: ChatJ): string {
  return part === 0 ? t('chat.lobby') : part === 6 ? t('chat.strike') : part === 7 ? t('chat.end') : t('quest.n', { n: part });
}

/** The lines and the box to write in. `closed` says why this player can't write. Whatever is shown here counts as read. */
export default function Conversation({ closed, input }: { closed: string | null; input?: RefObject<HTMLInputElement> }) {
  const { chat, chatNote } = useStore();
  const list = useRef<HTMLUListElement>(null);
  /** Following the newest line, until the reader scrolls up. */
  const follow = useRef(true);
  const [below, setBelow] = useState(false);
  const [text, setText] = useState(getDraft);
  const newest = chat.at(-1)?.id ?? 0;

  const toEnd = () => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; follow.current = true; setBelow(false); };
  useLayoutEffect(() => { if (follow.current) toEnd(); else setBelow(true); markRead(); }, [newest]);
  useEffect(() => {
    // The panel shrinks when a phone shows its keyboard: keep the last line in sight.
    const ro = new ResizeObserver(() => { if (follow.current) toEnd(); });
    ro.observe(list.current!);
    return () => ro.disconnect();
  }, []);
  // A line that was refused comes back into the box.
  useEffect(() => setText(getDraft()), [chatNote]);

  const type = (v: string) => { setDraft(v); setText(v); };
  const submit = () => { if (say(text)) { type(''); toEnd(); } };

  return (
    <div className="conversation">
      <div className="lines">
        <ul ref={list} role="log" tabIndex={0} aria-label={t('lobby.chat')} onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          if (follow.current) setBelow(false);
        }}>
          {chat.length === 0 && <li className="hint">{t('chat.empty')}</li>}
          {chat.map((c, i) => {
            const before = chat[i - 1], turned = before ? before.game !== c.game || before.part !== c.part : c.part > 0;
            return <Fragment key={c.id}>{turned && <li className="part"><span>{partName(c)}</span></li>}<li><b style={{ color: CLOAK[c.helm] }}>{c.name}</b> {c.text}</li></Fragment>;
          })}
        </ul>
        {below && <button type="button" className="newer" onClick={toEnd}>{t('chat.new')} ↓</button>}
      </div>
      {closed ? <p className="hint">{closed}</p> : (
        <form className="row" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input ref={input} aria-label={t('lobby.say')} placeholder={t('lobby.say')} maxLength={240} autoComplete="off" enterKeyHint="send" value={text} onChange={(e) => type(e.target.value)} />
          {/* Pressing the button must not take the keyboard away on a phone. */}
          <button disabled={!text.trim()} onPointerDown={(e) => e.preventDefault()}>{t('lobby.send')}</button>
        </form>
      )}
      {!closed && chatNote && <p className="hint bad" role="alert">{errorText(chatNote.code)}</p>}
    </div>
  );
}
