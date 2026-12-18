import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import svgr from 'vite-plugin-svgr';

export default defineConfig({
    build: { target: 'chrome83' },
    plugins: [svgr(), react()],
    server: { host: 'localhost', port: 5173, strictPort: true },
});
