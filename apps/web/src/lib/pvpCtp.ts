import { catalogCharacters } from '@mff-data-hub/data';
import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import { ctpDefinitions, type CtpRole } from './ctpInventory';
import { withCtpGear } from './ctpRolls';
import { getRosterForCharacter, type StoredMyCharacterBuild } from './myCharacterBuild';
import type { PvpDeckMember } from './pvpDeckState';
import { findPvpMemberOption } from './pvpSelection';

const catalogById = new Map(catalogCharacters.map((character) => [character.id, character]));
const nameKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
/** Core app characters whose ids predate the catalog. */
const legacyMemberIds: Record<string, string> = { kang: 'kangtheconqueror', 'sharon-rogers': 'captainamericasharonrogers' };

/** Catalog id of a deck member, the key My Characters stores its build under. */
export function pvpMemberCharacterId(member: PvpDeckMember | null, options: readonly CatalogCharacterPickerOption[] = []): string | undefined {
  if (!member) return undefined;
  const option = findPvpMemberOption(options, member);
  if (option) return option.catalogCharacter.id;
  if (member.catalogId && catalogById.has(member.catalogId)) return member.catalogId;
  if (catalogById.has(member.id)) return member.id;
  if (legacyMemberIds[member.id]) return legacyMemberIds[member.id];
  const key = nameKey(member.name);
  return catalogCharacters.find((character) => nameKey(character.name) === key)?.id;
}

/** The CTP My Characters shows: the saved value, else the starting roster's. */
export function ctpForCharacter(builds: Readonly<Record<string, StoredMyCharacterBuild>>, characterId: string): string {
  const saved = builds[characterId]?.ctp;
  if (typeof saved === 'string' && saved) return saved;
  const character = catalogById.get(characterId);
  return (character && getRosterForCharacter(character)?.ctp) || '미장착';
}

export function withCharacterCtp(builds: Readonly<Record<string, StoredMyCharacterBuild>>, characterId: string, ctp: string): Record<string, StoredMyCharacterBuild> {
  const { ctpRolls, ...build } = builds[characterId] ?? {};
  const gear = withCtpGear({ ctp: ctpForCharacter(builds, characterId), ctpRolls }, ctp);
  return { ...builds, [characterId]: { ...build, ctp, ...(gear.ctpRolls ? { ctpRolls: gear.ctpRolls } : {}) } };
}

/** Picker rows: PvP roles first, the rest in the game's usual order. */
export const pvpCtpRoleGroups: { role: CtpRole; label: string; pvp: boolean; ctps: typeof ctpDefinitions }[] = ([
  ['PVP', 'PVP'], ['SEMI PVP', 'SEMI PVP'], ['PVE', 'PVE'], ['SEMI PVE', 'SEMI PVE'], ['Support', 'SUPPORT'], ['WASTE', '기타'],
] as const).map(([role, label]) => ({ role, label, pvp: role.includes('PVP'), ctps: ctpDefinitions.filter((ctp) => ctp.role === role) }));
