import type { WebSocket } from 'ws';
import type { ClientMessage, Player } from '../../types.js';
import { getGuestByPlayerId, setGuestRoom } from '../../guestSessions.js';
import { TOTAL_ROUNDS, createGame } from '../../gameEngine.js';
import {
  addPlayerToRoom,
  canStartGame,
  createRoom,
  deleteRoom,
  getPlayerRoom,
  getPublicRooms,
  getRoom,
  getRoomByCode,
  removePlayerFromRoom,
  setPlayerReady,
  setRoomStatus,
  updateRoomGameState,
} from '../../roomManager.js';
import { removePlayerFromActiveGame } from '../disconnect.js';
import { resolvePlayerInfo } from '../playerInfo.js';
import { handleRoundOver } from '../rounds.js';
import { broadcastToRoom, sanitizeGameState, sanitizeRoom, send, sendToPlayer } from '../shared.js';

export async function handleLobbyMessage(ws: WebSocket, playerId: string, message: ClientMessage): Promise<boolean> {
  switch (message.type) {
    case 'GET_PUBLIC_ROOMS': {
      send(ws, { type: 'PUBLIC_ROOMS', payload: { rooms: getPublicRooms().map(sanitizeRoom) } });
      return true;
    }

    case 'CREATE_ROOM': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }

      const { maxPlayers, isPublic, hasJokers } = message.payload;
      if (maxPlayers < 2 || maxPlayers > 6) {
        send(ws, { type: 'ERROR', payload: { message: 'Max players must be 2–6' } });
        return true;
      }

      const existingRoom = getPlayerRoom(playerId);
      if (existingRoom) {
        removePlayerFromRoom(existingRoom.id, playerId);
        const updatedExistingRoom = getRoom(existingRoom.id);
        if (updatedExistingRoom) {
          broadcastToRoom(existingRoom.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(updatedExistingRoom) } });
        }
      }

      const room = createRoom(playerId, { maxPlayers, isPublic, hasJokers });
      const info = await resolvePlayerInfo(playerId);
      const player: Player = { ...info, hand: [], score: 0, hasOpened: false, isReady: false, isConnected: true };
      addPlayerToRoom(room.id, player);

      const guestSession = getGuestByPlayerId(playerId);
      if (guestSession) setGuestRoom(guestSession.sessionId, room.id);

      send(ws, { type: 'ROOM_CREATED', payload: { room: sanitizeRoom(getRoom(room.id)!) } });
      return true;
    }

    case 'JOIN_ROOM': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }

      const { roomId, code } = message.payload;
      let room = roomId ? getRoom(roomId) : code ? getRoomByCode(code) : null;
      if (!room) {
        send(ws, { type: 'ERROR', payload: { message: 'Room not found' } });
        return true;
      }
      if (room.status !== 'waiting') {
        send(ws, { type: 'ERROR', payload: { message: 'Game already started' } });
        return true;
      }
      if (room.players.length >= room.maxPlayers) {
        send(ws, { type: 'ERROR', payload: { message: 'Room is full' } });
        return true;
      }

      const existingRoom = getPlayerRoom(playerId);
      if (existingRoom && existingRoom.id !== room.id) {
        removePlayerFromRoom(existingRoom.id, playerId);
        const updatedExistingRoom = getRoom(existingRoom.id);
        if (updatedExistingRoom) {
          broadcastToRoom(existingRoom.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(updatedExistingRoom) } });
        }
      }

      const info = await resolvePlayerInfo(playerId);
      const player: Player = { ...info, hand: [], score: 0, hasOpened: false, isReady: false, isConnected: true };
      if (!addPlayerToRoom(room.id, player)) {
        send(ws, { type: 'ERROR', payload: { message: 'Could not join room' } });
        return true;
      }

      const guestSession = getGuestByPlayerId(playerId);
      if (guestSession) setGuestRoom(guestSession.sessionId, room.id);

      room = getRoom(room.id)!;
      send(ws, { type: 'ROOM_JOINED', payload: { room: sanitizeRoom(room) } });
      broadcastToRoom(room.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(room) } }, playerId);
      return true;
    }

    case 'LEAVE_ROOM': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }

      const room = getPlayerRoom(playerId);
      if (!room) {
        send(ws, { type: 'ROOM_LEFT', payload: {} });
        return true;
      }

      const guestSession = getGuestByPlayerId(playerId);
      if (guestSession) setGuestRoom(guestSession.sessionId, undefined);

      if (room.status === 'playing' && room.gameState) {
        const { newState, winnerId } = removePlayerFromActiveGame(room.gameState, playerId);
        removePlayerFromRoom(room.id, playerId);
        const updatedRoom = getRoom(room.id);

        if (!updatedRoom) {
          send(ws, { type: 'ROOM_LEFT', payload: {} });
          return true;
        }

        if (newState.players.length === 0) {
          deleteRoom(room.id);
          send(ws, { type: 'ROOM_LEFT', payload: {} });
          return true;
        }

        updateRoomGameState(room.id, newState);
        if (winnerId) {
          await handleRoundOver(room.id, newState, winnerId, false);
        } else {
          broadcastToRoom(room.id, {
            type: 'GAME_STATE_UPDATE',
            payload: { gameState: sanitizeGameState(newState) },
          });
        }
      } else {
        removePlayerFromRoom(room.id, playerId);
        const updatedRoom = getRoom(room.id);
        if (updatedRoom) {
          broadcastToRoom(room.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(updatedRoom) } });
        }
      }

      send(ws, { type: 'ROOM_LEFT', payload: {} });
      return true;
    }

    case 'PLAYER_READY': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }

      const room = getPlayerRoom(playerId);
      if (!room) {
        send(ws, { type: 'ERROR', payload: { message: 'Not in a room' } });
        return true;
      }

      setPlayerReady(room.id, playerId, message.payload.ready);
      const updatedRoom = getRoom(room.id)!;
      broadcastToRoom(room.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(updatedRoom) } });
      return true;
    }

    case 'START_GAME': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }

      const room = getPlayerRoom(playerId);
      if (!room) {
        send(ws, { type: 'ERROR', payload: { message: 'Not in a room' } });
        return true;
      }
      if (room.hostId !== playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Only the host can start' } });
        return true;
      }
      if (!canStartGame(room.id)) {
        send(ws, { type: 'ERROR', payload: { message: 'All players must be ready (min 2)' } });
        return true;
      }

      const gameState = createGame(
        room.players.map(player => player.id),
        room.hasJokers,
        {
          roundNumber: 1,
          totalRounds: TOTAL_ROUNDS,
          existingPlayers: room.players.map(player => ({
            id: player.id,
            nickname: player.nickname,
            isGuest: player.isGuest,
            isReady: player.isReady,
            isConnected: player.isConnected,
            score: player.score,
          })),
        },
      );

      updateRoomGameState(room.id, gameState);
      setRoomStatus(room.id, 'playing');

      for (const player of gameState.players) {
        sendToPlayer(player.id, {
          type: 'GAME_STARTED',
          payload: { gameState: sanitizeGameState(gameState), yourHand: player.hand, drawnCard: null },
        });
      }
      return true;
    }

    default:
      return false;
  }
}
