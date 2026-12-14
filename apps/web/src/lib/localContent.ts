import { allianceProposalItems, applyAllianceItems } from './allianceChanges';
import { createAllianceSeed, validateAllianceEntities } from './collabAlliance';
import { createTierSeed, validateTierEntities } from './collabTier';
import { diffContentEntities, overlayContentChanges, releaseEntities } from './collaboration';
import { contentDocuments, type ContentChange, type ContentCommandResult, type ContentDocument, type ContentDocumentId, type ContentEntity, type ContentManagement, type ContentProposal, type ContentSnapshot, type ContentSourceRun } from './collaborationTypes';
import { isLocalAdmin } from './localAdmin';
import { listLocalProfiles, localAdminProfile, localEditorProfile } from './localAdminProfiles';

type LocalDocument = ContentManagement & {
  draft: ContentEntity[];
  revision: number;
  visibility: ContentDocument['visibility'];
  rotationId?: string;
  lastRequest?: { id: string; result: ContentCommandResult };
};

const createdAt = '2026-05-15T06:00:00.000Z';
const editorId = localEditorProfile.userId;
const adminId = localAdminProfile.userId;

function localDocumentId(documentId: string): ContentDocumentId {
  if (isLocalAdmin() && Object.hasOwn(contentDocuments, documentId)) return documentId as ContentDocumentId;
  throw new Error('로컬 관리자 화면에서만 사용할 수 있습니다');
}

// Keep the key used by the first local ABX/ABL workroom.
const storageKey = (id: ContentDocumentId) => `mff-data-hub:local-admin:v1:${id}`;

function readDocument(id: ContentDocumentId): LocalDocument {
  const json = window.localStorage.getItem(storageKey(id));
  const saved = json ? JSON.parse(json) as Partial<LocalDocument> : undefined;
  const definition = contentDocuments[id];
  const draft = saved?.draft ?? (definition.kind === 'alliance' ? createAllianceSeed(definition.mode) : createTierSeed(definition.mode))
    .map((entity) => ({ ...entity, version: 1 }));
  const releases = saved?.releases ?? [{ id: `${id}-local-seed`, version: 1, summary: '기본 자료', createdAt, payload: { entities: draft } }];
  const published = releaseEntities(releases[0]?.payload);
  const sample = published.find((entity) => entity.payload.type === 'tier-entry' || entity.payload.type === 'battle-team');
  const member = Array.isArray(sample?.payload.members) ? sample.payload.members[0] : undefined;
  const samplePayload = sample?.payload.type === 'battle-team' && member
    ? { ...sample.payload, members: [{ ...member, role: member.role === 'dealer' ? 'buffer' : 'dealer' }, ...(sample.payload.members as unknown[]).slice(1)] }
    : { ...sample?.payload, note: '테스트 편집자의 검토 의견' };
  return {
    draft, releases, revision: 1, visibility: 'public', events: [], members: [{ userId: editorId, role: 'editor' }],
    sourceRuns: [{ id: `${id}-local-source`, source: 'thanosvibs', status: 'succeeded', summary: '테스트 원천 변경', createdAt,
      changes: [{ kind: 'updated', details: { note: '로컬 검토용 변경 예시' } }] }],
    proposals: sample ? [{
      id: `${id}-local-proposal`, status: 'pending', message: '테스트 편집자의 수정 요청', createdAt: '2026-05-15T07:00:00.000Z',
      createdBy: editorId, changes: [{ id: sample.id, expectedVersion: sample.version, payload: samplePayload }],
    }] : [],
    ...saved,
  };
}

export function readLocalContent(documentId: string, mode: 'published' | 'draft'): ContentSnapshot {
  const id = localDocumentId(documentId);
  const { draft, revision, visibility, rotationId, releases, sourceRuns } = readDocument(id);
  const release = releases[0] ?? null;
  return {
    document: { id, ...contentDocuments[id], visibility, rotationId, draftRevision: revision, publishedReleaseId: release?.id ?? null,
      needsReview: sourceRuns.some((run) => !run.reviewedAt && run.changes.length > 0) },
    role: 'admin', entities: mode === 'draft' ? draft : releaseEntities(release?.payload), release,
  };
}

export function manageLocalContent(documentId: string): ContentManagement {
  const { members, releases, events, proposals, sourceRuns } = readDocument(localDocumentId(documentId));
  return { members, releases, events, proposals, sourceRuns };
}

