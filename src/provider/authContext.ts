import { createContext, useContext } from 'react';
import type { Session, User } from '../types';
import type { SessionRequest } from '../utils/api';

interface AuthContextType {
    session: Session | null;
    user: User | null;
    notice: string;
    acceptSession: (session: Session) => void;
    authorized: SessionRequest;
    logout: () => void;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within AuthProvider');
    return context;
}

