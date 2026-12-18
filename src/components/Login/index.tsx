import { useState } from 'react';
import type { FormEvent } from 'react';
import { LuArrowLeft, LuKeyRound, LuMail } from 'react-icons/lu';
import { useAuth } from '../../provider/authContext';
import type { Session } from '../../types';
import { ApiError, errorMessage, request } from '../../utils/api';
import AppLogo from '../AppLogo';

function normalizeDigits(value: string) {
    return value.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) >= 0x06f0 ? digit.charCodeAt(0) - 0x06f0 : digit.charCodeAt(0) - 0x0660));
}


export default function Login() {
    const { acceptSession, notice } = useAuth();
    const [email, setEmail] = useState('');
    const [challengeId, setChallengeId] = useState('');
    const [code, setCode] = useState('');
    const [needsMfa, setNeedsMfa] = useState(false);
    const [mfaCode, setMfaCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function sendCode() {
        setBusy(true);
        setError('');
        try {
            const data = await request<{ challengeId: string }>('/auth/code', {
                body: { email: email.trim(), ...(challengeId && { previousId: challengeId }) },
            });
            setChallengeId(data.challengeId);
            setCode('');
            setNeedsMfa(false);
            setMfaCode('');
        } catch (error) {
            setError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        if (!challengeId) {
            await sendCode();
            return;
        }
        setBusy(true);
        setError('');
        try {
            const session = await request<Session>('/auth/verify', {
                body: { challengeId, code, ...(needsMfa && { mfaCode: mfaCode.trim() }) },
            });
            acceptSession(session);
        } catch (error) {
            if (error instanceof ApiError && ['MFA_REQUIRED', 'MFA_INVALID'].includes(error.code ?? '')) {
                setNeedsMfa(true);
            }
            setError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    }

    function changeEmail() {
        setChallengeId('');
        setCode('');
        setNeedsMfa(false);
        setMfaCode('');
        setError('');
    }

    const title = needsMfa ? 'تأیید هویت' : challengeId ? 'کد ورود را وارد کنید' : 'ورود به پیام‌رسان';

    return (
        <div className="login">
            <section className="login__panel" aria-labelledby="login-title">
                <header className="login__brand"><AppLogo /></header>
                <div className="login__content">
                    <div className="login__heading">
                        <h1 id="login-title">{title}</h1>
                        <p>
                            {needsMfa ? 'کد برنامهٔ احراز هویت یا کد بازیابی را وارد کنید.'
                                : challengeId ? 'کد فرستاده‌شده به ایمیل‌تان را وارد کنید.'
                                    : 'ایمیل‌تان را وارد کنید تا کد ورود برایتان ارسال شود.'}
                        </p>
                    </div>
                    <form onSubmit={submit} className="login__form">
                        <label className="field">
                            <span>ایمیل</span>
                            <span className="field__control">
                                <LuMail aria-hidden="true" />
                                <input dir="ltr" type="email" autoComplete="email" placeholder="name@example.com" required
                                    value={email} readOnly={!!challengeId} disabled={busy} onChange={(event) => setEmail(event.target.value)} />
                            </span>
                        </label>
                        {challengeId && (
                            <label className="field">
                                <span>کد شش‌رقمی ایمیل</span>
                                <span className="field__control">
                                    <LuKeyRound aria-hidden="true" />
                                    <input className="field__code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" autoFocus
                                        aria-describedby="code-expiry" value={code} disabled={busy} readOnly={needsMfa} required pattern="[0-9]{6}" maxLength={6}
                                        onChange={(event) => setCode(normalizeDigits(event.target.value).replace(/[^0-9]/g, '').slice(0, 6))} />
                                </span>
                                <span className="field__hint" id="code-expiry">اعتبار کد تا ۱۰ دقیقه و حداکثر پنج تلاش</span>
                            </label>
                        )}
                        {needsMfa && (
                            <label className="field">
                                <span>کد برنامهٔ احراز هویت یا کد بازیابی</span>
                                <span className="field__control">
                                    <LuKeyRound aria-hidden="true" />
                                    <input dir="ltr" autoComplete="off" value={mfaCode} required disabled={busy} autoFocus
                                        onChange={(event) => setMfaCode(normalizeDigits(event.target.value))} />
                                </span>
                            </label>
                        )}
                        {(error || notice) && <p role="alert" className="feedback feedback--error">{error || notice}</p>}
                        <button className="button button--primary button--stretch" disabled={busy}>
                            {busy ? 'در حال پردازش…' : challengeId ? 'تأیید و ورود' : 'ارسال کد ورود'}
                            <LuArrowLeft aria-hidden="true" />
                        </button>
                        {challengeId && (
                            <div className="login__actions">
                                <button className="text-button" type="button" disabled={busy} onClick={() => void sendCode()}>ارسال مجدد کد</button>
                                <button className="text-button" type="button" disabled={busy} onClick={changeEmail}>تغییر ایمیل</button>
                            </div>
                        )}
                    </form>
                </div>
            </section>
            <div className="login__art" aria-hidden="true" />
        </div>
    );
}
