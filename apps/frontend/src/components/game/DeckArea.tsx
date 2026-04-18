import type { Card } from '../../types';
import CardComponent from './CardComponent';

interface Props {
  deckCount: number;
  discardPile: Card[];
  isMyTurn: boolean;
  phase: string;
  mustDrawFromDeck: boolean;
  hasDrawnCard: boolean;
  discardDropActive?: boolean;
  onDraw: (from: 'deck' | 'discard') => void;
}

export default function DeckArea({
  deckCount,
  discardPile,
  isMyTurn,
  phase,
  mustDrawFromDeck,
  hasDrawnCard,
  discardDropActive = false,
  onDraw,
}: Props) {
  const canDraw = isMyTurn && phase === 'draw' && !hasDrawnCard;
  const canDrawFromDiscard = canDraw && !mustDrawFromDeck;
  const topDiscard = discardPile[discardPile.length - 1];

  return (
    <div className="flex gap-6 items-center">
      {/* Deck */}
      <div className="text-center">
        <button
          onClick={() => onDraw('deck')}
          disabled={!canDraw || deckCount === 0}
          className="relative group disabled:cursor-not-allowed"
        >
          <div className={[
            'w-16 h-24 rounded-xl border-2 flex flex-col items-center justify-center',
            'bg-gradient-to-br from-blue-900 to-indigo-900',
            canDraw && deckCount > 0
              ? 'border-blue-500 hover:border-blue-300 cursor-pointer hover:scale-105 transition-transform'
              : 'border-gray-700 opacity-60',
          ].join(' ')}>
            <span className="text-2xl">🂠</span>
            <span className="text-xs text-blue-300 mt-1">{deckCount}</span>
          </div>
        </button>
        <p className="text-xs text-gray-600 mt-1">Deck</p>
      </div>

      {/* Discard */}
      <div className="text-center">
        <div data-drop-zone="discard" className="relative rounded-xl p-0.5">
          {topDiscard ? (
            <button
              onClick={() => onDraw('discard')}
              disabled={!canDrawFromDiscard}
              className={[
                !canDrawFromDiscard ? 'cursor-not-allowed' : '',
                discardDropActive ? 'ring-2 ring-rose-400 rounded-xl' : '',
              ].join(' ')}
            >
              <CardComponent
                card={topDiscard}
                size="lg"
                onClick={canDrawFromDiscard ? () => onDraw('discard') : undefined}
              />
            </button>
          ) : (
            <div className="w-16 h-24 rounded-xl border-2 border-dashed border-gray-700 flex items-center justify-center">
              <span className="text-gray-700 text-xs">Empty</span>
            </div>
          )}
        </div>
        <p className="text-xs text-gray-600 mt-1">Discard</p>
      </div>

      {canDraw && mustDrawFromDeck && (
        <p className="text-xs text-amber-400">Draw from deck only</p>
      )}
    </div>
  );
}
