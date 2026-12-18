import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { LuArrowLeft, LuMail, LuX, LuMessageSquarePlus } from 'react-icons/lu';
import { errorMessage } from '../../utils/api';

export default function SearchBox({ close, openConversation }: {
    close: () => void;
    openConversation: (email: string) => Promise<void>;
}) {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const dialog = useRef<HTMLDialogElement>(null);

    const dragStart = useRef<number | null>(null);
    function dismiss() {
        const panel = dialog.current;
        if (busy || !panel || panel.dataset.closing) return;
        panel.dataset.closing = 'true';
        if (!matchMedia('(max-width: 760px) and (prefers-reduced-motion: no-preference)').matches) return close();
        const motion = panel.animate([{ transform: getComputedStyle(panel).transform }, { transform: 'translateY(100%)' }],
            { duration: 180, easing: 'ease-in', fill: 'forwards' });
        motion.onfinish = close;
    }

    useEffect(() => {
        const panel = dialog.current;
        panel?.showModal();
        return () => panel?.close();
    }, []);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await openConversation(email.trim());
            close();
        } catch (error) {
            setError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    }

    return (
        <dialog ref={dialog} className="search-dialog" aria-labelledby="search-title" dir="rtl"
            onCancel={(event) => { event.preventDefault(); dismiss(); }}
            onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}>
            <form onSubmit={submit} className="search-dialog__form">
                <div className="sheet-grip" aria-hidden="true"
                    onPointerDown={event => {
                        if (busy || !event.isPrimary) return;
                        dragStart.current = event.clientY;
                        event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerMove={event => {
                        if (dragStart.current === null || !dialog.current) return;
                        dialog.current.style.transform = 'translateY(' + Math.max(0, event.clientY - dragStart.current) + 'px)';
                    }}
                    onPointerUp={event => {
                        if (dragStart.current !== null && event.clientY - dragStart.current > 65) dismiss();
                        dragStart.current = null;
                        dialog.current?.style.removeProperty('transform');
                    }}
                    onPointerCancel={() => { dragStart.current = null; dialog.current?.style.removeProperty('transform'); }} />
                <div className="search-dialog__heading">
                    <span className="dialog-symbol"><LuMessageSquarePlus aria-hidden="true" /></span>
                    <h2 id="search-title">گفتگوی جدید</h2>
                    <button type="button" className="icon-button" aria-label="بستن جست‌وجو" disabled={busy} onClick={dismiss}>
                        <LuX aria-hidden="true" />
                    </button>
                </div>
                <p className="dialog-intro">برای شروع گفتگو، ایمیلی را وارد کنید که مخاطبتان با آن در نجوا عضو شده است.</p>
                <label className="field">
                    <span>ایمیل کامل مخاطب</span>
                    <span className="field__control">
                        <LuMail aria-hidden="true" />
                        <input type="email" autoComplete="off" dir="ltr" required value={email} onChange={(event) => setEmail(event.target.value)}
                            placeholder="name@example.com" disabled={busy} autoFocus={!matchMedia('(max-width: 760px)').matches} />
                    </span>
                </label>
                {error && <p role="alert" className="feedback feedback--error">{error}</p>}
                <button className="button button--primary button--stretch" disabled={busy}>
                    {busy ? 'در حال جست‌وجو…' : 'باز کردن گفتگو'}<LuArrowLeft aria-hidden="true" />
                </button>
            </form>
        </dialog>
    );
}
