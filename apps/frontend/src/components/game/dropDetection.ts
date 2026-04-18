export type DropTargetType = 'none' | 'hand' | 'table' | 'meld' | 'discard';

export interface DropTarget {
  type: DropTargetType;
  meldId?: string;
}

function containsPoint(rect: DOMRect, point: { x: number; y: number }) {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
}

export function detectDropTarget(point: { x: number; y: number }): DropTarget {
  const meldElements = Array.from(document.querySelectorAll<HTMLElement>('[data-meld-id]'));
  for (const element of meldElements) {
    const rect = element.getBoundingClientRect();
    if (containsPoint(rect, point)) {
      const meldId = element.dataset.meldId;
      if (meldId) return { type: 'meld', meldId };
    }
  }

  const discardZone = document.querySelector<HTMLElement>('[data-drop-zone="discard"]');
  if (discardZone && containsPoint(discardZone.getBoundingClientRect(), point)) {
    return { type: 'discard' };
  }

  const tableZone = document.querySelector<HTMLElement>('[data-drop-zone="table"]');
  if (tableZone && containsPoint(tableZone.getBoundingClientRect(), point)) {
    return { type: 'table' };
  }

  const handZone = document.querySelector<HTMLElement>('[data-drop-zone="hand"]');
  if (handZone && containsPoint(handZone.getBoundingClientRect(), point)) {
    return { type: 'hand' };
  }

  return { type: 'none' };
}
