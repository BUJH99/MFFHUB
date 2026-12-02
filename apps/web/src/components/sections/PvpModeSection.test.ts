import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogUniform } from '@mff-data-hub/data';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import type { PvpDeckMember, PvpDeckOverrides, PvpDeckRow, PvpDeckSlot } from '@/lib/pvpDeckState';
import type { PvpScoreContent } from '@/lib/scoreDisplay';
import { deckMemberFromSelection, pvpCatalogOptions } from '@/lib/pvpDeck';
import type { TeamBattleRow } from '@/lib/teamBattleDeck';
import { PvpModeSection } from './PvpModeSection';

type SaveMember = (key: string, option: CatalogCharacterPickerOption, uniform: CatalogUniform) => void;
type ArenaProps = {
  rows?: PvpDeckRow[];
  bestRows?: TeamBattleRow[];
  slots?: PvpDeckSlot[];
  bestSlots?: PvpDeckSlot[];
  onSaveMember: SaveMember;
  onSaveBestMember?: SaveMember;
  onRemoveMember?: (key: string) => void;
  onResetRow?: (row: 0 | 1) => void;
  onResetDeck?: () => void;
  onResetBestDeck?: () => void;
  onAddRestriction: (option: CatalogCharacterPickerOption) => boolean;
};

const mocks = vi.hoisted(() => ({
  current: null as { mode: PvpScoreContent; props: ArenaProps } | null,
  overrides: {} as PvpDeckOverrides,
  setOverride: vi.fn<(key: string, member: PvpDeckMember | null) => void>(),
  updateOverrides: vi.fn<(update: (current: PvpDeckOverrides) => PvpDeckOverrides) => void>(),
  addRestriction: vi.fn(() => true),
}));

vi.mock('@/lib/usePvpDeckOverrides', () => ({
  usePvpDeckOverrides: () => mocks,
}));
vi.mock('@/lib/pvpRestrictions', () => ({
  usePvpRestrictionOverrides: () => ({
    restrictions: [], restrictedIds: new Set(), addRestriction: mocks.addRestriction,
    removeRestriction: vi.fn(), clearRestrictions: vi.fn(),
  }),
}));
vi.mock('../pvp/OtherworldArena', () => ({
  OtherworldArena: (props: ArenaProps) => { mocks.current = { mode: 'Otherworld', props }; return null; },
}));
vi.mock('../pvp/TimelineArena', () => ({
  TimelineArena: (props: ArenaProps) => { mocks.current = { mode: 'Timeline Battle', props }; return null; },
}));
vi.mock('../pvp/TeamBattleArena', () => ({
  TeamBattleArena: (props: ArenaProps) => { mocks.current = { mode: 'Team Battle Arena', props }; return null; },
}));

function renderMode(content: PvpScoreContent) {
  const onSelectCharacter = vi.fn();
  renderToStaticMarkup(createElement(PvpModeSection, { content, onSelectCharacter }));
  expect(mocks.current?.mode).toBe(content);
  return { props: mocks.current!.props, onSelectCharacter };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.overrides = {};
  mocks.current = null;
});