export function localContentHistory(documentId: string): Pick<ContentManagement, 'releases' | 'proposals'> {
  const { releases, proposals } = manageLocalContent(documentId);
  return { releases, proposals: proposals.filter(({ createdBy }) => createdBy === adminId) };
}

function localCommandError(message: string) {
  return Object.assign(new Error(message), { code: 'P0001' });
}

function applyDraftChanges(current: LocalDocument, changes: ContentChange[]): ContentCommandResult | null {
  const byId = new Map(current.draft.map((entity) => [entity.id, entity]));
  const conflicts = changes.flatMap(({ id, expectedVersion }) => {
    const entity = byId.get(id);
    const actualVersion = entity?.version ?? 0;
    return actualVersion === expectedVersion ? [] : [{ id, expectedVersion, actualVersion, current: entity ?? null }];
  });
  if (conflicts.length) return { status: 'conflict', documentRevision: current.revision, conflicts };
  const changed = new Set(changes.map(({ id }) => id));
  current.draft = overlayContentChanges(current.draft, changes).map((entity) => changed.has(entity.id) ? { ...entity, version: entity.version + 1 } : entity);
  current.revision += 1;
  return null;
}

export async function commandLocalContent(documentId: string, operation: string, payload: Record<string, unknown>, requestId: string): Promise<ContentCommandResult> {
  const id = localDocumentId(documentId);
  const apply = (): ContentCommandResult => {
    const current = readDocument(id);
    if (current.lastRequest?.id === requestId) return current.lastRequest.result;
    const conflict: ContentCommandResult = { status: 'conflict', documentRevision: current.revision };
    if (payload.expectedRevision !== undefined && payload.expectedRevision !== current.revision) return conflict;
    const now = new Date().toISOString();
    const summary = String(payload.summary ?? '');
    const result: ContentCommandResult = { status: 'ok', documentRevision: current.revision };
    const release = current.releases[0];

    if (operation === 'save' || operation === 'initialize' || operation === 'restore') {
      let changes = payload.changes as ContentChange[];
      if (operation === 'initialize') {
        if (current.draft.length) throw localCommandError('이미 기본 자료가 등록되어 있습니다');
        changes = (payload.entities as ContentEntity[]).map(({ id, payload }) => ({ id, payload, expectedVersion: 0 }));
      }
      if (operation === 'restore') {
        const target = current.releases.find(({ id }) => id === payload.releaseId);
        if (!target) throw localCommandError('복원할 버전이 없습니다');
        changes = diffContentEntities(current.draft, releaseEntities(target.payload));
      }
      const failed = applyDraftChanges(current, changes);
      if (failed) return failed;
    } else if (operation === 'publish') {
      const active = current.draft.filter((entity) => !entity.deleted);
      const validate = contentDocuments[id].kind === 'alliance' ? validateAllianceEntities : validateTierEntities;
      const issues = validate(active);
      if (!active.length || issues.length) throw localCommandError(issues[0] ?? '발행할 자료가 없습니다');
      result.releaseId = crypto.randomUUID();
      current.releases = [{ id: result.releaseId, version: (release?.version ?? 0) + 1, summary, createdAt: now, createdBy: adminId,
        payload: { entities: active, notifyRequesters: Boolean(payload.notifyRequesters) } }, ...current.releases];
    } else if (operation === 'review_proposal' || operation === 'review_alliance_proposal') {
      const proposal = current.proposals.find(({ id }) => id === payload.proposalId);
      const status = payload.status;
      if (proposal?.status !== 'pending' || (status !== 'accepted' && status !== 'rejected')) throw localCommandError('검토할 요청이 없습니다');
      const selection = operation === 'review_alliance_proposal' ? payload.selection as Record<string, number[] | null> : null;
      if (status === 'accepted') {
        let changes = proposal.changes;
        if (selection) {
          if (payload.expectedReleaseId !== release?.id) return conflict;
          const base = releaseEntities(release.payload);
          const proposed = overlayContentChanges(base, changes);
          const items = allianceProposalItems(base, changes).filter(({ entityId, slot }) =>
            selection[entityId] === null || (slot !== undefined && selection[entityId]?.includes(slot)));
          changes = diffContentEntities(current.draft, applyAllianceItems(current.draft, proposed, items));
        }
        const failed = applyDraftChanges(current, changes);
        if (failed) return failed;
      }
      current.proposals = current.proposals.map((item) => item === proposal
        ? { ...item, status, reviewedAt: now, reviewMessage: String(payload.message ?? ''), reviewSelection: selection } : item);
    } else if (operation === 'review_tier_request') {
      // Mirrors collab_private.review_tier_request: one character, every pending request at once.
      const ids = Array.isArray(payload.proposalIds) ? payload.proposalIds.map(String) : [];
      const status = payload.status;
      const entityId = String(payload.entityId ?? '');
      const tierId = String(payload.tierId ?? '');
      const message = String(payload.message ?? '');
      const targets = current.proposals.filter((item) => ids.includes(item.id));
      const requested = (item: ContentProposal) => item.changes[0]?.payload?.tierId;
      if (contentDocuments[id].kind !== 'tier' || (status !== 'accepted' && status !== 'rejected') || !ids.length || new Set(ids).size !== ids.length
        || targets.length !== ids.length || (status === 'rejected' && !message.trim())
        || targets.some((item) => item.status !== 'pending' || item.changes.length !== 1 || item.changes[0].id !== entityId || item.changes[0].payload?.type !== 'tier-entry')) {
        throw localCommandError('검토할 요청이 없습니다');
      }
      if (status === 'accepted') {
        const source = targets.find((item) => requested(item) === tierId);
        if (!source || !current.draft.some((entity) => entity.id === tierId && !entity.deleted && entity.payload.type === 'tier-group')) throw localCommandError('반영할 티어가 없습니다');
        const entity = current.draft.find((item) => item.id === entityId);
        const live = entity && !entity.deleted ? entity : undefined;
        if (live && live.payload.type !== 'tier-entry') throw localCommandError('반영할 티어가 없습니다');
        if (!live || live.payload.tierId !== tierId) {
          const position = Math.max(0, ...current.draft.filter((item) => !item.deleted && item.payload.type === 'tier-entry' && item.payload.tierId === tierId)
            .map((item) => Number(item.payload.position) || 0)) + 1024;
          const failed = applyDraftChanges(current, [{ id: entityId, expectedVersion: entity?.version ?? 0, payload: { ...(live?.payload ?? source.changes[0].payload), tierId, position } }]);
          if (failed) return failed;
        }
      }
      const otherMessage = String(payload.otherMessage || message);
      current.proposals = current.proposals.map((item) => {
        if (!ids.includes(item.id)) return item;
        const matched = status === 'accepted' && requested(item) === tierId;
        return { ...item, status: status === 'accepted' && matched ? 'accepted' : 'rejected', reviewedAt: now,
          reviewMessage: status === 'accepted' && !matched ? otherMessage : message, reviewSelection: null };
      });
    } else if (operation === 'propose') {
      current.proposals = [{ id: crypto.randomUUID(), message: String(payload.message ?? ''), status: 'pending', changes: payload.changes as ContentChange[], createdBy: adminId, createdAt: now }, ...current.proposals];
    } else if (operation === 'member') {
      const profile = listLocalProfiles().find(({ userId }) => userId === payload.userId);
      const role = payload.role;
      if (!profile || (role !== 'editor' && role !== 'publisher' && role !== null)) throw localCommandError('계정 또는 편집 권한을 확인해 주세요');
      current.members = current.members.filter(({ userId }) => userId !== profile.userId);
      if (role) current.members.push({ userId: profile.userId, loginId: profile.loginId, nickname: profile.nickname, role });
    } else if (operation === 'metadata' || operation === 'settings') {
      if (payload.visibility === 'public' || payload.visibility === 'members') current.visibility = payload.visibility;
      if (typeof payload.rotationId === 'string') current.rotationId = payload.rotationId;
      current.revision += 1;
    } else if (operation === 'source_run') {
      current.sourceRuns = [{ id: crypto.randomUUID(), source: String(payload.source), status: payload.status as ContentSourceRun['status'], summary,
        changes: Array.isArray(payload.changes) ? payload.changes : [], createdAt: now }, ...current.sourceRuns];
    } else if (operation === 'source_review') {
      current.sourceRuns = current.sourceRuns.map((run) => run.id === payload.runId ? { ...run, reviewedAt: now } : run);
    } else {
      throw localCommandError('이 작업은 로컬 관리자에서 지원하지 않습니다');
    }

    result.documentRevision = current.revision;
    current.events = [{ id: requestId, operation, actorId: adminId, createdAt: now, summary, documentRevision: current.revision }, ...current.events];
    current.lastRequest = { id: requestId, result };
    window.localStorage.setItem(storageKey(id), JSON.stringify(current));
    return result;
  };

  const locks = window.navigator.locks;
  return locks ? locks.request(storageKey(id), apply) : apply();
}
