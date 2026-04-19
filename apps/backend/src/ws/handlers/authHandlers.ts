import type { WebSocket } from 'ws';
import type { ClientMessage } from '../../types.js';
import { getUserById, verifyToken } from '../../auth.js';
import { createGuestSession, getGuestSession, updateGuestActivity } from '../../guestSessions.js';
import { getPlayerRoom, getRoom, updateRoomGameState } from '../../roomManager.js';
import {
  bindPlayerConnection,
  broadcastToRoom,
  sanitizeGameState,
  sanitizeRoom,
  send,
} from '../shared.js';

export async function handleAuthMessage(ws: WebSocket, message: ClientMessage): Promise<boolean> {
  switch (message.type) {
    case 'GUEST_CONNECT': {
      const { nickname, sessionId } = message.payload;

      if (sessionId) {
        const existing = getGuestSession(sessionId);
        if (existing) {
          updateGuestActivity(sessionId);
          bindPlayerConnection(existing.playerId, ws);
          send(ws, {
            type: 'SESSION_CREATED',
            payload: { sessionId: existing.sessionId, playerId: existing.playerId, nickname: existing.nickname },
          });

          if (existing.roomId) {
            const room = getRoom(existing.roomId);
            if (room?.status === 'playing' && room.gameState) {
              const gamePlayer = room.gameState.players.find(player => player.id === existing.playerId);
              if (gamePlayer) {
                gamePlayer.isConnected = true;
                updateRoomGameState(room.id, room.gameState);
                send(ws, {
                  type: 'GAME_STARTED',
                  payload: {
                    gameState: sanitizeGameState(room.gameState),
                    yourHand: gamePlayer.hand,
                    drawnCard: room.gameState.drawnCard,
                  },
                });
                broadcastToRoom(
                  room.id,
                  {
                    type: 'GAME_STATE_UPDATE',
                    payload: { gameState: sanitizeGameState(room.gameState) },
                  },
                  existing.playerId,
                );
              }
            } else if (room) {
              send(ws, { type: 'ROOM_JOINED', payload: { room: sanitizeRoom(room) } });
            }
          }
          return true;
        }
      }

      const name = nickname.trim();
      if (name.length < 2 || name.length > 20) {
        send(ws, { type: 'ERROR', payload: { message: 'Nickname must be 2–20 characters' } });
        return true;
      }

      const session = createGuestSession(name);
      bindPlayerConnection(session.playerId, ws);
      send(ws, {
        type: 'SESSION_CREATED',
        payload: { sessionId: session.sessionId, playerId: session.playerId, nickname: session.nickname },
      });
      return true;
    }

    case 'AUTH_CONNECT': {
      const payload = await verifyToken(message.payload.token);
      if (!payload) {
        send(ws, { type: 'ERROR', payload: { message: 'Invalid token' } });
        return true;
      }

      const user = await getUserById(payload.userId);
      if (!user) {
        send(ws, { type: 'ERROR', payload: { message: 'User not found' } });
        return true;
      }

      bindPlayerConnection(user.id, ws);
      send(ws, { type: 'SESSION_CREATED', payload: { sessionId: '', playerId: user.id, nickname: user.nickname } });

      const room = getPlayerRoom(user.id);
      if (room?.status === 'playing' && room.gameState) {
        const gamePlayer = room.gameState.players.find(player => player.id === user.id);
        if (gamePlayer) {
          gamePlayer.isConnected = true;
          updateRoomGameState(room.id, room.gameState);
          send(ws, {
            type: 'GAME_STARTED',
            payload: {
              gameState: sanitizeGameState(room.gameState),
              yourHand: gamePlayer.hand,
              drawnCard: room.gameState.drawnCard,
            },
          });
        }
      } else if (room) {
        send(ws, { type: 'ROOM_JOINED', payload: { room: sanitizeRoom(room) } });
      }
      return true;
    }

    case 'RECONNECT': {
      const session = getGuestSession(message.payload.sessionId);
      if (!session) {
        send(ws, { type: 'ERROR', payload: { message: 'Session not found' } });
        return true;
      }

      updateGuestActivity(session.sessionId);
      bindPlayerConnection(session.playerId, ws);
      send(ws, {
        type: 'SESSION_CREATED',
        payload: { sessionId: session.sessionId, playerId: session.playerId, nickname: session.nickname },
      });

      if (session.roomId) {
        const room = getRoom(session.roomId);
        if (room?.status === 'playing' && room.gameState) {
          const gamePlayer = room.gameState.players.find(player => player.id === session.playerId);
          if (gamePlayer) {
            gamePlayer.isConnected = true;
            updateRoomGameState(room.id, room.gameState);
            send(ws, {
              type: 'GAME_STARTED',
              payload: {
                gameState: sanitizeGameState(room.gameState),
                yourHand: gamePlayer.hand,
                drawnCard: room.gameState.drawnCard,
              },
            });
          }
        }
      }
      return true;
    }

    default:
      return false;
  }
}
