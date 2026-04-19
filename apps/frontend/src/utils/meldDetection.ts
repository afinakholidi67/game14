import type { Card } from '../types';

export interface MeldGroup {
  startIndex: number;
  endIndex: number;
  type: 'set' | 'sequence';
  totalPoints: number;
}

interface DetectedSlice {
  type: 'set' | 'sequence';
  totalPoints: number;
}

function cardPoints(value: number, aceAsTen: boolean): number {
  if (value === 1) return aceAsTen ? 10 : 1;
  if (value >= 11) return 10;
  return value;
}

function detectSet(cards: Card[]): DetectedSlice | null {
  if (cards.length < 3 || cards.length > 4) return null;
  if (cards.some(card => card.suit === 'joker')) return null;

  const value = cards[0].value;
  if (!cards.every(card => card.value === value)) return null;

  const suits = cards.map(card => card.suit);
  if (new Set(suits).size !== suits.length) return null;

  const totalPoints = cards.reduce((sum, card) => sum + cardPoints(card.value, true), 0);
  return { type: 'set', totalPoints };
}

function detectSequence(cards: Card[]): DetectedSlice | null {
  if (cards.length < 3) return null;
  if (cards.some(card => card.suit === 'joker')) return null;

  const suit = cards[0].suit;
  if (!cards.every(card => card.suit === suit)) return null;

  const rankOptions = cards.map(card => (card.value === 1 ? [1, 14] : [card.value]));
  let detected: { aceHigh: boolean } | null = null;

  function visit(idx: number, ranks: number[]) {
    if (detected) return;
    if (idx === rankOptions.length) {
      const diff = ranks[1] - ranks[0];
      if (diff !== 1 && diff !== -1) return;
      for (let i = 2; i < ranks.length; i += 1) {
        if (ranks[i] - ranks[i - 1] !== diff) return;
      }
      if (new Set(ranks).size !== ranks.length) return;

      const aceHigh = ranks.some((rank, i) => cards[i].value === 1 && rank === 14);
      detected = { aceHigh };
      return;
    }

    for (const rank of rankOptions[idx]) {
      ranks[idx] = rank;
      visit(idx + 1, ranks);
      if (detected) return;
    }
  }

  visit(0, []);
  if (!detected) return null;

  const totalPoints = cards.reduce((sum, card) => {
    const aceAsTen = card.value === 1 && detected?.aceHigh;
    return sum + cardPoints(card.value, Boolean(aceAsTen));
  }, 0);

  return { type: 'sequence', totalPoints };
}

function detectSlice(cards: Card[]): DetectedSlice | null {
  return detectSequence(cards) ?? detectSet(cards);
}

export function detectMeldGroups(cards: Card[]): MeldGroup[] {
  const groups: MeldGroup[] = [];
  let start = 0;

  while (start < cards.length) {
    let best: MeldGroup | null = null;

    for (let end = cards.length - 1; end >= start + 2; end -= 1) {
      const slice = cards.slice(start, end + 1);
      const detected = detectSlice(slice);
      if (!detected) continue;

      best = {
        startIndex: start,
        endIndex: end,
        type: detected.type,
        totalPoints: detected.totalPoints,
      };
      break; // longest first for this start index
    }

    if (best) {
      groups.push(best);
      start = best.endIndex + 1;
    } else {
      start += 1;
    }
  }

  return groups;
}
