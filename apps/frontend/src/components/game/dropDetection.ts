export type DropTargetType = 'none' | 'hand' | 'table' | 'meld' | 'discard';

export interface DropTarget {
  type: DropTargetType;
  meldId?: string;
}

interface RectWithMeldId {
  rect: DOMRect;
  meldId: string;
}

export interface DropZonesSnapshot {
  handRect: DOMRect | null;
  tableRect: DOMRect | null;
  discardRect: DOMRect | null;
  meldRects: RectWithMeldId[];
}

function containsPoint(rect: DOMRect, point: { x: number; y: number }) {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
}

export function captureDropZones(): DropZonesSnapshot {
  const meldRects: RectWithMeldId[] = Array.from(document.querySelectorAll<HTMLElement>('[data-meld-id]'))
    .map(element => {
      const meldId = element.dataset.meldId;
      if (!meldId) return null;
      return {
        rect: element.getBoundingClientRect(),
        meldId,
      };
    })
    .filter((entry): entry is RectWithMeldId => Boolean(entry));

  const discardZone = document.querySelector<HTMLElement>('[data-drop-zone="discard"]');
  const tableZone = document.querySelector<HTMLElement>('[data-drop-zone="table"]');
  const handZone = document.querySelector<HTMLElement>('[data-drop-zone="hand"]');

  return {
    handRect: handZone?.getBoundingClientRect() ?? null,
    tableRect: tableZone?.getBoundingClientRect() ?? null,
    discardRect: discardZone?.getBoundingClientRect() ?? null,
    meldRects,
  };
}

export function detectDropTarget(point: { x: number; y: number }, zones?: DropZonesSnapshot | null): DropTarget {
  const snapshot = zones ?? captureDropZones();

  for (const { rect, meldId } of snapshot.meldRects) {
    if (containsPoint(rect, point)) return { type: 'meld', meldId };
  }

  if (snapshot.discardRect && containsPoint(snapshot.discardRect, point)) {
    return { type: 'discard' };
  }

  if (snapshot.tableRect && containsPoint(snapshot.tableRect, point)) {
    return { type: 'table' };
  }

  if (snapshot.handRect && containsPoint(snapshot.handRect, point)) {
    return { type: 'hand' };
  }

  return { type: 'none' };
}
