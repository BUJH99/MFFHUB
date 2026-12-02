import { describe, expect, it } from 'vitest';
import { worldBosses } from './worldBoss';

describe('world boss data', () => {
  it('contains Legend, Legend+, and Mythic bosses', () => {
    expect(worldBosses).toHaveLength(11);
    expect(worldBosses.every((boss) => ['Legend', 'Legend+', 'Mythic'].includes(boss.mode))).toBe(true);
    expect(worldBosses.map((boss) => boss.name)).toEqual([
      'Knull',
      'Mephisto',
      'Infinity Ultron',
      'Gorr',
      'Dark Phoenix',
      'Kang the Conqueror',
      'Black Swan',
      'Corvus & Proxima',
      'Black Dwarf & Ebony Maw',
      'Thanos & The Black Order',
      'Annihilus',
    ]);
  });

  it('includes the verified Annihilus Mythic restrictions and unlock characters', () => {
    const boss = worldBosses.find((item) => item.id === 'annihilus');
    expect(boss?.mode).toBe('Mythic');
    expect(boss?.portraitUrl).toBe('/mff-assets/characters/annihilus.webp');
    expect(boss?.stages.find((stage) => stage.range === '10-14')?.restrictions.map((rule) => rule.label)).toEqual(['Female']);
    expect(boss?.stages.find((stage) => stage.range === '95-99')?.restrictions.map((rule) => rule.label)).toEqual(['Mind Resist']);
    expect(boss?.unlocks.map((unlock) => unlock.character)).toEqual(['Star-Lord', 'Thanos', 'Groot', 'Green Goblin', 'The Thing', 'Emma Frost', 'Human Torch', 'Hades (Pluto)', 'Hellstorm']);
  });

  it('includes stage unlocks, restrictions, and eligible character examples', () => {
    for (const boss of worldBosses) {
      expect(boss.unlocks).toHaveLength(9);
      expect(boss.stages).toHaveLength(19);
      expect(boss.stages.every((stage) => stage.candidateCount > 0 && stage.candidates.length > 0)).toBe(true);
    }
  });

  it('exposes only current image routes to the web app', () => {
    const imageUrls = worldBosses.flatMap((boss) => [
      boss.portraitUrl,
      boss.bannerUrl,
      ...boss.unlocks.map((unlock) => unlock.portraitUrl),
      ...boss.stages.flatMap((stage) => [
        ...stage.restrictions.map((restriction) => restriction.iconUrl),
        ...stage.candidates.map((candidate) => candidate.portraitUrl),
      ]),
    ]);

    expect(imageUrls.length).toBeGreaterThan(250);
    expect(imageUrls.every((url) => !url.includes('/static/'))).toBe(true);
  });
});
