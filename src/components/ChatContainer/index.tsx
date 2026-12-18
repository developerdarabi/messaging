import { useState } from 'react';
import { LuLogOut, LuPenSquare } from 'react-icons/lu';
import { useAuth } from '../../provider/authContext';
import { useMessenger } from '../../provider/messenger';
import type { Conversation, Session } from '../../types';
import AppLogo from '../AppLogo';
import Avatar from '../Avatar';
import ChatBox from '../Chatbox';
import Contacts from '../Contacts';
import SearchBox from '../SearchBox';

export default function ChatContainer({ session }: { session: Session }) {
    const { logout, user } = useAuth();
    const [searchOpen, setSearchOpen] = useState(false);
    const [showThread, setShowThread] = useState(false);
    const messenger = useMessenger(session);
    const account = user ?? session.user;

    function selectConversation(conversation: Conversation) {
        messenger.select(conversation);
        setShowThread(true);
    }

    async function openConversation(email: string) {
        await messenger.openConversation(email);
        setShowThread(true);
    }

    return (
        <div className={`workspace${showThread ? ' workspace--thread' : ''}`}>
            <header className="workspace__bar">
                <AppLogo />
                <div className="account">
                    <div className="account__identity">
                        <Avatar name={account.name} />
                        <div className="account__info">
                            <strong dir="auto">{account.name}</strong>
                            <span dir="ltr">{account.email}</span>
                        </div>
                    </div>
                    <button className="icon-button account__logout" type="button" aria-label="خروج" title="خروج" onClick={logout}>
                        <LuLogOut aria-hidden="true" />
                    </button>
                </div>
            </header>
            <div className="workspace__body">
                <aside className="inbox" aria-label="فهرست گفتگوها">
                    <div className="inbox__header">
                        <h1>گفتگوها</h1>
                        <button className="button button--lime inbox__new" type="button" onClick={() => setSearchOpen(true)}>
                            <LuPenSquare aria-hidden="true" /> گفتگوی جدید
                        </button>
                    </div>
                    <Contacts messenger={messenger} selectConversation={selectConversation} />
                </aside>
                <ChatBox key={messenger.selected?.id} messenger={messenger} userId={session.user.id}
                    openSearch={() => setSearchOpen(true)} goBack={() => setShowThread(false)} />
            </div>
            {searchOpen && <SearchBox close={() => setSearchOpen(false)} openConversation={openConversation} />}
        </div>
    );
}
