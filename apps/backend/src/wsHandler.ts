import type { WebSocket } from 'ws';
import type { Card, ClientMessage, GameState, Player, PublicGameState, Room } from './types.js';
import {
  createGuestSession,
  getGuestByPlayerId,
  getGuestSession,
  setGuestRoom,
  updateGuestActivity,
} from './guestSessions.js';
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
} from './roomManager.js';
import {
  addToMeld,
  calculateHandScore,
  checkWinner,
  createGame,
  discardCard,
  drawCard,
  playMeld,
} from './gameEngine.js';
import { getUserById, updateUserStats, verifyToken } from './auth.js';

// playerId -> WebSocket
const connections = new Map<string, WebSocket>();

// ─── Helpers ──────────────────────────────────────────────────────────────────

function send(ws: WebSocket, message: object): void {
  if (ws.readyState === 1) ws.send(JSON.stringify(message));
}

export function sendToPlayer(playerId: string, message: object): void {
  const ws = connections.get(playerId);
  if (ws) send(ws, message);
}

export function broadcastToRoom(roomId: string, message: object, excludeId?: string): void {
  const room = getRoom(roomId);
  if (!room) return;
  for (const p of room.players) {
    if (p.id !== excludeId) sendToPlayer(p.id, message);
  }
}

function getPlayerIdForWs(ws: WebSocket): string {
  for (const [id, conn] of connections.entries()) {
    if (conn === ws) return id;
  }
  return '';
}

function sanitizeRoom(room: Room): Omit<Room, 'gameState'> {
  const { gameState: _gs, ...rest } = room;
  return rest;
}

function sanitizeGameState(state: GameState): PublicGameState {
  return {
    currentPlayerId: state.currentPlayerId,
    phase: state.phase,
    turnNumber: state.turnNumber,
    mustDrawFromDeck: state.mustDrawFromDeck,
    players: state.players.map(p => ({
      id: p.id,
      nickname: p.nickname,
      isGuest: p.isGuest,
      handCount: p.hand.length,
      hasOpened: p.hasOpened,
      isReady: p.isReady,
      isConnected: p.isConnected,
    })),
    deck: { remaining: state.deck.length },
    discardPile: state.discardPile.slice(-3), // show up to 3 top cards
    melds: state.melds,
  };
}

function removePlayerFromActiveGame(state: GameState, playerId: string): { newState: GameState; winnerId?: string } {
  const newState = JSON.parse(JSON.stringify(state)) as GameState;
  const playerIndex = newState.players.findIndex(p => p.id === playerId);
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

  if (newState.players.length === 1) {
    return { newState, winnerId: newState.players[0].id };
  }

  if (
    newState.players.length > 1
    && (wasCurrentPlayer || !newState.players.some(p => p.id === newState.currentPlayerId))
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

async function resolvePlayerInfo(playerId: string): Promise<{ id: string; nickname: string; isGuest: boolean }> {
  const guest = getGuestByPlayerId(playerId);
  if (guest) return { id: playerId, nickname: guest.nickname, isGuest: true };
  const user = await getUserById(playerId);
  if (user) return { id: playerId, nickname: user.nickname, isGuest: false };
  return { id: playerId, nickname: 'Unknown', isGuest: true };
}

// ─── Disconnect ───────────────────────────────────────────────────────────────

function handlePlayerDisconnect(playerId: string): void {
  const room = getPlayerRoom(playerId);
  if (!room) return;

  if (room.status === 'playing' && room.gameState) {
    const player = room.gameState.players.find(p => p.id === playerId);
    if (player) {
      player.isConnected = false;
      updateRoomGameState(room.id, room.gameState);
      broadcastToRoom(room.id, {
        type: 'GAME_STATE_UPDATE',
        payload: { gameState: sanitizeGameState(room.gameState) },
      });
    }
  } else {
    removePlayerFromRoom(room.id, playerId);
    const updated = getRoom(room.id);
    if (updated) {
      broadcastToRoom(room.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(updated) } });
    }
  }
}

