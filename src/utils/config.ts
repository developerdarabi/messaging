export const apiBase = import.meta.env.VITE_MESSENGER_API_BASE_URL ||
    (import.meta.env.DEV ? 'http://localhost:3000/api/messenger' : '');

export const socketUrl = import.meta.env.VITE_SOCKET_URL ||
    (import.meta.env.DEV ? 'http://localhost:3001' : '');
