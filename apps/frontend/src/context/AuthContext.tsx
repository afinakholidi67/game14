import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUser } from '../types';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

interface AuthContextValue {
  // Registered user
  user: AuthUser | null;
  token: string | null;
  // Guest
  isGuest: boolean;
  guestNickname: string | null;
  sessionId: string | null;
  // Shared
  playerId: string | null;
  isLoading: boolean;
  // Actions
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, nickname: string) => Promise<void>;
  setGuestInfo: (playerId: string, nickname: string, sessionId: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [guestNickname, setGuestNickname] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Restore session from localStorage
  useEffect(() => {
    const savedToken = localStorage.getItem('auth_token');
    const savedSessionId = localStorage.getItem('session_id');
    const savedPlayerId = localStorage.getItem('player_id');
    const savedNickname = localStorage.getItem('guest_nickname');

    if (savedToken) {
      setToken(savedToken);
      // Validate token with server
      fetch(`${API_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${savedToken}` } })
        .then(r => r.json())
        .then((data: { user?: AuthUser }) => {
          if (data.user) {
            setUser(data.user);
            setPlayerId(data.user.id);
          } else {
            // Token invalid — clear
            localStorage.removeItem('auth_token');
            setToken(null);
          }
        })
        .catch(() => {
          setToken(null);
        })
        .finally(() => setIsLoading(false));
    } else if (savedSessionId && savedPlayerId && savedNickname) {
      setSessionId(savedSessionId);
      setPlayerId(savedPlayerId);
      setGuestNickname(savedNickname);
      setIsGuest(true);
      setIsLoading(false);
    } else {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
    if (!res.ok || !data.token) throw new Error(data.error ?? 'Login failed');

    localStorage.setItem('auth_token', data.token);
    localStorage.setItem('player_id', data.user!.id);
    setToken(data.token);
    setUser(data.user!);
    setPlayerId(data.user!.id);
    setIsGuest(false);
  }, []);

  const register = useCallback(async (email: string, password: string, nickname: string) => {
    const res = await fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, nickname }),
    });
    const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
    if (!res.ok || !data.token) throw new Error(data.error ?? 'Registration failed');

    localStorage.setItem('auth_token', data.token);
    localStorage.setItem('player_id', data.user!.id);
    setToken(data.token);
    setUser(data.user!);
    setPlayerId(data.user!.id);
    setIsGuest(false);
  }, []);

  const setGuestInfo = useCallback((pid: string, nickname: string, sid: string) => {
    localStorage.setItem('session_id', sid);
    localStorage.setItem('player_id', pid);
    localStorage.setItem('guest_nickname', nickname);
    setSessionId(sid);
    setPlayerId(pid);
    setGuestNickname(nickname);
    setIsGuest(true);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('session_id');
    localStorage.removeItem('player_id');
    localStorage.removeItem('guest_nickname');
    setToken(null);
    setUser(null);
    setSessionId(null);
    setPlayerId(null);
    setGuestNickname(null);
    setIsGuest(false);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, isGuest, guestNickname, sessionId, playerId, isLoading, login, register, setGuestInfo, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
