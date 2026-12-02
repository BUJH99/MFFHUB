import { describe, expect, it } from 'vitest';
import {
  createDefaultCtpInventory,
  ctpDefinitions,
  ctpRoleOrder,
  equippedCtpCounts,
  getCtpIconSrc,
  normalizeCtpInventory,
  parseCtpName,
  summarizeCtpInventory,
  updateCtpInventoryCount,
} from './ctpInventory';
import type { UserCharacter } from '@mff-data-hub/types';

const sampleRoster: UserCharacter[] = [
  {
    characterId: 'dealer',
    owned: true,
    level: 80,
    tier: 'T4',
    uniformOwned: true,
    uniformRank: 'Mythic',
    artifactStars: 6,
    ctp: 'Rage',
    buildQuality: 95,
    skillCooldown: 50,
    ignoreDefense: 50,
    criticalDamage: 200,
  },
  {
    characterId: 'pvp',
    owned: true,
    level: 80,
    tier: 'T4',
    uniformOwned: true,
    uniformRank: 'Mythic',
    artifactStars: 6,
    ctp: 'Mighty Destruction',
    buildQuality: 92,
    skillCooldown: 50,
    ignoreDefense: 50,
    criticalDamage: 190,
  },
];

describe('ctp inventory', () => {
  it('parses regular, mighty, and brilliant CTP names', () => {
    expect(parseCtpName('Rage')).toEqual({ ctpId: 'rage', grade: 'normal' });
    expect(parseCtpName('Mighty Destruction')).toEqual({ ctpId: 'destruction', grade: 'mighty' });
    expect(parseCtpName('Brilliant Refinement')).toEqual({ ctpId: 'refinement', grade: 'brilliant' });
    expect(parseCtpName('Judgment')).toEqual({ ctpId: 'judgement', grade: 'normal' });
    expect(parseCtpName('찬란한 격동[에너지]')).toEqual({ ctpId: 'energy', grade: 'brilliant' });
  });

  it.each([
    ['Ascent', 'normal'], ['도약의 C.T.P.', 'normal'],
    ['Mighty C.T.P. of Ascent', 'mighty'], ['강력한 도약의 C.T.P.', 'mighty'],
    ['Brilliant Ascent', 'brilliant'], ['찬란 도약', 'brilliant'],
  ])('recognizes %s as the same new CTP with its grade and local official icon', (value, grade) => {
    expect(parseCtpName(value)).toEqual({ ctpId: 'ascent', grade });
    expect(getCtpIconSrc(value)).toBe('/mff-assets/items/ctp_ascent.png?v=2');
  });

  it('upgrades saved inventories with zero Ascent counts while preserving every old entry', () => {
    const saved = ctpDefinitions.filter(({ id }) => id !== 'ascent')
      .map(({ id }, index) => ({ ctpId: id, normal: index, mighty: 2, brilliant: 1 }));
    const normalized = normalizeCtpInventory(saved);
    expect(normalized.filter(({ ctpId }) => ctpId !== 'ascent')).toEqual(saved);
    expect(normalized.find(({ ctpId }) => ctpId === 'ascent')).toEqual({ ctpId: 'ascent', normal: 0, mighty: 0, brilliant: 0 });
    const updated = updateCtpInventoryCount(normalized, 'ascent', 'brilliant', 3);
    expect(normalizeCtpInventory(JSON.parse(JSON.stringify(updated)))).toEqual(updated);
    expect(updated.filter(({ ctpId }) => ctpId !== 'ascent')).toEqual(saved);
    const equipped = equippedCtpCounts(['Ascent', '강력 도약', 'Brilliant Ascent'].map((ctp, index) => ({ ...sampleRoster[0], characterId: `support-${index}`, ctp })));
    expect(equipped.find(({ ctpId }) => ctpId === 'ascent')).toEqual({ ctpId: 'ascent', normal: 1, mighty: 1, brilliant: 1 });
  });

  it('starts the default inventory with zero equipped and owned CTP counts', () => {
    const inventory = createDefaultCtpInventory();
    const summary = summarizeCtpInventory(inventory, inventory);

    expect(summary.total).toBe(0);
    expect(summary.equipped).toBe(0);
    expect(summary.spare).toBe(0);
    expect(summary.byRole.some((row) => row.role === 'PVE')).toBe(true);
  });

  it('can still derive equipped counts from roster CTPs when requested', () => {
    const equipped = equippedCtpCounts(sampleRoster);
    const summary = summarizeCtpInventory(equipped, equipped);

    expect(summary.total).toBeGreaterThan(0);
    expect(summary.equipped).toBe(summary.total);
  });

  it('updates counts by grade without touching other CTPs', () => {
    const inventory = createDefaultCtpInventory();
    const updated = updateCtpInventoryCount(inventory, 'rage', 'brilliant', 2);
    const rage = updated.find((entry) => entry.ctpId === 'rage');

    expect(rage?.brilliant).toBe(2);
    expect(updateCtpInventoryCount(updated, 'rage', 'normal', -1).find((entry) => entry.ctpId === 'rage')?.normal).toBe(0);
  });

  it('groups CTPs by the requested inventory roles', () => {
    expect(ctpDefinitions.map((ctp) => ctp.koreanName)).toEqual([
      '분노',
      '경쟁',
      '통찰',
      '해방',
      '도약',
      '극복',
      '탐욕',
      '심판',
      '격동',
      '파괴',
      '권능',
      '재생',
      '제련',
      '초월',
      '인내',
    ]);
    expect(ctpDefinitions.filter((ctp) => ctp.role === 'PVE').map((ctp) => ctp.koreanName)).toEqual(['분노', '경쟁']);
    expect(ctpDefinitions.filter((ctp) => ctp.role === 'SEMI PVE').map((ctp) => ctp.koreanName)).toEqual(['심판', '격동', '파괴']);
    expect(ctpDefinitions.filter((ctp) => ctp.role === 'Support').map((ctp) => ctp.koreanName)).toEqual(['통찰', '해방', '도약']);
    expect(ctpDefinitions.filter((ctp) => ctp.role === 'PVP').map((ctp) => ctp.koreanName)).toEqual(['극복', '탐욕']);
    expect(ctpDefinitions.filter((ctp) => ctp.role === 'SEMI PVP').map((ctp) => ctp.koreanName)).toEqual(['권능', '재생', '제련']);
    expect(ctpDefinitions.filter((ctp) => ctp.role === 'WASTE').map((ctp) => ctp.koreanName)).toEqual(['초월', '인내']);

    const summary = summarizeCtpInventory(createDefaultCtpInventory());
    expect(summary.byRole.map((row) => row.role)).toEqual(ctpRoleOrder);
  });
});
