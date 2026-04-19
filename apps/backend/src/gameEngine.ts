/**
 * Pure game engine — NO WebSocket, NO server logic.
 * All functions are deterministic given the same GameState.
 */
import { v4 as uuidv4 } from 'uuid';
import type { Card, GameState, Meld, Player, RoundScoreBreakdown, Suit } from './types.js';

const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
const VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
export const TOTAL_ROUNDS = 9;

function getLabelForValue(value: number): string {
  if (value === 1) return 'A';
  if (value === 11) return 'J';
  if (value === 12) return 'Q';
  if (value === 13) return 'K';
  return String(value);
}

/** Score a card where Ace can be configured as low (1) or high (10). */
function getCardScore(value: number, aceAsTen = false): number {
  if (value === 1) return aceAsTen ? 10 : 1;
  if (value >= 11) return 10;
  return value;
}

// ─── Deck ─────────────────────────────────────────────────────────────────────

export function createDeck(withJokers = false, deckCount = 2): Card[] {
  const deck: Card[] = [];
  for (let deckIndex = 0; deckIndex < deckCount; deckIndex++) {
    for (const suit of SUITS) {
      for (const value of VALUES) {
        deck.push({ id: uuidv4(), suit, value, label: getLabelForValue(value) });
      }
    }
    if (withJokers) {
      deck.push({ id: uuidv4(), suit: 'joker', value: 0, label: 'JKR' });
      deck.push({ id: uuidv4(), suit: 'joker', value: 0, label: 'JKR' });
    }
  }
  return deck;
}

