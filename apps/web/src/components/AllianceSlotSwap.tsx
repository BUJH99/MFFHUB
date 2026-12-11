'use client';

import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type Announcements, type CollisionDetection } from '@dnd-kit/core';
import { rectSwappingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useId, type CSSProperties, type ReactNode } from 'react';

const teamOf = (slotKey: string) => slotKey.split(':').slice(0, 3).join(':');
const slotName = (slotKey: string) => `${Number(slotKey.split(':')[3]) + 1}번`;
const announcements: Announcements = {
  onDragStart: ({ active }) => `${slotName(String(active.id))} 슬롯 집음`,
  onDragOver: ({ active, over }) => over && over.id !== active.id ? `${slotName(String(over.id))} 슬롯 위` : `${slotName(String(active.id))} 제자리`,
  onDragEnd: ({ active, over }) => over && over.id !== active.id ? `${slotName(String(active.id))} ↔ ${slotName(String(over.id))} 교체` : '교체 안 함',
  onDragCancel: () => '교체 취소',
};
/** Drops only land on slots of the dragged member's own team. */
const sameTeamCollision: CollisionDetection = (args) => closestCenter({
  ...args, droppableContainers: args.droppableContainers.filter((container) => teamOf(String(container.id)) === teamOf(String(args.active.id))),
});

/** Drag a member onto another slot of the same team to swap the two slots. */
export function SlotSwapProvider({ onSwap, children }: { onSwap: (fromSlotKey: string, toSlotKey: string) => void; children: ReactNode }) {
  const id = useId();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return <DndContext id={id} sensors={sensors} collisionDetection={sameTeamCollision}
    accessibility={{ announcements, screenReaderInstructions: { draggable: '스페이스로 집기 → 방향키로 이동 → 스페이스로 교체 · Esc 취소' } }}
    onDragEnd={({ active, over }) => {
      if (over && over.id !== active.id && teamOf(String(over.id)) === teamOf(String(active.id))) onSwap(String(active.id), String(over.id));
    }}>{children}</DndContext>;
}

export function SlotSwapTeam({ slotKeys, children }: { slotKeys: string[]; children: ReactNode }) {
  return <SortableContext items={slotKeys} strategy={rectSwappingStrategy}>{children}</SortableContext>;
}

/**
 * Pointer drags start anywhere on the node; keyboard drags start only from the handle,
 * so Space/Enter on the slot's own buttons keep working.
 */
export function useSlotSwap(slotKey: string, { draggable, droppable }: { draggable: boolean; droppable: boolean }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging, isOver } = useSortable({ id: slotKey, disabled: { draggable: !draggable, droppable: !droppable } });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 3 : undefined, position: isDragging ? 'relative' : undefined };
  return {
    nodeProps: { ref: setNodeRef, style, ...(draggable ? listeners : {}), 'data-dragging': isDragging || undefined, 'data-drop-target': (isOver && !isDragging) || undefined },
    handleProps: draggable ? { ref: setActivatorNodeRef, ...attributes, 'aria-roledescription': '슬롯 이동 핸들' } : null,
  };
}
