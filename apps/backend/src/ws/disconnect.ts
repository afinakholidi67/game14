import type { GameState } from '../types.js';
import { getPlayerRoom, getRoom, removePlayerFromRoom, updateRoomGameState } from '../roomManager.js';
import { broadcastToRoom, cloneState, sanitizeGameState, sanitizeRoom } from './shared.js';

export function removePlayerFromActiveGame(state: GameState, playerId: string): { newState: GameState; winnerId?: string } {
  const newState = cloneState(state);
  const playerIndex = newState.players.findIndex(player => player.id === playerId);
  if (playerIndex === -1) return { newState };

  const wasCurrentPlayer = newState.currentPlayerId === playerId;
  const leavingPlayer = newState.players[playerIndex];
  newState.discardPile.push(...leavingPlayer.hand);
  newState.players.splice(playerIndex, 1);

  if (wasCurrentPlayer && newState.drawnCard) {
    newState.discardPile.push(newState.drawnCard);
  }

  newState.drawnCard = null;
  newState.drawnFrom = null;
  newState.mustDrawFromDeck = false;
  newState.turnOpenedPlayerId = null;

  if (newState.players.length === 1) {
    return { newState, winnerId: newState.players[0].id };
  }

  if (
    newState.players.length > 1
    && (wasCurrentPlayer || !newState.players.some(player => player.id === newState.currentPlayerId))
  ) {
    let nextIdx = playerIndex % newState.players.length;
    for (let tries = 0; tries < newState.players.length; tries += 1) {
      if (newState.players[nextIdx].isConnected) break;
      nextIdx = (nextIdx + 1) % newState.players.length;
    }
    newState.currentPlayerId = newState.players[nextIdx].id;
    newState.phase = 'draw';
    newState.turnNumber += 1;
  }

  return { newState };
}

function applyDisconnectToActiveGame(state: GameState, playerId: string): GameState {
  const newState = cloneState(state);
  const disconnectedPlayer = newState.players.find(player => player.id === playerId);
  if (!disconnectedPlayer) return newState;
  disconnectedPlayer.isConnected = false;

  if (newState.currentPlayerId !== playerId) {
    return newState;
  }

  if (newState.drawnCard) {
    newState.discardPile.push(newState.drawnCard);
  }
  newState.drawnCard = null;
  newState.drawnFrom = null;
  newState.mustDrawFromDeck = false;
  newState.turnOpenedPlayerId = null;
  newState.phase = 'draw';

  const currentIdx = newState.players.findIndex(player => player.id === playerId);
  for (let tries = 0; tries < newState.players.length; tries += 1) {
    const nextIdx = (currentIdx + tries + 1) % newState.players.length;
    if (!newState.players[nextIdx].isConnected) continue;
    newState.currentPlayerId = newState.players[nextIdx].id;
    newState.turnNumber += 1;
    return newState;
  }

  return newState;
}

export function handlePlayerDisconnect(playerId: string): void {
  const room = getPlayerRoom(playerId);
  if (!room) return;

  if (room.status === 'playing' && room.gameState) {
    const nextState = applyDisconnectToActiveGame(room.gameState, playerId);
    updateRoomGameState(room.id, nextState);
    broadcastToRoom(room.id, {
      type: 'GAME_STATE_UPDATE',
      payload: { gameState: sanitizeGameState(nextState) },
    });
    return;
  }

  removePlayerFromRoom(room.id, playerId);
  const updated = getRoom(room.id);
  if (updated) {
    broadcastToRoom(room.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(updated) } });
  }
}
