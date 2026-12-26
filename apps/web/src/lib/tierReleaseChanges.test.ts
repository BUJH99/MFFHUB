import { describe, expect, it } from 'vitest';
import { overlayContentChanges, stageContentChanges } from './collaboration';
import { tierEntityChanges } from './collabTier';
import type { ContentEntity, ContentProposal } from './collaborationTypes';
import { appliedTierRequests, tierReleaseChanges } from './tierReleaseChanges';

const entity = (id: string, payload: ContentEntity['payload']): ContentEntity => ({ id, payload, version: 1, deleted: false });
const groups = [entity('meta', { type: 'tier-group', title: 'META', position: 1024 }), entity('s', { type: 'tier-group', title: 'S', position: 2048 })];
const entry = (id: string, tierId: string, position = 1024) => entity(id, { type: 'tier-entry', tierId, position, characterId: id });
const before = [...groups, entry('up', 's'), entry('down', 'meta'), entry('removed', 's'), entry('reordered', 's')];
const after = [...groups, entry('up', 'meta'), entry('down', 's'), entry('new', 's'), entry('reordered', 's', 3072)];

describe('tier release changes', () => {
  it('compares each character with the previous published snapshot', () => {
    expect([...tierReleaseChanges(before, after)].map(([key, change]) => [key, change.kind])).toEqual([
      ['up', 'up'], ['down', 'down'], ['removed', 'removed'], ['new', 'new'],
    ]);
  });

  it('lists a deleted card as removed and restores it with nothing left to save', () => {
    const deletion = tierEntityChanges(before, before.map((item) => item.id === 'removed' ? { ...item, deleted: true } : item));
    expect(deletion).toEqual([{ id: 'removed', expectedVersion: 1, payload: null }]);
    const draft = overlayContentChanges(before, deletion);
    expect([...tierReleaseChanges(before, draft)]).toEqual([['removed', { kind: 'removed', from: 'S', to: undefined }]]);
    expect(stageContentChanges(before, deletion, tierEntityChanges(draft, before))).toEqual([]);
  });

  it('only identifies accepted requests fully reflected in the release within its review window', () => {
    const proposal: ContentProposal = {
      id: 'matching', message: 'Move tier', status: 'accepted', createdAt: '2026-12-01T00:00:00Z', reviewedAt: '2026-12-03T00:00:00Z',
      changes: [{ id: 'up', expectedVersion: 1, payload: entry('up', 'meta', 3072).payload }],
    };
    const proposals = [proposal, { ...proposal, id: 'pending', status: 'pending' as const },
      { ...proposal, id: 'early', reviewedAt: '2026-12-01T00:00:00Z' },
      { ...proposal, id: 'later', reviewedAt: '2026-12-05T00:00:00Z' },
      { ...proposal, id: 'reordered', changes: [{ id: 'reordered', expectedVersion: 1, payload: entry('reordered', 's').payload }] },
      { ...proposal, id: 'partial', changes: [...proposal.changes, { id: 'removed', expectedVersion: 1, payload: entry('removed', 'meta').payload }] }];
    expect(appliedTierRequests(proposals, tierReleaseChanges(before, after), after, '2026-12-02T00:00:00Z', '2026-12-04T00:00:00Z')).toEqual([proposal]);
  });
});