export function shuffleDeck(deck: Card[]): Card[] {
  const d = [...deck];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// ─── Game Creation ────────────────────────────────────────────────────────────

interface CreateGameOptions {
  roundNumber?: number;
  totalRounds?: number;
  existingPlayers?: Array<Pick<Player, 'id' | 'nickname' | 'isGuest' | 'isReady' | 'isConnected' | 'score'>>;
  roundHistory?: GameState['roundHistory'];
}

export function createGame(playerIds: string[], withJokers = false, options: CreateGameOptions = {}): GameState {
  const deck = shuffleDeck(createDeck(withJokers, 2));
  const existingPlayersById = new Map((options.existingPlayers ?? []).map(player => [player.id, player]));

  const players: Player[] = playerIds.map(id => ({
    ...(existingPlayersById.get(id) ?? {}),
    id,
    nickname: existingPlayersById.get(id)?.nickname ?? '',
    isGuest: existingPlayersById.get(id)?.isGuest ?? false,
    hand: [],
    score: existingPlayersById.get(id)?.score ?? 0,
    hasOpened: false,
    isReady: existingPlayersById.get(id)?.isReady ?? false,
    isConnected: existingPlayersById.get(id)?.isConnected ?? true,
  }));

  // Deal 14 cards each (round-robin)
  for (let i = 0; i < 14; i++) {
    for (const player of players) {
      const card = deck.pop();
      if (card) player.hand.push(card);
    }
  }

  const firstDiscard = deck.pop()!;

  return {
    players,
    deck,
    discardPile: [firstDiscard],
    melds: [],
    drawnCard: null,
    drawnFrom: null,
    mustDrawFromDeck: false,
    currentPlayerId: playerIds[0],
    phase: 'draw',
    turnNumber: 1,
    roundNumber: options.roundNumber ?? 1,
    totalRounds: options.totalRounds ?? TOTAL_ROUNDS,
    roundHistory: options.roundHistory ? [...options.roundHistory] : [],
    turnOpenedPlayerId: null,
  };
}

// ─── Draw ─────────────────────────────────────────────────────────────────────

export function drawCard(
  state: GameState,
  playerId: string,
  from: 'deck' | 'discard',
): { newState: GameState; card: Card } {
  if (state.currentPlayerId !== playerId) throw new Error('Not your turn');
  if (state.phase !== 'draw') throw new Error('Not in draw phase');
  if (state.drawnCard) throw new Error('You must play or discard the active drawn card first');
  if (state.mustDrawFromDeck && from !== 'deck') throw new Error('You must draw from the deck');

  const newState = deepClone(state);
  let card: Card;

  if (from === 'deck') {
    if (newState.deck.length === 0) {
      // Reshuffle discard pile (keep top card)
      const top = newState.discardPile[newState.discardPile.length - 1];
      newState.deck = shuffleDeck(newState.discardPile.slice(0, -1));
      newState.discardPile = [top];
      if (newState.deck.length === 0) throw new Error('No cards available');
    }
    card = newState.deck.pop()!;
  } else {
    if (newState.discardPile.length === 0) throw new Error('Discard pile is empty');
    card = newState.discardPile.pop()!;
  }

  if (from === 'discard') {
    const player = newState.players.find(p => p.id === playerId)!;
    if (!player.hasOpened) {
      // Unopened players may still draw from discard, but they must immediately
      // use this exact card to open with >=51 in the same turn.
      newState.phase = 'play';
      newState.drawnCard = card;
      newState.drawnFrom = from;
      return { newState, card };
    }
  }

  newState.drawnCard = card;
  newState.drawnFrom = from;
  newState.mustDrawFromDeck = false;
  newState.phase = 'play';
  return { newState, card };
}

// ─── Meld Validation ─────────────────────────────────────────────────────────

export function validateMeld(cards: Card[]): { valid: boolean; type: 'set' | 'sequence' | null; score: number } {
  if (cards.length < 3) return { valid: false, type: null, score: 0 };

  const jokers = cards.filter(c => c.suit === 'joker');
  const nonJokers = cards.filter(c => c.suit !== 'joker');

  // Opening/meld scoring treats Ace as 10 when used for meld value totals.
  const score = cards.reduce((s, c) => s + getCardScore(c.value, true), 0);

  if (isValidSet(nonJokers, jokers.length)) return { valid: true, type: 'set', score };
  if (isValidSequence(nonJokers, jokers.length)) return { valid: true, type: 'sequence', score };
  return { valid: false, type: null, score: 0 };
}

function isValidSet(nonJokers: Card[], jokerCount: number): boolean {
  if (nonJokers.length === 0) return false;
  const value = nonJokers[0].value;
  if (!nonJokers.every(c => c.value === value)) return false;
  const suits = nonJokers.map(c => c.suit);
  if (new Set(suits).size !== suits.length) return false; // duplicate suits
  const total = nonJokers.length + jokerCount;
  return total >= 3 && total <= 4;
}

function isValidSequence(nonJokers: Card[], jokerCount: number): boolean {
  if (nonJokers.length === 0) return false;
  const suit = nonJokers[0].suit;
  if (!nonJokers.every(c => c.suit === suit)) return false;

  const sorted = [...nonJokers].sort((a, b) => a.value - b.value);
  let jokersLeft = jokerCount;
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].value - sorted[i - 1].value - 1;
    if (gap < 0) return false; // duplicate values
    if (gap > jokersLeft) return false;
    jokersLeft -= gap;
  }
  return true;
}

// ─── Opening Rule ─────────────────────────────────────────────────────────────

/**
 * Variant A: sum all cards from all melds played in the same turn.
 * Returns valid=true only when total >= 51 AND every meld is individually valid.
 */
export function validateOpening(melds: Card[][]): { valid: boolean; totalScore: number } {
  let totalScore = 0;
  for (const meld of melds) {
    const result = validateMeld(meld);
    if (!result.valid) return { valid: false, totalScore: 0 };
    totalScore += result.score;
  }
  return { valid: totalScore >= 51, totalScore };
}

// ─── Play Meld ────────────────────────────────────────────────────────────────

