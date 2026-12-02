import { catalogCharacters, type CatalogUniform } from '@mff-data-hub/data';
import type { Character } from '@mff-data-hub/types';
import { buildCatalogCharacterOptions, type CatalogCharacterPickerOption } from './catalogCharacterPicker';
import { characters, pvpDecks } from './data';
import { otherworldDeckGroupLabels } from './otherworldDeck';
import { resolvePvpDeckMember, type PvpDeckMember, type PvpDeckOverrides, type PvpDeckRow, type PvpTeamSlot } from './pvpDeckState';
import type { PvpRestrictionCharacter } from './pvpRestrictions';
import { getPvpOptionId } from './pvpSelection';
import type { PvpScoreContent } from './scoreDisplay';

export const pvpCatalogOptions = buildCatalogCharacterOptions({ catalogCharacters, appCharacters: characters });
const characterById = new Map(characters.map((character) => [character.id, character]));
const optionByAppId = new Map(pvpCatalogOptions.flatMap((option) => option.appCharacter ? [[option.appCharacter.id, option] as const] : []));
const restrictionKind: Record<PvpScoreContent, string> = {
  Otherworld: 'custom-5pct',
  'Timeline Battle': 'custom-restricted',
  'Team Battle Arena': 'custom-banned',
};

export function restrictionFromSelection(content: PvpScoreContent, option: CatalogCharacterPickerOption): PvpRestrictionCharacter {
  return {
    id: getPvpOptionId(option),
    catalogId: option.catalogCharacter.id,
    name: option.displayName,
    kind: restrictionKind[content],
    note: option.appCharacter ? '로컬 캐릭터 DB 매칭' : '카탈로그 캐릭터 매칭',
    characterImageUrl: option.catalogCharacter.imageUrl,
    custom: true,
  };
}

export function deckMemberFromSelection(option: CatalogCharacterPickerOption, uniform: CatalogUniform): PvpDeckMember {
  return {
    id: getPvpOptionId(option),
    catalogId: option.catalogCharacter.id,
    name: option.displayName,
    portraitUrl: uniform.imageUrl ?? option.catalogCharacter.imageUrl,
    uniformName: uniform.name,
    uniformImageUrl: uniform.imageUrl,
  };
}

function deckMemberFromCharacter(character: Character): PvpDeckMember {
  const option = optionByAppId.get(character.id);
  const uniform = option?.uniforms[0];
  return {
    id: character.id,
    catalogId: option?.catalogCharacter.id,
    name: option?.displayName ?? character.name,
    portraitUrl: uniform?.imageUrl ?? option?.imageUrl ?? character.portraitUrl,
    uniformName: uniform?.name,
    uniformImageUrl: uniform?.imageUrl,
  };
}

export function getPvpDeckRows(deck: (typeof pvpDecks)[number], overrides: PvpDeckOverrides): PvpDeckRow[] {
  const { content } = deck;
  const rows = content === 'Otherworld'
    ? otherworldDeckGroupLabels.map((rowLabel, index) => ({
      rowKey: index === 0 ? 'otherworld-bronze-platinum' : 'otherworld-vibranium-challenger',
      rowLabel,
      memberIds: deck.teams[0]?.memberIds ?? [],
    }))
    : deck.teams.map((team, index) => ({ rowKey: `${content}-row-${index}`, memberIds: team.memberIds }));

  return rows.map(({ memberIds, ...row }, teamIndex) => ({
    ...row,
    members: memberIds.map((id, slotIndex): PvpTeamSlot => {
      const slotKey = `${content}:${teamIndex}:${slotIndex}`;
      const character = characterById.get(id);
      return { slotKey, teamIndex, slotIndex, member: resolvePvpDeckMember(overrides, slotKey, character ? deckMemberFromCharacter(character) : null) };
    }),
  }));
}
