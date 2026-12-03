import type { ContentEntity, ContentProposal } from './collaborationTypes';
import { stableContentJson } from './collaboration';

export type TierChangeKind = 'up' | 'down' | 'new' | 'edit' | 'removed';
export const tierChangeLabels: Record<TierChangeKind, string> = {
  up: '상승', down: '하락', new: '신규', edit: '변경', removed: '제외',
};
export const tierChangeMarks: Record<TierChangeKind, string> = {
  up: '▲', down: '▼', new: 'NEW', edit: '변경', removed: '제외',
};

const withoutPosition = (payload: ContentEntity['payload']) => ({ ...payload, position: undefined });

export function appliedTierRequests(proposals: ContentProposal[], changes: ReturnType<typeof tierReleaseChanges>, entities: ContentEntity[], since?: string, until?: string) {
  const current = new Map(entities.filter((entity) => !entity.deleted).map((entity) => [entity.id, entity.payload]));
  const start = since ? Date.parse(since) : Number.NEGATIVE_INFINITY;
  const end = until ? Date.parse(until) : Number.POSITIVE_INFINITY;
  return proposals.filter((proposal) => {
    const reviewed = Date.parse(proposal.reviewedAt ?? '');
    return proposal.status === 'accepted' && reviewed >= start && reviewed <= end && proposal.changes.length > 0 &&
      proposal.changes.every(({ id, payload }) => {
        const actual = current.get(id);
        if (!changes.has(id)) return false;
        return payload && actual ? stableContentJson(withoutPosition(actual)) === stableContentJson(withoutPosition(payload)) : !payload && !actual;
      });
  });
}

export function tierReleaseChanges(before: ContentEntity[], after: ContentEntity[]) {
  const groups = (entities: ContentEntity[]) => new Map(entities
    .filter(({ deleted, payload }) => !deleted && payload.type === 'tier-group')
    .map(({ id, payload }) => [id, { title: String(payload.title), position: Number(payload.position) }] as const));
  const entries = (entities: ContentEntity[]) => new Map(entities
    .filter(({ deleted, payload }) => !deleted && payload.type === 'tier-entry').map((entity) => [entity.id, entity] as const));
  const oldGroups = groups(before);
  const newGroups = groups(after);
  const oldEntries = entries(before);
  const newEntries = entries(after);
  const changes = new Map<string, { kind: TierChangeKind; from?: string; to?: string }>();
  for (const id of new Set([...oldEntries.keys(), ...newEntries.keys()])) {
    const old = oldEntries.get(id)?.payload;
    const next = newEntries.get(id)?.payload;
    const from = oldGroups.get(String(old?.tierId));
    const to = newGroups.get(String(next?.tierId));
    let kind: TierChangeKind;
    if (!old) kind = 'new';
    else if (!next) kind = 'removed';
    else if (old.tierId !== next.tierId && from && to && from.position !== to.position) kind = from.position > to.position ? 'up' : 'down';
    else if (stableContentJson(withoutPosition(old)) !== stableContentJson(withoutPosition(next)) || from?.title !== to?.title) kind = 'edit';
    else continue;
    changes.set(id, { kind, from: from?.title, to: to?.title });
  }
  return changes;
}
