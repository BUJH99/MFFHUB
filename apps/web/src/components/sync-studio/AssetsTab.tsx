import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { DndContext, DragOverlay, MeasuringStrategy, MouseSensor, pointerWithin, useSensor, useSensors } from '@dnd-kit/core';
import { CheckSquare, ChevronRight, LayoutGrid, List, Plus, X } from 'lucide-react';
import { studioAssetSubcategories } from '@mff-data-hub/data/studio-catalog-assets';
import type { SheetSourceConfig, StudioAssetSubcategory, UnifiedAsset, UnifiedAssetCategory } from '@mff-data-hub/data/studio';
import { CardSelect } from '@/components/ui/CardSelect';
import { SearchBox, Segment } from '@/components/ui/Controls';
import { assetSorts, assetSources, assetStates, displayAssetUrl, fallbackAssetUrl, sheetState, studioCategories, viewAssets, type AssetSortKey, type AssetSource, type AssetState, type StudioCategory } from '@/lib/studioAssets';
import { CATEGORY_LABELS, makeApplyParams, preferredOverrideTarget, type StudioClient } from '@/lib/syncStudioClient';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { AssetCreate, AssetDetail, AssetPanel, categoryOptions } from './AssetDetail';
import { AssetFolder, AssetTile, gridShape, type AssetView } from './AssetTile';
import { messageOf, number, StateMark, Thumb, type Notify } from './StudioUi';
import type { useStudioAssets } from './useStudioAssets';
import styles from './AssetsTab.module.css';

const MAX_BATCH = 100, STEP = 120, SHELF = 12;
const sourceOptions = Object.entries(assetSources) as [AssetSource, string][];
const sortOptions = Object.entries(assetSorts).map(([value, label]) => ({ value, label }));
const stateKeys = Object.keys(assetStates) as AssetState[];

export type AssetsTabProps = {
  client: StudioClient | null; library: ReturnType<typeof useStudioAssets>; busy: boolean; sheetSource: SheetSourceConfig;
  state: AssetState | 'all'; onState: (state: AssetState | 'all') => void; selected: string | null; onSelect: (id: string | null) => void;
  onUpdated: () => void; onRevert: (sourceKey: string) => Promise<void>; notify: Notify;
};

/** Dragging is a mouse shortcut for the 분류 field, and its result is announced by the message; the library's English lines stay out. */
const silent = () => undefined;
const silentDrag = { announcements: { onDragStart: silent, onDragOver: silent, onDragEnd: silent, onDragCancel: silent }, screenReaderInstructions: { draggable: '' } };

