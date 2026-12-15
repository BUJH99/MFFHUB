import { describe, expect, it } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { collectArtifactRunners } from './artifactRunners';
import { changeAllianceSlot, createAllianceSeed } from './collabAlliance';

const catalogIds = new Set(catalogCharacters.map((character) => character.id));

describe('artifact runner filter', () => {
  it('collects ABX/ABL members from both team kinds and PVP deck slots as catalog ids', () => {
    const runners = collectArtifactRunners({ abxEntities: createAllianceSeed('ABX'), ablEntities: createAllianceSeed('ABL') }, {}, '2026-12-15');
    expect(runners.alliance.size).toBeGreaterThan(0);
    for (const ids of Object.values(runners)) expect([...ids].filter((id) => !catalogIds.has(id))).toEqual([]);
  });

  it('follows a changed ABX slot', () => {
    const abx = changeAllianceSlot(createAllianceSeed('ABX'), 'ABX', 'ABX:1:soloDeal:0', { characterId: 'galactus', appearanceId: 'galactus' });
    const before = collectArtifactRunners({ abxEntities: createAllianceSeed('ABX'), ablEntities: [] }, {}, '2026-12-15');
    const after = collectArtifactRunners({ abxEntities: abx, ablEntities: [] }, {}, '2026-12-15');
    expect(before.alliance.has('galactus')).toBe(false);
    expect(after.alliance.has('galactus')).toBe(true);
  });
});
