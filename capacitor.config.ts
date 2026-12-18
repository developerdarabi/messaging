import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
    appId: 'app.najva.messenger',
    appName: 'نجوا',
    webDir: 'dist',
    server: { hostname: 'rayano-messenger-mjd.vercel.app', androidScheme: 'https', cleartext: false },
    android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
    plugins: {
        SplashScreen: { launchAutoHide: true, launchShowDuration: 800, backgroundColor: '#163c35', showSpinner: false },
        LocalNotifications: { smallIcon: 'ic_stat_najva', iconColor: '#24534b' },
        StatusBar: { overlaysWebView: false, backgroundColor: '#ffffff', style: 'LIGHT' },
        Keyboard: { resizeOnFullScreen: true },
    },
};
export default config;
