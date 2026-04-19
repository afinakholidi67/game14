import type { WebSocket } from 'ws';
import type { ClientMessage } from './types.js';
import { handlePlayerDisconnect } from './ws/disconnect.js';
import { dispatch } from './ws/dispatch.js';
import { getPlayerIdForWs, logAction, send, unbindPlayerConnection } from './ws/shared.js';

export function handleConnection(ws: WebSocket): void {
  console.log('[WS] New connection');

  ws.on('message', async (data: Buffer) => {
    let message: ClientMessage;
    try {
      message = JSON.parse(data.toString()) as ClientMessage;
    } catch (error) {
      console.error('[WS] Failed to parse message', error);
      send(ws, { type: 'ERROR', payload: { message: 'Invalid JSON' } });
      return;
    }

    const playerId = getPlayerIdForWs(ws);
    try {
      await dispatch(ws, playerId, message);
      logAction(playerId, message.type, 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'An error occurred';
      logAction(playerId, message.type, 'error', { error: msg });
      send(ws, { type: 'ERROR', payload: { message: msg } });
    }
  });

  ws.on('close', () => {
    const playerId = getPlayerIdForWs(ws);
    if (playerId) {
      unbindPlayerConnection(playerId);
      handlePlayerDisconnect(playerId);
    }
    console.log('[WS] Connection closed');
  });

  ws.on('error', error => console.error('[WS] Error:', error));
}
