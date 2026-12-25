import { t } from '../shared/i18n';
import { send } from '../shared/net';
import type { RoomJ } from '../shared/types';
import Conversation from './Conversation';

/** The talk as a panel of the lobby and of the end screen, where it is always open. */
export default function Chat({ room, canTalk, host = false, lobby = false }: { room: RoomJ; canTalk: boolean; host?: boolean; lobby?: boolean }) {
  return (
    <section className="panel chat" aria-label={t('lobby.chat')}>
      <h2>{t('lobby.chat')}</h2>
      {lobby && <label className="check"><span>{t('lobby.chatOn')}</span><input type="checkbox" checked={room.chatOn} disabled={!host} onChange={(e) => send({ t: 'chatOn', on: e.target.checked })} /></label>}
      <Conversation closed={canTalk ? null : t('chat.watch')} />
    </section>
  );
}
