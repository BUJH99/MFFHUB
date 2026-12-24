import { describe, expect, it } from 'vitest';
import { countEquippedCtps } from './ctpEquipped';
import { catalogCharacters } from '@mff-data-hub/data';
import type { StoredMyCharacterBuild } from './myCharacterBuild';

describe('equipped CTP counts from My Characters', () => {
  const nobody = Object.fromEntries(catalogCharacters.map((character) => [character.id, { owned: false } as StoredMyCharacterBuild]));
  const rage = (stored: Record<string, StoredMyCharacterBuild>) => countEquippedCtps({ ...nobody, ...stored }).find((entry) => entry.ctpId === 'rage');

  it('counts each owned character once by CTP and grade', () => {
    expect(rage({ moonknight: { owned: true, ctp: 'Rage' }, gorr: { owned: true, ctp: 'Mighty Rage' }, knull: { owned: true, ctp: 'Mighty Rage' } })).toEqual({ ctpId: 'rage', normal: 1, mighty: 2, brilliant: 0 });
  });

  it('leaves out characters not owned, Obelisks and empty slots', () => {
    const counts = countEquippedCtps({ ...nobody, moonknight: { owned: false, ctp: 'Rage' }, gorr: { owned: true, ctp: 'Ultimate Obelisk (Damage)' }, knull: { owned: true, ctp: '미장착' } });
    expect(counts.every((entry) => !entry.normal && !entry.mighty && !entry.brilliant)).toBe(true);
  });
});
