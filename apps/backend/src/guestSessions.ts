import { v4 as uuidv4 } from 'uuid';
import type { GuestSession } from './types.js';

const sessions = new Map<string, GuestSession>();
const INACTIVITY_MS = 30 * 60 * 1000; // 30 minutes

export function createGuestSession(nickname: string): GuestSession {
  const session: GuestSession = {
    sessionId: uuidv4(),
    playerId: uuidv4(),
    nickname,
    lastSeen: new Date(),
  };
  sessions.set(session.sessionId, session);
  return session;
}

export function getGuestSession(sessionId: string): GuestSession | null {
  return sessions.get(sessionId) ?? null;
}

export function getGuestByPlayerId(playerId: string): GuestSession | null {
  for (const session of sessions.values()) {
    if (session.playerId === playerId) return session;
  }
  return null;
}

export function updateGuestActivity(sessionId: string): void {
  const s = sessions.get(sessionId);
  if (s) s.lastSeen = new Date();
}

export function setGuestRoom(sessionId: string, roomId: string | undefined): void {
  const s = sessions.get(sessionId);
  if (s) s.roomId = roomId;
}

export function removeGuestSession(sessionId: string): void {
  sessions.delete(sessionId);
}

export function cleanupInactiveSessions(): void {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.lastSeen.getTime() > INACTIVITY_MS) {
      sessions.delete(id);
    }
  }
}

// Run cleanup every 5 minutes
setInterval(cleanupInactiveSessions, 5 * 60 * 1000);
