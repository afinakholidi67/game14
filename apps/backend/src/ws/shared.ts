import type { WebSocket } from 'ws';
import type { ClientMessage, GameState, PublicGameState, Room } from '../types.js';
import { getRoom } from '../roomManager.js';

const connections = new Map<string, WebSocket>();

export function send(ws: WebSocket, message: object): void {
  if (ws.readyState === 1) ws.send(JSON.stringify(message));
}

export function bindPlayerConnection(playerId: string, ws: WebSocket): void {
  connections.set(playerId, ws);
}

export function unbindPlayerConnection(playerId: string): void {
  connections.delete(playerId);
}

export function getPlayerIdForWs(ws: WebSocket): string {
  for (const [id, conn] of connections.entries()) {
    if (conn === ws) return id;
  }
  return '';
}

export function sendToPlayer(playerId: string, message: object): void {
  const ws = connections.get(playerId);
  if (ws) send(ws, message);
}

export function broadcastToRoom(roomId: string, message: object, excludeId?: string): void {
  const room = getRoom(roomId);
  if (!room) return;
  for (const player of room.players) {
    if (player.id !== excludeId) sendToPlayer(player.id, message);
  }
}

export function sanitizeRoom(room: Room): Omit<Room, 'gameState'> {
  const { gameState: _gameState, ...rest } = room;
  return rest;
}

export function sanitizeGameState(state: GameState): PublicGameState {
  return {
    currentPlayerId: state.currentPlayerId,
    phase: state.phase,
    turnNumber: state.turnNumber,
    roundNumber: state.roundNumber,
    totalRounds: state.totalRounds,
    mustDrawFromDeck: state.mustDrawFromDeck,
    players: state.players.map(player => ({
      id: player.id,
      nickname: player.nickname,
      isGuest: player.isGuest,
      handCount: player.hand.length,
      score: player.score,
      hasOpened: player.hasOpened,
      isReady: player.isReady,
      isConnected: player.isConnected,
    })),
    deck: { remaining: state.deck.length },
    discardPile: state.discardPile.slice(-3),
    melds: state.melds,
  };
}

export function cloneState<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

export function logAction(
  playerId: string,
  action: ClientMessage['type'],
  result: 'success' | 'error',
  details?: Record<string, unknown>,
): void {
  console.log('[ACTION]', {
    ts: new Date().toISOString(),
    playerId: playerId || 'unknown',
    action,
    result,
    ...details,
  });
}
