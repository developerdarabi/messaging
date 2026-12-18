import { android, inbox, nativeEnabled } from './android';
import type { Message } from '../types';

export function enabled() {
    try {
        if (android) return nativeEnabled();
        return 'Notification' in window && Notification.permission === 'granted'
            && localStorage.getItem('najva.muted') !== '1';
    } catch { return false; }
}

let worker: Promise<ServiceWorkerRegistration> | undefined;
export function registerNotifications() {
    if (!('serviceWorker' in navigator)) return;
    worker ??= navigator.serviceWorker.register('/notify.js').then(() => navigator.serviceWorker.ready)
        .catch(error => { worker = undefined; throw error; });
    return worker;
}

export async function notify(user: string, message: Message, signal: AbortSignal) {
    if (!enabled() || signal.aborted || message.senderId === user) return;
    if (android) return inbox.show({ id: message._id, conversation: message.conversationId, user });
    const tag = 'najva-' + user + '-' + message._id;
    const show = async () => {
        const registration = await registerNotifications()?.catch(() => undefined);
        if (signal.aborted || !enabled()) return;
        const key = 'najva.notified';
        const recent: string[] = JSON.parse(localStorage.getItem(key) || '[]');
        if (recent.includes(tag)) return;
        const options = { tag, icon: '/statics/najva.svg', body: 'پیام جدید دارید.' };
        if (registration) await registration.showNotification('نجوا', options);
        else {
            const alert = new Notification('نجوا', options);
            alert.onclick = () => { window.focus(); alert.close(); };
        }
        localStorage.setItem(key, JSON.stringify([...recent.slice(-499), tag]));
    };
    if (navigator.locks) await navigator.locks.request('najva.notifications', show);
    else await show();
}