describe('PVP mode routing and callbacks', () => {
  it.each([
    ['Otherworld', 2, 5], ['Team Battle Arena', 5, 3], ['Timeline Battle', 1, 3],
  ] as const)('routes %s to its actual arena with the correct formation', (content, rowCount, members) => {
    const { props } = renderMode(content);
    if (props.rows) {
      expect(props.rows).toHaveLength(rowCount);
      expect(props.rows.every((row) => row.members.length === members)).toBe(true);
    } else {
      expect(props.slots).toHaveLength(members);
      expect(props.bestSlots?.map((slot) => slot.member)).toEqual([null, null, null]);
    }
  });

  it.each(['Otherworld', 'Timeline Battle'] as const)('uses the shared save adapter for %s', (content) => {
    const { props, onSelectCharacter } = renderMode(content);
    const option = pvpCatalogOptions.find((entry) => entry.appCharacter)!;
    const uniform = option.uniforms[0];
    props.onSaveMember('chosen-slot', option, uniform);
    expect(mocks.setOverride).toHaveBeenCalledWith('chosen-slot', deckMemberFromSelection(option, uniform));
    expect(onSelectCharacter).toHaveBeenCalledWith(option.appCharacter!.id);
  });

  it('saves catalog-only characters without changing the core-character selection', () => {
    const { props, onSelectCharacter } = renderMode('Team Battle Arena');
    const option = pvpCatalogOptions.find((entry) => !entry.appCharacter)!;
    props.onSaveMember('Team Battle Arena:best:0:0', option, option.uniforms[0]);
    expect(mocks.updateOverrides).toHaveBeenCalledOnce();
    expect(onSelectCharacter).not.toHaveBeenCalled();
  });

  it('preserves independent Timeline BEST editing, empty slots, and reset boundaries', () => {
    const option = pvpCatalogOptions.find((entry) => entry.appCharacter)!;
    const member = deckMemberFromSelection(option, option.uniforms[0]);
    mocks.overrides = { 'Timeline Battle:0:0': member, 'Timeline Battle:best:0': member };
    const { props, onSelectCharacter } = renderMode('Timeline Battle');
    expect(props.bestSlots?.[0].member).toEqual(member);
    props.onSaveBestMember!('Timeline Battle:best:0', option, option.uniforms[0]);
    expect(onSelectCharacter).not.toHaveBeenCalled();
    props.onRemoveMember!('Timeline Battle:0:0');
    expect(mocks.setOverride).toHaveBeenLastCalledWith('Timeline Battle:0:0', null);
    props.onResetDeck!();
    expect(mocks.updateOverrides.mock.calls.at(-1)![0](mocks.overrides)).toEqual({ 'Timeline Battle:best:0': member });
    props.onResetBestDeck!();
    expect(mocks.updateOverrides.mock.calls.at(-1)![0](mocks.overrides)).toEqual({ 'Timeline Battle:0:0': member });
  });

  it('resets only the requested Otherworld league row', () => {
    const { props } = renderMode('Otherworld');
    props.onResetRow!(1);
    const update = mocks.updateOverrides.mock.calls.at(-1)![0];
    expect(update({ 'Otherworld:0:0': null, 'Otherworld:1:0': null })).toEqual({ 'Otherworld:0:0': null });
  });

  it('retains legacy characters and empty slots in BEST when Lineup changes', () => {
    const [original, lineupEdit, bestEdit] = pvpCatalogOptions.filter((option) => option.appCharacter);
    const member = deckMemberFromSelection(original, original.uniforms[0]);
    mocks.overrides = { 'Team Battle Arena:0:0': member, 'Team Battle Arena:0:1': null };
    const { props, onSelectCharacter } = renderMode('Team Battle Arena');
    expect(props.bestRows?.[0].members[0].member).toEqual(member);
    expect(props.bestRows?.[0].members[1].member).toBeNull();

    props.onSaveMember('Team Battle Arena:0:0', lineupEdit, lineupEdit.uniforms[0]);
    const saveLineup = mocks.updateOverrides.mock.calls.at(-1)![0];
    mocks.overrides = saveLineup(mocks.overrides);
    expect(onSelectCharacter).toHaveBeenCalledWith(lineupEdit.appCharacter!.id);
    expect(mocks.overrides['Team Battle Arena:best:0:0']).toEqual(member);
    expect(mocks.overrides['Team Battle Arena:best:0:1']).toBeNull();

    renderMode('Team Battle Arena').props.onSaveMember('Team Battle Arena:best:0:0', bestEdit, bestEdit.uniforms[0]);
    const saveBest = mocks.updateOverrides.mock.calls.at(-1)![0];
    mocks.overrides = saveBest(mocks.overrides);
    const edited = renderMode('Team Battle Arena').props;
    expect(edited.rows?.[0].members[0].member).toEqual(deckMemberFromSelection(lineupEdit, lineupEdit.uniforms[0]));
    expect(edited.bestRows?.[0].members[0].member).toEqual(deckMemberFromSelection(bestEdit, bestEdit.uniforms[0]));

    edited.onResetDeck!();
    const reset = mocks.updateOverrides.mock.calls.at(-1)![0];
    expect(reset(mocks.overrides)).toEqual(Object.fromEntries(Object.entries(mocks.overrides).filter(([key]) => key.includes(':best:'))));
  });

  it('snapshots the legacy BEST formation even if the first action is a Lineup reset', () => {
    const { props } = renderMode('Team Battle Arena');
    props.onResetDeck!();
    const reset = mocks.updateOverrides.mock.calls.at(-1)![0];
    const updated = reset({ 'Team Battle Arena:0:0': null });
    expect(updated['Team Battle Arena:0:0']).toBeUndefined();
    expect(updated['Team Battle Arena:best:0:0']).toBeNull();
  });

  it.each([
    ['Otherworld', 'custom-5pct'], ['Timeline Battle', 'custom-restricted'], ['Team Battle Arena', 'custom-banned'],
  ] as const)('retains %s restriction kinds through the common callback', (content, kind) => {
    const { props } = renderMode(content);
    const option = pvpCatalogOptions[0];
    expect(props.onAddRestriction(option)).toBe(true);
    expect(mocks.addRestriction).toHaveBeenCalledWith(expect.objectContaining({ kind, catalogId: option.catalogCharacter.id }));
  });
});
