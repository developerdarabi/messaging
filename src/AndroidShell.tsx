import { useState, useEffect, type ReactNode } from 'react';
import { IonApp, IonActionSheet, IonToast, setupIonicReact } from '@ionic/react';
import '@ionic/react/css/core.css';
import { App } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import { Keyboard } from '@capacitor/keyboard';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { inbox, vibrate } from './utils/android';
import './android.css';

setupIonicReact({ mode: 'md', hardwareBackButton: false });

export default function AndroidShell({ children }: { children: ReactNode }) {
    const [text, setText] = useState('');
    const [toast, setToast] = useState('');
    useEffect(() => {
        const action = (event: Event) => { vibrate(); setText((event as CustomEvent<string>).detail); };
        const online = () => window.dispatchEvent(new Event('online'));
        const open = async () => {
            const { conversation } = await inbox.take();
            if (conversation) {
                sessionStorage.setItem('najva.thread', conversation);
                window.dispatchEvent(new Event('najva-open'));
            }
        };
        window.addEventListener('najva-actions', action);
        const subscriptions = [
            App.addListener('backButton', () => {
                if (document.querySelector('ion-action-sheet:not(.overlay-hidden)')) return setText('');
                if (window.dispatchEvent(new Event('najva-back', { cancelable: true }))) void App.minimizeApp();
            }),
            App.addListener('resume', () => { online(); void open(); }),
            Network.addListener('networkStatusChange', status => {
                if (status.connected) online();
                setToast(status.connected ? 'دوباره متصل شدید' : 'اتصال اینترنت قطع شد');
            }),
            Keyboard.addListener('keyboardDidShow', () => {
                const timeline = document.querySelector('.thread__scroll');
                if (timeline && document.activeElement?.tagName === 'TEXTAREA') timeline.scrollTop = timeline.scrollHeight;
            }),
        ];
        void open();
        void StatusBar.setStyle({ style: Style.Light });
        void SplashScreen.hide();
        return () => {
            window.removeEventListener('najva-actions', action);
            subscriptions.forEach(sub => void sub.then(listener => listener.remove()));
        };
    }, []);
    return <IonApp>
        {children}
        <IonActionSheet isOpen={!!text} header="پیام" onDidDismiss={() => setText('')} buttons={[
            { text: 'کپی متن', handler: () => { void Clipboard.write({ string: text }).then(() => setToast('متن کپی شد')); } },
            { text: 'اشتراک‌گذاری', handler: () => { void Share.share({ text }).catch(() => undefined); } },
            { text: 'انصراف', role: 'cancel' },
        ]} />
        <IonToast isOpen={!!toast} message={toast} duration={2200} onDidDismiss={() => setToast('')} />
    </IonApp>;
}
