import type { WebSocket } from 'ws';
import type { ClientMessage } from '../types.js';
import { handleAuthMessage } from './handlers/authHandlers.js';
import { handleGameMessage } from './handlers/gameHandlers.js';
import { handleLobbyMessage } from './handlers/lobbyHandlers.js';
import { send } from './shared.js';

export async function dispatch(ws: WebSocket, playerId: string, message: ClientMessage): Promise<void> {
  if (await handleAuthMessage(ws, message)) return;
  if (await handleLobbyMessage(ws, playerId, message)) return;
  if (await handleGameMessage(ws, playerId, message)) return;
  send(ws, { type: 'ERROR', payload: { message: 'Unknown message type' } });
}
