import { describe, expect, it } from 'vitest';
import {
  createWorldBossStageTeam,
  hasWorldBossStageTeams,
  migrateLegacyWorldBossStagePicks,
  normalizeWorldBossStageTeamStore,
  replaceWorldBossStageTeamMember,
  restoreWorldBossStageTeam,
  swapWorldBossStageTeams,
  updateWorldBossStageTeamMembers,
  WORLD_BOSS_TEAM_SIZE,
  type WorldBossStagePick,
} from './worldBossTeams';

const picks: WorldBossStagePick[] = Array.from({ length: 5 }, (_, index) => ({
  id: `pick-${index + 1}`,
  characterId: `character-${index + 1}`,
  characterName: `캐릭터 ${index + 1}`,
  characterImageUrl: `/character-${index + 1}.webp`,
  uniformName: `유니폼 ${index + 1}`,
  uniformImageUrl: `/uniform-${index + 1}.webp`,
}));

describe('World Boss three-character team storage', () => {
  it('keeps normalized v3 teams and discards malformed rows', () => {
    const normalized = normalizeWorldBossStageTeamStore({
      'boss:1-9': [
        { id: 'team-1', members: picks.slice(0, WORLD_BOSS_TEAM_SIZE) },
        { id: '', members: picks.slice(0, WORLD_BOSS_TEAM_SIZE) },
        { id: 'empty-team', members: [] },
      ],
      invalid: 'not-an-array',
    });

    expect(normalized).toEqual({
      'boss:1-9': [{ id: 'team-1', members: picks.slice(0, WORLD_BOSS_TEAM_SIZE) }],
    });
    expect(hasWorldBossStageTeams(normalized)).toBe(true);
  });

  it('migrates legacy individual picks into ordered groups of three without dropping leftovers', () => {
    const migrated = migrateLegacyWorldBossStagePicks({ 'boss:10-14': picks });

    expect(migrated['boss:10-14']).toHaveLength(2);
    expect(migrated['boss:10-14'][0]?.members.map((pick) => pick.id)).toEqual(['pick-1', 'pick-2', 'pick-3']);
    expect(migrated['boss:10-14'][1]?.members.map((pick) => pick.id)).toEqual(['pick-4', 'pick-5']);
    expect(migrated['boss:10-14'].every((team) => team.migratedFromLegacy)).toBe(true);
  });

  it('creates only complete teams with three unique characters', () => {
    expect(createWorldBossStageTeam('team-1', picks.slice(0, 3))).toEqual({
      id: 'team-1',
      members: picks.slice(0, 3),
    });
    expect(() => createWorldBossStageTeam('team-2', picks.slice(0, 2))).toThrow(/exactly 3/);
    expect(() => createWorldBossStageTeam('team-3', [picks[0]!, picks[0]!, picks[1]!])).toThrow(/same character/);
  });

  it('changes only the requested saved slot and rejects duplicates or a stale slot', () => {
    const team = createWorldBossStageTeam('team-1', picks.slice(0, 3));
    const other = createWorldBossStageTeam('team-2', picks.slice(2, 5));
    const store = { 'boss:1-10': [team, other], 'boss:11-14': [other] };
    const { characterId, characterName, characterImageUrl, uniformName, uniformImageUrl } = picks[3];
    const newMember = { characterId, characterName, characterImageUrl, uniformName, uniformImageUrl };
    const updated = replaceWorldBossStageTeamMember(store, 'boss:1-10', team.id, 0, picks[0], newMember);
    expect(updated['boss:1-10'][0].members).toEqual([{ ...newMember, id: picks[0].id }, picks[1], picks[2]]);
    expect(updated['boss:1-10'][1]).toBe(other);
    expect(updated['boss:11-14']).toBe(store['boss:11-14']);
    expect(replaceWorldBossStageTeamMember(updated, 'boss:1-10', team.id, 0, picks[0], newMember)).toBe(updated);
    expect(replaceWorldBossStageTeamMember(store, 'boss:1-10', team.id, 0, picks[0], picks[1])).toBe(store);
  });
});

describe('updateWorldBossStageTeamMembers', () => {
  const pick = (id: string): WorldBossStagePick => ({ id, characterId: `char-${id}`, characterName: id, characterImageUrl: `/${id}.webp`, uniformName: 'Modern' });
  const team = { id: 'team-1', members: [pick('a'), pick('b'), pick('c')] };
  const store = { 'boss:45-49': [team] };

  it('saves a reordered team so the new first member leads', () => {
    const updated = updateWorldBossStageTeamMembers(store, 'boss:45-49', 'team-1', team.members, [pick('b'), pick('a'), pick('c')]);
    expect(updated['boss:45-49'][0].members.map((member) => member.id)).toEqual(['b', 'a', 'c']);
    expect(store['boss:45-49'][0].members.map((member) => member.id)).toEqual(['a', 'b', 'c']);
  });

  it('ignores stale edits, duplicates and empty teams', () => {
    expect(updateWorldBossStageTeamMembers(store, 'boss:45-49', 'team-1', [pick('a'), pick('b')], [pick('c')])).toBe(store);
    expect(updateWorldBossStageTeamMembers(store, 'boss:45-49', 'team-1', team.members, [pick('a'), pick('a')])).toBe(store);
    expect(updateWorldBossStageTeamMembers(store, 'boss:45-49', 'team-1', team.members, [])).toBe(store);
    expect(updateWorldBossStageTeamMembers(store, 'boss:45-49', 'missing', team.members, [pick('a')])).toBe(store);
  });
});

describe('team order within a stage', () => {
  const team = (id: string) => ({ id, members: [] });
  const [a, b, c] = ['a', 'b', 'c'].map(team);
  const store = { 'boss:1-9': [a, b, c], 'boss:10-14': [a] };

  it('swaps two teams so another one leads', () => {
    const swapped = swapWorldBossStageTeams(store, 'boss:1-9', 'c', 'a');
    expect(swapped['boss:1-9']).toEqual([c, b, a]);
    expect(swapped['boss:10-14']).toBe(store['boss:10-14']);
    expect(store['boss:1-9']).toEqual([a, b, c]);
  });

  it('ignores a swap with a missing or the same team', () => {
    expect(swapWorldBossStageTeams(store, 'boss:1-9', 'a', 'x')).toBe(store);
    expect(swapWorldBossStageTeams(store, 'boss:1-9', 'a', 'a')).toBe(store);
    expect(swapWorldBossStageTeams(store, 'boss:none', 'a', 'b')).toBe(store);
  });

  it('puts a deleted team back in its place once', () => {
    const restored = restoreWorldBossStageTeam({ 'boss:1-9': [a, c] }, 'boss:1-9', b, 1);
    expect(restored['boss:1-9']).toEqual([a, b, c]);
    expect(restoreWorldBossStageTeam(restored, 'boss:1-9', b, 0)).toBe(restored);
    expect(restoreWorldBossStageTeam({}, 'boss:1-9', b, 2)['boss:1-9']).toEqual([b]);
  });
});
