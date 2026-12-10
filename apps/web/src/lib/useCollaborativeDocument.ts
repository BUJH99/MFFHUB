'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { accountStorage, getAccountScope, isCurrentAccountScope, type AccountScope } from './accountStorage';
import { getScopedAccessToken } from './personalDataScope';
import { supabase } from './supabase';
import { commandContent, contentError, diffContentEntities, isContentConnectionError, overlayContentChanges, readCachedPublishedContent, readContent, stableContentJson, stageContentChanges } from './collaboration';
import { collaborationJournalKeys, migrateCollaborationJournal } from './collaborationJournal';
import { isLocalAdmin } from './localAdmin';
import { canEditContent, canPublishContent, contentDocuments, type ContentChange, type ContentConflict, type ContentDocumentId, type ContentEntity, type ContentMode, type ContentSeedEntity, type ContentSnapshot } from './collaborationTypes';

type PendingSave = { requestId: string; changes: ContentChange[]; expectedRevision: number; summary: string };
type SavedDraft = { changes: ContentChange[]; pendingSave?: PendingSave | null };
type PendingCommand = { signature: string; requestId: string; operation: string; payload: Record<string, unknown> };
type OperationOwner = { scope: AccountScope; generation: number };
const emptyEntities: ContentEntity[] = [];
const isDefinitiveRejection = (cause: unknown) => Boolean(cause && typeof cause === 'object' && 'code' in cause && /^(22|23|28|42|P0)[A-Z0-9]{3}$/.test(String(cause.code)));
const isPermissionRejection = (cause: unknown) => Boolean(cause && typeof cause === 'object' && 'code' in cause && cause.code === '42501');
const validPendingSave = (operation: PendingSave | null | undefined): operation is PendingSave => Boolean(operation
  && typeof operation.requestId === 'string' && Array.isArray(operation.changes)
  && Number.isSafeInteger(operation.expectedRevision) && operation.expectedRevision >= 0 && typeof operation.summary === 'string');

