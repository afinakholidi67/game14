import { WebSocketServer } from 'ws';
import { handleAuthRequest } from './auth.js';
import { handleConnection } from './wsHandler.js';
import { getPublicRooms } from './roomManager.js';
import type { Room } from './types.js';

const PORT = Number(process.env.PORT ?? 3001);
const WS_PORT = Number(process.env.WS_PORT ?? 3002);

function cors(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json',
  };
}

function sanitizeRoom(room: Room): Omit<Room, 'gameState'> {
  const { gameState: _gs, ...rest } = room;
  return rest;
}

// ─── HTTP API ─────────────────────────────────────────────────────────────────

const httpServer = Bun.serve({
  port: PORT,
  async fetch(req: Request) {
    const url = new URL(req.url);

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors() });
    }

    if (url.pathname.startsWith('/api/auth')) {
      return handleAuthRequest(req);
    }

    if (url.pathname === '/api/rooms') {
      if (req.method !== 'GET') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: cors() });
      }
      const rooms = getPublicRooms().map(sanitizeRoom);
      return new Response(JSON.stringify({ rooms }), { headers: cors() });
    }

    if (url.pathname === '/api/health') {
      const publicRooms = getPublicRooms();
      const players = publicRooms.reduce((sum, room) => sum + room.players.length, 0);
      return new Response(
        JSON.stringify({ status: 'ok', ts: new Date().toISOString(), publicRooms: publicRooms.length, players }),
        { headers: cors() },
      );
    }

    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: cors() });
  },
});

console.log(`HTTP  → http://localhost:${PORT}`);

// ─── WebSocket Server ─────────────────────────────────────────────────────────

const wss = new WebSocketServer({ port: WS_PORT });

wss.on('connection', (ws) => handleConnection(ws));
wss.on('listening', () => console.log(`WS    → ws://localhost:${WS_PORT}`));
wss.on('error', err => console.error('[WSS] Error:', err));

console.log('Game 14 backend ready 🃏');

export { httpServer };
