import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { ArrowUpRight, ChevronDown, Copy, Download, ImageUp, X } from 'lucide-react';
import { STUDIO_ASSET_TITLE_MAX_LENGTH, type AssetPeerComparison, type SheetSourceConfig, type UnifiedAsset, type UnifiedAssetCategory } from '@mff-data-hub/data/studio';
import { assetDisplayImage } from '@mff-data-hub/data/studio-catalog-assets';
import { CardSelect } from '@/components/ui/CardSelect';
import { assetSources, assetState, assetStates, displayAssetUrl, fallbackAssetUrl, sheetCounterpart, sheetState, sourcesOf, studioCategories } from '@/lib/studioAssets';
import { assetDimensions, CATEGORY_LABELS, formatBytes, formatTimestamp, resolveStudioMediaUrl, sheetLink, type StudioClient } from '@/lib/syncStudioClient';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import { AssetApplyPanel } from './AssetApplyPanel';
import { imageSize } from './AssetTile';
import { copyText, StateMark, Thumb, type Notify } from './StudioUi';
import { IMAGE_ACCEPT, useAssetEditor } from './useAssetEditor';
import type { useStudioAssets } from './useStudioAssets';
import styles from './AssetDetail.module.css';

export const categoryOptions = studioCategories.map((value) => ({ value, label: CATEGORY_LABELS[value] }));
const backdrops = { light: '밝게', check: '격자', dark: '어둡게' } as const;
const roleLabels = { original: 'THANO$VIB$ 원본', 'full-portrait': 'THANO$VIB$ 고해상도', portrait: '앱 초상화', uniform: '앱 유니폼', artifact: '앱 아티팩트' } as const;

type Panel = { dialogRef?: RefObject<HTMLDialogElement | null> };
/** Side panel on wide screens, bottom sheet on narrow ones. */
export function AssetPanel({ sheet, locked, onClose, children }: { sheet: boolean; locked: boolean; onClose: () => void; children: (panel: Panel) => ReactNode }) {
  return sheet ? <AssetSheet locked={locked} onClose={onClose}>{children}</AssetSheet> : <aside className={styles.panel} aria-label="에셋 상세">{children({})}</aside>;
}
function AssetSheet({ locked, onClose, children }: { locked: boolean; onClose: () => void; children: (panel: Panel) => ReactNode }) {
  const dialogRef = useModalDialog({ initialFocus: '[data-close]', restoreFocusPreventScroll: true });
  const close = () => { if (!locked) onClose(); };
  return <dialog ref={dialogRef} className={`${styles.panel} ${styles.sheet}`} aria-label="에셋 상세" onCancel={(event) => { event.preventDefault(); close(); }}
    onClick={(event) => { if (isDialogBackdropClick(event)) close(); }}>{children({ dialogRef })}</dialog>;
}

function Header({ title, badge, locked, onClose }: { title: string; badge?: ReactNode; locked: boolean; onClose?: () => void }) {
  return <header className={styles.header}><h2 title={title}>{title}</h2>{badge}{onClose ? <button type="button" data-close aria-label="닫기" title="닫기" disabled={locked} onClick={onClose}><X size={19} aria-hidden="true" /></button> : null}</header>;
}

/** What is on screen now next to what it came from. */
function comparison(asset: UnifiedAsset, sheetAsset?: UnifiedAsset): { label: string; image: AssetPeerComparison }[] | null {
  const edited = asset.studioEdit?.image;
  if (edited && !asset.studioEdit?.created) return [{ label: '지금', image: edited }, { label: '원본', image: asset.preferredImage ?? asset.catalogPreview ?? asset }];
  if (sheetAsset) {
    const app = asset.sheet ? sheetCounterpart(asset) ?? asset.matchedPeers[0] : asset.catalogPreview ?? asset;
    return app ? [{ label: '시트', image: sheetAsset }, { label: '앱 원본', image: app }] : null;
  }
  return asset.preferredImage && asset.preferredImage.previewUrl !== asset.previewUrl ? [{ label: '지금', image: asset.preferredImage }, { label: '원본', image: asset }] : null;
}

