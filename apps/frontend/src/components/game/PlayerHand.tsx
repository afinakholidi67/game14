import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card } from '../../types';
import CardComponent from './CardComponent';
import LinearHand from './LinearHand';
import {
  captureDropZones,
  detectDropTarget,
  type DropTargetType,
  type DropZonesSnapshot,
} from './dropDetection';
import { validateMeld } from '../../utils/meldValidation';
import { detectMeldGroups, type MeldGroup } from '../../utils/meldDetection';

interface DragPreview {
  target: DropTargetType;
  canMeld: boolean;
}

interface Props {
  hand: Card[];
  activeDrawnCard: Card | null;
  activeInsertIndex: number | null;
  drawnCardInserted: boolean;
  isMyTurn: boolean;
  phase: string;
  hasOpened: boolean;
  onDiscard: (card: Card) => void;
  onPlayMelds: (melds: Card[][]) => void;
  onAddToMeld: (meldId: string, cards: Card[]) => void;
  onActiveInsertIndexChange?: (index: number | null) => void;
  onDragActivityChange?: (active: boolean) => void;
  onDragPreviewChange?: (preview: DragPreview) => void;
}

export default function PlayerHand({
  hand,
  activeDrawnCard,
  activeInsertIndex,
  drawnCardInserted,
  isMyTurn,
  phase,
  hasOpened,
  onDiscard,
  onPlayMelds,
  onAddToMeld,
  onActiveInsertIndexChange,
  onDragActivityChange,
  onDragPreviewChange,
}: Props) {
  const [orderedHand, setOrderedHand] = useState<Card[]>(hand);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // Staged melds: array of groups of cards
  const [stagedMelds, setStagedMelds] = useState<Card[][]>([]);
  const [meldError, setMeldError] = useState('');
  const [invalidDropCardId, setInvalidDropCardId] = useState<string | null>(null);
  const dropZonesRef = useRef<DropZonesSnapshot | null>(null);

  function clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
  }

  useEffect(() => {
    setOrderedHand(prev => {
      const incomingById = new Map(hand.map(card => [card.id, card]));
      if (activeDrawnCard && drawnCardInserted && !incomingById.has(activeDrawnCard.id)) {
        incomingById.set(activeDrawnCard.id, activeDrawnCard);
      }
      const prevIds = new Set(prev.map(card => card.id));

      const preservedOrder: Card[] = [];
      for (const card of prev) {
        const current = incomingById.get(card.id);
        if (current) preservedOrder.push(current);
      }
      const newlyAdded = hand.filter(card => !prevIds.has(card.id));
      if (
        activeDrawnCard
        && drawnCardInserted
        && !prevIds.has(activeDrawnCard.id)
        && !newlyAdded.some(card => card.id === activeDrawnCard.id)
      ) {
        newlyAdded.push(activeDrawnCard);
      }

      return [...preservedOrder, ...newlyAdded];
    });
  }, [hand, activeDrawnCard, drawnCardInserted]);

  useEffect(() => {
    if (!activeDrawnCard || activeInsertIndex === null || !drawnCardInserted) return;
    setOrderedHand(prev => {
      const next = [...prev];
      const desiredIndex = clamp(activeInsertIndex, 0, next.length);
      const currentIndex = next.findIndex(card => card.id === activeDrawnCard.id);
      if (currentIndex === -1) {
        next.splice(desiredIndex, 0, activeDrawnCard);
        return next;
      }
      if (currentIndex === desiredIndex) return prev;
      const [card] = next.splice(currentIndex, 1);
      const insertIndex = clamp(desiredIndex, 0, next.length);
      next.splice(insertIndex, 0, card);
      return next;
    });
  }, [activeDrawnCard, activeInsertIndex, drawnCardInserted]);

  useEffect(() => {
    const handIds = new Set(orderedHand.map(card => card.id));
    setSelectedIds(prev => {
      const next = new Set([...prev].filter(id => handIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [orderedHand]);

  const selectedCards = useMemo(
    () => orderedHand.filter(c => selectedIds.has(c.id)),
    [orderedHand, selectedIds],
  );
  const detectedMeldGroups = useMemo(() => detectMeldGroups(orderedHand), [orderedHand]);
  const [renderedMeldGroups, setRenderedMeldGroups] = useState<MeldGroup[]>(detectedMeldGroups);
  useEffect(() => {
    const timer = window.setTimeout(() => setRenderedMeldGroups(detectedMeldGroups), 70);
    return () => window.clearTimeout(timer);
  }, [detectedMeldGroups]);
  const meldHighlightByCardId = useMemo(() => {
    const map = new Map<string, 'set' | 'sequence'>();
    for (const group of renderedMeldGroups) {
      for (let i = group.startIndex; i <= group.endIndex; i += 1) {
        const card = orderedHand[i];
        if (card) map.set(card.id, group.type);
      }
    }
    return map;
  }, [renderedMeldGroups, orderedHand]);
  const meldBadgeByCardId = useMemo(() => {
    const map = new Map<string, { type: 'set' | 'sequence'; totalPoints: number }>();
    for (const group of renderedMeldGroups) {
      const startCard = orderedHand[group.startIndex];
      if (!startCard) continue;
      map.set(startCard.id, { type: group.type, totalPoints: group.totalPoints });
    }
    return map;
  }, [renderedMeldGroups, orderedHand]);
  const canDiscard = isMyTurn && phase === 'play' && selectedCards.length === 1;
  const canStageMeld = isMyTurn && phase === 'play' && selectedCards.length >= 3;
  const canPlayMelds = isMyTurn && phase === 'play' && stagedMelds.length > 0;

  function toggleCard(card: Card) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(card.id) ? next.delete(card.id) : next.add(card.id);
      return next;
    });
    setMeldError('');
  }

  function stageMeld() {
    if (selectedCards.length < 3) { setMeldError('Select at least 3 cards for a meld'); return; }
    setStagedMelds(prev => [...prev, selectedCards]);
    setSelectedIds(new Set());
    setMeldError('');
  }

  function removeStagedMeld(idx: number) {
    setStagedMelds(prev => prev.filter((_, i) => i !== idx));
  }

  function playAllMelds() {
    if (stagedMelds.length === 0) return;
    onPlayMelds(stagedMelds);
    setStagedMelds([]);
    setSelectedIds(new Set());
    setMeldError('');
  }

  function discardSelected() {
    if (selectedCards.length !== 1) return;
    onDiscard(selectedCards[0]);
    setSelectedIds(new Set());
    setStagedMelds([]);
    setMeldError('');
  }

  // Cards already staged are visually dimmed
  const stagedCardIds = useMemo(
    () => new Set(stagedMelds.flat().map(c => c.id)),
    [stagedMelds],
  );

  function triggerInvalidDrop(cardId: string, message: string) {
    setMeldError(message);
    setInvalidDropCardId(cardId);
    window.setTimeout(() => setInvalidDropCardId(prev => (prev === cardId ? null : prev)), 280);
  }

  function getDraggedSelection(card: Card) {
    return selectedIds.has(card.id) ? selectedCards : [card];
  }

  function clearDragPreview() {
    onDragPreviewChange?.({ target: 'none', canMeld: false });
  }

  function handleDragMove(card: Card, point: { x: number; y: number }) {
    if (!isMyTurn || phase !== 'play' || stagedCardIds.has(card.id)) {
      clearDragPreview();
      return;
    }

    const target = detectDropTarget(point, dropZonesRef.current);
    const draggedSelection = getDraggedSelection(card);
    const canMeld = target.type === 'table' && draggedSelection.length >= 3 && validateMeld(draggedSelection).valid;

    onDragPreviewChange?.({
      target: target.type,
      canMeld,
    });
  }

  function handleDragDrop(card: Card, point: { x: number; y: number }, moved: boolean) {
    if (!moved || !isMyTurn || phase !== 'play' || stagedCardIds.has(card.id)) {
      clearDragPreview();
      return false;
    }
    const target = detectDropTarget(point, dropZonesRef.current);
    const draggedSelection = getDraggedSelection(card);
    if (draggedSelection.length === 0) return true;

    if (target.type === 'none' || target.type === 'hand') {
      clearDragPreview();
      return false;
    }

    if (target.type === 'discard') {
      if (draggedSelection.length !== 1) {
        triggerInvalidDrop(card.id, 'Discard drop needs exactly 1 card');
        clearDragPreview();
        return true;
      }
      onDiscard(draggedSelection[0]);
      setSelectedIds(new Set());
      setMeldError('');
      clearDragPreview();
      return true;
    }

    if (target.type === 'meld') {
      if (!hasOpened) {
        triggerInvalidDrop(card.id, 'Open with ≥51 first, then add cards to existing melds');
        clearDragPreview();
        return true;
      }
      if (!target.meldId) {
        clearDragPreview();
        return true;
      }
      onAddToMeld(target.meldId, draggedSelection);
      setSelectedIds(new Set());
      setMeldError('');
      clearDragPreview();
      return true;
    }

    if (draggedSelection.length < 3) {
      triggerInvalidDrop(card.id, 'A new meld needs at least 3 cards');
      clearDragPreview();
      return true;
    }

    const validation = validateMeld(draggedSelection);
    if (!validation.valid) {
      triggerInvalidDrop(card.id, 'Those cards do not form a valid meld');
      clearDragPreview();
      return true;
    }

    onPlayMelds([draggedSelection]);
    setSelectedIds(new Set());
    setMeldError('');
    clearDragPreview();
    return true;
  }

  return (
    <div className="bg-gray-800/80 rounded-2xl border border-gray-700 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium text-gray-400">Your Hand ({orderedHand.length} cards)</h3>
        <div className="flex items-center gap-2">
          {meldError && <span className="text-red-400 text-xs">{meldError}</span>}
          {selectedCards.length > 0 && (
            <span className="text-xs text-blue-400">{selectedCards.length} selected</span>
          )}
        </div>
      </div>

      <div className="mb-4">
        <LinearHand
          cards={orderedHand}
          selectedIds={selectedIds}
          disabledCardIds={stagedCardIds}
          meldHighlights={meldHighlightByCardId}
          meldBadges={meldBadgeByCardId}
          onReorder={(next) => {
            setOrderedHand(next);
            if (activeDrawnCard && drawnCardInserted) {
              const nextIndex = next.findIndex(card => card.id === activeDrawnCard.id);
              onActiveInsertIndexChange?.(nextIndex === -1 ? null : nextIndex);
            }
          }}
          onDragDrop={handleDragDrop}
          onDragMove={handleDragMove}
          onDragEnd={clearDragPreview}
          onDragActivityChange={(active) => {
            if (active) {
              dropZonesRef.current = captureDropZones();
            } else {
              dropZonesRef.current = null;
            }
            onDragActivityChange?.(active);
          }}
          invalidDropCardId={invalidDropCardId}
          externalInsertIndex={activeDrawnCard && !drawnCardInserted ? activeInsertIndex : null}
          onSelect={(card) => {
            if (!isMyTurn || phase !== 'play') return;
            if (stagedCardIds.has(card.id)) return;
            toggleCard(card);
          }}
        />
      </div>

      {/* Staged melds preview */}
      {stagedMelds.length > 0 && (
        <div className="mb-3 p-3 bg-gray-900 rounded-xl border border-gray-700">
          <p className="text-xs text-gray-500 mb-2">Staged melds (will be played together):</p>
          <div className="flex gap-3 flex-wrap">
            {stagedMelds.map((meld, i) => (
              <div key={i} className="flex gap-1 items-center bg-gray-800 rounded-lg px-2 py-1">
                {meld.map(c => <CardComponent key={c.id} card={c} size="sm" />)}
                <button onClick={() => removeStagedMeld(i)} className="text-red-400 hover:text-red-300 ml-1 text-xs">✕</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action buttons */}
      {isMyTurn && phase === 'play' && (
        <div className="flex gap-2 flex-wrap">
          {canStageMeld && (
            <button onClick={stageMeld} className="btn-secondary text-sm">
              + Stage Meld ({selectedCards.length} cards)
            </button>
          )}
          {canPlayMelds && (
            <button onClick={playAllMelds} className="btn-success text-sm">
              ▶ Play {stagedMelds.length} Meld{stagedMelds.length > 1 ? 's' : ''} {!hasOpened ? `(needs ≥51pts)` : ''}
            </button>
          )}
          {canDiscard && (
            <button onClick={discardSelected} className="btn-danger text-sm">
              Discard Selected
            </button>
          )}
          {selectedCards.length === 0 && stagedMelds.length === 0 && (
            <p className="text-xs text-gray-600 self-center">Select cards to stage melds, or select 1 card to discard</p>
          )}
        </div>
      )}

      {isMyTurn && phase === 'draw' && (
        <p className="text-sm text-blue-400">← Draw a card from the deck or discard pile</p>
      )}

      {!isMyTurn && (
        <p className="text-sm text-gray-600">Waiting for your turn…</p>
      )}
    </div>
  );
}
