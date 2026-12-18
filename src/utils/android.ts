import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Session } from '../types';

export const android = Capacitor.getPlatform() === 'android';
export const inbox = registerPlugin<{
    start(options: { token: string; user: string; expiry: number }): Promise<void>;
    stop(): Promise<void>;
    show(options: { id: string; conversation: string; user: string }): Promise<void>;
    take(): Promise<{ conversation?: string }>;
}>('NajvaInbox');

export function nativeEnabled() {
    return android && localStorage.getItem('najva.android.alerts') === 'on';
}

export async function alertsFor(session: Session, request: boolean) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const result = request ? await LocalNotifications.requestPermissions() : await LocalNotifications.checkPermissions();
    if (result.display !== 'granted') {
        await stopAlerts();
        return false;
    }
    await inbox.start({ token: session.accessToken, user: session.user.id, expiry: Date.parse(session.expiresAt) });
    localStorage.setItem('najva.android.alerts', 'on');
    return true;
}

export async function stopAlerts() {
    if (!android) return;
    localStorage.removeItem('najva.android.alerts');
    await inbox.stop();
}

export function vibrate() {
    if (android) void import('@capacitor/haptics').then(({Haptics, ImpactStyle}) =>
        Haptics.impact({ style: ImpactStyle.Light })).catch(() => undefined);
}
