import type { Card } from '../../types';

interface Props {
  card: Card;
  selected?: boolean;
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
  hidden?: boolean;
  disabled?: boolean;
  className?: string;
  dragState?: 'idle' | 'hover' | 'dragging';
}

const SUIT_SYMBOLS: Record<string, string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
  joker: '🃏',
};

const RED_SUITS = new Set(['hearts', 'diamonds']);

export default function CardComponent({
  card,
  selected,
  onClick,
  size = 'md',
  hidden,
  disabled,
  className = '',
  dragState = 'idle',
}: Props) {
  const isRed = RED_SUITS.has(card.suit);

  const sizes = {
    sm: 'w-10 h-14 text-xs',
    md: 'w-14 h-20 text-sm',
    lg: 'w-16 h-24 text-base',
  };

  if (hidden) {
    return (
      <div className={`card card-hidden ${sizes[size]}`}>
        <span className="text-2xl">🂠</span>
      </div>
    );
  }

  const suitSymbol = SUIT_SYMBOLS[card.suit] ?? '?';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || !onClick}
      className={[
        'card',
        sizes[size],
        isRed ? 'card-red' : 'card-black',
        selected ? 'card-selected' : '',
        dragState === 'hover' ? 'shadow-lg shadow-black/30' : '',
        dragState === 'dragging' ? 'ring-2 ring-blue-300/60' : '',
        onClick && !disabled ? 'hover:border-gray-400 hover:-translate-y-1' : '',
        disabled ? 'opacity-50 cursor-not-allowed' : '',
        className,
      ].join(' ')}
    >
      <span className="text-xs font-bold leading-none">{card.label}</span>
      <span className="text-base leading-none">{suitSymbol}</span>
    </button>
  );
}
