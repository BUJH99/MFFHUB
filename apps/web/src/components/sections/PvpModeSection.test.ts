import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { pvpTraitGroups } from '@/lib/pvpTraitRestrictions';
import type { MffAttributeIcon } from '@/lib/mffAttributeIcons';
import type { PvpDeckMember, PvpDeckOverrides, PvpDeckRow, PvpDeckSlot } from '@/lib/pvpDeckState';
import type { PvpScoreContent } from '@/lib/scoreDisplay';
import { deckMemberFromSelection, pvpCatalogOptions } from '@/lib/pvpDeck';
import type { TeamBattleRow } from '@/lib/teamBattleDeck';
import { PvpModeSection } from './PvpModeSection';

type SaveMembers = (changes: Record<string, PvpDeckMember | null>) => boolean;
type ArenaProps = {
  rows?: PvpDeckRow[];
  bestRows?: TeamBattleRow[];
  slots?: PvpDeckSlot[];
  bestSlots?: PvpDeckSlot[];
  onSaveMembers: SaveMembers;
  onResetRow?: (row: 0 | 1) => void;
  onResetDeck?: () => void;
  onResetBestDeck?: () => void;
  onClearBest?: (row: 0 | 1) => void;
  onEditRestrictions: () => void;
};

const mocks = vi.hoisted(() => ({
  dialog: null as { onAdd: (option: CatalogCharacterPickerOption) => void; onAddTrait?: (icon: MffAttributeIcon) => void } | null,
  restricting: false,
  current: null as { mode: PvpScoreContent; props: ArenaProps } | null,
  overrides: {} as PvpDeckOverrides,
  setOverride: vi.fn<(key: string, member: PvpDeckMember | null) => void>(),
  updateOverrides: vi.fn<(update: (current: PvpDeckOverrides) => PvpDeckOverrides) => void>(),
  addRestriction: vi.fn(() => true),
}));

// The first state of the section is whether its restriction dialog is open.
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useState: (initial: unknown) => react.useState(initial === false && mocks.restricting ? true : initial) };
});
vi.mock('../pvp/PvpRestrictionDialog', () => ({
  PvpRestrictionDialog: (props: { onAdd: (option: CatalogCharacterPickerOption) => void }) => { mocks.dialog = props; return null; },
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
  mocks.dialog = null;
  mocks.restricting = false;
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

  it.each(['Otherworld', 'Timeline Battle'] as const)('saves every changed slot of %s in one write', (content) => {
    const { props, onSelectCharacter } = renderMode(content);
    const option = pvpCatalogOptions.find((entry) => entry.appCharacter)!;
    const member = deckMemberFromSelection(option, option.uniforms[0]);
    props.onSaveMembers({ 'chosen-slot': member, 'emptied-slot': null });
    expect(mocks.updateOverrides).toHaveBeenCalledOnce();
    expect(mocks.updateOverrides.mock.calls[0][0]({ kept: null })).toEqual({ kept: null, 'chosen-slot': member, 'emptied-slot': null });
    expect(onSelectCharacter).toHaveBeenCalledWith(option.appCharacter!.id);
  });

  it('saves catalog-only characters without changing the core-character selection', () => {
    const { props, onSelectCharacter } = renderMode('Team Battle Arena');
    const option = pvpCatalogOptions.find((entry) => !entry.appCharacter)!;
    props.onSaveMembers({ 'Team Battle Arena:best:0:0': deckMemberFromSelection(option, option.uniforms[0]) });
    expect(mocks.updateOverrides).toHaveBeenCalledOnce();
    expect(onSelectCharacter).not.toHaveBeenCalled();
  });

  it('preserves independent Timeline BEST editing, empty slots, and reset boundaries', () => {
    const option = pvpCatalogOptions.find((entry) => entry.appCharacter)!;
    const member = deckMemberFromSelection(option, option.uniforms[0]);
    mocks.overrides = { 'Timeline Battle:0:0': member, 'Timeline Battle:best:0': member };
    const { props } = renderMode('Timeline Battle');
    expect(props.bestSlots?.[0].member).toEqual(member);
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

  it('clears only the requested Otherworld BEST and leaves both Lineups', () => {
    const { props } = renderMode('Otherworld');
    expect(props.bestRows?.flatMap((row) => row.members.map((slot) => slot.member))).toEqual(Array(10).fill(null));
    props.onClearBest!(1);
    const update = mocks.updateOverrides.mock.calls.at(-1)![0];
    expect(update({ 'Otherworld:1:0': null, 'Otherworld:best:0:0': null, 'Otherworld:best:1:0': null })).toEqual({ 'Otherworld:1:0': null, 'Otherworld:best:0:0': null });
  });

  it('retains legacy characters and empty slots in BEST when Lineup changes', () => {
    const [original, lineupEdit, bestEdit] = pvpCatalogOptions.filter((option) => option.appCharacter);
    const member = deckMemberFromSelection(original, original.uniforms[0]);
    mocks.overrides = { 'Team Battle Arena:0:0': member, 'Team Battle Arena:0:1': null };
    const { props, onSelectCharacter } = renderMode('Team Battle Arena');
    expect(props.bestRows?.[0].members[0].member).toEqual(member);
    expect(props.bestRows?.[0].members[1].member).toBeNull();

    props.onSaveMembers({ 'Team Battle Arena:0:0': deckMemberFromSelection(lineupEdit, lineupEdit.uniforms[0]) });
    const saveLineup = mocks.updateOverrides.mock.calls.at(-1)![0];
    mocks.overrides = saveLineup(mocks.overrides);
    expect(onSelectCharacter).toHaveBeenCalledWith(lineupEdit.appCharacter!.id);
    expect(mocks.overrides['Team Battle Arena:best:0:0']).toEqual(member);
    expect(mocks.overrides['Team Battle Arena:best:0:1']).toBeNull();

    renderMode('Team Battle Arena').props.onSaveMembers({ 'Team Battle Arena:best:0:0': deckMemberFromSelection(bestEdit, bestEdit.uniforms[0]) });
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
  ] as const)('retains %s restriction kinds when the dialog adds a character', (content, kind) => {
    mocks.restricting = true;
    renderMode(content);
    const option = pvpCatalogOptions[0];
    mocks.dialog!.onAdd(option);
    expect(mocks.addRestriction).toHaveBeenCalledWith(expect.objectContaining({ kind, catalogId: option.catalogCharacter.id }));
  });

  it('offers trait bans in Team Battle Arena only', () => {
    mocks.restricting = true;
    renderMode('Otherworld');
    expect(mocks.dialog!.onAddTrait).toBeUndefined();
    renderMode('Team Battle Arena');
    mocks.dialog!.onAddTrait!(pvpTraitGroups.find((group) => group.key === 'side')!.options[1]);
    expect(mocks.addRestriction).toHaveBeenCalledWith(expect.objectContaining({ id: 'trait:side:villain', name: '슈퍼빌런', kind: 'custom-banned' }));
  });

  it('tells the caller when a save is rejected so the editor keeps its draft', () => {
    const { props } = renderMode('Otherworld');
    expect(props.onSaveMembers({ 'Otherworld:0:0': null })).toBe(true);
    mocks.updateOverrides.mockImplementationOnce(() => { throw new Error('storage full'); });
    expect(props.onSaveMembers({ 'Otherworld:0:0': null })).toBe(false);
  });
});
