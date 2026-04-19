import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import type { Card } from '../../types';
import CardComponent from './CardComponent';

interface Props {
  cards: Card[];
  selectedIds: Set<string>;
  disabledCardIds?: Set<string>;
  meldHighlights?: Map<string, 'set' | 'sequence'>;
  meldBadges?: Map<string, { type: 'set' | 'sequence'; totalPoints: number }>;
  externalInsertIndex?: number | null;
  onReorder: (newCardsOrder: Card[]) => void;
  onSelect?: (card: Card) => void;
  onDragDrop?: (card: Card, point: { x: number; y: number }, moved: boolean) => boolean;
  onDragMove?: (card: Card, point: { x: number; y: number }) => void;
  onDragEnd?: () => void;
  onDragActivityChange?: (active: boolean) => void;
  invalidDropCardId?: string | null;
}

interface PointerTrackingState {
  pointerId: number;
  cardId: string;
  startIndex: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
}

type DisplayItem = { type: 'card'; card: Card } | { type: 'placeholder' };
interface DragRenderState {
  draggingId: string | null;
  rawInsertIndex: number | null;
  dragPoint: { x: number; y: number } | null;
}

const DRAG_THRESHOLD = 6;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function moveCard(cards: Card[], fromIndex: number, rawInsertIndex: number) {
  const next = [...cards];
  const [moved] = next.splice(fromIndex, 1);
  const insertIndex = clamp(rawInsertIndex, 0, next.length);
  next.splice(insertIndex, 0, moved);
  return next;
}

