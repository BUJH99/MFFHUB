import { catalogCharacters } from '@mff-data-hub/data';
import { normalizeCatalogPickerKey } from '@/lib/catalogCharacterPicker';
import { createCatalogSearchIndex } from '@/lib/characterCatalog';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import type { ShadowlandStageInfo } from '@/lib/shadowland';

/** Every catalog character by name, with the traits the character DB filters read. */
export const shadowlandHeroes = createCatalogSearchIndex(catalogCharacters).map((entry) => ({
  id: entry.character.id,
  name: entry.character.name,
  imageUrl: entry.character.imageUrl as string | undefined,
  type: getMffAttributeIcon(entry.character.type, 'type'),
  search: normalizeCatalogPickerKey(`${entry.character.name} ${entry.character.id}`),
  entry,
})).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
export type ShadowlandHeroInfo = Pick<(typeof shadowlandHeroes)[number], 'id' | 'name' | 'imageUrl' | 'type'>;

const heroById = new Map<string, ShadowlandHeroInfo>(shadowlandHeroes.map((hero) => [hero.id, hero]));
/** A hero missing from the catalog keeps its id, so the record can still be read and removed. */
export const shadowlandHero = (id: string): ShadowlandHeroInfo => heroById.get(id) ?? { id, name: id, imageUrl: undefined, type: undefined };

/** The catalog puts a variant's real name in brackets: 스파이더맨(마일즈 모랄레스) → 마일즈 모랄레스. */
export const shadowlandStageName = (stage: ShadowlandStageInfo) => stage.boss ? shadowlandHero(stage.boss.characterId).name.replace(/^.+\((.+)\)$/, '$1') : '기타';
