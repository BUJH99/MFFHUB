import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ContentChangesPreview, describeChangedFields, describeContentEntity, parseReviewUpload } from './CollaborationManager';
import { CollaborationToolbar } from './CollaborationToolbar';
import type { ContentEntity } from '@/lib/collaborationTypes';
import type { CollaborativeWorkspace } from '@/lib/useCollaborativeDocument';

vi.mock('@/lib/supabase', () => ({ supabase: null }));

const source = { schemaVersion: 1, source: 'thanosvibs', status: 'succeeded', summary: '새 유니폼 추가', changes: [{ kind: 'added', characterId: 'thor', appearanceId: 'thor2', details: { fields: ['combatType'], collections: ['attributes'] } }] };

describe('collaboration management review input', () => {
  it('accepts generated manifests and only forwards the reviewed command fields', () => {
    const upload = parseReviewUpload(JSON.stringify({ ...source, runId: 'example', snapshot: { sourceUrl: 'public-source' }, arbitraryField: 'not forwarded' }));
    expect(upload).toEqual(source);
    expect(upload).not.toHaveProperty('snapshot');
    expect(upload).not.toHaveProperty('arbitraryField');
  });

  it('accepts failed runs with zero gameplay changes for operational review', () => {
    expect(parseReviewUpload(JSON.stringify({ ...source, status: 'failed', changes: [], summary: '원천 데이터 요청 실패' }))).toMatchObject({ status: 'failed', changes: [] });
  });

  it('rejects unsupported sources, versions, statuses and missing summaries', () => {
    for (const change of [{ schemaVersion: 2 }, { source: 'unknown' }, { status: 'running' }, { summary: '' }, { changes: {} }]) expect(() => parseReviewUpload(JSON.stringify({ ...source, ...change }))).toThrow('수집 검토');
  });

  it('enforces both upload byte limit and backend change-count limit', () => {
    expect(() => parseReviewUpload(' '.repeat(2_000_001))).toThrow('2MB');
    expect(() => parseReviewUpload(JSON.stringify({ ...source, changes: Array.from({ length: 2001 }, () => source.changes[0]) }))).toThrow('수집 검토');
  });

  it('rejects malformed individual edits instead of silently dropping them', () => {
    for (const change of [null, { kind: 'execute' }, { kind: 'added', characterId: 123 }, { kind: 'added', details: [] }]) expect(() => parseReviewUpload(JSON.stringify({ ...source, changes: [change] }))).toThrow('변경 항목');
  });

  it('preserves explicit overflow records so partial listings are visible', () => {
    expect(parseReviewUpload(JSON.stringify({ ...source, changes: [{ kind: 'overflow', details: { omittedEntities: 45 } }] })).changes[0]).toMatchObject({ kind: 'overflow', details: { omittedEntities: 45 } });
  });
});

