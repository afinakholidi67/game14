import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import type { Card } from '../../types';
import CardComponent from './CardComponent';

interface Props {
  card: Card;
  canAct: boolean;
  invalidDrop?: boolean;
  onDragActivityChange?: (active: boolean) => void;
  onDragMove?: (card: Card, point: { x: number; y: number }) => void;
  onDrop: (card: Card, point: { x: number; y: number }) => boolean;
}

interface PointerTrackingState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
}

const DRAG_THRESHOLD = 6;

export default function ActiveCard({
  card,
  canAct,
  invalidDrop = false,
  onDragActivityChange,
  onDragMove,
  onDrop,
}: Props) {
  const [dragPoint, setDragPoint] = useState<{ x: number; y: number } | null>(null);
  const pointerRef = useRef<PointerTrackingState | null>(null);

  function clearDragListeners() {
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
  }

  function resetDragState() {
    setDragPoint(null);
    pointerRef.current = null;
    onDragActivityChange?.(false);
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
        onDragActivityChange?.(true);
      }
    }

    if (!pointer.moved) return;

    const point = { x: event.clientX, y: event.clientY };
    setDragPoint(point);
    onDragMove?.(card, point);
  }

  function handlePointerUp(event: PointerEvent) {
    const pointer = pointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;

    clearDragListeners();
    if (pointer.moved) {
      onDrop(card, { x: pointer.lastX, y: pointer.lastY });
    }
    resetDragState();
  }

  function handlePointerCancel() {
    clearDragListeners();
    resetDragState();
  }

  useEffect(() => clearDragListeners, []);

  return (
    <>
      <motion.div
        animate={invalidDrop ? { x: [0, -8, 8, -6, 6, -3, 3, 0] } : undefined}
        transition={{ duration: 0.26 }}
        className={canAct ? 'cursor-grab active:cursor-grabbing' : ''}
        style={{ touchAction: 'none' }}
        onPointerDown={(event) => {
          if (event.button !== 0 || !canAct) return;
          pointerRef.current = {
            pointerId: event.pointerId,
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
      >
        <CardComponent
          card={card}
          size="lg"
          className="ring-2 ring-blue-300/70 shadow-2xl shadow-blue-500/35"
          dragState="idle"
        />
      </motion.div>

      {dragPoint && createPortal(
        <div
          className="fixed pointer-events-none -ml-8 -mt-12"
          style={{ left: dragPoint.x, top: dragPoint.y, zIndex: 9999 }}
        >
          <CardComponent
            card={card}
            size="lg"
            dragState="dragging"
            className="scale-110 shadow-2xl shadow-black/60"
          />
        </div>,
        document.body,
      )}
    </>
  );
}
