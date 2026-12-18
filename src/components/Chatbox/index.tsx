import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { LuArrowDown, LuArrowRight, LuMessagesSquare, LuSend, LuPenSquare } from 'react-icons/lu';
import type { useMessenger } from '../../provider/messenger';
import { android, vibrate } from '../../utils/android';
import Avatar from '../Avatar';
import MessageBubble from '../Messages';

const dayLabel = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long' });
const dayKey = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short' });

export default function ChatBox({ messenger, userId, openSearch, goBack }: {
    messenger: ReturnType<typeof useMessenger>;
    userId: string;
    openSearch: () => void;
    goBack: () => void;
}) {
    const { selected, history, historyError, loadingOlder, olderMessages, refresh, send } = messenger;
    const [text, setText] = useState('');
    const scroll = useRef<HTMLDivElement>(null);
    const atBottom = useRef(true);
    const previousHeight = useRef<number | null>(null);
    const { messages, pending } = history;
    const length = Array.from(text).length;

    useLayoutEffect(() => {
        const panel = scroll.current;
        if (!panel) return;
        if (previousHeight.current !== null) {
            panel.scrollTop += panel.scrollHeight - previousHeight.current;
            previousHeight.current = null;
        } else if (atBottom.current) {
            panel.scrollTop = panel.scrollHeight;
        }
    }, [messages, pending]);

    if (!selected) {
        return (
            <section className="thread thread--empty" aria-label="گفتگو">
                <div className="thread__empty">
                    <span className="thread__emblem"><LuMessagesSquare aria-hidden="true" /></span>
                    <h2>گفتگو را شروع کنید</h2>
                    <p>از فهرست، گفتگویی را انتخاب کنید.</p>
                    <button className="button button--outline" type="button" onClick={openSearch}>
                        <LuPenSquare aria-hidden="true" /> شروع گفتگوی جدید
                    </button>
                </div>
            </section>
        );
    }
    const conversationId = selected.id;

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!text.trim() || length > 4000) return;
        const clientMessageId = crypto.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
            const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
            return (c === 'x' ? n : (n & 3) | 8).toString(16);
        });
        atBottom.current = true;
        vibrate();
        setText('');
        void send({
            _id: clientMessageId,
            conversationId,
            senderId: userId,
            clientMessageId,
            text,
            createdAt: new Date().toISOString(),
        });
    }

    async function loadOlder() {
        if (scroll.current) previousHeight.current = scroll.current.scrollHeight;
        await olderMessages(conversationId);
        previousHeight.current = null;
    }

    return (
        <section className="thread" aria-labelledby="thread-name">
            <header className="thread__header">
                <button className="icon-button thread__back" type="button" aria-label="بازگشت به گفتگوها" onClick={goBack}>
                    <LuArrowRight aria-hidden="true" />
                </button>
                <Avatar name={selected.peer.name} large />
                <h2 id="thread-name" dir="auto">{selected.peer.name}</h2>
            </header>
            {historyError && (
                <div className="feedback feedback--error thread__error">
                    <p role="alert">{historyError}</p>
                    <button type="button" className="text-button" onClick={refresh}>تلاش دوباره</button>
                </div>
            )}
            <div ref={scroll} onScroll={(event) => {
                const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
                atBottom.current = scrollHeight - scrollTop - clientHeight < 60;
            }} className="thread__scroll">
                <div className="thread__timeline">
                    {history.nextBefore && (
                        <button type="button" className="thread__older button button--outline" disabled={loadingOlder} onClick={() => void loadOlder()}>
                            <LuArrowDown aria-hidden="true" /> پیام‌های قدیمی‌تر
                        </button>
                    )}
                    {!history.loaded && !historyError && <p className="thread__notice" role="status">در حال دریافت پیام‌ها…</p>}
                    {history.loaded && !messages.length && !pending.length && !historyError && (
                        <p className="thread__notice">اولین پیام را بفرستید.</p>
                    )}
                    {messages.map((message, index) => {
                        const date = new Date(message.createdAt);
                        const isNewDay = index === 0 || dayKey.format(date) !== dayKey.format(new Date(messages[index - 1].createdAt));
                        return (
                            <Fragment key={message._id}>
                                {isNewDay && <div className="thread__date"><span>{dayLabel.format(date)}</span></div>}
                                <MessageBubble message={message} own={message.senderId === userId}
                                    read={messenger.read.has(message._id)} visibility={messenger.visibility} />
                            </Fragment>
                        );
                    })}
                    {pending.map(({ message, error, canRetry }) => (
                        <MessageBubble key={'pending-' + message.clientMessageId} message={message} own>
                            {error ? (
                                <div className="bubble__error">
                                    <p role="alert">{error}</p>
                                    {canRetry && <button type="button" className="text-button" onClick={() => void send(message, true)}>ارسال دوباره</button>}
                                </div>
                            ) : <p className="bubble__status" role="status">در حال ارسال…</p>}
                        </MessageBubble>
                    ))}
                </div>
            </div>
            <form className="composer" onSubmit={submit}>
                <div className="composer__row">
                    <textarea value={text} onChange={(event) => setText(event.target.value)} dir="auto" rows={1}
                        onKeyDown={(event) => {
                            if (!android && event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                                event.preventDefault();
                                event.currentTarget.form?.requestSubmit();
                            }
                        }}
                        aria-label="متن پیام" aria-describedby={length > 4000 ? 'message-limit' : undefined}
                        placeholder="پیام خود را بنویسید…" />
                    <button type="submit" className="button button--primary composer__send" aria-label="ارسال" title="ارسال"
                        disabled={!text.trim() || length > 4000}>
                        <LuSend aria-hidden="true" />
                    </button>
                </div>
                {length > 4000 && <p id="message-limit" role="status" className="composer__limit">متن پیام باید حداکثر ۴۰۰۰ کاراکتر باشد.</p>}
            </form>
        </section>
    );
}
