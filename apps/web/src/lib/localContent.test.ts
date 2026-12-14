import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allianceEntityChanges, changeAllianceSlot } from './collabAlliance';
import { commandContent, historyContent, manageContent, readContent } from './collaboration';
import { createSignupInvite, listAppProfiles } from './auth';

vi.mock('./supabase', () => ({ supabase: null }));

function setBrowser(url: string) {
  const values = new Map<string, string>();
  vi.stubGlobal('window', {
    location: new URL(url), navigator: {},
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
}

describe('local administrator', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    setBrowser('http://127.0.0.1:3700/local-admin');
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it('opens seeded drafts without an account and saves or publishes in the browser', async () => {
    const original = await readContent('alliance-abx', 'draft');
    const abl = await readContent('alliance-abl', 'draft');
    expect(original.role).toBe('admin');
    expect(abl.role).toBe('admin');
    const edited = changeAllianceSlot(original.entities, 'ABX', 'ABX:23:tagPlay:1', { ctpId: 'competition' });
    const changes = allianceEntityChanges(original.entities, edited);
    expect(changes.map(({ id }) => id)).toEqual([2, 9, 16, 23].map((round) => `team-${round}-tagPlay`));
    const request = { changes, expectedRevision: original.document.draftRevision };
    const result = await commandContent('alliance-abx', 'save', request, 'draft-save');
    expect(result).toEqual({ status: 'ok', documentRevision: 2 });
    await expect(commandContent('alliance-abx', 'save', request, 'draft-save')).resolves.toEqual(result);
    await expect(commandContent('alliance-abx', 'save', request, 'stale-save')).resolves.toMatchObject({ status: 'conflict' });
    const saved = await readContent('alliance-abx', 'draft');
    expect(saved.entities).toEqual(edited.map((entity) => changes.some(({ id }) => id === entity.id) ? { ...entity, version: entity.version + 1 } : entity));
    expect((await readContent('alliance-abl', 'draft')).entities).toEqual(abl.entities);
    expect((await readContent('alliance-abx', 'published')).entities).toEqual(original.entities);

    const release = await commandContent('alliance-abx', 'publish', { expectedRevision: saved.document.draftRevision, summary: '로컬 확인' });
    expect((await readContent('alliance-abx', 'published')).entities).toEqual(saved.entities);
    expect((await historyContent('alliance-abx')).releases[0]).toMatchObject({ id: release.releaseId, version: 2 });
    expect((await manageContent('alliance-abx')).members).toEqual([{ userId: 'local-editor', role: 'editor' }]);
  });

  it('manages test accounts, invitations, tier permissions, proposals, sources, and restoration', async () => {
    expect(await listAppProfiles()).toEqual(expect.arrayContaining([expect.objectContaining({ loginId: 'local-admin', role: 'admin' })]));
    await expect(createSignupInvite('Admin-Test@example.com')).resolves.toMatchObject({ email: 'admin-test@example.com', code: expect.stringMatching(/^[a-f\d]{32}$/) });

    const doc = 'tier-pvp';
    const { document, entities } = await readContent(doc, 'draft');
    const { proposals, releases } = await manageContent(doc);
    expect(entities.length).toBeGreaterThan(0);
    await commandContent(doc, 'member', { userId: 'local-member', role: 'publisher' });
    expect((await manageContent(doc)).members).toContainEqual(expect.objectContaining({ userId: 'local-member', role: 'publisher' }));
    await commandContent(doc, 'member', { userId: 'local-member', role: null });
    await commandContent(doc, 'settings', { visibility: 'members' });
    const saved = await readContent(doc, 'draft');
    expect(saved.document).toMatchObject({ visibility: 'members', draftRevision: document.draftRevision + 1 });

    await commandContent(doc, 'review_proposal', { proposalId: proposals[0].id, status: 'accepted', message: '검토 완료' });
    expect((await manageContent(doc)).proposals[0]).toMatchObject({ status: 'accepted' });
    expect((await readContent(doc, 'draft')).entities.find(({ id }) => id === proposals[0].changes[0].id)?.payload).toEqual(proposals[0].changes[0].payload);
    await commandContent(doc, 'restore', { releaseId: releases[0].id, expectedRevision: saved.document.draftRevision + 1 });
    expect((await readContent(doc, 'draft')).entities.map(({ payload }) => payload)).toEqual(entities.map(({ payload }) => payload));

    await commandContent(doc, 'source_run', { source: 'thanosvibs', status: 'succeeded', changes: [{ kind: 'updated' }] });
    expect((await readContent(doc, 'draft')).document.needsReview).toBe(true);
    const { sourceRuns } = await manageContent(doc);
    await commandContent(doc, 'source_review', { runId: sourceRuns[0].id });
    await commandContent(doc, 'source_review', { runId: sourceRuns[1].id });
    expect((await readContent(doc, 'draft')).document.needsReview).toBe(false);
  });

  it('reviews every tier request for one character at once', async () => {
    const doc = 'tier-pve';
    const { entities } = await readContent(doc, 'draft');
    const groups = entities.filter(({ payload }) => payload.type === 'tier-group');
    const target = entities.find(({ payload }) => payload.type === 'tier-entry')!;
    const [first, second] = groups.filter(({ id }) => id !== target.payload.tierId);
    const request = (tierId: string, id: string) => commandContent(doc, 'propose', {
      message: `요청 · ${tierId}`, changes: [{ id: target.id, expectedVersion: target.version, payload: { ...target.payload, tierId, position: 1 } }],
    }, id);
    await request(first.id, 'request-a'); await request(first.id, 'request-b'); await request(second.id, 'request-c');
    const pending = (await manageContent(doc)).proposals.filter(({ status, message, changes }) => status === 'pending' && message.startsWith('요청 · ') && changes[0]?.id === target.id);
    expect(pending).toHaveLength(3);
    const ids = pending.map(({ id }) => id);
    await expect(commandContent(doc, 'review_tier_request', { entityId: target.id, proposalIds: ids, status: 'rejected', message: ' ' })).rejects.toThrow();

    await commandContent(doc, 'review_tier_request', { entityId: target.id, proposalIds: ids, status: 'accepted', tierId: first.id, message: '다음 버전 반영', otherMessage: '다른 티어 반영' });
    const moved = (await readContent(doc, 'draft')).entities.find(({ id }) => id === target.id)!;
    expect(moved).toMatchObject({ version: target.version + 1, payload: { ...target.payload, tierId: first.id, position: expect.any(Number) } });
    const reviewed = (await manageContent(doc)).proposals.filter(({ id }) => ids.includes(id));
    expect(reviewed.map(({ status, reviewMessage, changes }) => [changes[0].payload?.tierId, status, reviewMessage]).sort()).toEqual([
      [first.id, 'accepted', '다음 버전 반영'], [first.id, 'accepted', '다음 버전 반영'], [second.id, 'rejected', '다른 티어 반영'],
    ]);
    await expect(commandContent(doc, 'review_tier_request', { entityId: target.id, proposalIds: ids, status: 'rejected', message: '중복' })).rejects.toThrow();
  });

  it.each([
    ['production build', 'production', 'http://127.0.0.1:3700/local-admin'],
    ['remote host', 'development', 'http://192.0.2.1:3700/local-admin'],
    ['regular app', 'development', 'http://127.0.0.1:3700/'],
  ])('never assigns a local admin session in a %s', async (_case, environment, url) => {
    vi.stubEnv('NODE_ENV', environment);
    setBrowser(url);
    await expect(readContent('alliance-abx', 'draft')).rejects.toThrow('공동 편집 서버가 설정 안 됨');
  });
});