type DetailProps = Panel & {
  asset: UnifiedAsset; client: StudioClient | null; library: ReturnType<typeof useStudioAssets>; sheetSource: SheetSourceConfig; locked: boolean; onBusy: (value: boolean) => void;
  onOpen: (id: string) => void; onClose?: () => void; onTouched: (id: string) => void; onSaved: (asset: UnifiedAsset) => void;
  onApplied: (asset: UnifiedAsset, overrideKey?: string) => void; onRevert: (sourceKey: string) => Promise<void>; notify: Notify;
};

export function AssetDetail({ asset, client, library, sheetSource, locked, dialogRef, onBusy, onOpen, onClose, onTouched, onSaved, onApplied, onRevert, notify }: DetailProps) {
  const formId = useId();
  const [backdrop, setBackdrop] = useState<keyof typeof backdrops>('check');
  const [comparing, setComparing] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const editor = useAssetEditor({ client, asset, busy: locked, onSaving: onBusy, onSave: onSaved });
  const { byId } = library, baseUrl = client?.baseUrl, state = assetState(asset), image = assetDisplayImage(asset);
  const sheetPeer = asset.sheet ? undefined : asset.matchedPeers.find((peer) => peer.id.startsWith('sheets:'));
  const sheetAsset = asset.sheet ? asset : sheetPeer && byId.get(sheetPeer.id);
  const sides = comparison(asset, sheetAsset), differs = Boolean(sheetAsset && sheetState(sheetAsset) === 'diff');
  const two = !editor.hasFile && sides && (differs || comparing);
  const override = asset.appliedOverride, promotion = asset.promotedRecord;
  const canReset = Boolean(asset.studioEdit?.image && !asset.studioEdit.created);
  const off = locked || !client || editor.pending;
  const { dirty } = editor;
  // An edit keeps its asset open even when the list around it changes.
  useEffect(() => { if (dirty) onTouched(asset.id); }, [asset.id, dirty, onTouched]);

  const hero = asset.matchedCharacter?.assetId ? byId.get(asset.matchedCharacter.assetId) : undefined;
  const related = (hero ?? asset).relatedAssets;
  const pick = (ids: string[]) => [...new Set(ids)].flatMap((id) => { const item = byId.get(id); return item ? [item] : []; });
  const families = related ? [
    { label: '유니폼', items: pick([...(hero ? [hero.id] : []), ...related.uniforms.map(({ id }) => id)]) },
    { label: '아티팩트', items: pick(related.artifacts.map(({ id }) => id)) },
  ].filter(({ items }) => items.length > 1 || items.some(({ id }) => id !== asset.id)) : [];

  const path = asset.sheet?.path ?? asset.sourceKey ?? asset.previewUrl;
  const original = (asset.sheet ? asset : sheetPeer)?.previewUrl ?? asset.catalogImages?.find(({ role }) => role === 'original')?.previewUrl ?? asset.previewUrl;
  const download = original.startsWith('/media/') ? resolveStudioMediaUrl(baseUrl, original) + '?download=1' : asset.sourceUrl ?? original;
  const appliedCell = override?.entry.sheetCell ?? promotion?.sheetCell;
  const cells = sheetAsset?.sheet?.placements.length ? sheetAsset.sheet.placements : appliedCell ? [{ cell: appliedCell, url: sheetLink(sheetSource, appliedCell), label: '', section: undefined }] : [];
  const facts: [string, string | undefined][] = [
    ['캐릭터 ID', asset.matchedCharacter?.id], ['원본 경로', path], ['교체 대상', override?.sourceKey], ['적용 파일', override?.entry.publicUrl ?? promotion?.publicUrl ?? asset.preferredImage?.sourceKey],
    ['적용 시각', override || promotion ? formatTimestamp(override?.entry.appliedAt ?? promotion?.appliedAt) : undefined], ['수정 시각', asset.studioEdit && formatTimestamp(asset.studioEdit.updatedAt)], ['SHA-256', (sheetAsset ?? image).sha256],
  ];
  const linked = asset.catalogImages?.length ? asset.catalogImages.map((item) => ({ item, label: roleLabels[item.role] }))
    : asset.reviewedId ? asset.matchedPeers.map((item) => ({ item, label: item.sourceKey ?? item.subtitle })) : [];

  return <>
    <Header title={asset.title} locked={editor.pending} onClose={onClose} badge={state ? <span className={styles.state} style={{ '--tone': assetStates[state].tone } as CSSProperties}><StateMark state={state} />{assetStates[state].label}</span> : null} />
    <div ref={body} className={styles.body}>
      <div className={styles.preview} data-backdrop={backdrop} data-two={two ? '' : undefined}>
        {two ? sides.map((side) => <figure key={side.label}><Thumb eager label={asset.title} src={resolveStudioMediaUrl(baseUrl, side.image.previewUrl)} /><figcaption>{side.label}<b>{imageSize(side.image)}</b></figcaption></figure>)
          : <figure><Thumb eager label={asset.title} src={editor.filePreview || (editor.resetImage ? resolveStudioMediaUrl(baseUrl, (asset.preferredImage ?? asset.catalogPreview ?? asset).previewUrl) : displayAssetUrl(asset, baseUrl))} fallback={fallbackAssetUrl(asset, baseUrl)} /></figure>}
        <span className={styles.backdrops} role="group" aria-label="미리보기 배경">{(Object.keys(backdrops) as (keyof typeof backdrops)[]).map((key) =>
          <button key={key} type="button" data-backdrop={key} aria-label={backdrops[key]} title={backdrops[key]} aria-pressed={backdrop === key} onClick={() => setBackdrop(key)} />)}</span>
      </div>
      {client && sheetAsset?.sheet && !sheetAsset.preferredImage ? <AssetApplyPanel key={`${sheetAsset.id}:${state}`} asset={sheetAsset} client={client} locked={locked || editor.pending} onBusy={onBusy} notify={notify}
        suggestedSource={asset.sheet ? undefined : promotion ? promotion.replacesSource : asset.sourceKey} onApplied={(key) => onApplied(asset, key)} /> : null}
      <form id={formId} className={styles.fields} onSubmit={(event) => void editor.submit(event)}>
        <label><span>이름</span><input required maxLength={STUDIO_ASSET_TITLE_MAX_LENGTH} value={editor.title} disabled={off} onChange={(event) => editor.setTitle(event.target.value)} /></label>
        <div><span>분류</span>{client ? <CardSelect label="분류" variant="filter" value={editor.category} options={categoryOptions} portalContainer={dialogRef} onChange={(value) => { if (!off) editor.setCategory(value as UnifiedAssetCategory); }} /> : <b>{CATEGORY_LABELS[asset.category]}</b>}</div>
        {client || sides ? <div><span>사진</span><span className={styles.photo}>
          {client ? <label data-off={off || undefined}><ImageUp size={16} aria-hidden="true" />바꾸기<input type="file" accept={IMAGE_ACCEPT} disabled={off} onChange={(event) => { editor.pickImage(event.target.files?.[0]); event.target.value = ''; }} /></label> : null}
          {sides && !differs ? <button type="button" aria-pressed={comparing} disabled={editor.hasFile} onClick={() => setComparing(!comparing)}>원본 비교</button> : null}
          {client && canReset ? <button type="button" aria-pressed={editor.resetImage} disabled={off} onClick={editor.toggleReset}>원본 복원</button>
            : client && override ? <button type="button" disabled={off} onClick={() => void onRevert(override.sourceKey)}>원본 복원</button> : null}
        </span></div> : null}
      </form>
      {families.map(({ label, items }) => <section key={label} className={styles.family}><h3>{label}</h3><div>{items.map((item) => <button key={item.id} type="button" aria-current={item.id === asset.id || undefined} aria-label={item.title} title={item.title}
        disabled={editor.pending} onClick={() => { onOpen(item.id); body.current?.scrollTo({ top: 0 }); }}><Thumb cover label={item.title} src={displayAssetUrl(item, baseUrl)} fallback={fallbackAssetUrl(item, baseUrl)} /></button>)}</div></section>)}
      <dl className={styles.info}>
        <div><dt>크기</dt><dd>{[assetDimensions(image), image.bytes === undefined ? '' : formatBytes(image.bytes)].filter(Boolean).join(' · ')}</dd></div>
        <div><dt>출처</dt><dd>{sourcesOf(asset).map((source) => assetSources[source]).join(' · ')}</dd></div>
        {cells.length ? <div><dt>시트 셀</dt><dd>{cells.map((item) => <a key={item.cell} href={item.url} target="_blank" rel="noreferrer" title={[item.section, item.label].filter(Boolean).join(' · ')}>{item.cell}<ArrowUpRight size={14} aria-hidden="true" /></a>)}</dd></div> : null}
        <div><dt>파일</dt><dd><code title={path}>{path.split('/').at(-1)}</code><button type="button" aria-label="경로 복사" title="경로 복사" onClick={() => void copyText(path, '경로 복사 완료', notify)}><Copy size={15} aria-hidden="true" /></button>
          <a href={download} download target="_blank" rel="noreferrer" aria-label="원본 내려받기" title="원본 내려받기"><Download size={16} aria-hidden="true" /></a></dd></div>
      </dl>
      <details className={styles.more}><summary>파일 정보<ChevronDown size={15} aria-hidden="true" /></summary>
        {linked.length ? <ul>{linked.map(({ item, label }) => <li key={item.id}><a href={resolveStudioMediaUrl(baseUrl, item.previewUrl)} target="_blank" rel="noreferrer"><Thumb label={item.title} src={resolveStudioMediaUrl(baseUrl, item.previewUrl)} /><span><strong>{label}</strong><small>{assetDimensions(item)}</small></span><ArrowUpRight size={14} aria-hidden="true" /></a></li>)}</ul> : null}
        <dl>{facts.map(([name, value]) => value ? <div key={name}><dt>{name}</dt><dd>{value}</dd></div> : null)}</dl>
      </details>
    </div>
    {dirty || editor.error ? <Footer editor={editor} formId={formId} /> : null}
  </>;
}

