'use client';

import { useAccountDocument } from './useAccountDocument';
import { parseZombieStore, zombieSurvivalStorageKey } from './zombieSurvival';

export const useZombieSurvival = () => useAccountDocument(zombieSurvivalStorageKey, parseZombieStore);
