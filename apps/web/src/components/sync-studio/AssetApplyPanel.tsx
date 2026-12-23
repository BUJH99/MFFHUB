import { useEffect, useState, type FormEvent } from 'react';
import type { StudioTargetOption, UnifiedAsset } from '@mff-data-hub/data/studio';
import { SearchBox, Segment } from '@/components/ui/Controls';
import { sheetState } from '@/lib/studioAssets';
import { makeApplyParams, normalizeAssetSlug, preferredOverrideTarget, resolveStudioMediaUrl, type StudioClient } from '@/lib/syncStudioClient';
import { messageOf, Thumb, type Notify } from './StudioUi';
import styles from './AssetDetail.module.css';

/** Puts a sheet image into the app: over the image it matches, over another one, or as a new file. */
export function AssetApplyPanel({ asset, client, suggestedSource, locked, onBusy, onApplied, notify }: {
  asset: UnifiedAsset; client: StudioClient; suggestedSource?: string; locked: boolean; onBusy: (value: boolean) => void;
  onApplied: (overrideKey?: string) => void; notify: Notify;
}) {
  const suggested = suggestedSource ?? preferredOverrideTarget(asset);
  const state = sheetState(asset);
  const [expanded, setExpanded] = useState(state === 'new' && !suggested);
  const [mode, setMode] = useState<'replace' | 'new'>(suggested ? 'replace' : 'new');
  const [picked, setPicked] = useState<StudioTargetOption>();
  const [query, setQuery] = useState('');
  const [targets, setTargets] = useState<StudioTargetOption[]>([]);
  const [targetStatus, setTargetStatus] = useState('');
  const [applying, setApplying] = useState(false);
  const filename = asset.sheet?.path.split('/').at(-1) ?? '';
  const [slug, setSlug] = useState(asset.reviewedId ?? filename.replace(/\.[^.]+$/, ''));
  const extension = (asset.format?.toLowerCase() || filename.split('.').at(-1))?.replace(/^jpeg$/, 'jpg');
  const sourceCategory = asset.studioEdit?.originalCategory ?? asset.category;
  const name = normalizeAssetSlug(slug);
  const path = name && extension ? `/mff-assets/sheets/${sourceCategory}/${name}.${extension}` : undefined;
  const target = picked?.sourceKey ?? suggested;
  const targetLabel = picked?.label ?? asset.matchedPeers.find((peer) => peer.sourceKey === suggested)?.title ?? target;
  const searching = expanded && mode === 'replace' && (Boolean(query.trim()) || !target);
  const off = locked || applying;

  useEffect(() => {
    if (!searching) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void client.targets(query.trim() ? { q: query.trim() } : { category: sourceCategory }, controller.signal).then((items) => {
        if (controller.signal.aborted) return;
        setTargets(items);
        setTargetStatus(items.length ? '' : '맞는 이미지 없음');
      }).catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setTargets([]);
        setTargetStatus(messageOf(error));
      });
    }, 175);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [client, sourceCategory, query, searching]);

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (off || (mode === 'replace' ? !target : !path)) return;
    setApplying(true);
    onBusy(true);
    try {
      const result = await client.apply(makeApplyParams(asset, mode === 'replace' ? { replacesSource: target } : { targetPublicUrl: path }));
      onApplied(result.overrideKey);
    } catch (error) {
      notify(messageOf(error), 'danger');
    } finally {
      setApplying(false);
      onBusy(false);
    }
  }

  // Already in the app: nothing to do unless it should go somewhere else as well.
  if (!expanded && state !== 'diff' && state !== 'new') return <button type="button" className={styles.quiet} disabled={off} onClick={() => setExpanded(true)}>다른 이미지에 적용</button>;
  return <form className={styles.apply} onSubmit={(event) => void apply(event)}>
    {expanded ? <>
      <Segment label="적용 방식" value={mode} disabled={applying} options={[['new', '새로 등록'], ['replace', '기존 이미지 교체']]} onChange={setMode} />
      {mode === 'new' ? <label className={styles.fileName}><span>파일 이름</span><input required value={slug} disabled={off} onChange={(event) => setSlug(event.target.value)} /></label> : <>
        {target ? <p className={styles.target}>{picked ? <Thumb label={picked.label} src={resolveStudioMediaUrl(client.baseUrl, picked.previewUrl)} /> : null}<strong>{targetLabel}</strong></p> : null}
        <SearchBox label="교체할 이미지 검색" placeholder={target ? '다른 이미지 검색' : '교체할 이미지 검색'} value={query} onChange={(value) => { setQuery(value); setTargets([]); setTargetStatus(''); }} />
        {searching && targetStatus ? <p className={styles.note} role="status">{targetStatus}</p> : null}
        {searching && targets.length ? <ul className={styles.targets}>{targets.map((item) => <li key={item.sourceKey}><button type="button" disabled={off} title={item.sourceKey} onClick={() => { setPicked(item); setQuery(''); }}>
          <Thumb label={item.label} src={resolveStudioMediaUrl(client.baseUrl, item.previewUrl)} /><span><strong>{item.label}</strong><small>{item.sublabel}</small></span>{item.overriddenBy ? <em>적용됨</em> : null}</button></li>)}</ul> : null}
      </>}
    </> : null}
    <button type="submit" className={styles.primary} disabled={off || (mode === 'replace' ? !target : !path)}>{applying ? '적용 중' : expanded ? '앱에 적용' : '시트 이미지로 교체'}</button>
    {!expanded ? <button type="button" className={styles.quiet} disabled={off} onClick={() => setExpanded(true)}>적용 방식 변경</button> : null}
  </form>;
}
