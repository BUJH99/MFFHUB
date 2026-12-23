'use client';

import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type DragOverEvent, type Modifier } from '@dnd-kit/core';
import { arraySwap, defaultAnimateLayoutChanges, rectSwappingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable, type AnimateLayoutChanges } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';

type Props = {
  ids: string[];
  axis: 'x' | 'y';
  /** Screen-reader name for one place, e.g. "2번째 팀". */
  placeName: (index: number) => string;
  onSwap: (from: string, to: string) => void;
  /** `order` already shows the swap the current drag would make. */
  children: (order: string[]) => ReactNode;
};

const modifiers: Record<Props['axis'], Modifier[]> = {
  x: [({ transform }) => ({ ...transform, y: 0 })],
  y: [({ transform }) => ({ ...transform, x: 0 })],
};
const animateLayoutChanges: AnimateLayoutChanges = (args) => defaultAnimateLayoutChanges({ ...args, wasDragging: true });

/** The order after swapping two entries; unknown or equal ids leave it as it is. */
export function swapOrder(ids: string[], from: string, to: string) {
  const a = ids.indexOf(from);
  const b = ids.indexOf(to);
  return a < 0 || b < 0 || a === b ? ids : arraySwap(ids, a, b);
}

/** A short row or column whose items trade places; the others move while the drag is still in the air. */
export function SwapList({ ids, axis, placeName, onSwap, children }: Props) {
  const id = useId();
  const [drag, setDrag] = useState<{ from: string; to: string } | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    // Enter stays a normal press on handles that are buttons themselves.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] } }),
  );
  const name = (value: string | number) => placeName(ids.indexOf(String(value)));
  const preview = ({ active, over }: DragOverEvent) => setDrag(over ? { from: String(active.id), to: String(over.id) } : null);
  return <DndContext id={id} sensors={sensors} collisionDetection={closestCenter} modifiers={modifiers[axis]}
    accessibility={{
      announcements: {
        onDragStart: ({ active }) => `${name(active.id)} 집음`,
        onDragOver: ({ active, over }) => over && over.id !== active.id ? `${name(over.id)} 위` : `${name(active.id)} 제자리`,
        onDragEnd: ({ active, over }) => over && over.id !== active.id ? `${name(active.id)} ↔ ${name(over.id)} 교체` : '교체 안 함',
        onDragCancel: () => '교체 취소',
      },
      screenReaderInstructions: { draggable: '스페이스로 집기 → 방향키로 이동 → 스페이스로 교체 · Esc 취소' },
    }}
    onDragOver={preview}
    onDragCancel={() => setDrag(null)}
    onDragEnd={({ active, over }) => {
      setDrag(null);
      if (over && over.id !== active.id) onSwap(String(active.id), String(over.id));
    }}>
    <SortableContext items={ids} strategy={rectSwappingStrategy}>{children(drag ? swapOrder(ids, drag.from, drag.to) : ids)}</SortableContext>
  </DndContext>;
}

/** Pointer drags start anywhere on the node, keyboard drags only from the handle. */
export function useSwapItem(id: string, draggable = true) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id, disabled: { draggable: !draggable, droppable: false }, animateLayoutChanges });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition };
  return {
    nodeProps: { ref: setNodeRef, style, ...(draggable ? listeners : {}), 'data-dragging': isDragging || undefined },
    handleProps: draggable ? { ref: setActivatorNodeRef, ...attributes, 'aria-roledescription': '이동 핸들' } : null,
  };
}