describe('human-readable collaboration review', () => {
  it('compares alliance slots with real portraits and highlights a CTP-only change', () => {
    const members = [
      { characterId: 'lunasnow', appearanceId: 'lunasnow5', ctpId: 'rage', ctpGrade: 'mighty', role: 'dealer' },
      { characterId: 'storm', appearanceId: 'storm', ctpId: 'insight', role: 'buffer' },
    ];
    const payload = { type: 'battle-team', roundNo: 1, teamKind: 'tagPlay', members };
    const html = renderToStaticMarkup(createElement(ContentChangesPreview, {
      base: [{ id: 'team', version: 3, payload }],
      changes: [{ id: 'team', expectedVersion: 3, payload: { ...payload, members: [{ ...members[0], ctpId: 'none' }, members[1]] } }],
      beforeLabel: '공용 추천',
      afterLabel: '내 건의안',
    }));
    for (const label of ['공용 추천', '내 건의안', '루나 스노우', 'Mirae 2099', '강력 분노', 'CTP 없음', '빈 슬롯', '1슬롯 변경']) {
      expect(html).toContain(label);
    }
    expect(html).toContain('data-testid="alliance-team-comparison"');
    expect(html.match(/<img[^>]+/g)?.length).toBeGreaterThanOrEqual(4);
    expect(html.match(/data-slot="1" data-changed="true"/g)).toHaveLength(2);
    expect(html).not.toMatch(/data-slot="[23]" data-changed="true"/);
  });

  it('shows a cleared character slot directly opposite the previous portrait', () => {
    const payload = { type: 'battle-team', roundNo: 4, teamKind: 'soloDeal', members: [
      { characterId: 'lunasnow', appearanceId: 'lunasnow5', ctpId: 'competition', role: 'dealer' },
    ] };
    const html = renderToStaticMarkup(createElement(ContentChangesPreview, {
      base: [{ id: 'team', version: 1, payload }],
      changes: [{ id: 'team', expectedVersion: 1, payload: { ...payload, members: [] } }],
    }));
    expect(html).toContain('루나 스노우');
    expect(html).toContain('1슬롯 변경');
    expect(html.match(/빈 슬롯/g)).toHaveLength(5);
  });

  it('labels team and round records with their game meaning', () => {
    expect(describeContentEntity({ type: 'battle-team', roundNo: 28, teamKind: 'tagPlay' })).toBe('28회차 · 태그 플레이 팀');
    expect(describeContentEntity({ type: 'battle-condition', roundNo: 4 })).toBe('4회차 입장 조건');
    expect(describeContentEntity({ type: 'tier-group', title: 'S-Tier' })).toBe('S-Tier');
  });

  it('highlights order-only or equipment changes without exposing raw keys', () => {
    expect(describeChangedFields({ position: 1024, ctpId: 'rage' }, { position: 2048, ctpId: 'insight' })).toBe('순서 · 추천 장비');
    expect(describeChangedFields({ condition: { a: 1, b: 2 } }, { condition: { b: 2, a: 1 } })).toBe('변경 없음');
    expect(describeChangedFields(undefined, { title: 'S' })).toBe('새 항목');
    expect(describeChangedFields({ title: 'S' }, null)).toBe('항목 삭제');
  });

  it('renders readable before/after conditions and additions/deletions', () => {
    const base: ContentEntity[] = [{ id: 'condition1', version: 3, payload: { type: 'battle-condition', roundNo: 1, condition: { restrictions: ['Combat', 'Hero'], cancelEffects: ['silence'] } } }];
    const html = renderToStaticMarkup(createElement(ContentChangesPreview, { base, changes: [{ id: 'condition1', expectedVersion: 3, payload: { type: 'battle-condition', roundNo: 1, condition: { restrictions: ['Blast', 'Villain'], cancelEffects: ['burn'] } } }, { id: 'new-tier', expectedVersion: 0, payload: { type: 'tier-group', title: 'New tier' } }] }));
    for (const label of ['이전 내용', '변경된 내용', '컴뱃', '영웅', '블래스트', '빌런', '침묵', '화상', '새로 추가되는 항목']) expect(html).toContain(label);
    expect(html).not.toContain('&quot;restrictions&quot;');
    const deletion = renderToStaticMarkup(createElement(ContentChangesPreview, { base, changes: [{ id: 'condition1', expectedVersion: 3, payload: null }] }));
    expect(deletion).toContain('이 항목 삭제');
  });

  it('escapes user-provided review text and bounds the initial long comparison', () => {
    const html = renderToStaticMarkup(createElement(ContentChangesPreview, { base: [], changes: Array.from({ length: 15 }, (_, index) => ({ id: `tier-${index}`, expectedVersion: 0, payload: { type: 'tier-group', title: index === 0 ? '<script>bad()</script>' : `Tier ${index}` } })) }));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('나머지 3개 변경 보기');
    expect(html).not.toContain('Tier 14');
  });

  it('shows the publish button and unpublished notice in statusOnly draft mode when showPublish is enabled', () => {
    const workspace = {
      documentId: 'alliance-abx',
      document: { id: 'alliance-abx', kind: 'alliance', title: 'ABX', visibility: 'public', draftRevision: 2, publishedReleaseId: null },
      mode: 'draft',
      entities: [{ id: 'team-1-tagPlay', version: 1, payload: { type: 'battle-team' } }],
      serverEntities: [{ id: 'team-1-tagPlay', version: 1, payload: { type: 'battle-team' } }],
      role: 'admin',
      loading: false,
      saving: false,
      error: '',
      status: '초안 저장됨 · 공용 반영은 발행 필요',
      dirty: false,
      pendingChanges: [],
      conflicts: [],
      hasRemoteUpdate: false,
      canEdit: true,
      canPublish: true,
      isAdmin: true,
      isReadOnly: false,
      hasPublished: false,
      release: null,
      connected: false,
      offline: false,
      validationIssues: [],
      requiresSaveRetry: false,
      requiresCommandRetry: false,
    } as unknown as CollaborativeWorkspace;

    const withPublish = renderToStaticMarkup(createElement(CollaborationToolbar, { workspace, compact: true, statusOnly: true, showPublish: true, inlineValidation: true }));
    expect(withPublish).toContain('초안 저장');
    expect(withPublish).toContain('>발행</button>');
    expect(withPublish).toContain('첫 공용 버전 미발행 · 발행해야 공용 화면에 반영됨');
    expect(withPublish).toContain('초안 저장됨 · 공용 반영은 발행 필요');

    const withoutPublish = renderToStaticMarkup(createElement(CollaborationToolbar, { workspace, compact: true, statusOnly: true, inlineValidation: true }));
    expect(withoutPublish).not.toContain('>발행</button>');
  });
});
