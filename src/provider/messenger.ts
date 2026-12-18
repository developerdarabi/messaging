import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { useAuth } from './authContext';
import type { Conversation, Message, Page, Session } from '../types';
import { ApiError, errorMessage, pagePath } from '../utils/api';
import { enabled, notify } from '../utils/notifications';
import { socketUrl } from '../utils/config';

interface Pending {
    message: Message;
    error?: string;
    canRetry?: boolean;
}

interface History {
    messages: Message[];
    pending: Pending[];
    head: string | null;
    nextBefore: string | null;
    loaded: boolean;
}

const emptyHistory: History = { messages: [], pending: [], head: null, nextBefore: null, loaded: false };
const listPath = '/conversations';
const messagePath = (id: string) => listPath + '/' + encodeURIComponent(id) + '/messages';

function mergeMessages(existing: Message[], incoming: Message[]) {
    const byId = new Map(existing.map((message) => [message._id, message]));
    for (const message of incoming) byId.set(message._id, message);
    return [...byId.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

function mergeConversations(existing: Conversation[], incoming: Conversation[]) {
    const byId = new Map(existing.map((conversation) => [conversation.id, conversation]));
    for (const conversation of incoming) {
        const previous = byId.get(conversation.id);
        if (!previous?.activityAt || !conversation.activityAt ||
            Date.parse(conversation.activityAt) >= Date.parse(previous.activityAt)) {
            byId.set(conversation.id, { ...previous, ...conversation });
        }
    }
    return [...byId.values()].sort((a, b) =>
        (b.activityAt ? Date.parse(b.activityAt) : 0) - (a.activityAt ? Date.parse(a.activityAt) : 0));
}

function sameDraft(a: Message, b: Message) {
    return a.senderId === b.senderId && a.clientMessageId === b.clientMessageId;
}

export function useMessenger(session: Session) {
    const { authorized } = useAuth();
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [nextConversation, setNextConversation] = useState<string | null>(null);
    const [selected, setSelected] = useState<Conversation | null>(null);
    const [history, setHistory] = useState<Map<string, History>>(new Map());
    const [listError, setListError] = useState('');
    const [listLoaded, setListLoaded] = useState(false);
    const [historyErrors, setHistoryErrors] = useState<Record<string, string>>({});
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [loadingConversations, setLoadingConversations] = useState(false);
    const selectedId = useRef<string | null>(null);
    const histories = useRef(new Map<string, History>());
    const list = useRef<{ firstPage: Conversation[]; loaded: boolean }>({ firstPage: [], loaded: false });
    const [read, setRead] = useState<Set<string>>(() => {
        try {
            const saved = JSON.parse(sessionStorage.getItem('najva.read') || 'null');
            if (saved?.userId === session.user.id && Array.isArray(saved.ids)) return new Set<string>(saved.ids);
        } catch { /* Optional receipt cache. */ }
        return new Set<string>();
    });
    useEffect(() => {
        if (!read.size) return;
        try {
            sessionStorage.setItem('najva.read', JSON.stringify({ userId: session.user.id, ids: [...read].slice(-1000) }));
        } catch { /* Continue without storage. */ }
    }, [read, session.user.id]);
    const watches = useRef(new Map<string, () => void>());
    const visible = useRef(new Set<string>());
    const visibility = useCallback((id: string, shown: boolean) => {
        if (!shown) { visible.current.delete(id); return; }
        visible.current.add(id);
        watches.current.get(id)?.();
    }, []);
    const socket = useRef<Socket | null>(null);
    const refresh = useRef<() => void>(() => {});
    const olderRequests = useRef(new Set<string>());
    const listRequest = useRef(false);

    const updateHistory = useCallback((id: string, update: (previous: History) => History) => {
        histories.current.set(id, update(histories.current.get(id) ?? emptyHistory));
        setHistory(new Map(histories.current));
    }, []);
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;

        const heads = new Map<string, string | undefined>();
        const started = Date.now();
        async function checkIncoming(conversation: Conversation, initial: boolean) {
            const { id, lastMessage } = conversation;
            const head = heads.get(id);
            if (initial || !enabled() || !lastMessage || head === lastMessage._id) {
                heads.set(id, lastMessage?._id);
                return;
            }
            // A single conversation update can represent multiple messages, even while offline.
            const path = messagePath(id);
            const incoming: Message[] = [];
            const cursors = new Set<string>();
            let url = path;
            for (;;) {
                const page = await authorized<Page<Message>>(url, { signal });
                const stop = page.items.findIndex(m => m._id === head || (!head && Date.parse(m.createdAt) < started));
                incoming.push(...(stop < 0 ? page.items : page.items.slice(0, stop)));
                if (stop >= 0 || !page.nextBefore || cursors.has(page.nextBefore)) break;
                cursors.add(page.nextBefore);
                url = pagePath(path, page.nextBefore);
            }
            for (const message of incoming.reverse()) {
                if (signal.aborted) return;
                await notify(session.user.id, message, signal).catch(() => undefined);
            }
            heads.set(id, lastMessage._id);
        }

        async function syncConversations() {
            const previous = list.current.firstPage;
            const first = await authorized<Page<Conversation>>(listPath, { signal });
            const items = [...first.items];
            let before = first.nextBefore;
            const visited = new Set<string>();
            const overlaps = (page: Page<Conversation>) => page.items.some((item) =>
                previous.some((old) => old.id === item.id && old.activityAt === item.activityAt));
            let page = first;
            while (previous.length && before && !overlaps(page) && !visited.has(before)) {
                visited.add(before);
                page = await authorized<Page<Conversation>>(pagePath(listPath, before), { signal });
                items.push(...page.items);
                before = page.nextBefore;
            }
            if (signal.aborted) return;
            setConversations((old) => mergeConversations(old, items));
            if (!list.current.loaded) setNextConversation(before);
            else if (!before) setNextConversation(null);
            const initial = !list.current.loaded;
            list.current = { firstPage: first.items, loaded: true };
            setListLoaded(true);
            setListError('');
            await Promise.allSettled(items.map(item => checkIncoming(item, initial)));
        }

        async function syncMessages(id: string) {
            const { head, loaded } = histories.current.get(id) ?? emptyHistory;
            const path = messagePath(id);
            const first = await authorized<Page<Message>>(path, { signal });
            const items = [...first.items];
            let before = first.nextBefore;
            const visited = new Set<string>();
            let page = first;
            while (loaded && before && !page.items.some((message) => message._id === head) && !visited.has(before)) {
                visited.add(before);
                page = await authorized<Page<Message>>(pagePath(path, before), { signal });
                items.push(...page.items);
                before = page.nextBefore;
            }
            if (signal.aborted) return;
            updateHistory(id, (old) => ({
                messages: mergeMessages(old.messages, items.reverse()),
                pending: old.pending.filter(({ message }) => !items.some((stored) => sameDraft(stored, message))),
                head: first.items[0]?._id ?? null,
                nextBefore: old.loaded && before ? old.nextBefore : before,
                loaded: true,
            }));
            setHistoryErrors((old) => ({ ...old, [id]: '' }));
        }

        let running = false;
        let requested = false;
        async function synchronize() {
            requested = true;
            if (running) return;
            running = true;
            while (requested && !signal.aborted) {
                requested = false;
                const id = selectedId.current;
                await Promise.all([
                    syncConversations().catch((error: unknown) => {
                        if (!signal.aborted) setListError(errorMessage(error));
                    }),
                    id && syncMessages(id).catch((error: unknown) => {
                        if (!signal.aborted) setHistoryErrors((old) => ({ ...old, [id]: errorMessage(error) }));
                    }),
                ]);
            }
            running = false;
        }

        const sync = () => void synchronize();
        refresh.current = sync;
        let client: Socket | null = null;
        let retry: number | undefined;
        function retryConnection() {
            if (signal.aborted || retry !== undefined) return;
            retry = window.setTimeout(() => {
                retry = undefined;
                if (client && !client.active && !client.connected) client.connect();
            }, 5_000);
        }
        function disconnected() {
            watches.current.clear();
            sync();
            retryConnection();
        }
        const pending = watches.current;
        function watch(id: string, ack: (seen: boolean) => void) {
            const timer = window.setTimeout(() => {
                if (pending.get(id) === confirm) pending.delete(id);
            }, 120_000);
            const confirm = () => {
                window.clearTimeout(timer);
                pending.delete(id);
                ack(true);
            };
            pending.set(id, confirm);
            if (visible.current.has(id)) pending.get(id)?.();
        }
        function receivedRead(id: string) {
            setRead(old => new Set(old).add(id));
        }
        if (socketUrl) {
            client = io(socketUrl, {
                auth: { socketToken: session.socketToken }, autoConnect: false,
                transports: ['websocket'], path: import.meta.env.VITE_SOCKET_PATH || '/socket.io',
                addTrailingSlash: !import.meta.env.VITE_SOCKET_PATH,
                reconnection: true, reconnectionDelay: 1000, reconnectionDelayMax: 10000,
                randomizationFactor: 0.5,
            });
            socket.current = client;
            client.on('connect', sync);
            client.on('message:watch', watch);
            client.on('message:read', receivedRead);
            client.on('message:changed', sync);
            client.on('disconnect', disconnected);
            client.on('connect_error', retryConnection);
            client.connect();
        }

        function syncVisible() {
            if (document.visibilityState === 'visible' || enabled()) sync();
        }
        // Other instances and missed socket events converge through Rayano.
        const interval = window.setInterval(syncVisible, 5_000);
        window.addEventListener('online', sync);
        document.addEventListener('visibilitychange', syncVisible);
        window.addEventListener('focus', syncVisible);
        sync();
        return () => {
            controller.abort();
            window.clearInterval(interval);
            window.removeEventListener('online', sync);
            window.clearTimeout(retry);
            document.removeEventListener('visibilitychange', syncVisible);
            window.removeEventListener('focus', syncVisible);
            client?.off('connect', sync);
            client?.off('message:changed', sync);
            client?.off('disconnect', disconnected);
            client?.off('connect_error', retryConnection);
            client?.off('message:watch', watch);
            client?.off('message:read', receivedRead);
            pending.clear();
            client?.disconnect();
            socket.current = null;
            refresh.current = () => {};
        };
    }, [authorized, session.socketToken, session.user.id, updateHistory]);

    function select(conversation: Conversation) {
        selectedId.current = conversation.id;
        setSelected(conversation);
        refresh.current();
    }

    async function openConversation(email: string) {
        const conversation = await authorized<Conversation>(listPath, { body: { email } });
        setConversations((old) => old.some(({ id }) => id === conversation.id) ? old : [conversation, ...old]);
        select(conversation);
    }

    async function moreConversations() {
        if (!nextConversation || listRequest.current) return;
        listRequest.current = true;
        setLoadingConversations(true);
        try {
            const page = await authorized<Page<Conversation>>(pagePath(listPath, nextConversation));
            setConversations((old) => mergeConversations(old, page.items));
            setNextConversation((cursor) => cursor === nextConversation ? page.nextBefore : cursor);
            setListError('');
        } catch (error) {
            setListError(errorMessage(error));
        } finally {
            listRequest.current = false;
            setLoadingConversations(false);
        }
    }

    async function olderMessages(id: string) {
        const before = histories.current.get(id)?.nextBefore;
        if (!before || olderRequests.current.has(id)) return;
        olderRequests.current.add(id);
        setLoadingOlder(true);
        try {
            const page = await authorized<Page<Message>>(pagePath(messagePath(id), before));
            updateHistory(id, (old) => ({
                ...old,
                messages: mergeMessages(old.messages, [...page.items].reverse()),
                pending: old.pending.filter(({ message }) => !page.items.some((stored) => sameDraft(stored, message))),
                nextBefore: old.nextBefore === before ? page.nextBefore : old.nextBefore,
            }));
            setHistoryErrors((old) => ({ ...old, [id]: '' }));
        } catch (error) {
            setHistoryErrors((old) => ({ ...old, [id]: errorMessage(error) }));
        } finally {
            olderRequests.current.delete(id);
            setLoadingOlder(olderRequests.current.size > 0);
        }
    }

    async function send(message: Message, retry = false) {
        const { conversationId, clientMessageId, text } = message;
        const previous = histories.current.get(conversationId);
        if (retry && !previous?.pending.find((item) => item.canRetry && sameDraft(item.message, message))) return;
        updateHistory(conversationId, (old) => ({
            ...old,
            pending: [...old.pending.filter((item) => !sameDraft(item.message, message)), { message }],
        }));
        try {
            const stored = await authorized<Message>(messagePath(conversationId), { body: { clientMessageId, text } });
            updateHistory(conversationId, (old) => ({
                ...old,
                messages: mergeMessages(old.messages, [stored]),
                pending: old.pending.filter((item) => !sameDraft(item.message, stored)),
            }));
            if (socket.current?.connected) socket.current.emit('message:stored', { messageId: stored._id });
            refresh.current();
        } catch (error) {
            updateHistory(conversationId, (old) => ({
                ...old,
                pending: old.pending.map((item) => sameDraft(item.message, message)
                    ? { message, error: errorMessage(error), canRetry: !(error instanceof ApiError && error.status === 409) }
                    : item),
            }));
        }
    }

    return {
        read, visibility, conversations, nextConversation, listError, listLoaded, loadingConversations, moreConversations,
        selected: conversations.find(({ id }) => id === selected?.id) ?? selected,
        select, openConversation, send, loadingOlder, olderMessages,
        history: selected ? history.get(selected.id) ?? emptyHistory : emptyHistory,
        historyError: selected ? historyErrors[selected.id] : '',
        refresh: () => refresh.current(),
    };
}