export function useCollaborativeDocument(
  documentId: ContentDocumentId,
  seedFactory: () => ContentSeedEntity[],
  validateEntities?: (entities: ContentEntity[]) => string[],
) {
  const localAdmin = isLocalAdmin();
  const initialMode = localAdmin && contentDocuments[documentId].kind === 'alliance' ? 'draft' : 'published';
  const draftSynced = localAdmin ? '브라우저에 저장됨' : '서버 초안과 동기화됨';
  const [mode, updateMode] = useState<ContentMode>(initialMode);
  const [snapshot, setSnapshot] = useState<ContentSnapshot | null>(null);
  const [published, setPublished] = useState<ContentSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(localAdmin ? '로컬 초안 불러오는 중' : '공용 자료 불러오는 중');
  const [pending, setPending] = useState<ContentChange[]>([]);
  const [conflicts, setConflicts] = useState<ContentConflict[]>([]);
  const [connected, setConnected] = useState(false);
  const [hasRemoteUpdate, setHasRemoteUpdate] = useState(false);
  const [offline, setOffline] = useState(false);
  const [pendingCommand, setPendingCommand] = useState<PendingCommand | null>(null);
  const pendingRef = useRef(pending);
  const snapshotRef = useRef(snapshot);
  const modeRef = useRef(mode);
  const requestRef = useRef(0);
  const saveLock = useRef(false);
  const pendingSaveRef = useRef<PendingSave | null>(null);
  const commandRequestRef = useRef<PendingCommand | null>(null);
  const mountedRef = useRef(false);
  const generationRef = useRef(0);
  const documentIdRef = useRef(documentId);
  if (documentIdRef.current !== documentId) {
    documentIdRef.current = documentId;
    generationRef.current += 1;
  }
  const seedRef = useRef(seedFactory);
  seedRef.current = seedFactory;
  pendingRef.current = pending;
  snapshotRef.current = snapshot;
  modeRef.current = mode;
  const journalDocumentId = localAdmin ? `local-admin:${documentId}` : documentId;
  const journalKeys = useMemo(() => collaborationJournalKeys(journalDocumentId), [journalDocumentId]);
  const { draftKey, commandKey } = journalKeys;
  const baseSeed = useMemo<ContentEntity[]>(() => seedFactory().map((entity) => ({ ...entity, version: 0, deleted: false })), [seedFactory]);
  const captureOwner = useCallback((): OperationOwner => ({ scope: getAccountScope(), generation: generationRef.current }), []);
  const ownsOperation = useCallback((owner: OperationOwner) => mountedRef.current && owner.generation === generationRef.current
    && documentIdRef.current === documentId && isCurrentAccountScope(owner.scope), [documentId]);

  const persistPending = useCallback((changes: ContentChange[], operation = pendingSaveRef.current, owner = captureOwner(), expectedRequestId?: string) => {
    if (!ownsOperation(owner)) return false;
    try {
      if (expectedRequestId) {
        const saved = JSON.parse(accountStorage.getItem(draftKey) ?? 'null') as SavedDraft | null;
        // A different mounted tab may have written a newer draft while this RPC was in flight.
        if (saved?.pendingSave?.requestId !== expectedRequestId) return true;
      }
      if (changes.length || operation) accountStorage.setItem(draftKey, JSON.stringify({ changes, pendingSave: operation } satisfies SavedDraft));
      else accountStorage.removeItem(draftKey);
      return true;
    } catch { setError('이 브라우저에 임시 편집 보관 불가 · 저장 공간과 권한을 확인하고 화면 유지 필요'); return false; }
  }, [captureOwner, draftKey, ownsOperation]);

  const reload = useCallback(async (force = false) => {
    const owner = captureOwner();
    if (!ownsOperation(owner)) return;
    const requestId = ++requestRef.current;
    const readMode = modeRef.current === 'draft' ? 'draft' : 'published';
    if (!snapshotRef.current) setLoading(true);
    try {
      const next = await readContent(documentId, readMode);
      if (!ownsOperation(owner) || requestId !== requestRef.current) return;
      setError('');
      setOffline(false);
      if (readMode === 'draft' && snapshotRef.current && pendingRef.current.length && !force) {
        setHasRemoteUpdate(next.document.draftRevision !== snapshotRef.current?.document.draftRevision);
        if (snapshotRef.current.role !== next.role) {
          snapshotRef.current = { ...snapshotRef.current, role: next.role };
          setSnapshot(snapshotRef.current);
        }
      } else {
        setSnapshot(next);
        snapshotRef.current = next;
        setHasRemoteUpdate(false);
      }
      if (readMode === 'published') {
        setPublished(next);
      }
      setStatus(readMode === 'draft' ? pendingRef.current.length ? '저장하지 않은 변경 있음' : draftSynced : next.release ? `${localAdmin ? '로컬' : '공용'} 버전 ${next.release.version}` : '기본 자료 · 아직 공용 발행본 없음');
    } catch (cause) {
      if (!ownsOperation(owner) || requestId !== requestRef.current) return;
      const accessDenied = isPermissionRejection(cause);
      setOffline(!accessDenied);
      if (accessDenied) {
        setSnapshot(null);
        snapshotRef.current = null;
        setPublished(null);
      }
      const cached = !accessDenied && !snapshotRef.current && readMode === 'published' ? readCachedPublishedContent(documentId) : null;
      if (cached) {
        setSnapshot(cached);
        setPublished(cached);
      }
      if (readMode === 'published' && contentDocuments[documentId].kind === 'alliance' && isContentConnectionError(cause)) {
        setError('');
        setStatus(cached?.release || snapshotRef.current?.release ? '서버 연결 대기 · 저장된 공용 추천 사용 중' : '서버 연결 대기 · 기본 추천 사용 중');
      } else {
        setError(contentError(cause));
        setStatus('최신 상태 확인 불가');
      }
    } finally {
      if (ownsOperation(owner) && requestId === requestRef.current) setLoading(false);
    }
  }, [captureOwner, documentId, draftSynced, localAdmin, ownsOperation]);

  useEffect(() => {
    mountedRef.current = true;
    generationRef.current += 1;
    requestRef.current += 1;
    setSnapshot(null); snapshotRef.current = null;
    setPublished(null); setPending([]); pendingRef.current = [];
    pendingSaveRef.current = null;
    try {
      migrateCollaborationJournal(journalDocumentId, journalKeys);
      const saved = JSON.parse(accountStorage.getItem(draftKey) ?? 'null') as SavedDraft | null;
      if (validPendingSave(saved?.pendingSave)) pendingSaveRef.current = saved.pendingSave;
      if (initialMode === 'draft' && Array.isArray(saved?.changes)) {
        pendingRef.current = saved.changes.filter((change) => typeof change.id === 'string' && Number.isSafeInteger(change.expectedVersion));
        setPending(pendingRef.current);
      }
    } catch { /* Preserve the stored draft for recovery if it cannot be read now. */ }
    commandRequestRef.current = null; setPendingCommand(null); saveLock.current = false; setSaving(false);
    try {
      const saved = JSON.parse(accountStorage.getItem(commandKey) ?? 'null') as PendingCommand | null;
      if (saved && typeof saved.requestId === 'string' && typeof saved.operation === 'string' && saved.payload && typeof saved.payload === 'object'
        && saved.signature === stableContentJson({ documentId, operation: saved.operation, payload: saved.payload })) {
        commandRequestRef.current = saved; setPendingCommand(saved);
      }
    } catch { /* A malformed local journal cannot authorize a command. */ }
    updateMode(initialMode); modeRef.current = initialMode;
    setConflicts([]); setLoading(true); setHasRemoteUpdate(false);
    void reload();
    return () => { mountedRef.current = false; generationRef.current += 1; requestRef.current += 1; };
  }, [commandKey, documentId, draftKey, initialMode, journalDocumentId, journalKeys, reload]);

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void reload(); };
    let refreshTimer: number | undefined;
    const scheduleRefresh = () => {
      if (refreshTimer !== undefined || document.visibilityState !== 'visible') return;
      refreshTimer = window.setTimeout(() => { refreshTimer = undefined; refresh(); }, 120);
    };
    const markOffline = () => { if (!localAdmin) { setOffline(true); setConnected(false); setStatus('오프라인 · 입력 내용 유지'); } };
    window.addEventListener('focus', scheduleRefresh);
    window.addEventListener('online', scheduleRefresh);
    window.addEventListener('offline', markOffline);
    document.addEventListener('visibilitychange', scheduleRefresh);
    const interval = window.setInterval(refresh, 45000);
    return () => {
      window.removeEventListener('focus', scheduleRefresh);
      window.removeEventListener('online', scheduleRefresh);
      window.removeEventListener('offline', markOffline);
      document.removeEventListener('visibilitychange', scheduleRefresh);
      window.clearInterval(interval);
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
    };
  }, [localAdmin, reload]);

  const role = snapshot?.role ?? 'viewer';
  const canEdit = canEditContent(role) && !offline;
  const canPublish = canPublishContent(role) && !offline;
  useEffect(() => {
    if (!supabase || !canEdit || localAdmin) return;
    const client = supabase;
    const owner = captureOwner();
    let disposed = false;
    let channel: ReturnType<typeof client.channel> | null = null;
    void getScopedAccessToken(owner.scope).then(async (token) => {
      if (disposed || !ownsOperation(owner)) return;
      await client.realtime.setAuth(token);
      if (disposed || !ownsOperation(owner)) return;
      channel = client.channel(`doc:${documentId}`, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, () => { if (!disposed && ownsOperation(owner)) void reload(); })
        .subscribe((state) => { if (!disposed && ownsOperation(owner)) setConnected(state === 'SUBSCRIBED'); });
    }).catch(() => { if (!disposed && ownsOperation(owner)) setConnected(false); });
    return () => { disposed = true; setConnected(false); if (channel) void client.removeChannel(channel); };
  }, [canEdit, captureOwner, documentId, localAdmin, ownsOperation, reload, mode]);

  const setMode = useCallback((nextMode: ContentMode) => {
    if (!ownsOperation(captureOwner()) || saveLock.current) return;
    if (nextMode === 'draft' && !canEdit) return;
    if (nextMode === modeRef.current) return;
    requestRef.current += 1;
    generationRef.current += 1;
    updateMode(nextMode); modeRef.current = nextMode;
    setConflicts([]); setHasRemoteUpdate(false);
    if (nextMode === 'draft') {
      try {
        const saved = JSON.parse(accountStorage.getItem(draftKey) ?? 'null') as SavedDraft | null;
        const changes = Array.isArray(saved?.changes) ? saved.changes.filter((change) => typeof change.id === 'string' && Number.isSafeInteger(change.expectedVersion)) : [];
        setPending(changes); pendingRef.current = changes;
        pendingSaveRef.current = validPendingSave(saved?.pendingSave) ? saved.pendingSave : null;
      } catch { setPending([]); pendingRef.current = []; }
    } else { setPending([]); pendingRef.current = []; }
    setSnapshot(null); snapshotRef.current = null; setLoading(true);
    void reload();
  }, [canEdit, captureOwner, draftKey, ownsOperation, reload]);

  const stageChanges = useCallback((changes: ContentChange[]) => {
    if (!ownsOperation(captureOwner()) || modeRef.current !== 'draft' || !canEdit || saveLock.current || pendingSaveRef.current || commandRequestRef.current || !snapshotRef.current) return;
    const staged = stageContentChanges(snapshotRef.current.entities, pendingRef.current, changes);
    pendingSaveRef.current = null;
    pendingRef.current = staged; setPending(staged);
    setConflicts([]); setError(''); setStatus(staged.length ? '저장하지 않은 변경 있음' : draftSynced);
    persistPending(staged, null);
  }, [canEdit, captureOwner, draftSynced, ownsOperation, persistPending]);

  const save = useCallback(async (changes: ContentChange[], summary = '자료 수정') => {
    const owner = captureOwner();
    if (!ownsOperation(owner) || !changes.length || saveLock.current || commandRequestRef.current || !canEdit || modeRef.current !== 'draft') return false;
    saveLock.current = true; setSaving(true); setError(''); setStatus('초안 저장 중');
    const replaying = Boolean(pendingSaveRef.current);
    const operation = pendingSaveRef.current ?? { requestId: crypto.randomUUID(), changes, expectedRevision: snapshotRef.current?.document.draftRevision ?? 0, summary };
    pendingSaveRef.current = operation;
    if (!persistPending(changes, operation, owner)) {
      if (!replaying) pendingSaveRef.current = null;
      saveLock.current = false; setSaving(false);
      setStatus('재시도 정보 보관 실패 → 서버 요청 안 보냄 · 브라우저 저장 공간 확인 필요');
      return false;
    }
    try {
      const result = await commandContent(documentId, 'save', { changes: operation.changes, summary: operation.summary, expectedRevision: operation.expectedRevision }, operation.requestId);
      if (!ownsOperation(owner)) return false;
      if (result.status === 'conflict') {
        pendingSaveRef.current = null;
        persistPending(changes, null, owner, operation.requestId);
        setConflicts(result.conflicts?.length ? result.conflicts : [{ id: '__document__' }]);
        setHasRemoteUpdate(true); setStatus('다른 편집자의 변경 확인 필요');
        return false;
      }
      setPending([]); pendingRef.current = []; pendingSaveRef.current = null;
      persistPending([], null, owner, operation.requestId); setConflicts([]);
      await reload(true);
      if (!ownsOperation(owner)) return false;
      setStatus(localAdmin ? '브라우저에 초안 저장됨' : '초안 저장됨 · 공용 반영은 발행 필요');
      return true;
    } catch (cause) {
      if (ownsOperation(owner)) {
        // A rejection of a replay does not prove the original unknown request failed.
        // In particular, permissions are checked before the server's idempotency lookup.
        if (!replaying && isDefinitiveRejection(cause)) { pendingSaveRef.current = null; persistPending(changes, null, owner, operation.requestId); }
        if (isPermissionRejection(cause)) await reload(true);
        if (!ownsOperation(owner)) return false;
        setError(contentError(cause));
        setStatus(pendingSaveRef.current ? '저장 결과 확인 실패 · 같은 요청의 결과를 다시 확인한 뒤 편집 계속' : '저장 실패 · 입력 내용은 유지됨');
      }
      return false;
    } finally {
      if (ownsOperation(owner)) { saveLock.current = false; setSaving(false); }
    }
  }, [canEdit, captureOwner, documentId, localAdmin, ownsOperation, persistPending, reload]);

  const saveDraft = useCallback((summary?: string) => save(pendingRef.current, summary), [save]);
  const discardChanges = useCallback(async () => {
    if (!ownsOperation(captureOwner()) || saveLock.current) return;
    if (pendingSaveRef.current || commandRequestRef.current) throw new Error('먼저 결과를 확인하지 못한 저장 요청 다시 확인 필요');
    setPending([]); pendingRef.current = []; pendingSaveRef.current = null;
    setConflicts([]); persistPending([], null); await reload(true);
  }, [captureOwner, ownsOperation, persistPending, reload]);

  const applyMineToLatest = useCallback(async () => {
    const owner = captureOwner();
    if (!ownsOperation(owner) || saveLock.current) return;
    if (pendingSaveRef.current || commandRequestRef.current) throw new Error('먼저 결과를 확인하지 못한 저장 요청 다시 확인 필요');
    try {
      const storedBeforeRead = accountStorage.getItem(draftKey);
      const latest = await readContent(documentId, 'draft');
      if (!ownsOperation(owner)) return;
      if (accountStorage.getItem(draftKey) !== storedBeforeRead) throw new Error('자료를 불러오는 동안 임시 편집이 변경됨 · 현재 내용을 확인한 뒤 다시 적용 필요');
      const versions = new Map(latest.entities.map((entity) => [entity.id, entity.version]));
      const rebased = pendingRef.current.map((change) => ({ ...change, expectedVersion: versions.get(change.id) ?? 0 }));
      snapshotRef.current = latest; setSnapshot(latest);
      pendingRef.current = rebased; setPending(rebased); pendingSaveRef.current = null;
      setConflicts([]); setHasRemoteUpdate(false); persistPending(rebased, null, owner);
      setStatus('최신 초안에 내 변경을 다시 적용 완료 · 내용을 확인한 뒤 저장 필요');
    } catch (cause) { if (ownsOperation(owner)) setError(contentError(cause)); }
  }, [captureOwner, documentId, draftKey, ownsOperation, persistPending]);

  const execute = useCallback(async (operation: string, payload: Record<string, unknown>) => {
    const owner = captureOwner();
    if (!ownsOperation(owner)) throw new Error('화면 또는 계정 변경됨');
    if (saveLock.current) throw new Error('진행 중인 작업이 끝난 뒤 다시 시도');
    if (pendingSaveRef.current) throw new Error('먼저 결과를 확인하지 못한 초안 저장 다시 확인 필요');
    const replaying = Boolean(commandRequestRef.current);
    saveLock.current = true; setSaving(true); setError('');
    let request: PendingCommand | null = null;
    const clearRequest = () => {
      if (!ownsOperation(owner) || !request || commandRequestRef.current?.requestId !== request.requestId) return;
      const saved = JSON.parse(accountStorage.getItem(commandKey) ?? 'null') as PendingCommand | null;
      if (saved?.requestId === request.requestId) accountStorage.removeItem(commandKey);
      commandRequestRef.current = null; setPendingCommand(null);
    };
    try {
      const signature = stableContentJson({ documentId, operation, payload });
      if (commandRequestRef.current && commandRequestRef.current.signature !== signature) throw new Error('이전 작업의 결과가 아직 확인 안 됨 · 작업 결과 다시 확인 먼저 클릭');
      request = commandRequestRef.current ?? { signature, requestId: crypto.randomUUID(), operation, payload };
      // Do not issue a command whose retry identity cannot survive a reload.
      accountStorage.setItem(commandKey, JSON.stringify(request));
      commandRequestRef.current = request; setPendingCommand(request);
      const result = await commandContent(documentId, operation, payload, request.requestId);
      if (!ownsOperation(owner)) throw new Error('화면 또는 계정 변경됨');
      clearRequest();
      if (result.status === 'conflict') throw new Error('자료가 먼저 변경됨 · 최신 내용을 불러온 뒤 다시 시도');
      await reload(true);
      if (!ownsOperation(owner)) throw new Error('화면 또는 계정 변경됨');
      if (operation === 'publish' && modeRef.current === 'draft') {
        try {
          const latestPublished = await readContent(documentId, 'published');
          if (ownsOperation(owner)) setPublished(latestPublished);
        } catch { /* Keep the committed publication even if refreshing the badge fails. */ }
      }
      return result;
    } catch (cause) {
      if (ownsOperation(owner)) {
        if (!replaying && isDefinitiveRejection(cause)) {
          try { clearRequest(); } catch { /* Retain the exact request if its journal cannot yet be removed. */ }
        }
        if (isPermissionRejection(cause)) await reload(true);
        if (ownsOperation(owner)) setError(contentError(cause));
      }
      throw cause;
    }
    finally { if (ownsOperation(owner)) { saveLock.current = false; setSaving(false); } }
  }, [captureOwner, commandKey, documentId, ownsOperation, reload]);

  const retryCommand = useCallback(async () => {
    const request = commandRequestRef.current;
    if (!request) return;
    await execute(request.operation, request.payload);
  }, [execute]);

  const initialize = useCallback(async () => {
    const owner = captureOwner();
    await execute('initialize', { entities: seedRef.current(), summary: '기존 기본 자료를 공동 초안으로 가져오기' });
    if (ownsOperation(owner)) setMode('draft');
  }, [captureOwner, execute, ownsOperation, setMode]);
  const publish = useCallback(async (summary: string, notifyRequesters?: boolean) => {
    const owner = captureOwner();
    if (pendingRef.current.length) throw new Error('먼저 초안 변경 저장 필요');
    await execute('publish', { expectedRevision: snapshotRef.current?.document.draftRevision ?? 0, summary, ...(notifyRequesters ? { notifyRequesters } : {}) });
    if (ownsOperation(owner)) setStatus('새 공용 버전 발행됨');
  }, [captureOwner, execute, ownsOperation]);
  const restore = useCallback(async (releaseId: string, summary: string) => {
    const owner = captureOwner();
    if (pendingRef.current.length) throw new Error('저장하지 않은 변경 먼저 정리 필요');
    await execute('restore', { releaseId, expectedRevision: snapshotRef.current?.document.draftRevision ?? 0, summary });
    if (ownsOperation(owner)) { setMode('draft'); setStatus('이전 내용을 새 초안으로 복원 완료 · 검토 후 발행 필요'); }
  }, [captureOwner, execute, ownsOperation, setMode]);
  const submitProposal = useCallback(async (message: string, proposedEntities?: ContentEntity[], baseReleaseId?: string | null) => {
    const owner = captureOwner();
    if (!ownsOperation(owner)) throw new Error('자료 화면 또는 계정 변경됨');
    const base = published ?? (modeRef.current === 'published' ? snapshotRef.current : null);
    const latest = await readContent(documentId, 'published');
    if (!ownsOperation(owner)) throw new Error('자료 화면 또는 계정 변경됨');
    const expectedReleaseId = baseReleaseId === undefined ? base?.release?.id : baseReleaseId;
    if (!latest.release || latest.release.id !== expectedReleaseId) throw new Error('공용 추천 갱신됨 · 개인 수정본을 최신 공용 버전과 비교한 뒤 다시 제안 필요');
    const changes = proposedEntities ? diffContentEntities(latest.entities, proposedEntities) : [];
    if (!changes.length) throw new Error('공용 추천과 다른 변경 내용 없음');
    await execute('propose', { message, changes, expectedRevision: latest.document.draftRevision });
    if (ownsOperation(owner)) setStatus('수정 제안 전달됨');
  }, [captureOwner, documentId, execute, ownsOperation, published]);

  const serverEntities = snapshot?.entities ?? emptyEntities;
  const sourceEntities = mode === 'draft' ? serverEntities : snapshot?.release ? serverEntities : baseSeed;
  const entities = useMemo(() => mode === 'draft' ? overlayContentChanges(sourceEntities, pending) : sourceEntities, [mode, pending, sourceEntities]);
  const validationIssues = useMemo(() => validateEntities?.(entities) ?? [], [entities, validateEntities]);
  const metadata = contentDocuments[documentId];
  const requiresSaveRetry = Boolean(pendingSaveRef.current) && !saving;
  const requiresCommandRetry = Boolean(pendingCommand) && !saving;

  return {
    documentId, document: snapshot?.document ?? { id: documentId, ...metadata, visibility: 'public' as const, draftRevision: 0, publishedReleaseId: null },
    mode, setMode, entities, serverEntities, role, loading, saving, error, status, localAdmin,
    dirty: pending.length > 0, pendingChanges: pending, conflicts, hasRemoteUpdate,
    canEdit, canPublish, isAdmin: role === 'admin', isReadOnly: mode === 'published' || loading || saving || (mode === 'draft' && (!canEdit || requiresSaveRetry || requiresCommandRetry)),
    hasPublished: Boolean(snapshot?.document.publishedReleaseId), release: mode === 'draft' && !localAdmin ? published?.release ?? null : snapshot?.release ?? null,
    connected, offline, validationIssues, stageChanges, save, saveDraft, reload, discardChanges, applyMineToLatest,
    initialize, publish, restore, submitProposal, execute, requiresSaveRetry, requiresCommandRetry, retryCommand,
  };
}

export type CollaborativeWorkspace = ReturnType<typeof useCollaborativeDocument>;