export function playMeld(
  state: GameState,
  playerId: string,
  cardGroups: Card[][],
): { newState: GameState; melds: Meld[] } {
  if (state.currentPlayerId !== playerId) throw new Error('Not your turn');
  if (state.phase !== 'play') throw new Error('Not in play phase');

  const player = state.players.find(p => p.id === playerId);
  if (!player) throw new Error('Player not found');

  if (!player.hasOpened) {
    const { valid, totalScore } = validateOpening(cardGroups);
    if (!valid) throw new Error(`Opening requires ≥51 points across all melds. Your total: ${totalScore}`);
  }

  const newState = deepClone(state);
  const newPlayer = newState.players.find(p => p.id === playerId)!;
  const newMelds: Meld[] = [];
  const activeDrawnCardId = newState.drawnCard?.id ?? null;
  let drawnCardUsed = false;
  const consumedCardIds = new Set<string>();

  for (const group of cardGroups) {
    const result = validateMeld(group);
    if (!result.valid) throw new Error('Invalid meld');

    for (const card of group) {
      if (consumedCardIds.has(card.id)) throw new Error('Duplicate card usage in meld payload');
      consumedCardIds.add(card.id);

      if (card.id === activeDrawnCardId) {
        if (drawnCardUsed) throw new Error('Active drawn card can only be used once');
        drawnCardUsed = true;
        continue;
      }

      const idx = newPlayer.hand.findIndex(c => c.id === card.id);
      if (idx === -1) throw new Error(`Card ${card.id} not in your hand`);
      newPlayer.hand.splice(idx, 1);
    }

    if (result.type === 'set' && group.length === 4) {
      newState.discardPile.push(...group);
      continue;
    }

    const meld: Meld = { id: uuidv4(), cards: group, type: result.type!, ownerId: playerId };
    newState.melds.push(meld);
    newMelds.push(meld);
  }

  if (newState.drawnFrom === 'discard' && !drawnCardUsed) {
    throw new Error('Discard pickup card must be used immediately in a meld');
  }

  if (drawnCardUsed) {
    newState.drawnCard = null;
    newState.drawnFrom = null;
  }

  const openedThisTurn = !newPlayer.hasOpened;
  newPlayer.hasOpened = true;
  if (openedThisTurn) {
    newState.turnOpenedPlayerId = playerId;
  }

  const discardableCards = newPlayer.hand.length + (newState.drawnCard ? 1 : 0);
  if (discardableCards === 0) {
    throw new Error('You must keep one card to discard and finish the round');
  }

  return { newState, melds: newMelds };
}

// ─── Add to Existing Meld ────────────────────────────────────────────────────

export function addToMeld(
  state: GameState,
  playerId: string,
  meldId: string,
  cards: Card[],
): { newState: GameState } {
  if (state.currentPlayerId !== playerId) throw new Error('Not your turn');
  if (state.phase !== 'play') throw new Error('Not in play phase');

  const player = state.players.find(p => p.id === playerId);
  if (!player) throw new Error('Player not found');
  if (!player.hasOpened) throw new Error('You must open before adding to melds');

  const meld = state.melds.find(m => m.id === meldId);
  if (!meld) throw new Error('Meld not found');

  const combined = [...meld.cards, ...cards];
  const result = validateMeld(combined);
  if (!result.valid) throw new Error('Adding these cards creates an invalid meld');

  const newState = deepClone(state);
  const newPlayer = newState.players.find(p => p.id === playerId)!;
  const newMeld = newState.melds.find(m => m.id === meldId)!;
  const activeDrawnCardId = newState.drawnCard?.id ?? null;
  let drawnCardUsed = false;
  const consumedCardIds = new Set<string>();

  for (const card of cards) {
    if (consumedCardIds.has(card.id)) throw new Error('Duplicate card usage in meld payload');
    consumedCardIds.add(card.id);

    if (card.id === activeDrawnCardId) {
      if (drawnCardUsed) throw new Error('Active drawn card can only be used once');
      drawnCardUsed = true;
    } else {
      const idx = newPlayer.hand.findIndex(c => c.id === card.id);
      if (idx === -1) throw new Error(`Card ${card.id} not in your hand`);
      newPlayer.hand.splice(idx, 1);
    }
    newMeld.cards.push(card);
  }

  if (newState.drawnFrom === 'discard' && !drawnCardUsed) {
    throw new Error('Discard pickup card must be used immediately in a meld');
  }

  if (drawnCardUsed) {
    newState.drawnCard = null;
    newState.drawnFrom = null;
  }

  if (result.type === 'set' && newMeld.cards.length === 4) {
    newState.discardPile.push(...newMeld.cards);
    newState.melds = newState.melds.filter(m => m.id !== meldId);
  }

  const discardableCards = newPlayer.hand.length + (newState.drawnCard ? 1 : 0);
  if (discardableCards === 0) {
    throw new Error('You must keep one card to discard and finish the round');
  }

  return { newState };
}

