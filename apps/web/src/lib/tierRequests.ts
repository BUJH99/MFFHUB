import type { TierListMode } from '@mff-data-hub/data';
import { releaseEntities } from './collaboration';
import type { ContentEntity, ContentProposal, ContentRelease } from './collaborationTypes';

export type TierRequestStatus = ContentProposal['status'];
export type TierRequestKind = 'up' | 'down' | 'new' | 'same';

/** One requester's vote for a character, parsed from a single-entry proposal. */
export type TierRequestVote = {
  proposalId: string;
  createdBy?: string;
  to: string;
  reason: string;
  createdAt: string;
  status: TierRequestStatus;
  reply?: string | null;
  reviewedAt?: string | null;
  payload: Record<string, unknown>;
};

/** Every request for one character with the same review status. */
export type TierRequestGroup = {
  key: string;
  entityId: string;
  status: TierRequestStatus;
  from?: string;
  tally: Record<string, number>;
  targets: string[];
  top: string;
  kind: TierRequestKind;
  conflict: boolean;
  votes: TierRequestVote[];
  latest: string;
};

/** A proposal that changes several characters at once (personal board suggestion). */
export type TierRequestBundle = {
  key: string;
  proposal: ContentProposal;
  status: TierRequestStatus;
  changes: { entityId: string; from?: string; to?: string | null; payload?: Record<string, unknown> | null }[];
};

export const tierRequestReplies = ['다음 버전 반영', '근거 부족', '패치 후 재검토', '이미 반영됨'] as const;
const modeReasons: Record<TierListMode, string[]> = {
  pve: ['월드 보스 딜 상위', '레이드 고정픽'],
  pvp: ['대전 고정픽', '카운터 픽'],
  support: ['지원 효과 상위', '조합 고정픽'],
};
export const tierRequestReasons = (mode: TierListMode) => [...modeReasons[mode], '신규 유니폼', 'T4·CTP 이후 상승', '범용성 부족'];

const prefix = /^[^·]*티어 변경 · /;
/** Requests are stored as "<name> 티어 변경 · <reason>"; the inbox shows only the reason. */
export const tierRequestReason = (message: string) => message.replace(prefix, '').trim() || message;
export const tierRequestMessage = (name: string, reason: string) => `${name} 티어 변경 · ${reason.trim()}`;

export function joinTierReasons(chips: readonly string[], note: string) {
  return [...chips, note.trim()].filter(Boolean).join(' · ').slice(0, 600);
}

const singleEntry = (proposal: ContentProposal) => {
  if (proposal.changes.length !== 1) return undefined;
  const [change] = proposal.changes;
  const payload = change.payload;
  return payload?.type === 'tier-entry' && typeof payload.tierId === 'string' ? { entityId: change.id, payload, to: payload.tierId } : undefined;
};

export const isSingleTierRequest = (proposal: ContentProposal) => Boolean(singleEntry(proposal));

export function tierRankOf(entities: ContentEntity[]) {
  const order = entities.filter((entity) => !entity.deleted && entity.payload.type === 'tier-group')
    .sort((left, right) => Number(left.payload.position) - Number(right.payload.position) || left.id.localeCompare(right.id))
    .map((entity) => entity.id);
  return (tierId?: string) => {
    const index = tierId ? order.indexOf(tierId) : -1;
    return index < 0 ? Number.POSITIVE_INFINITY : index;
  };
}

/** Rank difference from `from` to `to`; positive means the character moves up. */
export function tierStep(rank: (tierId?: string) => number, from: string | undefined, to: string) {
  if (!from) return { kind: 'new' as const, steps: 0 };
  const steps = rank(from) - rank(to);
  if (!Number.isFinite(steps) || steps === 0) return { kind: 'same' as const, steps: 0 };
  return { kind: steps > 0 ? 'up' as const : 'down' as const, steps: Math.abs(steps) };
}

export function tierStepText(step: ReturnType<typeof tierStep>) {
  return step.kind === 'up' ? `▲${step.steps}` : step.kind === 'down' ? `▼${step.steps}` : step.kind === 'new' ? '신규' : '';
}

const tierOf = (entities: ContentEntity[]) => new Map(entities
  .filter((entity) => !entity.deleted && entity.payload.type === 'tier-entry')
  .map((entity) => [entity.id, String(entity.payload.tierId)] as const));

