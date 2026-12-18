import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import AuthProvider from './provider/Auth';
import '@fontsource-variable/vazirmatn';
import './index.css';

import { android } from './utils/android';

const root = createRoot(document.getElementById('root')!);
const content = (
    <StrictMode>
        <AuthProvider>
            <App />
        </AuthProvider>
    </StrictMode>
);
if (android) {
    void import('./AndroidShell').then(({ default: Shell }) => root.render(<Shell>{content}</Shell>));
} else root.render(content);