// ─── Discard ──────────────────────────────────────────────────────────────────

export function discardCard(
  state: GameState,
  playerId: string,
  card: Card,
): { newState: GameState; roundWinner?: { winnerId: string; isFullHandWin: boolean } } {
  if (state.currentPlayerId !== playerId) throw new Error('Not your turn');
  if (state.phase !== 'play' && state.phase !== 'discard') throw new Error('Cannot discard right now');

  const newState = deepClone(state);
  const player = newState.players.find(p => p.id === playerId)!;
  const activeDrawnCard = newState.drawnCard;

  if (activeDrawnCard && card.id === activeDrawnCard.id) {
    newState.discardPile.push(activeDrawnCard);
    const returnedDiscardPickup = newState.drawnFrom === 'discard';
    newState.drawnCard = null;
    newState.drawnFrom = null;
    if (returnedDiscardPickup) {
      newState.phase = 'draw';
      newState.mustDrawFromDeck = true;
      return { newState };
    }
  } else {
    const idx = player.hand.findIndex(c => c.id === card.id);
    if (idx === -1) throw new Error('Card not in your hand');
    player.hand.splice(idx, 1);

    if (activeDrawnCard) {
      if (newState.drawnFrom === 'discard') {
        throw new Error('Discard the active drawn card or use it in a meld before discarding another card');
      }
      player.hand.push(activeDrawnCard);
      newState.drawnCard = null;
      newState.drawnFrom = null;
    }

    newState.discardPile.push(card);
  }

  if (player.hand.length === 0 && newState.drawnCard === null) {
    return {
      newState,
      roundWinner: {
        winnerId: playerId,
        isFullHandWin: newState.turnOpenedPlayerId === playerId,
      },
    };
  }

  // Advance turn (skip disconnected players)
  const playerIdx = newState.players.findIndex(p => p.id === playerId);
  let nextIdx = (playerIdx + 1) % newState.players.length;
  for (let tries = 0; tries < newState.players.length; tries++) {
    if (newState.players[nextIdx].isConnected) break;
    nextIdx = (nextIdx + 1) % newState.players.length;
  }
  newState.currentPlayerId = newState.players[nextIdx].id;
  newState.phase = 'draw';
  newState.mustDrawFromDeck = false;
  newState.turnNumber++;
  newState.turnOpenedPlayerId = null;

  return { newState };
}

// ─── Round Scoring ────────────────────────────────────────────────────────────

export function calculateHandValue(hand: Card[]): number {
  return hand.reduce((sum, c) => sum + getCardScore(c.value, true), 0);
}

export function calculateRoundScores(
  players: Player[],
  winnerId: string,
  isFullHandWin: boolean,
): { players: Player[]; breakdown: RoundScoreBreakdown[] } {
  if (!players.some(p => p.id === winnerId)) {
    throw new Error('Winner must be part of the current round');
  }

  const updatedPlayers = players.map(player => ({ ...player, hand: [...player.hand] }));
  const breakdown: RoundScoreBreakdown[] = [];

  for (const player of updatedPlayers) {
    let delta: number;
    let reason: RoundScoreBreakdown['reason'];
    let handValue: number | undefined;

    if (player.id === winnerId) {
      delta = isFullHandWin ? -40 : -20;
      reason = isFullHandWin ? 'winner-full-hand' : 'winner-standard';
    } else if (!player.hasOpened) {
      delta = 100;
      reason = 'not-opened-penalty';
    } else {
      handValue = calculateHandValue(player.hand);
      delta = handValue;
      reason = 'opened-hand-value';
    }

    player.score += delta;
    breakdown.push({
      playerId: player.id,
      nickname: player.nickname,
      delta,
      totalScore: player.score,
      reason,
      handValue,
    });
  }

  return { players: updatedPlayers, breakdown };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function deepClone<T>(obj: T): T {
  if (typeof structuredClone === 'function') return structuredClone(obj);
  return JSON.parse(JSON.stringify(obj)) as T;
}
