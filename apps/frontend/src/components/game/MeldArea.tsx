import type { Meld } from '../../types';
import CardComponent from './CardComponent';

interface Props {
  melds: Meld[];
  hasOpened: boolean;
  isMyTurn: boolean;
  phase: string;
  isDragActive?: boolean;
  dropPreviewTarget?: 'none' | 'table' | 'meld' | 'discard' | 'hand';
  showGhostMeld?: boolean;
}

export default function MeldArea({
  melds,
  hasOpened,
  isMyTurn,
  phase,
  isDragActive = false,
  dropPreviewTarget = 'none',
  showGhostMeld = false,
}: Props) {
  function handleMeldClick(meld: Meld) {
    if (!isMyTurn || !hasOpened || phase !== 'play') return;
  }

  return (
    <div
      data-drop-zone="table"
      className={[
        'bg-gray-800/50 rounded-2xl border p-4 min-h-32 transition-colors',
        isDragActive ? 'border-blue-400/70 bg-blue-950/20' : 'border-gray-700',
        dropPreviewTarget === 'table' || dropPreviewTarget === 'meld' ? 'ring-2 ring-blue-400/60' : '',
        showGhostMeld ? 'shadow-[0_0_40px_rgba(59,130,246,0.25)]' : '',
      ].join(' ')}
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium text-gray-400">Table Melds</h3>
        {!hasOpened && (
          <span className="text-xs text-yellow-500 bg-yellow-900/30 px-2 py-0.5 rounded-full">
            Must open with ≥51pts first
          </span>
        )}
      </div>

      {melds.length === 0 ? (
        <div className="text-center text-gray-600 text-sm py-4">No melds on the table yet</div>
      ) : (
        <div className="flex flex-wrap gap-4">
          {melds.map(meld => (
            <div
              key={meld.id}
              data-meld-id={meld.id}
              onClick={() => handleMeldClick(meld)}
              className={[
                'bg-gray-800 rounded-xl p-3 border transition-colors',
                isDragActive ? 'border-blue-400/80 bg-blue-950/20' : 'border-gray-700',
              ].join(' ')}
            >
              <div className="text-xs text-gray-500 mb-2 uppercase tracking-wide">
                {meld.type}
              </div>
              <div className="flex gap-1">
                {meld.cards.map(card => (
                  <CardComponent key={card.id} card={card} size="sm" />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showGhostMeld && (
        <div className="mt-3 rounded-lg border border-blue-400/60 bg-blue-900/25 px-3 py-2 text-xs text-blue-200">
          Possible meld drop
        </div>
      )}

      {isMyTurn && phase === 'play' && (
        <p className="text-xs text-blue-400 mt-2">
          Drag selected cards to empty table for a new meld or onto an existing meld to extend it
        </p>
      )}
    </div>
  );
}
