import { describe, expect, it } from 'vitest';
import type { ContentEntity, ContentProposal, ContentRelease } from './collaborationTypes';
import {
  groupTierRequests, joinTierReasons, pendingTierVotes, relativeTime, summarizeTierRequests, tierRequestHistory, tierRequestMessage,
  tierRequestReason, tierRequestReasons, tierStep, tierStepText,
} from './tierRequests';

const group = (id: string, title: string, position: number): ContentEntity => ({ id, version: 1, payload: { type: 'tier-group', title, position } });
const entry = (id: string, tierId: string, position = 1024): ContentEntity => ({ id, version: 1, payload: { type: 'tier-entry', characterId: id, appearanceId: id, tierId, position } });
const published = [group('meta', 'META', 1024), group('s', 'S', 2048), group('a', 'A', 3072), entry('venom', 's'), entry('storm', 'a')];
const proposal = (id: string, entityId: string, tierId: string, extra: Partial<ContentProposal> = {}): ContentProposal => ({
  id, message: tierRequestMessage(entityId, `${id} 근거`), status: 'pending', createdBy: `user-${id}`, createdAt: `2026-12-1${id.length}T00:00:00.000Z`,
  changes: [{ id: entityId, expectedVersion: 1, payload: { ...published.find((item) => item.id === entityId)!.payload, tierId, position: 9999 } }], ...extra,
});

describe('tier change requests', () => {
  const proposals: ContentProposal[] = [
    proposal('p1', 'venom', 'meta', { createdAt: '2026-12-10T00:00:00.000Z' }),
    proposal('p2', 'venom', 'meta', { createdAt: '2026-12-12T00:00:00.000Z' }),
    proposal('p3', 'venom', 'a', { createdAt: '2026-12-11T00:00:00.000Z' }),
    proposal('p4', 'storm', 's'),
    proposal('p5', 'storm', 's', { status: 'accepted', reviewedAt: '2026-12-13T00:00:00.000Z', reviewMessage: '다음 버전 반영' }),
    { id: 'p6', message: '개인 보드 제안', status: 'pending', createdAt: '2026-12-09T00:00:00.000Z', changes: [
      { id: 'venom', expectedVersion: 1, payload: { ...published[3].payload, tierId: 'a' } }, { id: 'storm', expectedVersion: 1, payload: null },
    ] },
  ];

  it('groups single-character requests by status and keeps multi-character proposals apart', () => {
    const { groups, bundles } = groupTierRequests(proposals, published);
    expect(groups.map(({ key }) => key)).toEqual(['pending:venom', 'pending:storm', 'accepted:storm']);
    const venom = groups[0];
    expect(venom).toMatchObject({ from: 's', top: 'meta', targets: ['meta', 'a'], tally: { meta: 2, a: 1 }, kind: 'up', conflict: true, latest: '2026-12-12T00:00:00.000Z' });
    expect(venom.votes.map(({ proposalId, reason }) => [proposalId, reason])).toEqual([['p2', 'p2 근거'], ['p3', 'p3 근거'], ['p1', 'p1 근거']]);
    expect(groups[1]).toMatchObject({ from: 'a', top: 's', kind: 'up', conflict: false });
    expect(bundles).toHaveLength(1);
    expect(bundles[0].changes).toEqual([
      expect.objectContaining({ entityId: 'venom', from: 's', to: 'a' }), expect.objectContaining({ entityId: 'storm', from: 'a', to: null }),
    ]);
  });

  it('summarizes pending directions and what the next draft already holds', () => {
    const { groups } = groupTierRequests(proposals, published);
    expect(summarizeTierRequests(groups, '2026-12-01T00:00:00.000Z')).toEqual({ pending: 2, up: 2, down: 0, accepted: 1 });
    expect(summarizeTierRequests(groups, '2026-12-14T00:00:00.000Z').accepted).toBe(0);
  });

  it('reads steps, version history, pending votes and request text', () => {
    const { rank } = groupTierRequests([], published);
    expect(tierStepText(tierStep(rank, 's', 'meta'))).toBe('▲1');
    expect(tierStepText(tierStep(rank, 'meta', 'a'))).toBe('▼2');
    expect(tierStepText(tierStep(rank, undefined, 'a'))).toBe('신규');
    expect(tierStep(rank, 'a', 'a').kind).toBe('same');

    const releases = [1, 2, 3].map((version): ContentRelease => ({ id: `r${version}`, version, summary: '', createdAt: '2026-12-01T00:00:00.000Z',
      payload: { entities: version === 1 ? published.slice(0, 3) : [...published.slice(0, 3), entry('venom', version === 2 ? 'a' : 's')] } }));
    expect(tierRequestHistory(releases, 'venom')).toEqual([{ version: 2, title: 'A' }, { version: 3, title: 'S' }]);

    expect([...pendingTierVotes(proposals, 'venom')].map(([tier, items]) => [tier, items.map(({ id }) => id)])).toEqual([['meta', ['p1', 'p2']], ['a', ['p3']]]);
    expect(tierRequestReason('베놈 티어 변경 · 월보 딜 상위')).toBe('월보 딜 상위');
    expect(tierRequestReason('개인 보드 제안')).toBe('개인 보드 제안');
    expect(joinTierReasons(['레이드 고정픽'], '  월보 솔로  ')).toBe('레이드 고정픽 · 월보 솔로');
    expect(tierRequestReasons('pvp')).toContain('대전 고정픽');
    const now = Date.parse('2026-12-14T12:00:00.000Z');
    expect([relativeTime('2026-12-14T11:59:40.000Z', now), relativeTime('2026-12-14T11:20:00.000Z', now), relativeTime('2026-12-14T09:00:00.000Z', now), relativeTime('2026-12-12T12:00:00.000Z', now)])
      .toEqual(['방금', '40분 전', '3시간 전', '2일 전']);
  });
});
