import { LuCheck, LuCheckCheck } from 'react-icons/lu';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { android } from '../../utils/android';
import type { Message } from '../../types';

const timestamp = new Intl.DateTimeFormat('fa-IR', { timeStyle: 'short' });

export default function MessageBubble({ message, own, children, read, visibility }: {
    message: Message; own: boolean; children?: ReactNode; read?: boolean;
    visibility?: (id: string, shown: boolean) => void;
}) {
    const bubble = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (own || !visibility || !bubble.current) return;
        let shown = false;
        const update = () => visibility(message._id, shown && document.visibilityState === 'visible');
        const observer = new IntersectionObserver(([entry]) => {
            shown = entry.isIntersecting && entry.intersectionRect.height > 0;
            update();
        });
        observer.observe(bubble.current);
        document.addEventListener('visibilitychange', update);
        return () => {
            observer.disconnect();
            document.removeEventListener('visibilitychange', update);
            visibility(message._id, false);
        };
    }, [own, message._id, visibility]);
    return (
        <div ref={bubble} onContextMenu={android ? event => {
            event.preventDefault();
            window.dispatchEvent(new CustomEvent('najva-actions', { detail: message.text }));
        } : undefined} className={`bubble${own ? ' bubble--own' : ''}`}>
            <p className="bubble__text" dir="auto">{message.text}</p>
            <time className="bubble__time" dateTime={message.createdAt}>
                {timestamp.format(new Date(message.createdAt))}
                {own && !children && <span role="img" aria-label={read ? 'خوانده شد' : 'ارسال شد'}
                    className={read ? 'receipt receipt--read' : 'receipt'}>
                    {read ? <LuCheckCheck /> : <LuCheck />}
                </span>}
            </time>
            {children}
        </div>
    );
}