// ─── Game Over ────────────────────────────────────────────────────────────────

async function handleGameOver(roomId: string, state: GameState, winnerId: string): Promise<void> {
  const scores: Record<string, number> = {};
  for (const p of state.players) scores[p.id] = calculateHandScore(p.hand);

  setRoomStatus(roomId, 'finished');

  for (const p of state.players) {
    if (!p.isGuest) await updateUserStats(p.id, p.id === winnerId);
  }

  const winner = state.players.find(p => p.id === winnerId);
  broadcastToRoom(roomId, {
    type: 'GAME_OVER',
    payload: { winner: winner?.nickname ?? winnerId, scores },
  });

  // Clean up after 60 s
  setTimeout(() => deleteRoom(roomId), 60_000);
}

// ─── Connection Lifecycle ─────────────────────────────────────────────────────

export function handleConnection(ws: WebSocket): void {
  console.log('[WS] New connection');

  ws.on('message', async (data: Buffer) => {
    let message: ClientMessage;
    try {
      message = JSON.parse(data.toString()) as ClientMessage;
    } catch {
      send(ws, { type: 'ERROR', payload: { message: 'Invalid JSON' } });
      return;
    }

    const playerId = getPlayerIdForWs(ws);
    try {
      await dispatch(ws, playerId, message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'An error occurred';
      send(ws, { type: 'ERROR', payload: { message: msg } });
    }
  });

  ws.on('close', () => {
    const playerId = getPlayerIdForWs(ws);
    if (playerId) {
      connections.delete(playerId);
      handlePlayerDisconnect(playerId);
    }
    console.log('[WS] Connection closed');
  });

  ws.on('error', err => console.error('[WS] Error:', err));
}

// ─── Message Dispatcher ───────────────────────────────────────────────────────

async function dispatch(ws: WebSocket, playerId: string, message: ClientMessage): Promise<void> {
  switch (message.type) {
    // ── Auth ──────────────────────────────────────────────────────────────────
    case 'GUEST_CONNECT': {
      const { nickname, sessionId } = message.payload;

      if (sessionId) {
        const existing = getGuestSession(sessionId);
        if (existing) {
          updateGuestActivity(sessionId);
          connections.set(existing.playerId, ws);
          send(ws, {
            type: 'SESSION_CREATED',
            payload: { sessionId: existing.sessionId, playerId: existing.playerId, nickname: existing.nickname },
          });
          // Restore room state
          if (existing.roomId) {
            const room = getRoom(existing.roomId);
            if (room?.status === 'playing' && room.gameState) {
              const gp = room.gameState.players.find(p => p.id === existing.playerId);
              if (gp) {
                gp.isConnected = true;
                updateRoomGameState(room.id, room.gameState);
                send(ws, {
                  type: 'GAME_STARTED',
                  payload: { gameState: sanitizeGameState(room.gameState), yourHand: gp.hand, drawnCard: room.gameState.drawnCard },
                });
                broadcastToRoom(room.id, {
                  type: 'GAME_STATE_UPDATE',
                  payload: { gameState: sanitizeGameState(room.gameState) },
                }, existing.playerId);
              }
            } else if (room) {
              send(ws, { type: 'ROOM_JOINED', payload: { room: sanitizeRoom(room) } });
            }
          }
          return;
        }
      }

      const name = nickname.trim();
      if (name.length < 2 || name.length > 20) {
        send(ws, { type: 'ERROR', payload: { message: 'Nickname must be 2–20 characters' } });
        return;
      }

      const session = createGuestSession(name);
      connections.set(session.playerId, ws);
      send(ws, {
        type: 'SESSION_CREATED',
        payload: { sessionId: session.sessionId, playerId: session.playerId, nickname: session.nickname },
      });
      break;
    }

    case 'AUTH_CONNECT': {
      const payload = await verifyToken(message.payload.token);
      if (!payload) { send(ws, { type: 'ERROR', payload: { message: 'Invalid token' } }); return; }

      const user = await getUserById(payload.userId);
      if (!user) { send(ws, { type: 'ERROR', payload: { message: 'User not found' } }); return; }

      connections.set(user.id, ws);
      send(ws, { type: 'SESSION_CREATED', payload: { sessionId: '', playerId: user.id, nickname: user.nickname } });

      // Restore game
      const room = getPlayerRoom(user.id);
      if (room?.status === 'playing' && room.gameState) {
        const gp = room.gameState.players.find(p => p.id === user.id);
        if (gp) {
          gp.isConnected = true;
          updateRoomGameState(room.id, room.gameState);
          send(ws, {
            type: 'GAME_STARTED',
            payload: { gameState: sanitizeGameState(room.gameState), yourHand: gp.hand, drawnCard: room.gameState.drawnCard },
          });
        }
      } else if (room) {
        send(ws, { type: 'ROOM_JOINED', payload: { room: sanitizeRoom(room) } });
      }
      break;
    }

    case 'RECONNECT': {
      const session = getGuestSession(message.payload.sessionId);
      if (!session) { send(ws, { type: 'ERROR', payload: { message: 'Session not found' } }); return; }

      updateGuestActivity(session.sessionId);
      connections.set(session.playerId, ws);
      send(ws, {
        type: 'SESSION_CREATED',
        payload: { sessionId: session.sessionId, playerId: session.playerId, nickname: session.nickname },
      });

      if (session.roomId) {
        const room = getRoom(session.roomId);
        if (room?.status === 'playing' && room.gameState) {
          const gp = room.gameState.players.find(p => p.id === session.playerId);
          if (gp) {
            gp.isConnected = true;
            updateRoomGameState(room.id, room.gameState);
            send(ws, {
              type: 'GAME_STARTED',
              payload: { gameState: sanitizeGameState(room.gameState), yourHand: gp.hand, drawnCard: room.gameState.drawnCard },
            });
          }
        }
      }
      break;
    }

    // ── Lobby ─────────────────────────────────────────────────────────────────
    case 'GET_PUBLIC_ROOMS': {
      send(ws, { type: 'PUBLIC_ROOMS', payload: { rooms: getPublicRooms().map(sanitizeRoom) } });
      break;
    }

    case 'CREATE_ROOM': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }

      const { maxPlayers, isPublic, hasJokers } = message.payload;
      if (maxPlayers < 2 || maxPlayers > 6) {
        send(ws, { type: 'ERROR', payload: { message: 'Max players must be 2–6' } }); return;
      }

      const existingRoom = getPlayerRoom(playerId);
      if (existingRoom) {
        removePlayerFromRoom(existingRoom.id, playerId);
        const er = getRoom(existingRoom.id);
        if (er) broadcastToRoom(existingRoom.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(er) } });
      }

      const room = createRoom(playerId, { maxPlayers, isPublic, hasJokers });
      const info = await resolvePlayerInfo(playerId);
      const player: Player = { ...info, hand: [], hasOpened: false, isReady: false, isConnected: true };
      addPlayerToRoom(room.id, player);

      const gs = getGuestByPlayerId(playerId);
      if (gs) setGuestRoom(gs.sessionId, room.id);

      send(ws, { type: 'ROOM_CREATED', payload: { room: sanitizeRoom(getRoom(room.id)!) } });
      break;
    }

    case 'JOIN_ROOM': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }

      const { roomId, code } = message.payload;
      let room = roomId ? getRoom(roomId) : code ? getRoomByCode(code) : null;
      if (!room) { send(ws, { type: 'ERROR', payload: { message: 'Room not found' } }); return; }
      if (room.status !== 'waiting') { send(ws, { type: 'ERROR', payload: { message: 'Game already started' } }); return; }
      if (room.players.length >= room.maxPlayers) { send(ws, { type: 'ERROR', payload: { message: 'Room is full' } }); return; }

      const existingRoom = getPlayerRoom(playerId);
      if (existingRoom && existingRoom.id !== room.id) {
        removePlayerFromRoom(existingRoom.id, playerId);
        const er = getRoom(existingRoom.id);
        if (er) broadcastToRoom(existingRoom.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(er) } });
      }

      const info = await resolvePlayerInfo(playerId);
      const player: Player = { ...info, hand: [], hasOpened: false, isReady: false, isConnected: true };
      if (!addPlayerToRoom(room.id, player)) { send(ws, { type: 'ERROR', payload: { message: 'Could not join room' } }); return; }

      const gs = getGuestByPlayerId(playerId);
      if (gs) setGuestRoom(gs.sessionId, room.id);

      room = getRoom(room.id)!;
      send(ws, { type: 'ROOM_JOINED', payload: { room: sanitizeRoom(room) } });
      broadcastToRoom(room.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(room) } }, playerId);
      break;
    }

    case 'LEAVE_ROOM': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }
      const room = getPlayerRoom(playerId);
      if (!room) { send(ws, { type: 'ROOM_LEFT', payload: {} }); return; }

      const gs = getGuestByPlayerId(playerId);
      if (gs) setGuestRoom(gs.sessionId, undefined);

      if (room.status === 'playing' && room.gameState) {
        const { newState, winnerId } = removePlayerFromActiveGame(room.gameState, playerId);
        removePlayerFromRoom(room.id, playerId);
        const updated = getRoom(room.id);

        if (!updated) {
          send(ws, { type: 'ROOM_LEFT', payload: {} });
          break;
        }

        if (newState.players.length === 0) {
          deleteRoom(room.id);
          send(ws, { type: 'ROOM_LEFT', payload: {} });
          break;
        }

        updateRoomGameState(room.id, newState);

        if (winnerId) {
          await handleGameOver(room.id, newState, winnerId);
        } else {
          broadcastToRoom(room.id, {
            type: 'GAME_STATE_UPDATE',
            payload: { gameState: sanitizeGameState(newState) },
          });
        }
      } else {
        removePlayerFromRoom(room.id, playerId);
        const updated = getRoom(room.id);
        if (updated) {
          broadcastToRoom(room.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(updated) } });
        }
      }

      send(ws, { type: 'ROOM_LEFT', payload: {} });
      break;
    }

    case 'PLAYER_READY': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }
      const room = getPlayerRoom(playerId);
      if (!room) { send(ws, { type: 'ERROR', payload: { message: 'Not in a room' } }); return; }
      setPlayerReady(room.id, playerId, message.payload.ready);
      const updated = getRoom(room.id)!;
      broadcastToRoom(room.id, { type: 'ROOM_UPDATED', payload: { room: sanitizeRoom(updated) } });
      break;
    }

    case 'START_GAME': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }
      const room = getPlayerRoom(playerId);
      if (!room) { send(ws, { type: 'ERROR', payload: { message: 'Not in a room' } }); return; }
      if (room.hostId !== playerId) { send(ws, { type: 'ERROR', payload: { message: 'Only the host can start' } }); return; }
      if (!canStartGame(room.id)) { send(ws, { type: 'ERROR', payload: { message: 'All players must be ready (min 2)' } }); return; }

      let gameState = createGame(room.players.map(p => p.id), room.hasJokers);
      for (const rp of room.players) {
        const gp = gameState.players.find(p => p.id === rp.id);
        if (gp) { gp.nickname = rp.nickname; gp.isGuest = rp.isGuest; gp.isConnected = true; }
      }

      updateRoomGameState(room.id, gameState);
      setRoomStatus(room.id, 'playing');

      for (const p of gameState.players) {
        sendToPlayer(p.id, {
          type: 'GAME_STARTED',
          payload: { gameState: sanitizeGameState(gameState), yourHand: p.hand, drawnCard: null },
        });
      }
      break;
    }

    // ── Game ──────────────────────────────────────────────────────────────────
    case 'DRAW_CARD': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }
      const room = getPlayerRoom(playerId);
      if (!room?.gameState) { send(ws, { type: 'ERROR', payload: { message: 'No active game' } }); return; }

      const { newState, card: _card } = drawCard(room.gameState, playerId, message.payload.from);
      updateRoomGameState(room.id, newState);

      const p = newState.players.find(pl => pl.id === playerId)!;
      sendToPlayer(playerId, { type: 'YOUR_HAND', payload: { hand: p.hand, drawnCard: newState.drawnCard } });
      broadcastToRoom(room.id, { type: 'GAME_STATE_UPDATE', payload: { gameState: sanitizeGameState(newState) } });
      break;
    }

    case 'PLAY_MELD': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }
      const room = getPlayerRoom(playerId);
      if (!room?.gameState) { send(ws, { type: 'ERROR', payload: { message: 'No active game' } }); return; }

      const { newState } = playMeld(room.gameState, playerId, message.payload.melds as Card[][]);
      updateRoomGameState(room.id, newState);

      const p = newState.players.find(pl => pl.id === playerId)!;
      sendToPlayer(playerId, { type: 'YOUR_HAND', payload: { hand: p.hand, drawnCard: newState.drawnCard } });
      broadcastToRoom(room.id, { type: 'GAME_STATE_UPDATE', payload: { gameState: sanitizeGameState(newState) } });

      const winner = checkWinner(newState);
      if (winner) await handleGameOver(room.id, newState, winner);
      break;
    }

    case 'ADD_TO_MELD': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }
      const room = getPlayerRoom(playerId);
      if (!room?.gameState) { send(ws, { type: 'ERROR', payload: { message: 'No active game' } }); return; }

      const { newState } = addToMeld(room.gameState, playerId, message.payload.meldId, message.payload.cards as Card[]);
      updateRoomGameState(room.id, newState);

      const p = newState.players.find(pl => pl.id === playerId)!;
      sendToPlayer(playerId, { type: 'YOUR_HAND', payload: { hand: p.hand, drawnCard: newState.drawnCard } });
      broadcastToRoom(room.id, { type: 'GAME_STATE_UPDATE', payload: { gameState: sanitizeGameState(newState) } });

      const winner = checkWinner(newState);
      if (winner) await handleGameOver(room.id, newState, winner);
      break;
    }

    case 'DISCARD': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }
      const room = getPlayerRoom(playerId);
      if (!room?.gameState) { send(ws, { type: 'ERROR', payload: { message: 'No active game' } }); return; }

      const { newState } = discardCard(room.gameState, playerId, message.payload.card as Card);
      updateRoomGameState(room.id, newState);

      const p = newState.players.find(pl => pl.id === playerId)!;
      sendToPlayer(playerId, { type: 'YOUR_HAND', payload: { hand: p.hand, drawnCard: newState.drawnCard } });
      broadcastToRoom(room.id, { type: 'GAME_STATE_UPDATE', payload: { gameState: sanitizeGameState(newState) } });

      const winner = checkWinner(newState);
      if (winner) await handleGameOver(room.id, newState, winner);
      break;
    }

    case 'CHAT_MESSAGE': {
      if (!playerId) { send(ws, { type: 'ERROR', payload: { message: 'Not connected' } }); return; }
      const room = getPlayerRoom(playerId);
      if (!room) { send(ws, { type: 'ERROR', payload: { message: 'Not in a room' } }); return; }

      const info = await resolvePlayerInfo(playerId);
      const text = message.payload.message.trim().slice(0, 200);
      if (!text) return;

      broadcastToRoom(room.id, {
        type: 'CHAT_MESSAGE',
        payload: { playerId, nickname: info.nickname, message: text, timestamp: new Date().toISOString() },
      });
      break;
    }

    default:
      send(ws, { type: 'ERROR', payload: { message: 'Unknown message type' } });
  }
}
