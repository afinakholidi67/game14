import type { WebSocket } from 'ws';
import type { Card, ClientMessage } from '../../types.js';
import { addToMeld, discardCard, drawCard, playMeld, validateMeld } from '../../gameEngine.js';
import { getPlayerRoom, updateRoomGameState } from '../../roomManager.js';
import { resolvePlayerInfo } from '../playerInfo.js';
import { handleRoundOver } from '../rounds.js';
import { broadcastToRoom, sanitizeGameState, send, sendToPlayer } from '../shared.js';

export async function handleGameMessage(ws: WebSocket, playerId: string, message: ClientMessage): Promise<boolean> {
  switch (message.type) {
    case 'DRAW_CARD': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }
      const room = getPlayerRoom(playerId);
      if (!room?.gameState) {
        send(ws, { type: 'ERROR', payload: { message: 'No active game' } });
        return true;
      }

      const { newState } = drawCard(room.gameState, playerId, message.payload.from);
      updateRoomGameState(room.id, newState);

      const player = newState.players.find(entry => entry.id === playerId)!;
      sendToPlayer(playerId, { type: 'YOUR_HAND', payload: { hand: player.hand, drawnCard: newState.drawnCard } });
      broadcastToRoom(room.id, { type: 'GAME_STATE_UPDATE', payload: { gameState: sanitizeGameState(newState) } });
      return true;
    }

    case 'PLAY_MELD': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }
      const room = getPlayerRoom(playerId);
      if (!room?.gameState) {
        send(ws, { type: 'ERROR', payload: { message: 'No active game' } });
        return true;
      }

      const melds = message.payload.melds as Card[][];
      if (!Array.isArray(melds) || melds.length === 0) {
        send(ws, { type: 'ERROR', payload: { message: 'At least one meld is required' } });
        return true;
      }
      for (const meld of melds) {
        if (!Array.isArray(meld) || meld.length < 3) {
          send(ws, { type: 'ERROR', payload: { message: 'Each meld must contain at least 3 cards' } });
          return true;
        }
        if (!validateMeld(meld).valid) {
          send(ws, { type: 'ERROR', payload: { message: 'Invalid meld payload' } });
          return true;
        }
      }

      const { newState } = playMeld(room.gameState, playerId, melds);
      updateRoomGameState(room.id, newState);

      const player = newState.players.find(entry => entry.id === playerId)!;
      sendToPlayer(playerId, { type: 'YOUR_HAND', payload: { hand: player.hand, drawnCard: newState.drawnCard } });
      broadcastToRoom(room.id, { type: 'GAME_STATE_UPDATE', payload: { gameState: sanitizeGameState(newState) } });
      return true;
    }

    case 'ADD_TO_MELD': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }
      const room = getPlayerRoom(playerId);
      if (!room?.gameState) {
        send(ws, { type: 'ERROR', payload: { message: 'No active game' } });
        return true;
      }

      const { newState } = addToMeld(room.gameState, playerId, message.payload.meldId, message.payload.cards as Card[]);
      updateRoomGameState(room.id, newState);

      const player = newState.players.find(entry => entry.id === playerId)!;
      sendToPlayer(playerId, { type: 'YOUR_HAND', payload: { hand: player.hand, drawnCard: newState.drawnCard } });
      broadcastToRoom(room.id, { type: 'GAME_STATE_UPDATE', payload: { gameState: sanitizeGameState(newState) } });
      return true;
    }

    case 'DISCARD': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }
      const room = getPlayerRoom(playerId);
      if (!room?.gameState) {
        send(ws, { type: 'ERROR', payload: { message: 'No active game' } });
        return true;
      }

      const { newState, roundWinner } = discardCard(room.gameState, playerId, message.payload.card as Card);
      updateRoomGameState(room.id, newState);

      const player = newState.players.find(entry => entry.id === playerId)!;
      sendToPlayer(playerId, { type: 'YOUR_HAND', payload: { hand: player.hand, drawnCard: newState.drawnCard } });
      broadcastToRoom(room.id, { type: 'GAME_STATE_UPDATE', payload: { gameState: sanitizeGameState(newState) } });

      if (roundWinner) {
        await handleRoundOver(room.id, newState, roundWinner.winnerId, roundWinner.isFullHandWin);
      }
      return true;
    }

    case 'CHAT_MESSAGE': {
      if (!playerId) {
        send(ws, { type: 'ERROR', payload: { message: 'Not connected' } });
        return true;
      }
      const room = getPlayerRoom(playerId);
      if (!room) {
        send(ws, { type: 'ERROR', payload: { message: 'Not in a room' } });
        return true;
      }

      const info = await resolvePlayerInfo(playerId);
      const text = message.payload.message.trim().slice(0, 200);
      if (!text) return true;

      broadcastToRoom(room.id, {
        type: 'CHAT_MESSAGE',
        payload: { playerId, nickname: info.nickname, message: text, timestamp: new Date().toISOString() },
      });
      return true;
    }

    default:
      return false;
  }
}
