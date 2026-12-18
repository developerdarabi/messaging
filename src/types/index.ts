export interface User {
    id: string;
    name: string;
    email: string;
}

export interface Session {
    user: User;
    accessToken: string;
    socketToken: string;
    expiresAt: string;
}

export interface Message {
    _id: string;
    conversationId: string;
    senderId: string;
    clientMessageId: string;
    text: string;
    createdAt: string;
}

export interface Conversation {
    id: string;
    peer: Pick<User, 'id' | 'name'>;
    activityAt?: string;
    lastMessage?: Message | null;
}

export interface Page<T> {
    items: T[];
    nextBefore: string | null;
}