export default function AssetsTab({ client, library, busy, sheetSource, state, onState, selected, onSelect, onUpdated, onRevert, notify }: AssetsTabProps) {
  const { assets, byId, put } = library, baseUrl = client?.baseUrl;
  const [category, setCategory] = useState<StudioCategory>('all');
  const [subcategory, setSubcategory] = useState<StudioAssetSubcategory>();
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<AssetSource>('all');
  const [sort, setSort] = useState<AssetSortKey>('name');
  const [highRes, setHighRes] = useState(false);
  const [view, setView] = useState<AssetView>('grid');
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [errors, setErrors] = useState<string[]>([]);
  const [limit, setLimit] = useState(STEP);
  const [dragging, setDragging] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [working, setWorking] = useState(false);
  const search = useRef<HTMLInputElement>(null), end = useRef<HTMLDivElement>(null);
  const narrow = useMediaQuery('(max-width: 900px)');
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 7 } }));
  const text = useDeferredValue(query);
  const locked = busy || working;

  const { items, categoryCounts, subcategoryCounts, stateCounts } = useMemo(
    () => viewAssets(assets, { category, subcategory, state, source, query: text, highRes, sort }), [assets, category, subcategory, state, source, text, highRes, sort]);
  const open = selected ? byId.get(selected) : undefined;
  const shown = open ?? (narrow ? undefined : items[0]);
  const shownId = adding ? undefined : shown?.id;
  // The whole library reads as one row per category; a search or a state opens the rows fully.
  const shelves = category === 'all' && sort === 'name' && view === 'grid', narrowed = state !== 'all' || Boolean(text.trim());
  const chosen = useMemo(() => [...picked].flatMap((id) => byId.get(id) ?? []), [picked, byId]);
  const ready = chosen.filter((asset) => { const sheet = sheetState(asset); return sheet === 'new' || sheet === 'diff'; });
  const targets = ready.flatMap((asset) => preferredOverrideTarget(asset) ?? []);
  const duplicate = new Set(targets).size !== targets.length;
  const moving = dragging ? picked.has(dragging) ? [...picked] : [dragging] : [];

  useEffect(() => setLimit(STEP), [category, subcategory, state, source, text, highRes, sort, view]);
  useEffect(() => {
    if (!end.current) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setLimit((value) => value + STEP); }, { rootMargin: '600px' });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [items, limit, shelves]);
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
      const target = event.target, typing = target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable);
      if (event.key === '/' && !typing) { event.preventDefault(); search.current?.focus(); }
      if (event.key === 'Escape' && (!typing || target === search.current)) setQuery('');
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);

  function choose(next: StudioCategory) {
    setCategory(next);
    setSubcategory(undefined);
    if (!narrow) onSelect(null);
  }

  const press = useCallback((asset: UnifiedAsset, multi: boolean) => {
    if (working) return;
    if (!picking && !multi) { setAdding(false); onSelect(asset.id); return; }
    setPicking(true);
    setErrors([]);
    if (!picked.has(asset.id) && picked.size >= MAX_BATCH) { notify(`한 번에 최대 ${MAX_BATCH}개까지 선택 가능`, 'danger'); return; }
    const next = new Set(picked);
    if (!next.delete(asset.id)) next.add(asset.id);
    setPicked(next);
  }, [notify, onSelect, picked, picking, working]);

  /** Saves one category per asset, one after another, and reports what got through. */
  async function recategorize(changes: { asset: UnifiedAsset; category: UnifiedAssetCategory }[]) {
    if (!client || !changes.length) return [];
    const done: { before: UnifiedAsset; after: UnifiedAsset }[] = [];
    let failure: unknown;
    setWorking(true);
    for (const { asset, category: to } of changes) {
      try {
        const after = await client.editAsset(asset.id, asset.studioEdit?.version ?? null, { category: to });
        put(after);
        done.push({ before: asset, after });
      } catch (error) { failure = error; }
    }
    setWorking(false);
    if (failure) notify(changes.length > 1 ? `${number(changes.length - done.length)}개 이동 실패 · ${messageOf(failure)}` : messageOf(failure), 'danger');
    onUpdated();
    return done;
  }

  async function move(ids: string[], to: UnifiedAssetCategory) {
    const changes = ids.flatMap((id) => { const asset = byId.get(id); return asset && asset.category !== to ? [{ asset, category: to }] : []; });
    if (locked || !changes.length) return;
    const done = await recategorize(changes);
    setPicked(new Set());
    if (done.length !== changes.length) return;
    notify(`${done.length === 1 ? done[0].after.title : `${number(done.length)}개`} → ${CATEGORY_LABELS[to]}`, 'success', () => {
      void recategorize(done.map(({ before, after }) => ({ asset: after, category: before.category }))).then((back) => { if (back.length === done.length) notify('되돌리기 완료'); });
    });
  }

  async function applyPicked() {
    if (!client || locked || !ready.length || duplicate) return;
    setWorking(true);
    setErrors([]);
    try {
      const { results } = await client.batchApply(ready.map((asset) => makeApplyParams(asset, { replacesSource: preferredOverrideTarget(asset) })));
      const failed = ready.filter((_, index) => !results[index]?.ok);
      setPicked(new Set(failed.map(({ id }) => id)));
      setErrors(results.flatMap((result, index) => result.ok ? [] : [`${ready[index]?.title ?? result.sheetCell} · ${result.error}`]));
      notify(`${number(ready.length - failed.length)}개 적용${failed.length ? ` · ${number(failed.length)}개 실패` : ' 완료'}`, failed.length ? 'danger' : 'success');
    } catch (error) {
      notify(messageOf(error), 'danger');
    } finally {
      setWorking(false);
      onUpdated();
    }
  }

  const tile = (asset: UnifiedAsset) => <AssetTile key={asset.id} asset={asset} view={view} baseUrl={baseUrl} current={!picking && asset.id === shownId} checked={picked.has(asset.id)} picking={picking}
    movable={Boolean(client) && !locked} showCategory={category === 'all'} onPress={press} />;
  const subcategories = category === 'all' ? undefined : studioAssetSubcategories[category]?.filter(([id]) => subcategoryCounts[id] || id === subcategory);
  const page = items.slice(0, limit);

  return <DndContext id="studio-assets" sensors={sensors} collisionDetection={pointerWithin} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }} accessibility={silentDrag}
    onDragStart={({ active }) => setDragging(String(active.id))} onDragCancel={() => setDragging(null)}
    onDragEnd={({ over }) => { setDragging(null); if (over && over.id !== 'all') void move(moving, over.id as UnifiedAssetCategory); }}>
    <div className={styles.layout}>
      <nav className={styles.folders} aria-label="분류">
        <div>{(['all', ...studioCategories] as StudioCategory[]).map((id) => <AssetFolder key={id} id={id} count={categoryCounts[id] ?? 0} current={category === id} dragging={Boolean(dragging)} onChoose={choose} />)}</div>
        <div className={styles.states} role="group" aria-label="상태">{stateKeys.map((key) => <button key={key} type="button" aria-pressed={state === key} disabled={!stateCounts[key] && state !== key}
          onClick={() => { onState(state === key ? 'all' : key); if (!narrow) onSelect(null); }}><StateMark state={key} /><span>{assetStates[key].label}</span><small>{number(stateCounts[key] ?? 0)}</small></button>)}</div>
      </nav>
      <section className={styles.main} aria-label="에셋 목록" aria-busy={!library.ready || locked}>
        <div className={styles.tools}>
          <SearchBox inputRef={search} value={query} label="에셋 검색" placeholder="이름 · 캐릭터 · 셀 · 파일" hint="/" onChange={setQuery} />
          {client ? <button type="button" className={styles.add} disabled={locked} onClick={() => setAdding(true)}><Plus size={17} strokeWidth={2.6} aria-hidden="true" />에셋 추가</button> : null}
        </div>
        <div className={styles.tools}>
          <span className={styles.sources}><Segment label="출처" value={source} options={sourceOptions} onChange={setSource} /></span>
          <button type="button" className={styles.toggle} aria-pressed={highRes} onClick={() => setHighRes(!highRes)}>256px 이상</button>
          {client ? <button type="button" className={styles.toggle} aria-pressed={picking} disabled={working} onClick={() => { setPicking(!picking); setPicked(new Set()); setErrors([]); }}><CheckSquare size={15} aria-hidden="true" />선택</button> : null}
          <span className={styles.sort}><CardSelect label="정렬" variant="filter" value={sort} options={sortOptions} onChange={(value) => setSort(value as AssetSortKey)} /></span>
          <Segment label="보기" value={view} onChange={setView} options={[['grid', <LayoutGrid key="grid" size={16} aria-hidden="true" />, '격자'], ['list', <List key="list" size={17} aria-hidden="true" />, '목록']]} />
        </div>
        {subcategories?.length ? <div className={styles.subcategories} role="group" aria-label="세부 분류">
          <button type="button" aria-pressed={!subcategory} onClick={() => setSubcategory(undefined)}>전체</button>
          {subcategories.map(([id, label]) => <button key={id} type="button" aria-pressed={subcategory === id} onClick={() => setSubcategory(id)}>{label}</button>)}</div> : null}
        {library.error ? <p className={styles.error} role="alert">{library.error}<button type="button" onClick={onUpdated}>다시 불러오기</button></p> : null}
        {shelves ? studioCategories.map((id) => {
          const group = items.filter((asset) => asset.category === id);
          if (!group.length) return null;
          return <section key={id} className={styles.shelf}><h2><button type="button" onClick={() => { choose(id); window.scrollTo({ top: 0, behavior: 'instant' }); }}>{CATEGORY_LABELS[id]}<ChevronRight size={16} aria-hidden="true" /></button></h2>
            <div className={styles.grid} data-shape={gridShape(id, group[0])} data-row={!narrowed || undefined}>{group.slice(0, narrowed ? STEP : SHELF).map(tile)}</div>
            {narrowed && group.length > STEP ? <button type="button" className={styles.rest} onClick={() => choose(id)}>나머지 {number(group.length - STEP)}개</button> : null}</section>;
        }) : <div className={view === 'grid' ? styles.grid : styles.list} data-shape={gridShape(category, items[0])}>{page.map(tile)}</div>}
        {!items.length ? <p className={styles.empty}>맞는 에셋 없음</p> : null}
        {!shelves && page.length < items.length ? <div ref={end} className={styles.end} /> : null}
        {picked.size ? <div className={styles.batch} role="group" aria-label="선택한 에셋">
          {duplicate ? <p role="alert">같은 앱 이미지를 교체하는 항목 중복 · 대상마다 하나만 선택</p> : null}
          {errors.length ? <ul role="alert">{errors.map((line, index) => <li key={index}>{line}</li>)}</ul> : null}
          <b>{number(picked.size)}개</b>
          <CardSelect label="옮길 분류" variant="filter" value="" options={[{ value: '', label: '분류 옮기기' }, ...categoryOptions]} onChange={(to) => { if (to) void move([...picked], to as UnifiedAssetCategory); }} />
          <button type="button" className={styles.primary} disabled={locked || !ready.length || duplicate} onClick={() => void applyPicked()}>{working ? '처리 중' : `앱에 적용${ready.length && ready.length !== picked.size ? ` ${number(ready.length)}` : ''}`}</button>
          <button type="button" className={styles.clear} aria-label="선택 해제" title="선택 해제" disabled={working} onClick={() => { setPicked(new Set()); setErrors([]); }}><X size={18} aria-hidden="true" /></button>
        </div> : null}
      </section>
      {adding && client ? <AssetPanel sheet={narrow} locked={working} onClose={() => setAdding(false)}>{({ dialogRef }) => <AssetCreate client={client} category={category === 'all' ? 'items' : category} locked={locked} dialogRef={dialogRef} onBusy={setWorking}
        onClose={() => setAdding(false)} onCreated={(asset) => { put(asset); setAdding(false); onSelect(asset.id); onUpdated(); notify('에셋 추가 완료'); }} />}</AssetPanel>
        : shown ? <AssetPanel sheet={narrow} locked={working} onClose={() => onSelect(null)}>{({ dialogRef }) => <AssetDetail key={shown.id} asset={shown} client={client} library={library} sheetSource={sheetSource} locked={locked} dialogRef={dialogRef}
          onBusy={setWorking} onOpen={onSelect} onTouched={onSelect} onClose={narrow ? () => onSelect(null) : undefined} onRevert={onRevert} notify={notify}
          onSaved={(asset) => { put(asset); onSelect(asset.id); onUpdated(); notify('저장 완료'); }}
          onApplied={(asset, key) => { onSelect(asset.id); onUpdated(); const replaced = key && assets.some((item) => item.appliedOverride?.sourceKey === key); notify(`${asset.title} 적용 완료`, 'success', key && !replaced ? () => void onRevert(key) : undefined); }} />}</AssetPanel> : null}
    </div>
    <DragOverlay dropAnimation={null} zIndex={40}>{dragging && byId.get(dragging) ? <span className={styles.lifted}><Thumb eager label="" src={displayAssetUrl(byId.get(dragging)!, baseUrl)} fallback={fallbackAssetUrl(byId.get(dragging)!, baseUrl)} />{moving.length > 1 ? <b>{number(moving.length)}</b> : null}</span> : null}</DragOverlay>
  </DndContext>;
}
