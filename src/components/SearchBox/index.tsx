import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { LuArrowLeft, LuMail, LuX } from 'react-icons/lu';
import { errorMessage } from '../../utils/api';

export default function SearchBox({ close, openConversation }: {
    close: () => void;
    openConversation: (email: string) => Promise<void>;
}) {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const dialog = useRef<HTMLDialogElement>(null);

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
            onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}
            onClick={(event) => { if (!busy && event.target === event.currentTarget) close(); }}>
            <form onSubmit={submit} className="search-dialog__form">
                <div className="search-dialog__heading">
                    <h2 id="search-title">گفتگوی جدید</h2>
                    <button type="button" className="icon-button" aria-label="بستن جست‌وجو" disabled={busy} onClick={close}>
                        <LuX aria-hidden="true" />
                    </button>
                </div>
                <label className="field">
                    <span>ایمیل کامل مخاطب</span>
                    <span className="field__control">
                        <LuMail aria-hidden="true" />
                        <input type="email" autoComplete="off" dir="ltr" required value={email} onChange={(event) => setEmail(event.target.value)}
                            placeholder="name@example.com" disabled={busy} autoFocus />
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
