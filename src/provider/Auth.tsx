import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session, User } from '../types';
import { ApiError, errorMessage, request } from '../utils/api';
import type { SessionRequest } from '../utils/api';

import { stopAlerts } from '../utils/android';
import { AuthContext } from './authContext';

const key = 'najva.session.v1';
function remember(value: Session | null) {
    try {
        sessionStorage.removeItem(key);
        if (value) localStorage.setItem(key, JSON.stringify(value));
        else {
            void stopAlerts().catch(() => undefined);
            localStorage.removeItem(key);
            localStorage.removeItem('najva.notified');
            sessionStorage.removeItem('najva.read');
        }
    } catch { /* Storage can be disabled. */ }
}
function restore(): Session | null {
    try {
        const s = JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key) || 'null');
        if (s?.user?.id && s.accessToken && s.socketToken && Date.parse(s.expiresAt) > Date.now()) {
            if (!localStorage.getItem(key)) remember(s);
            return s;
        }
    } catch { /* Ignore invalid storage. */ }
    remember(null);
    return null;
}

function scheduleExpiry(deadline: number, expire: () => void) {
    let timer: number;
    function schedule() {
        const remaining = deadline - Date.now();
        if (remaining <= 0) return expire();
        timer = window.setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    }
    schedule();
    return () => window.clearTimeout(timer);
}

export default function AuthProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<Session | null>(restore);
    const [checking, setChecking] = useState(!!session);
    const [retry, setRetry] = useState(0);
    const [user, setUser] = useState<User | null>(null);
    const [notice, setNotice] = useState('');
    const current = useRef<Session | null>(session);

    useEffect(() => {
        function changed(event: StorageEvent) {
            if (event.storageArea === localStorage && (event.key === key || event.key === null)) {
                sessionStorage.removeItem('najva.read');
                window.location.reload();
            }
        }
        window.addEventListener('storage', changed);
        return () => window.removeEventListener('storage', changed);
    }, []);

    const clearSession = useCallback((expected: Session, message = '') => {
        if (current.current !== expected) return;
        current.current = null;
        remember(null);
        setChecking(false);
        setSession(null);
        setUser(null);
        setNotice(message);
    }, []);

    const authorized = useCallback<SessionRequest>(async <T,>(path: string, options?: Parameters<SessionRequest>[1]) => {
        const active = current.current;
        if (!active || !(Date.parse(active.expiresAt) > Date.now())) {
            const message = 'نشست شما منقضی شده است. دوباره وارد شوید.';
            if (active) clearSession(active, message);
            throw new ApiError(message, 401);
        }
        try {
            const result = await request<T>(path, { ...options, token: active.accessToken });
            if (current.current !== active) throw new DOMException('Session ended', 'AbortError');
            return result;
        } catch (error) {
            if (error instanceof ApiError && error.status === 401 &&
                error.code !== 'MFA_REQUIRED' && error.code !== 'MFA_INVALID') {
                clearSession(active, error.message);
            }
            throw error;
        }
    }, [clearSession]);

    const acceptSession = useCallback((value: Session) => {
        if (!(Date.parse(value.expiresAt) > Date.now())) {
            throw new ApiError('نشست شما منقضی شده است. دوباره وارد شوید.', 401);
        }
        current.current = value;
        remember(value);
        setSession(value);
        setUser(value.user);
        setNotice('');
    }, []);

    useEffect(() => {
        if (!session) return;
        const controller = new AbortController();
        const expire = () => clearSession(session, 'نشست شما منقضی شده است. دوباره وارد شوید.');
        let cancelExpiry = scheduleExpiry(Date.parse(session.expiresAt), expire);
        void authorized<{ user: User; expiresAt: string }>('/auth/me', { signal: controller.signal }).then((data) => {
            if (controller.signal.aborted) return;
            if (data.user.id !== session.user.id || !(Date.parse(data.expiresAt) > Date.now())) {
                expire();
                return;
            }
            setUser(data.user);
            setChecking(false);
            setNotice('');
            cancelExpiry();
            cancelExpiry = scheduleExpiry(Math.min(Date.parse(data.expiresAt), Date.parse(session.expiresAt)), expire);
        }).catch(() => {
            if (!controller.signal.aborted && current.current === session) setNotice('بررسی نشست ممکن نشد.');
        });
        return () => {
            controller.abort();
            cancelExpiry();
        };
    }, [session, authorized, clearSession, retry]);

    function logout() {
        const active = current.current;
        if (!active) return;
        clearSession(active);
        void request('/auth/logout', { token: active.accessToken, body: {} })
            .catch((error: unknown) => {
                if (!current.current && !(error instanceof ApiError && error.status === 401)) {
                    setNotice(errorMessage(error));
                }
            });
    }

    if (checking) return <main className="app app--login" dir="rtl">
        <p role="status">{notice || 'در حال بررسی نشست…'}</p>
        {notice && <><button onClick={() => { setNotice(''); setRetry(n => n + 1); }}>تلاش دوباره</button>
            <button onClick={logout}>خروج</button></>}
    </main>;
    return <AuthContext.Provider value={{ session, user, notice, acceptSession, authorized, logout }}>{children}</AuthContext.Provider>;
}
