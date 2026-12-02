import { describe, expect, it } from 'vitest';
import { pvpDecks } from './data';
import { deckMemberFromSelection, getPvpDeckRows, pvpCatalogOptions, restrictionFromSelection } from './pvpDeck';
import type { PvpDeckMember } from './pvpDeckState';

describe('PVP preset adapters', () => {
  it.each([
    ['Team Battle Arena', 5, 3], ['Otherworld', 2, 5], ['Timeline Battle', 1, 3],
  ] as const)('keeps %s row counts and persisted slot identities', (content, rowCount, slotsPerRow) => {
    const deck = pvpDecks.find((item) => item.content === content)!;
    const rows = getPvpDeckRows(deck, {});
    expect(rows).toHaveLength(rowCount);
    for (const [teamIndex, row] of rows.entries()) {
      expect(row.members).toHaveLength(slotsPerRow);
      expect(row.members.map((slot) => slot.slotKey)).toEqual(Array.from({ length: slotsPerRow }, (_, index) => `${content}:${teamIndex}:${index}`));
      expect(row.members.every((slot) => slot.teamIndex === teamIndex)).toBe(true);
      const ids = deck.teams[content === 'Otherworld' ? 0 : teamIndex].memberIds;
      expect(row.members.map((slot) => slot.member?.id)).toEqual(ids);
    }
  });

  it('keeps Otherworld league groups independent even when they share a preset', () => {
    const deck = pvpDecks.find((item) => item.content === 'Otherworld')!;
    const saved: PvpDeckMember = { id: 'saved', name: '저장된 캐릭터', portraitUrl: '/saved.webp' };
    const rows = getPvpDeckRows(deck, { 'Otherworld:1:0': saved, 'Otherworld:0:1': null });
    expect(rows.map((row) => [row.rowKey, row.rowLabel])).toEqual([
      ['otherworld-bronze-platinum', '브론즈–플래티넘'],
      ['otherworld-vibranium-challenger', '비브라늄–챌린저'],
    ]);
    expect(rows[1].members[0].member).toBe(saved);
    expect(rows[0].members[0].member).not.toBe(saved);
    expect(rows[0].members[1].member).toBeNull();
    expect(rows[1].members[1].member).not.toBeNull();
  });

  it('preserves explicit empty slots, saved appearances, and input data through reload', () => {
    const deck = pvpDecks.find((item) => item.content === 'Timeline Battle')!;
    const saved = { id: 'catalog-old', name: '이전 캐릭터', portraitUrl: '/old.webp', uniformName: 'Legacy', uniformImageUrl: '/legacy.webp' };
    const store = JSON.parse(JSON.stringify({ 'Timeline Battle:0:0': null, 'Timeline Battle:0:1': saved }));
    const before = structuredClone(store);
    const rows = getPvpDeckRows(deck, store);
    expect(rows[0].members[0].member).toBeNull();
    expect(rows[0].members[1].member).toEqual(saved);
    expect(rows[0].members[2].member).not.toBeNull();
    expect(store).toEqual(before);
  });

  it('uses shared catalog identity and selected appearance for both app and catalog-only members', () => {
    for (const option of [pvpCatalogOptions.find((entry) => entry.appCharacter)!, pvpCatalogOptions.find((entry) => !entry.appCharacter)!]) {
      const uniform = { ...option.uniforms[0], name: 'Selected', imageUrl: '/selected.webp' };
      expect(deckMemberFromSelection(option, uniform)).toEqual({
        id: option.appCharacter?.id ?? `catalog-${option.catalogCharacter.id}`,
        catalogId: option.catalogCharacter.id,
        name: option.displayName,
        portraitUrl: '/selected.webp', uniformName: 'Selected', uniformImageUrl: '/selected.webp',
      });
      expect(deckMemberFromSelection(option, { ...uniform, imageUrl: undefined }).portraitUrl).toBe(option.catalogCharacter.imageUrl);
    }
  });

  it.each([
    ['Otherworld', 'custom-5pct'], ['Timeline Battle', 'custom-restricted'], ['Team Battle Arena', 'custom-banned'],
  ] as const)('retains %s restriction semantics', (content, kind) => {
    const option = pvpCatalogOptions[0];
    expect(restrictionFromSelection(content, option)).toMatchObject({
      id: option.appCharacter?.id ?? `catalog-${option.catalogCharacter.id}`,
      catalogId: option.catalogCharacter.id, name: option.displayName, kind, custom: true,
      characterImageUrl: option.catalogCharacter.imageUrl,
    });
  });
});
