import { useEffect, useState } from 'react';
import { LuBell, LuBellOff, LuLogOut, LuPenSquare } from 'react-icons/lu';
import { useAuth } from '../../provider/authContext';
import { useMessenger } from '../../provider/messenger';
import type { Conversation, Session } from '../../types';
import { enabled, registerNotifications } from '../../utils/notifications';
import { android, alertsFor, nativeEnabled, stopAlerts, vibrate } from '../../utils/android';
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
    const [alerts, setAlerts] = useState(enabled);
    const [hint, setHint] = useState('');
    const label = alerts ? 'خاموش کردن اعلان‌ها' : 'فعال کردن اعلان‌ها';
    useEffect(() => {
        if (!nativeEnabled()) return;
        void alertsFor(session, false).then(setAlerts).catch(() => setAlerts(false));
    }, [session]);
    useEffect(() => {
        if (!android) return;
        function back(event: Event) {
            if (searchOpen || showThread) {
                event.preventDefault();
                if (searchOpen) setSearchOpen(false);
                else setShowThread(false);
            }
        }
        window.addEventListener('najva-back', back);
        return () => window.removeEventListener('najva-back', back);
    }, [searchOpen, showThread]);
    useEffect(() => {
        if (!android) return;
        const open = () => {
            const id = sessionStorage.getItem('najva.thread');
            const item = messenger.conversations.find(c => c.id === id);
            if (!item) return;
            sessionStorage.removeItem('najva.thread');
            setSearchOpen(false);
            messenger.select(item);
            setShowThread(true);
        };
        open();
        window.addEventListener('najva-open', open);
        return () => window.removeEventListener('najva-open', open);
    }, [messenger]);

    async function toggleAlerts() {
        setHint('');
        if (android) {
            try {
                vibrate();
                if (alerts) await stopAlerts();
                else if (!await alertsFor(session, true)) setHint('اجازهٔ اعلان را در تنظیمات اندروید فعال کنید.');
                setAlerts(nativeEnabled());
            } catch { setHint('راه‌اندازی اعلان‌های اندروید ممکن نشد.'); }
            return;
        }
        if (!('Notification' in window)) {
            setHint('این مرورگر از اعلان پشتیبانی نمی‌کند.');
            return;
        }
        try {
            if (alerts) localStorage.setItem('najva.muted', '1');
            else {
                const permission = await Notification.requestPermission();
                if (permission !== 'granted') {
                    setHint('برای دریافت اعلان، در تنظیمات سایت به نجوا اجازهٔ اعلان بدهید.');
                    return;
                }
                localStorage.removeItem('najva.muted');
                await registerNotifications();
            }
            setAlerts(enabled());
        } catch { setHint('فعال‌سازی اعلان ممکن نشد. تنظیمات مرورگر را بررسی کنید.'); }
    }

    function selectConversation(conversation: Conversation) {
        vibrate();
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
                    <button className="icon-button" type="button" aria-label={label} title={label}
                        aria-pressed={alerts} onClick={toggleAlerts}>
                        {alerts ? <LuBell aria-hidden="true" /> : <LuBellOff aria-hidden="true" />}
                    </button>
                    {hint && <button className="notification-hint" type="button" onClick={() => setHint('')}>{hint} ×</button>}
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
