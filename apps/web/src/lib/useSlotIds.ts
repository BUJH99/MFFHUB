'use client';

import { useState } from 'react';

/**
 * Drag ids that travel with a member while the stored slot keys stay put,
 * so a dropped portrait glides into place instead of jumping back.
 */
export function useSlotIds() {
  const [ids, setIds] = useState<Readonly<Record<string, string>>>({});
  const idOf = (slotKey: string) => ids[slotKey] ?? slotKey;
  const swap = (from: string, to: string) => setIds((current) => ({ ...current, [from]: current[to] ?? to, [to]: current[from] ?? from }));
  return { idOf, swap };
}
