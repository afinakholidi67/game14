// ─── Card & Deck ────────────────────────────────────────────────────────────

export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades' | 'joker';

export interface Card {
  id: string;
  suit: Suit;
  value: number; // 1=Ace, 2-10, 11=J, 12=Q, 13=K, 0=Joker
  label: string; // 'A','2'...'10','J','Q','K','JKR'
}

export interface Meld {
  id: string;
  cards: Card[];
  type: 'set' | 'sequence';
  ownerId: string;
}

// ─── Player & Game ──────────────────────────────────────────────────────────

export interface Player {
  id: string;
  nickname: string;
  isGuest: boolean;
  hand: Card[];
  hasOpened: boolean;
  isReady: boolean;
  isConnected: boolean;
}

export interface GameState {
  players: Player[];
  deck: Card[];
  discardPile: Card[];
  melds: Meld[];
  drawnCard: Card | null;
  drawnFrom: 'deck' | 'discard' | null;
  mustDrawFromDeck: boolean;
  currentPlayerId: string;
  phase: 'draw' | 'play' | 'discard';
  turnNumber: number;
}

// Sanitised state sent to all clients (hides other players' hands)
export interface PublicGameState {
  currentPlayerId: string;
  phase: 'draw' | 'play' | 'discard';
  turnNumber: number;
  mustDrawFromDeck: boolean;
  players: Array<{
    id: string;
    nickname: string;
    isGuest: boolean;
    handCount: number;
    hasOpened: boolean;
    isReady: boolean;
    isConnected: boolean;
  }>;
  deck: { remaining: number };
  discardPile: Card[];
  melds: Meld[];
}

// ─── Room ────────────────────────────────────────────────────────────────────

export interface Room {
  id: string;
  code: string;
  hostId: string;
  players: Player[];
  maxPlayers: number;
  isPublic: boolean;
  hasJokers: boolean;
  status: 'waiting' | 'playing' | 'finished';
  gameState?: GameState;
}

// ─── Guest Session ───────────────────────────────────────────────────────────

export interface GuestSession {
  sessionId: string;
  playerId: string;
  nickname: string;
  roomId?: string;
  lastSeen: Date;
}

// ─── WebSocket Messages ──────────────────────────────────────────────────────

// Client → Server
export type ClientMessage =
  | { type: 'GUEST_CONNECT'; payload: { nickname: string; sessionId?: string } }
  | { type: 'AUTH_CONNECT'; payload: { token: string } }
  | { type: 'GET_PUBLIC_ROOMS'; payload: Record<string, never> }
  | { type: 'CREATE_ROOM'; payload: { maxPlayers: number; isPublic: boolean; hasJokers: boolean } }
  | { type: 'JOIN_ROOM'; payload: { roomId?: string; code?: string } }
  | { type: 'LEAVE_ROOM'; payload: Record<string, never> }
  | { type: 'PLAYER_READY'; payload: { ready: boolean } }
  | { type: 'START_GAME'; payload: Record<string, never> }
  | { type: 'DRAW_CARD'; payload: { from: 'deck' | 'discard' } }
  | { type: 'PLAY_MELD'; payload: { melds: Card[][] } }
  | { type: 'ADD_TO_MELD'; payload: { meldId: string; cards: Card[] } }
  | { type: 'DISCARD'; payload: { card: Card } }
  | { type: 'CHAT_MESSAGE'; payload: { message: string } }
  | { type: 'RECONNECT'; payload: { sessionId: string } };

// Server → Client
export type ServerMessage =
  | { type: 'SESSION_CREATED'; payload: { sessionId: string; playerId: string; nickname: string } }
  | { type: 'ROOM_CREATED'; payload: { room: Omit<Room, 'gameState'> } }
  | { type: 'ROOM_JOINED'; payload: { room: Omit<Room, 'gameState'> } }
  | { type: 'ROOM_LEFT'; payload: Record<string, never> }
  | { type: 'ROOM_UPDATED'; payload: { room: Omit<Room, 'gameState'> } }
  | { type: 'GAME_STARTED'; payload: { gameState: PublicGameState; yourHand: Card[]; drawnCard: Card | null } }
  | { type: 'GAME_STATE_UPDATE'; payload: { gameState: PublicGameState } }
  | { type: 'YOUR_HAND'; payload: { hand: Card[]; drawnCard: Card | null } }
  | { type: 'MOVE_RESULT'; payload: { success: boolean; error?: string } }
  | { type: 'GAME_OVER'; payload: { winner: string; scores: Record<string, number> } }
  | { type: 'CHAT_MESSAGE'; payload: { playerId: string; nickname: string; message: string; timestamp: string } }
  | { type: 'PUBLIC_ROOMS'; payload: { rooms: Array<Omit<Room, 'gameState'>> } }
  | { type: 'ERROR'; payload: { message: string } };
