import { useEffect, useMemo, useRef, useState } from 'react';
import { DndContext, DragOverlay, MeasuringStrategy, MouseSensor, TouchSensor, pointerWithin, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { ArrowLeft, ChevronLeft, ChevronRight, Grid2X2, Info, Layers3, List, Pencil, Plus, Search, X } from 'lucide-react';
import { isSheetExcludedCategory } from '@mff-data-hub/data/asset-identity';
import { studioAssetSubcategories, studioAssetSubcategory } from '@mff-data-hub/data/studio-catalog-assets';
import type { StudioAssetSubcategory, StudioAssetsResponse, UnifiedAsset, UnifiedAssetCategory } from '@mff-data-hub/data/studio';
import {
  buildReadOnlyFallbackAssets, CATEGORY_LABELS, makeApplyParams,
  preferredOverrideTarget, StudioRequestError, type AssetOriginFilter,
  type AssetSort, type StudioAssetQuery, type StudioClient,
} from '@/lib/syncStudioClient';
import AssetCategorySidebar from './AssetCategorySidebar';
import AssetThumbnail from './AssetThumbnail';
import RelatedCatalogAssets from './RelatedCatalogAssets';
import { StudioAssetEditor } from './StudioAssetEditor';
import StudioAssetRow, { displayAssetUrl } from './StudioAssetRow';
import { messageOf, number, type Notify } from './StudioUi';
import styles from './SyncStudio.module.css';

const origins: Record<AssetOriginFilter, string> = {
  all: '전체', matched: '시트·타노스 비교', 'sheets-only': '시트 전용', thanos: 'Thanosvibs', local: '로컬', applied: '적용됨',
};
const originOptions = Object.keys(origins) as AssetOriginFilter[];
const sorts: Partial<Record<AssetSort, string>> = {
  title: '이름순', resolution: '고해상도순', size: '파일 크기순', cell: '셀 순서', recent: '최근 변경순',
};
const MAX_BATCH = 100;
const dockQuery = '(min-width: 1061px)';

type Props = {
  client: StudioClient | null;
  revision: number;
  busy: boolean;
  query: StudioAssetQuery;
  onQuery: (change: StudioAssetQuery) => void;
  onInspect: (asset: UnifiedAsset, edit?: boolean) => void;
  onAdd: () => void;
  onNavigate: (id: string) => void;
  onUpdated: () => void;
  notify: Notify;
};

export default function AssetHubTab({ client, revision, busy, query, onQuery, onInspect, onAdd, onNavigate, onUpdated, notify }: Props) {
  const [live, setLive] = useState<StudioAssetsResponse>();
  const [loading, setLoading] = useState(!!client);
  const [error, setError] = useState('');
  const [view, setView] = useState<'grid' | 'list'>('list');
  const [dockAsset, setDockAsset] = useState<UnifiedAsset | null>(null);
  const [openingRelated, setOpeningRelated] = useState(false);
  const [addingInDock, setAddingInDock] = useState(false);
  const [editorSaving, setEditorSaving] = useState(false);
  const [moving, setMoving] = useState(false);
  const [dragAsset, setDragAsset] = useState<UnifiedAsset | null>(null);
  const [moveAsset, setMoveAsset] = useState<UnifiedAsset | null>(null);
  const [selected, setSelected] = useState<Record<string, UnifiedAsset>>({});
  const [applying, setApplying] = useState(false);
  const [batchErrors, setBatchErrors] = useState<string[]>([]);
  const search = useRef<HTMLInputElement>(null);
  const dock = useRef<HTMLElement>(null);
  const relatedRequest = useRef<AbortController | null>(null);
  const moveInFlight = useRef(false);
  const moveActivator = useRef<HTMLElement | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 7 } }),
  );
  const { q = '', origin = 'all', category = 'all', subcategory, sort = 'title', highRes = false, page = 1 } = query;
  const categoryLabel = category === 'all' ? '전체 에셋' : CATEGORY_LABELS[category];
  const subcategoryLabel = studioAssetSubcategories[category]?.find(([id]) => id === subcategory)?.[1];
  const sheetsExcluded = isSheetExcludedCategory(category);
  const fallback = useMemo(() => client ? undefined : buildReadOnlyFallbackAssets(query), [client, query]);
  const data = client ? live : fallback;
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 48)));
  const chosen = Object.values(selected);
  const batchTargets = chosen.map(preferredOverrideTarget).filter((key): key is string => !!key);
  const duplicateTargets = new Set(batchTargets).size !== batchTargets.length;
  const locked = busy || applying || moving || editorSaving;
  const parent = dockAsset?.matchedCharacter;
  const parentId = parent?.assetId !== dockAsset?.id ? parent?.assetId : undefined;

  useEffect(() => () => relatedRequest.current?.abort(), []);

  function cancelRelatedRequest() {
    relatedRequest.current?.abort();
    relatedRequest.current = null;
    setOpeningRelated(false);
  }

  function selectCategory(next: UnifiedAssetCategory | 'all', child?: StudioAssetSubcategory) {
    if (moveAsset) {
      if (next !== 'all') void moveToCategory(moveAsset, next);
      return;
    }
    const change: StudioAssetQuery = { category: next, subcategory: child };
    if (isSheetExcludedCategory(next)) {
      if (origin === 'matched' || origin === 'sheets-only') change.origin = 'all';
      if (sort === 'cell') change.sort = 'title';
    }
    onQuery(change);
  }

  function openAsset(asset: UnifiedAsset) {
    if (editorSaving) return;
    cancelRelatedRequest();
    if (!client || !window.matchMedia(dockQuery).matches) onInspect(asset, !!client);
    else {
      setAddingInDock(false);
      if (dockAsset?.id !== asset.id) dock.current?.scrollTo({ top: 0 });
      setDockAsset((current) => current?.id === asset.id ? current : asset);
    }
  }

  async function openRelatedAsset(id: string) {
    if (editorSaving) return;
    if (!client || !window.matchMedia(dockQuery).matches) {
      onNavigate(id);
      return;
    }
    relatedRequest.current?.abort();
    const request = new AbortController();
    relatedRequest.current = request;
    setOpeningRelated(true);
    try {
      const asset = await client.asset(id, request.signal);
      if (request.signal.aborted) return;
      setAddingInDock(false);
      setDockAsset(asset);
      dock.current?.scrollTo({ top: 0 });
      dock.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    } catch (problem) {
      if (!request.signal.aborted) notify(messageOf(problem), 'danger');
    } finally {
      if (relatedRequest.current === request) {
        relatedRequest.current = null;
        setOpeningRelated(false);
      }
    }
  }

  function addAsset() {
    cancelRelatedRequest();
    if (window.matchMedia(dockQuery).matches) setAddingInDock(true);
    else onAdd();
  }

  function updateSavedAsset(updated: UnifiedAsset) {
    setDockAsset((current) => current?.id === updated.id ? updated : current);
    setLive((current) => {
      if (!current) return current;
      const belongs = category === 'all' || updated.category === category || (!updated.studioEdit?.originalCategory
        && updated.sheet?.placements.some((item) => item.category === category));
      const visible = belongs && (!subcategory || studioAssetSubcategory(updated, category) === subcategory);
      return { ...current, items: current.items.flatMap((item) => item.id === updated.id ? visible ? [updated] : [] : [item]) };
    });
    if (selected[updated.id]) setSelected((current) => ({ ...current, [updated.id]: updated }));
    onUpdated();
  }

  async function moveToCategory(asset: UnifiedAsset, destination: UnifiedAssetCategory) {
    if (!client || locked || moveInFlight.current || asset.category === destination) return;
    moveInFlight.current = true;
    setMoving(true);
    try {
      const updated = await client.editAsset(asset.id, asset.studioEdit?.version ?? null, { category: destination });
      updateSavedAsset(updated);
      notify(`${updated.title} · ${CATEGORY_LABELS[destination]} 분류로 옮겼어요.`);
    } catch (problem) {
      if (problem instanceof StudioRequestError && problem.code === 'asset-version-conflict') onUpdated();
      notify(messageOf(problem), 'danger');
    } finally {
      moveInFlight.current = false;
      setMoving(false);
      setMoveAsset(null);
    }
  }

  function endDrag({ active, over }: DragEndEvent) {
    setDragAsset(null);
    const asset = active.data.current?.asset as UnifiedAsset | undefined;
    const category = over?.data.current?.category as UnifiedAssetCategory | 'all' | undefined;
    if (asset && category && category !== 'all') void moveToCategory(asset, category);
  }

  function cancelMove() {
    setMoveAsset(null);
    if (moveActivator.current?.isConnected) moveActivator.current.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const delay = setTimeout(() => {
      void client.assets(query, controller.signal).then((result) => {
        if (controller.signal.aborted) return;
        setLive(result);
        const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
        if (result.page > lastPage) onQuery({ page: lastPage });
      }).catch((problem: unknown) => {
        if (!controller.signal.aborted) setError(messageOf(problem));
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, 140);
    return () => {
      clearTimeout(delay);
      controller.abort();
    };
  }, [client, onQuery, query, revision]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape' && moveAsset && !moving) {
        event.preventDefault();
        cancelMove();
        return;
      }
      if (dragAsset) return;
      const target = event.target;
      const editable = target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable);
      if (event.key === '/' && !editable) {
        event.preventDefault();
        search.current?.focus();
      }
      if (event.key === 'Escape' && q && (!editable || target === search.current)) {
        event.preventDefault();
        onQuery({ q: '' });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onQuery, q, moveAsset, moving, dragAsset]);

  function toggle(asset: UnifiedAsset) {
    if (selected[asset.id]) {
      setSelected((value) => {
        const next = { ...value };
        delete next[asset.id];
        return next;
      });
    } else if (chosen.length >= MAX_BATCH) {
      notify('한 번에 최대 100개까지 적용할 수 있어요.', 'danger');
    } else {
      setSelected((value) => ({ ...value, [asset.id]: asset }));
    }
    setBatchErrors([]);
  }

  async function applyBatch() {
    if (!client || !chosen.length || duplicateTargets || locked) return;
    setApplying(true);
    setBatchErrors([]);
    try {
      const { results } = await client.batchApply(chosen.map((asset) => makeApplyParams(asset, { replacesSource: preferredOverrideTarget(asset) })));
      const applied = results.filter((item) => item.ok).length;
      setSelected(Object.fromEntries(chosen.filter((_, index) => !results[index]?.ok).map((asset) => [asset.id, asset])));
      setBatchErrors(results.flatMap((item) => item.ok ? [] : [item.sheetCell + ' · ' + item.error]));
      notify(number(applied) + '개 적용' + (applied === results.length ? ' 완료' : ' · ' + number(results.length - applied) + '개 실패'),
        applied === results.length ? 'success' : 'danger');
      onUpdated();
    } catch (problem) {
      notify(messageOf(problem), 'danger');
    } finally {
      setApplying(false);
    }
  }

  return (
    <DndContext id="studio-asset-categories-dnd" sensors={sensors} collisionDetection={pointerWithin}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{ screenReaderInstructions: { draggable: '이동 버튼을 눌러 옮길 분류를 선택하세요.' } }}
      onDragStart={({ active }) => { setMoveAsset(null); setDragAsset(active.data.current?.asset as UnifiedAsset ?? null); }}
      onDragCancel={() => setDragAsset(null)} onDragEnd={endDrag}>
    <div className={styles.assetWorkspace} data-editable={!!client || undefined}>
      <AssetCategorySidebar active={category} subcategory={subcategory} counts={data?.categoryCounts} subcategoryCounts={data?.subcategoryCounts}
        dragAsset={dragAsset} moveAsset={moveAsset}
        movePending={moving} onChoose={selectCategory} onCancel={cancelMove} />
      <section className={styles.assetListPane} aria-label="에셋 목록">
      <section className={styles.filters} aria-label="에셋 필터">
        <div className={styles.assetListHeader}>
          <div><h2>{subcategoryLabel ? categoryLabel + ' · ' + subcategoryLabel : categoryLabel}</h2>
            <span className={styles.muted} aria-live="polite">{data ? number(data.total) + '개 에셋' : '에셋 불러오는 중'}</span></div>
          {client && <button type="button" className={styles.primary} disabled={locked} onClick={addAsset}><Plus size={17} aria-hidden="true" />에셋 추가</button>}
        </div>
        <div className={styles.search}>
          <Search size={21} aria-hidden="true" />
          <input ref={search} type="search" aria-label="에셋 검색" placeholder={sheetsExcluded ? '이름, 캐릭터 ID, 파일 경로' : '이름, 캐릭터 ID, 셀 주소, 파일 경로'} value={q}
            onChange={(event) => onQuery({ q: event.target.value })} />
          {q ? <button type="button" className={styles.iconButton} aria-label="검색어 지우기" onClick={() => { onQuery({ q: '' }); search.current?.focus(); }}><X size={18} /></button>
            : <kbd aria-hidden="true">/</kbd>}
        </div>
        <div className={styles.filterFooter}>
          <div className={styles.filterTools}>
            <select aria-label="에셋 출처" className={styles.select} value={origin} onChange={(event) => onQuery({ origin: event.target.value as AssetOriginFilter })}>
              {originOptions.filter((key) => !sheetsExcluded || (key !== 'matched' && key !== 'sheets-only')).map((key) => (
                <option key={key} value={key}>{key === 'all' ? '전체 출처' : origins[key]}{data ? ` (${number(data.originCounts[key] ?? 0)})` : ''}</option>
              ))}
            </select>
            <select aria-label="정렬" className={styles.select} value={sort} onChange={(event) => onQuery({ sort: event.target.value as AssetSort })}>
              {Object.entries(sorts).filter(([key]) => !sheetsExcluded || key !== 'cell').map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            </select>
            <button type="button" className={styles.toggleChip} aria-pressed={highRes} onClick={() => onQuery({ highRes: !highRes })}>256px+</button>
            <div className={styles.segments} role="group" aria-label="보기 방식">
              <button type="button" aria-label="격자 보기" aria-pressed={view === 'grid'} onClick={() => setView('grid')}><Grid2X2 size={17} /></button>
              <button type="button" aria-label="목록 보기" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={19} /></button>
            </div>
          </div>
        </div>
      </section>

      {!client && <p className={styles.inlineNote}>배포본에 포함된 캐시와 적용 에셋을 표시해요. 시트 원본은 로컬 Studio에서 볼 수 있어요.</p>}
      {error && <p className={styles.notice} role="alert">{error} <button type="button" className={styles.textButton} onClick={onUpdated}>다시 불러오기</button></p>}
      <div className={styles.assetResults} data-view={view} aria-busy={loading}>
        {data?.items.map((asset) => <StudioAssetRow key={asset.id} asset={asset} baseUrl={client?.baseUrl}
          focused={dockAsset?.id === asset.id} moveSelected={moveAsset?.id === asset.id} locked={locked} batchSelected={!!selected[asset.id]}
          onOpen={openAsset} onNavigate={openRelatedAsset} onBatch={toggle} onMove={(target) => {
            if (moveAsset?.id === target.id) cancelMove();
            else { moveActivator.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setMoveAsset(target); }
          }} />)}
      </div>
      {!data && !error && <p className={styles.empty} role="status">에셋을 불러오는 중이에요.</p>}
      {data && !data.items.length && !error && <p className={styles.empty}>조건에 맞는 에셋이 없어요.</p>}
      {data && data.total > 0 && (
        <nav className={styles.pagination} aria-label="에셋 페이지">
          <button type="button" className={styles.secondary} disabled={page <= 1 || loading} onClick={() => onQuery({ page: page - 1 })}><ChevronLeft size={17} />이전</button>
          <span>{number(page)} / {number(totalPages)}</span>
          <button type="button" className={styles.secondary} disabled={page >= totalPages || loading} onClick={() => onQuery({ page: page + 1 })}>다음<ChevronRight size={17} /></button>
        </nav>
      )}
      </section>
      {client && <aside ref={dock} className={styles.assetEditPane} aria-label="에셋 편집" aria-busy={openingRelated}>
        <div className={styles.assetEditHeader}>
          <h2 tabIndex={-1}>{addingInDock ? <><Plus size={18} aria-hidden="true" />에셋 추가</> : <><Pencil size={18} aria-hidden="true" />에셋 편집</>}</h2>
          {dockAsset && !addingInDock && <button type="button" className={styles.textButton} disabled={editorSaving} onClick={() => onInspect(dockAsset)}><Info size={16} aria-hidden="true" />원본 정보</button>}
        </div>
        {addingInDock ? <StudioAssetEditor key="new" client={client} initialCategory={category === 'all' ? 'items' : category}
          busy={busy || applying || moving} docked onSaving={setEditorSaving} onCancel={() => setAddingInDock(false)} onSave={(created) => {
            setAddingInDock(false);
            setDockAsset(created);
            onQuery({ category: created.category, subcategory: undefined, q: '', highRes: false, origin: 'all', sort: 'recent' });
            onUpdated();
            notify('에셋을 추가했어요.');
          }} /> : dockAsset ? <>
            {parent && parentId && <button type="button" className={styles.assetEditParent} disabled={editorSaving || openingRelated}
              onClick={() => void openRelatedAsset(parentId)}><ArrowLeft size={15} aria-hidden="true" />{parent.name} 캐릭터</button>}
            <StudioAssetEditor key={dockAsset.id} client={client} asset={dockAsset} busy={busy || applying || moving || openingRelated} docked
              onSaving={setEditorSaving} onCancel={() => { cancelRelatedRequest(); setDockAsset(null); }}
              onSave={(updated) => { updateSavedAsset(updated); notify('에셋 변경을 저장했어요.'); }} />
            {dockAsset.relatedAssets && <RelatedCatalogAssets compact related={dockAsset.relatedAssets} baseUrl={client.baseUrl}
              disabled={editorSaving || openingRelated} onNavigate={openRelatedAsset} />}
          </>
            : <p className={styles.assetEditEmpty}>목록에서 에셋을 선택해 이름, 분류, 사진을 편집하세요.</p>}
      </aside>}
      {chosen.length > 0 && (
        <div className={styles.batchBar}>
          {duplicateTargets && <p role="alert">같은 앱 에셋을 교체하는 항목이 있어요. 대상마다 하나만 선택해 주세요.</p>}
          {batchErrors.length > 0 && <details open className={styles.batchErrors}><summary>적용 실패 {number(batchErrors.length)}건</summary>
            <ul>{batchErrors.map((line, index) => <li key={index}>{line}</li>)}</ul></details>}
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={locked || duplicateTargets} onClick={() => void applyBatch()}><Layers3 size={17} />{applying ? '적용 중' : '선택 ' + number(chosen.length) + '개 일괄 적용'}</button>
            <button type="button" className={styles.secondary} disabled={applying} onClick={() => { setSelected({}); setBatchErrors([]); }}>선택 해제</button>
          </div>
          {!duplicateTargets && <small>기존 교체 {number(batchTargets.length)}개 · 신규 등록 {number(chosen.length - batchTargets.length)}개</small>}
        </div>
      )}
    </div>
    <DragOverlay dropAnimation={null} zIndex={40}>
      {dragAsset && <div className={styles.assetDragPreview} aria-hidden="true">
        <AssetThumbnail src={displayAssetUrl(dragAsset, client?.baseUrl)} label={dragAsset.title} decorative /><strong>{dragAsset.title}</strong>
      </div>}
    </DragOverlay>
    </DndContext>
  );
}
