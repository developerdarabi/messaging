import { LuMessagesSquare } from 'react-icons/lu';
import type { useMessenger } from '../../provider/messenger';
import type { Conversation } from '../../types';
import Avatar from '../Avatar';

const date = new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' });

export default function Contacts({ messenger, selectConversation }: {
    messenger: ReturnType<typeof useMessenger>;
    selectConversation: (conversation: Conversation) => void;
}) {
    const { conversations, selected, listError, listLoaded, refresh, moreConversations, nextConversation, loadingConversations } = messenger;

    return (
        <div className="inbox__list">
            {listError && (
                <div className="feedback feedback--error">
                    <p role="alert">{listError}</p>
                    <button className="text-button" onClick={refresh}>تلاش دوباره</button>
                </div>
            )}
            {!listLoaded && !listError && <p className="inbox__empty" role="status">در حال دریافت گفتگوها…</p>}
            {listLoaded && conversations.length === 0 && !listError && (
                <div className="inbox__empty">
                    <LuMessagesSquare aria-hidden="true" />
                    <p>هنوز گفتگویی ندارید.</p>
                </div>
            )}
            {conversations.map((conversation) => (
                <button key={conversation.id} type="button" onClick={() => selectConversation(conversation)}
                    className="conversation" aria-pressed={selected?.id === conversation.id}>
                    <Avatar name={conversation.peer.name} />
                    <span className="conversation__details">
                        <span className="conversation__line">
                            <strong className="conversation__name" dir="auto">{conversation.peer.name}</strong>
                            {conversation.activityAt && <span className="conversation__date">{date.format(new Date(conversation.activityAt))}</span>}
                        </span>
                        <span className="conversation__preview" dir="auto">{conversation.lastMessage?.text || 'هنوز پیامی ثبت نشده است.'}</span>
                    </span>
                </button>
            ))}
            {nextConversation && (
                <button className="text-button inbox__more" disabled={loadingConversations} onClick={() => void moreConversations()}>
                    گفتگوهای بیشتر
                </button>
            )}
        </div>
    );
}
