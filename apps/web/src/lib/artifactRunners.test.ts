import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { accountStorage } from './accountStorage';
import { emptySheetCustomizations, sheetCustomizationStorageKey } from './allianceBattleSheet';
import { collectArtifactRunners, loadArtifactRunners, readArtifactRunners } from './artifactRunners';
import { changeAllianceSlot, createAllianceSeed, type BattleTeamPayload } from './collabAlliance';
import { createMemoryStorage } from '../test/memoryStorage';

const { readContent } = vi.hoisted(() => ({ readContent: vi.fn() }));
vi.mock('./collaboration', async (importOriginal) => ({
  ...await importOriginal<typeof import('./collaboration')>(),
  readContent,
}));

const catalogIds = new Set(catalogCharacters.map((character) => character.id));
const today = '2026-12-15';
const slotOf = (character: string) => {
  const uniform = catalogCharacters.find((item) => item.id === character)!.uniforms.find((item) => item.portraitId)!;
  return { characterId: character, appearanceId: uniform.portraitId! };
};
/** Puts a character into the first ABL team slot. */
function ablWith(character: string) {
  const seed = createAllianceSeed('ABL');
  const team = seed.find((entity) => entity.payload.type === 'battle-team')!.payload as BattleTeamPayload;
  return changeAllianceSlot(seed, 'ABL', `ABL:${team.roundNo}:${team.teamKind}:0`, slotOf(character));
}

describe('artifact runner filter', () => {
  it('collects ABX/ABL members from both team kinds and PVP deck slots as catalog ids', () => {
    const runners = collectArtifactRunners({ abxEntities: createAllianceSeed('ABX'), ablEntities: createAllianceSeed('ABL') }, {}, today);
    expect(runners.alliance.size).toBeGreaterThan(0);
    for (const ids of Object.values(runners)) expect([...ids].filter((id) => !catalogIds.has(id))).toEqual([]);
  });

  it('follows a changed ABX slot', () => {
    const abx = changeAllianceSlot(createAllianceSeed('ABX'), 'ABX', 'ABX:1:soloDeal:0', slotOf('galactus'));
    expect(collectArtifactRunners({ abxEntities: createAllianceSeed('ABX'), ablEntities: [] }, {}, today).alliance.has('galactus')).toBe(false);
    expect(collectArtifactRunners({ abxEntities: abx, ablEntities: [] }, {}, today).alliance.has('galactus')).toBe(true);
  });
});

describe('ABX/ABL runners follow the official boards', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() });
    // The account's personal ABL puts Galactus in a slot the official board does not have.
    accountStorage.setItem(sheetCustomizationStorageKey, JSON.stringify({
      ...emptySheetCustomizations(), documents: { ABL: { entities: ablWith('galactus'), baseReleaseId: null } },
    }));
    readContent.mockReset().mockImplementation(async (documentId: string) => ({
      document: { id: documentId, visibility: 'public' }, release: { id: `${documentId}-release` }, role: 'viewer',
      entities: documentId === 'alliance-abl' ? ablWith('vulcan') : createAllianceSeed('ABX'),
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('ignores personal sheet slots before and after reading the published release', async () => {
    expect(readArtifactRunners().alliance.has('galactus')).toBe(false);
    const loaded = await loadArtifactRunners();
    expect(loaded.alliance.has('vulcan')).toBe(true);
    expect(loaded.alliance.has('galactus')).toBe(false);
  });
});