export function groupTierRequests(proposals: ContentProposal[], published: ContentEntity[]) {
  const rank = tierRankOf(published);
  const current = tierOf(published);
  const byKey = new Map<string, { entityId: string; status: TierRequestStatus; votes: TierRequestVote[] }>();
  const bundles: TierRequestBundle[] = [];
  for (const proposal of proposals) {
    const single = singleEntry(proposal);
    if (!single) {
      bundles.push({ key: `bundle:${proposal.id}`, proposal, status: proposal.status, changes: proposal.changes.map((change) => ({
        entityId: change.id, from: current.get(change.id), to: change.payload ? String(change.payload.tierId ?? '') || undefined : null, payload: change.payload,
      })) });
      continue;
    }
    const key = `${proposal.status}:${single.entityId}`;
    const group = byKey.get(key) ?? { entityId: single.entityId, status: proposal.status, votes: [] };
    group.votes.push({ proposalId: proposal.id, createdBy: proposal.createdBy, to: single.to, reason: tierRequestReason(proposal.message),
      createdAt: proposal.createdAt, status: proposal.status, reply: proposal.reviewMessage, reviewedAt: proposal.reviewedAt, payload: single.payload });
    byKey.set(key, group);
  }
  const groups: TierRequestGroup[] = [...byKey.entries()].map(([key, group]) => {
    const votes = group.votes.sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
    const tally: Record<string, number> = {};
    for (const vote of votes) tally[vote.to] = (tally[vote.to] ?? 0) + 1;
    // Accepted groups lead with the tier that was actually applied.
    const applied = group.status === 'accepted' ? votes.find((vote) => vote.status === 'accepted')?.to : undefined;
    const targets = Object.keys(tally).sort((left, right) => Number(right === applied) - Number(left === applied)
      || tally[right] - tally[left] || rank(left) - rank(right) || left.localeCompare(right));
    const from = current.get(group.entityId);
    const step = tierStep(rank, from, targets[0]);
    return { key, entityId: group.entityId, status: group.status, from, tally, targets, top: targets[0], kind: step.kind,
      conflict: targets.length > 1, votes, latest: votes[0].createdAt };
  }).sort((left, right) => right.votes.length - left.votes.length || Date.parse(right.latest) - Date.parse(left.latest));
  bundles.sort((left, right) => Date.parse(right.proposal.createdAt) - Date.parse(left.proposal.createdAt));
  return { groups, bundles, rank };
}

/** Header numbers: pending characters by direction and what the next draft already holds. */
export function summarizeTierRequests(groups: TierRequestGroup[], since?: string) {
  const start = since ? Date.parse(since) : Number.NEGATIVE_INFINITY;
  const pending = groups.filter((group) => group.status === 'pending');
  return {
    pending: pending.length,
    up: pending.filter((group) => group.kind === 'up').length,
    down: pending.filter((group) => group.kind === 'down').length,
    accepted: groups.filter((group) => group.status === 'accepted' && group.votes.some((vote) => Date.parse(vote.reviewedAt ?? '') >= start)).length,
  };
}

/** The character's tier in each published version, oldest first. */
export function tierRequestHistory(releases: ContentRelease[], entityId: string, limit = 4) {
  return [...releases].sort((left, right) => left.version - right.version).flatMap((release) => {
    const entities = releaseEntities(release.payload);
    const entry = entities.find((entity) => entity.id === entityId && !entity.deleted);
    const group = entry && entities.find((entity) => entity.id === entry.payload.tierId && !entity.deleted);
    return group ? [{ version: release.version, title: String(group.payload.title ?? group.id) }] : [];
  }).slice(-limit);
}

/** Pending requests by target tier for one character (shown while composing a request). */
export function pendingTierVotes(proposals: ContentProposal[], entityId: string) {
  const votes = new Map<string, ContentProposal[]>();
  for (const proposal of proposals) {
    const single = proposal.status === 'pending' ? singleEntry(proposal) : undefined;
    if (single?.entityId === entityId) votes.set(single.to, [...votes.get(single.to) ?? [], proposal]);
  }
  return votes;
}

export function relativeTime(iso: string, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}시간 전`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / 1440)}일 전`;
  return new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'short', day: 'numeric' });
}
