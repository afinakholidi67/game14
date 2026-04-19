// ─── Card & Deck ─────────────────────────────────────────────────────────────

export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades' | 'joker';

export interface Card {
  id: string;
  suit: Suit;
  value: number;
  label: string;
}

export interface Meld {
  id: string;
  cards: Card[];
  type: 'set' | 'sequence';
  ownerId: string;
}

// ─── Players ─────────────────────────────────────────────────────────────────

export interface PlayerPublic {
  id: string;
  nickname: string;
  isGuest: boolean;
  handCount: number;
  score: number;
  hasOpened: boolean;
  isReady: boolean;
  isConnected: boolean;
}

export interface RoomPlayer {
  id: string;
  nickname: string;
  isGuest: boolean;
  isReady: boolean;
  isConnected: boolean;
  hasOpened: boolean;
}

// ─── Game ─────────────────────────────────────────────────────────────────────

export interface PublicGameState {
  currentPlayerId: string;
  phase: 'draw' | 'play' | 'discard';
  turnNumber: number;
  roundNumber: number;
  totalRounds: number;
  mustDrawFromDeck: boolean;
  players: PlayerPublic[];
  deck: { remaining: number };
  discardPile: Card[];
  melds: Meld[];
}

export type RoundScoreReason =
  | 'winner-standard'
  | 'winner-full-hand'
  | 'opened-hand-value'
  | 'not-opened-penalty';

export interface RoundScoreBreakdown {
  playerId: string;
  nickname: string;
  delta: number;
  totalScore: number;
  reason: RoundScoreReason;
  handValue?: number;
}

export interface RoundOverPayload {
  roundNumber: number;
  winnerId: string;
  winner: string;
  isFullHandWin: boolean;
  breakdown: RoundScoreBreakdown[];
  scores: Record<string, number>;
}

export interface MatchRankingEntry {
  playerId: string;
  nickname: string;
  score: number;
  isWinner: boolean;
}

export interface GameOverPayload {
  winners: string[];
  winnerIds: string[];
  ranking: MatchRankingEntry[];
  scores: Record<string, number>;
}

export interface ChatMessage {
  playerId: string;
  nickname: string;
  message: string;
  timestamp: string;
}

// ─── Room ─────────────────────────────────────────────────────────────────────

export interface PublicRoom {
  id: string;
  code: string;
  hostId: string;
  players: RoomPlayer[];
  maxPlayers: number;
  isPublic: boolean;
  hasJokers: boolean;
  status: 'waiting' | 'playing' | 'finished';
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  nickname: string;
  email: string;
  wins: number;
  losses: number;
}

// ─── WebSocket Messages ───────────────────────────────────────────────────────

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

export type ServerMessage =
  | { type: 'SESSION_CREATED'; payload: { sessionId: string; playerId: string; nickname: string } }
  | { type: 'ROOM_CREATED'; payload: { room: PublicRoom } }
  | { type: 'ROOM_JOINED'; payload: { room: PublicRoom } }
  | { type: 'ROOM_LEFT'; payload: Record<string, never> }
  | { type: 'ROOM_UPDATED'; payload: { room: PublicRoom } }
  | { type: 'GAME_STARTED'; payload: { gameState: PublicGameState; yourHand: Card[]; drawnCard: Card | null } }
  | { type: 'GAME_STATE_UPDATE'; payload: { gameState: PublicGameState } }
  | { type: 'YOUR_HAND'; payload: { hand: Card[]; drawnCard: Card | null } }
  | { type: 'ROUND_OVER'; payload: RoundOverPayload }
  | { type: 'GAME_OVER'; payload: GameOverPayload }
  | { type: 'CHAT_MESSAGE'; payload: { playerId: string; nickname: string; message: string; timestamp: string } }
  | { type: 'PUBLIC_ROOMS'; payload: { rooms: PublicRoom[] } }
  | { type: 'ERROR'; payload: { message: string } };
