import type { Card } from '../types';

interface MeldValidationResult {
  valid: boolean;
  type: 'set' | 'sequence' | null;
}

export function validateMeld(cards: Card[]): MeldValidationResult {
  if (cards.length < 3) return { valid: false, type: null };

  const jokers = cards.filter(c => c.suit === 'joker');
  const nonJokers = cards.filter(c => c.suit !== 'joker');

  if (isValidSet(nonJokers, jokers.length)) return { valid: true, type: 'set' };
  if (isValidSequence(nonJokers, jokers.length)) return { valid: true, type: 'sequence' };
  return { valid: false, type: null };
}

function isValidSet(nonJokers: Card[], jokerCount: number): boolean {
  if (nonJokers.length === 0) return false;
  const value = nonJokers[0].value;
  if (!nonJokers.every(c => c.value === value)) return false;
  const suits = nonJokers.map(c => c.suit);
  if (new Set(suits).size !== suits.length) return false;
  const total = nonJokers.length + jokerCount;
  return total >= 3 && total <= 4;
}

function isValidSequence(nonJokers: Card[], jokerCount: number): boolean {
  if (nonJokers.length === 0) return false;
  const suit = nonJokers[0].suit;
  if (!nonJokers.every(c => c.suit === suit)) return false;

  const sorted = [...nonJokers].sort((a, b) => a.value - b.value);
  let jokersLeft = jokerCount;
  for (let i = 1; i < sorted.length; i += 1) {
    const gap = sorted[i].value - sorted[i - 1].value - 1;
    if (gap < 0) return false;
    if (gap > jokersLeft) return false;
    jokersLeft -= gap;
  }
  return true;
}