function Footer({ editor, formId, onCancel, submit = '저장' }: { editor: ReturnType<typeof useAssetEditor>; formId: string; onCancel?: () => void; submit?: string }) {
  return <footer className={styles.footer}>
    {editor.error ? <p role="alert">{editor.error}{editor.conflict ? <button type="button" disabled={editor.pending} onClick={() => void editor.refreshBase()}>최신 내용 불러오기</button> : null}</p> : null}
    <button type="button" disabled={editor.pending} onClick={onCancel ?? editor.discard}>취소</button>
    <button type="submit" form={formId} className={styles.primary} disabled={!editor.canSave}>{editor.pending ? '저장 중' : submit}</button>
  </footer>;
}

export function AssetCreate({ client, category, locked, dialogRef, onBusy, onClose, onCreated }: Panel & {
  client: StudioClient; category: UnifiedAssetCategory; locked: boolean; onBusy: (value: boolean) => void; onClose: () => void; onCreated: (asset: UnifiedAsset) => void;
}) {
  const formId = useId();
  const [over, setOver] = useState(false);
  const editor = useAssetEditor({ client, initialCategory: category, busy: locked, onSaving: onBusy, onSave: onCreated });
  const off = locked || editor.pending;
  return <>
    <Header title="에셋 추가" locked={editor.pending} onClose={onClose} />
    <div className={styles.body}><form id={formId} className={styles.fields} onSubmit={(event) => void editor.submit(event)}>
      <label className={styles.drop} data-over={over || undefined} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); if (!off) editor.pickImage(event.dataTransfer.files[0]); }}>
        {editor.filePreview ? <Thumb eager label={editor.title} src={editor.filePreview} /> : <><ImageUp size={26} aria-hidden="true" /><b>사진 선택 · 끌어다 놓기</b><small>PNG · JPEG · WebP · 8MB 이하</small></>}
        <input type="file" aria-label="사진 선택" accept={IMAGE_ACCEPT} disabled={off} onChange={(event) => { editor.pickImage(event.target.files?.[0]); event.target.value = ''; }} /></label>
      <label><span>이름</span><input required maxLength={STUDIO_ASSET_TITLE_MAX_LENGTH} value={editor.title} disabled={off} onChange={(event) => editor.setTitle(event.target.value)} /></label>
      <div><span>분류</span><CardSelect label="분류" variant="filter" value={editor.category} options={categoryOptions} portalContainer={dialogRef} onChange={(value) => { if (!off) editor.setCategory(value as UnifiedAssetCategory); }} /></div>
    </form></div>
    <Footer editor={editor} formId={formId} onCancel={onClose} submit="추가" />
  </>;
}
