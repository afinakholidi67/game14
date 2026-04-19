import { v4 as uuidv4 } from 'uuid';
import type { GameState, Player, Room } from './types.js';

const rooms = new Map<string, Room>();
// Maps playerId -> roomId for fast lookup
const playerRoomIndex = new Map<string, string>();

function generateCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function hasRoomCode(code: string): boolean {
  for (const room of rooms.values()) {
    if (room.code === code) return true;
  }
  return false;
}

function generateUniqueCode(): string {
  let code = generateCode();
  let tries = 0;
  while (hasRoomCode(code)) {
    tries += 1;
    if (tries > 10_000) throw new Error('Unable to generate unique room code');
    code = generateCode();
  }
  return code;
}

export function createRoom(
  hostId: string,
  options: { maxPlayers: number; isPublic: boolean; hasJokers: boolean },
): Room {
  const room: Room = {
    id: uuidv4(),
    code: generateUniqueCode(),
    hostId,
    players: [],
    maxPlayers: options.maxPlayers,
    isPublic: options.isPublic,
    hasJokers: options.hasJokers,
    status: 'waiting',
  };
  rooms.set(room.id, room);
  return room;
}

export function getRoom(roomId: string): Room | null {
  return rooms.get(roomId) ?? null;
}

export function getRoomByCode(code: string): Room | null {
  for (const room of rooms.values()) {
    if (room.code === code.toUpperCase()) return room;
  }
  return null;
}

export function getPublicRooms(): Room[] {
  return Array.from(rooms.values()).filter(r => r.isPublic && r.status === 'waiting');
}

export function getPlayerRoom(playerId: string): Room | null {
  const roomId = playerRoomIndex.get(playerId);
  if (!roomId) return null;
  return rooms.get(roomId) ?? null;
}

export function addPlayerToRoom(roomId: string, player: Player): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;
  if (room.players.length >= room.maxPlayers) return false;
  if (room.players.find(p => p.id === player.id)) return false; // already in

  room.players.push(player);
  playerRoomIndex.set(player.id, roomId);
  return true;
}

export function removePlayerFromRoom(roomId: string, playerId: string): void {
  const room = rooms.get(roomId);
  if (!room) return;
  room.players = room.players.filter(p => p.id !== playerId);
  playerRoomIndex.delete(playerId);

  if (room.players.length === 0) {
    rooms.delete(roomId);
    return;
  }

  // Pass host to next player
  if (room.hostId === playerId && room.players.length > 0) {
    room.hostId = room.players[0].id;
  }
}

export function setPlayerReady(roomId: string, playerId: string, ready: boolean): void {
  const room = rooms.get(roomId);
  if (!room) return;
  const player = room.players.find(p => p.id === playerId);
  if (player) player.isReady = ready;
}

export function canStartGame(roomId: string): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;
  return room.players.length >= 2 && room.players.every(p => p.isReady);
}

export function updateRoomGameState(roomId: string, state: GameState): void {
  const room = rooms.get(roomId);
  if (room) room.gameState = state;
}

export function setRoomStatus(roomId: string, status: Room['status']): void {
  const room = rooms.get(roomId);
  if (room) room.status = status;
}

export function deleteRoom(roomId: string): void {
  const room = rooms.get(roomId);
  if (room) {
    for (const p of room.players) playerRoomIndex.delete(p.id);
    rooms.delete(roomId);
  }
}