export default function LinearHand({
  cards,
  selectedIds,
  disabledCardIds,
  meldHighlights,
  meldBadges,
  externalInsertIndex = null,
  onReorder,
  onSelect,
  onDragDrop,
  onDragMove,
  onDragEnd,
  onDragActivityChange,
  invalidDropCardId,
}: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dragRender, setDragRender] = useState<DragRenderState>({
    draggingId: null,
    rawInsertIndex: null,
    dragPoint: null,
  });
  const [isCompact, setIsCompact] = useState(false);
  const pointerRef = useRef<PointerTrackingState | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const rawInsertIndexRef = useRef<number | null>(null);
  const dragPointRef = useRef<{ x: number; y: number } | null>(null);
  const cardsRef = useRef(cards);
  const slotRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const { draggingId, rawInsertIndex, dragPoint } = dragRender;

  const draggingIndex = draggingId ? cards.findIndex(card => card.id === draggingId) : -1;
  const draggedCard = draggingId ? cards.find(card => card.id === draggingId) ?? null : null;
  const compactCardSize = isCompact ? 'sm' : 'md';
  const overlap = isCompact ? -22 : -18;

  useEffect(() => {
    const media = window.matchMedia('(max-width: 640px)');
    const update = () => setIsCompact(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  function syncDragRender() {
    setDragRender({
      draggingId: draggingIdRef.current,
      rawInsertIndex: rawInsertIndexRef.current,
      dragPoint: dragPointRef.current,
    });
  }

  const displayItems = useMemo<DisplayItem[]>(() => {
    if (!draggingId || draggingIndex < 0) {
      if (externalInsertIndex === null) {
        return cards.map(card => ({ type: 'card', card }));
      }
      const insertAt = clamp(externalInsertIndex, 0, cards.length);
      return [
        ...cards.slice(0, insertAt).map(card => ({ type: 'card' as const, card })),
        { type: 'placeholder' as const },
        ...cards.slice(insertAt).map(card => ({ type: 'card' as const, card })),
      ];
    }
    const withoutDragging = cards.filter(card => card.id !== draggingId);
    const insertAt = clamp(rawInsertIndex ?? draggingIndex, 0, withoutDragging.length);
    return [
      ...withoutDragging.slice(0, insertAt).map(card => ({ type: 'card' as const, card })),
      { type: 'placeholder' as const },
      ...withoutDragging.slice(insertAt).map(card => ({ type: 'card' as const, card })),
    ];
  }, [cards, draggingId, draggingIndex, externalInsertIndex, rawInsertIndex]);

  const hoveredDisplayIndex = useMemo(() => {
    if (!hoveredId || draggingId) return -1;
    return displayItems.findIndex(item => item.type === 'card' && item.card.id === hoveredId);
  }, [displayItems, hoveredId, draggingId]);

  function clearDragListeners() {
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
  }

  function resetDragState() {
    pointerRef.current = null;
    draggingIdRef.current = null;
    rawInsertIndexRef.current = null;
    dragPointRef.current = null;
    syncDragRender();
    onDragActivityChange?.(false);
    onDragEnd?.();
  }

  function getInsertIndex(clientX: number, draggingCardId: string) {
    const nonDraggingCards = cardsRef.current.filter(card => card.id !== draggingCardId);
    const centers = nonDraggingCards
      .map(card => slotRefs.current.get(card.id))
      .filter((el): el is HTMLDivElement => Boolean(el))
      .map(el => {
        const rect = el.getBoundingClientRect();
        return rect.left + rect.width / 2;
      });

    if (centers.length === 0) return 0;
    if (clientX < centers[0]) return 0;
    for (let i = 1; i < centers.length; i += 1) {
      if (clientX < (centers[i - 1] + centers[i]) / 2) return i;
    }
    return centers.length;
  }

  function handlePointerMove(event: PointerEvent) {
    const pointer = pointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;

    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;

    if (!pointer.moved) {
      const dx = event.clientX - pointer.startX;
      const dy = event.clientY - pointer.startY;
      if (Math.hypot(dx, dy) > DRAG_THRESHOLD) {
        pointer.moved = true;
        draggingIdRef.current = pointer.cardId;
        rawInsertIndexRef.current = pointer.startIndex;
        onDragActivityChange?.(true);
      }
    }

    if (!pointer.moved) return;

    const nextPoint = { x: event.clientX, y: event.clientY };
    dragPointRef.current = nextPoint;
    rawInsertIndexRef.current = getInsertIndex(event.clientX, pointer.cardId);
    syncDragRender();
    const card = cardsRef.current.find(c => c.id === pointer.cardId);
    if (card) onDragMove?.(card, nextPoint);
  }

  function handlePointerUp(event: PointerEvent) {
    const pointer = pointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;

    clearDragListeners();
    const currentCards = cardsRef.current;
    const startIndex = currentCards.findIndex(c => c.id === pointer.cardId);
    if (startIndex === -1) {
      resetDragState();
      return;
    }
    const card = currentCards[startIndex];

    if (!pointer.moved) {
      onSelect?.(card);
      resetDragState();
      return;
    }

    const point = { x: pointer.lastX, y: pointer.lastY };
    const targetInsert = rawInsertIndexRef.current ?? startIndex;
    const handled = onDragDrop?.(card, point, true) ?? false;
    if (!handled && targetInsert !== startIndex) {
      onReorder(moveCard(currentCards, startIndex, targetInsert));
    }

    resetDragState();
  }

  function handlePointerCancel() {
    clearDragListeners();
    resetDragState();
  }

  useEffect(() => clearDragListeners, []);

  return (
    <div data-drop-zone="hand" className="relative w-full overflow-x-auto overflow-y-visible pt-6 pb-2">
      <div className="flex items-end min-h-[7rem] px-1 select-none">
        {displayItems.map((item, index) => {
          if (item.type === 'placeholder') {
            return (
              <div
                key="drag-placeholder"
                className="w-14 h-20 rounded-lg border-2 border-dashed border-blue-500/60 bg-blue-900/20 shrink-0"
                style={{ marginLeft: index === 0 ? 0 : overlap }}
              />
            );
          }

          const card = item.card;
          const isHovered = hoveredId === card.id && !draggingId;
          const isInvalidDropCard = invalidDropCardId === card.id;
          const disabled = disabledCardIds?.has(card.id) ?? false;
          const meldType = meldHighlights?.get(card.id);
          const meldBadge = meldBadges?.get(card.id);
          const baseZIndex = index + 1;
          const zIndex = isHovered ? 1200 : baseZIndex;
          const neighborOffset = hoveredDisplayIndex === -1
            ? 0
            : index === hoveredDisplayIndex - 1
              ? (isCompact ? -12 : -16)
              : index === hoveredDisplayIndex + 1
                ? (isCompact ? 12 : 16)
                : 0;

          return (
            <motion.div
              key={card.id}
              data-hand-card-slot="true"
              data-card-id={card.id}
              ref={(el) => {
                if (el) slotRefs.current.set(card.id, el);
                else slotRefs.current.delete(card.id);
              }}
              layout
              transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.45 }}
              animate={{
                x: neighborOffset,
                y: isHovered ? (isCompact ? -22 : -30) : 0,
                scale: isHovered ? 1.08 : 1,
                rotate: isHovered ? -2 : 0,
                zIndex,
              }}
              className={[
                'relative shrink-0 pointer-events-auto transition-shadow duration-150',
                disabled ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing',
                isInvalidDropCard ? 'ring-2 ring-red-400/70 rounded-lg' : '',
              ].join(' ')}
              style={{ marginLeft: index === 0 ? 0 : overlap }}
              onPointerDown={(event) => {
                if (event.button !== 0 || disabled) return;
                const startIndex = cardsRef.current.findIndex(c => c.id === card.id);
                if (startIndex === -1) return;
                draggingIdRef.current = null;
                rawInsertIndexRef.current = null;
                dragPointRef.current = null;
                syncDragRender();
                pointerRef.current = {
                  pointerId: event.pointerId,
                  cardId: card.id,
                  startIndex,
                  startX: event.clientX,
                  startY: event.clientY,
                  lastX: event.clientX,
                  lastY: event.clientY,
                  moved: false,
                };
                window.addEventListener('pointermove', handlePointerMove, { passive: true });
                window.addEventListener('pointerup', handlePointerUp, { passive: true });
                window.addEventListener('pointercancel', handlePointerCancel, { passive: true });
              }}
              onMouseEnter={() => setHoveredId(card.id)}
              onMouseLeave={() => setHoveredId(prev => (prev === card.id ? null : prev))}
            >
              {meldBadge && (
                <div
                  className={[
                    'absolute -top-5 left-1/2 -translate-x-1/2 rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                    'pointer-events-none transition-opacity duration-150',
                    meldBadge.type === 'sequence'
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'bg-purple-500/20 text-purple-200 border border-purple-400/40',
                  ].join(' ')}
                >
                  {meldBadge.totalPoints}
                </div>
              )}
              <CardComponent
                card={card}
                size={compactCardSize}
                selected={selectedIds.has(card.id)}
                disabled={disabled}
                dragState={isHovered ? 'hover' : 'idle'}
                className={isHovered ? 'shadow-xl shadow-black/45' : 'shadow-md shadow-black/25'}
              />
              {meldType && (
                <div
                  className={[
                    'pointer-events-none absolute inset-0 z-20 rounded-lg border-2 transition-opacity duration-200',
                    meldType === 'sequence'
                      ? 'border-emerald-400/90 shadow-[0_0_0_1px_rgba(16,185,129,0.35)]'
                      : 'border-purple-400/90 shadow-[0_0_0_1px_rgba(168,85,247,0.35)]',
                  ].join(' ')}
                />
              )}
            </motion.div>
          );
        })}
      </div>

      {draggedCard && dragPoint && createPortal(
        <div
          className="fixed pointer-events-none -ml-7 -mt-10"
          style={{ left: dragPoint.x, top: dragPoint.y, zIndex: 9999 }}
        >
          <CardComponent
            card={draggedCard}
            size={compactCardSize}
            selected={selectedIds.has(draggedCard.id)}
            dragState="dragging"
            className="scale-110 shadow-2xl shadow-black/60"
          />
        </div>,
        document.body,
      )}
    </div>
  );
}
