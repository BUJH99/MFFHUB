import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, Copy, Download, Pencil, RotateCcw, Search, X } from 'lucide-react';
import type {
  AssetPeerComparison, CatalogImageVariant, SheetSourceConfig, StudioTargetOption, UnifiedAsset, UnifiedAssetCategory,
} from '@mff-data-hub/data/studio';
import { assetDisplayImage } from '@mff-data-hub/data/studio-catalog-assets';
import {
  assetDimensions, CATEGORY_LABELS, formatBytes, formatTimestamp, makeApplyParams, normalizeAssetSlug,
  preferredOverrideTarget, resolveStudioMediaUrl, sheetLink, studioPublicPreview, type StudioClient,
} from '@/lib/syncStudioClient';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import AssetThumbnail, { type ThumbnailBackdrop } from './AssetThumbnail';
import { AssetOriginBadge, Badge, copyText, messageOf, UnlinkedAssetBadge, type Notify } from './StudioUi';
import RelatedCatalogAssets from './RelatedCatalogAssets';
import { StudioAssetEditor } from './StudioAssetEditor';
import styles from './SyncStudio.module.css';

const backdrops = { light: '밝게', checker: '격자', dark: '어둡게' } as const;
const catalogSourceLabels: Record<CatalogImageVariant['role'], string> = {
  original: 'THANO$VIB$ 원본', 'full-portrait': 'THANO$VIB$ 고해상도 초상화',
  portrait: '로컬 캐릭터 초상화', uniform: '로컬 유니폼', artifact: '로컬 아티팩트',
};

type Props = {
  asset: UnifiedAsset;
  client: StudioClient | null;
  sheetSource: SheetSourceConfig;
  revision: number;
  busy: boolean;
  startEditing?: boolean;
  onClose: () => void;
  onNavigate: (id: string, edit?: boolean) => void;
  onViewCategory: (category: UnifiedAssetCategory) => void;
  onUpdated: () => void;
  onRevert: (sourceKey: string) => Promise<void>;
  notify: Notify;
  children?: ReactNode;
};

type ImmediatePreview = {
  sheetId: string;
  url: string;
  override: UnifiedAsset['appliedOverride'];
  promotion: UnifiedAsset['promotedRecord'];
};

function Comparison({ original, sheet, resolve, backdrop }: {
  original: AssetPeerComparison;
  sheet: AssetPeerComparison;
  resolve: (url: string) => string;
  backdrop: ThumbnailBackdrop;
}) {
  const sameBytes = !!sheet.sha256 && sheet.sha256 === original.sha256;
  const change = sheet.bytes !== undefined && original.bytes !== undefined ? sheet.bytes - original.bytes : null;
  const hasDimensions = !!(original.width && original.height && sheet.width && sheet.height);
  const dimensionRatio = hasDimensions ? (sheet.width! * sheet.height!) / (original.width! * original.height!) : null;
  const sides = [[original, original.origin === 'thanos' ? 'THANO$VIB$ 원본' : '기존 앱 에셋'], [sheet, 'Google Sheets 원본']] as const;
  return (
    <section className={styles.drawerSection}>
      <div className={styles.sectionHead}><h3>원본 비교</h3></div>
      <div className={styles.comparison}>
        {sides.map(([peer, label]) => (
            <div key={peer.id}>
              <strong>{label}</strong>
              <AssetThumbnail src={resolve(peer.previewUrl)} label={peer.title} backdrop={backdrop} />
              <span>{assetDimensions(peer)} · {formatBytes(peer.bytes)}</span>
            </div>
        ))}
      </div>
      <div className={styles.actions}>
        {sameBytes ? <Badge tone="success">바이트 일치</Badge>
          : change !== null && <Badge tone="indigo">{change === 0 ? '파일 크기 동일' : '시트 ' + (change > 0 ? '+' : '−') + formatBytes(Math.abs(change))}</Badge>}
        {dimensionRatio !== null && <Badge tone="teal">
          {dimensionRatio === 1 ? '총 픽셀 수 동일' : '시트 픽셀 ' + new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 }).format(dimensionRatio) + '배'}
        </Badge>}
      </div>
    </section>
  );
}

function CatalogSource({ image, selected, resolve, backdrop }: {
  image: CatalogImageVariant;
  selected: boolean;
  resolve: (url: string) => string;
  backdrop: ThumbnailBackdrop;
}) {
  const [measured, setMeasured] = useState<{ width: number; height: number }>();
  const known = !!(image.width && image.height);
  const dimensions = known || measured ? assetDimensions({ ...image, ...measured })
    : ['해상도 미확인', image.format].filter(Boolean).join(' · ');
  const location = image.sourceUrl ?? image.sourceKey ?? image.previewUrl;
  return (
    <li>
      <AssetThumbnail src={resolve(image.previewUrl)} label={image.title} backdrop={backdrop} decorative
        onDimensions={known ? undefined : (width, height) => setMeasured({ width, height })} />
      <div>
        <div className={styles.actions}>
          <strong>{catalogSourceLabels[image.role]}</strong>
          {selected && <Badge tone="blue">대표 이미지</Badge>}
        </div>
        <span className={styles.muted}>{dimensions}</span>
        <a href={resolve(image.origin === 'local' ? image.previewUrl : location)} target="_blank" rel="noreferrer">{location}</a>
      </div>
    </li>
  );
}

function ApplyPanel({ asset, client, selectedSource, busy, onApplied, notify }: {
  asset: UnifiedAsset;
  client: StudioClient | null;
  selectedSource?: string;
  busy: boolean;
  onApplied: (preview: ImmediatePreview) => void;
  notify: Notify;
}) {
  const suggested = selectedSource ?? preferredOverrideTarget(asset);
  const [mode, setMode] = useState<'replace' | 'new'>(suggested ? 'replace' : 'new');
  const [picked, setPicked] = useState<StudioTargetOption | null>(null);
  const [query, setQuery] = useState('');
  const [targets, setTargets] = useState<StudioTargetOption[]>([]);
  const [targetStatus, setTargetStatus] = useState('');
  const [applying, setApplying] = useState(false);
  const filename = asset.sheet?.path.split('/').at(-1) ?? '';
  const [slug, setSlug] = useState(asset.reviewedId ?? filename.replace(/\.[^.]+$/, ''));
  const extension = (asset.format?.toLowerCase() || filename.split('.').at(-1))?.replace(/^jpeg$/, 'jpg');
  const normalized = normalizeAssetSlug(slug);
  const sourceCategory = asset.studioEdit?.originalCategory ?? asset.category;
  const path = normalized && extension ? '/mff-assets/sheets/' + sourceCategory + '/' + normalized + '.' + extension : undefined;
  const target = picked?.sourceKey ?? suggested;
  const targetLabel = picked?.label ?? asset.matchedPeers.find((peer) => peer.sourceKey === suggested)?.title;
  const searchTargets = mode === 'replace' && (!!query.trim() || !target);

  useEffect(() => {
    if (!client || !searchTargets) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setTargetStatus('찾는 중…');
      void client.targets(query.trim() ? { q: query.trim() } : { category: sourceCategory }, controller.signal).then((items) => {
        if (controller.signal.aborted) return;
        setTargets(items);
        setTargetStatus(items.length ? '' : '일치하는 앱 에셋이 없어요.');
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setTargets([]);
          setTargetStatus(messageOf(error));
        }
      });
    }, 175);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [client, sourceCategory, query, searchTargets]);

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy || applying || (mode === 'replace' ? !target : !path)) return;
    setApplying(true);
    try {
      const result = await client.apply(makeApplyParams(asset, mode === 'replace' ? { replacesSource: target } : { targetPublicUrl: path }));
      const entry = result.overrideKey ? result.manifest.overrides[result.overrideKey] : undefined;
      const promotion = result.manifest.promoted.find((item) => item.publicUrl === result.publicUrl && item.sheetCell === asset.sheet?.cell);
      onApplied({
        sheetId: asset.id, url: result.publicUrl, promotion,
        override: entry && result.overrideKey ? { sourceKey: result.overrideKey, entry } : undefined,
      });
      notify('앱에 에셋을 적용했어요.');
    } catch (error) {
      notify(messageOf(error), 'danger');
    } finally {
      setApplying(false);
    }
  }

  return (
    <form className={styles.applyForm} onSubmit={(event) => void apply(event)}>
      <div className={styles.segments} role="group" aria-label="에셋 적용 방식">
        <button type="button" aria-pressed={mode === 'replace'} onClick={() => setMode('replace')}>기존 앱 에셋 교체</button>
        <button type="button" aria-pressed={mode === 'new'} onClick={() => setMode('new')}>신규 로컬 에셋 등록</button>
      </div>
      {mode === 'replace' ? (
        <div className={styles.stackSmall}>
          {target && <p className={styles.targetPicked}><strong>{targetLabel ?? '교체 대상'}</strong><code>{target}</code></p>}
          <label className={styles.field}>
            <span>다른 앱 에셋 찾기</span>
            <input type="search" value={query} placeholder="이름, 캐릭터 ID 또는 경로" disabled={!client || applying}
              onChange={(event) => { setQuery(event.target.value); setTargets([]); setTargetStatus(''); }} />
          </label>
          {searchTargets && targetStatus && <p className={styles.muted} role="status">{targetStatus}</p>}
          {searchTargets && targets.length > 0 && (
            <ul className={styles.targetList}>
              {targets.map((item) => (
                <li key={item.sourceKey}>
                  <button type="button" className={styles.targetOption} disabled={applying}
                    onClick={() => { setPicked(item); setQuery(''); }}>
                    <div className={styles.smallThumbnail}><AssetThumbnail src={resolveStudioMediaUrl(client?.baseUrl, item.previewUrl)} label={item.label} decorative /></div>
                    <span><strong>{item.label}</strong><small>{item.sourceKey}</small></span>
                    {item.overriddenBy && <Badge tone="success">적용됨</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <label className={styles.field}>
          <span>등록할 파일 이름</span>
          <input required value={slug} placeholder="파일 이름" disabled={!client || applying} onChange={(event) => setSlug(event.target.value)} />
          <small><code>{path ?? '파일 이름을 입력해 주세요.'}</code></small>
        </label>
      )}
      <button type="submit" className={styles.primary} disabled={!client || busy || applying || (mode === 'replace' ? !target : !path)}>
        {applying ? '적용 중' : '앱에 바로 적용'}
      </button>
    </form>
  );
}

export default function AssetInspectorDrawer({ children, ...props }: Props) {
  const dialog = useModalDialog({ initialFocus: props.startEditing ? '[data-edit-title]' : '[data-close-drawer]', restoreFocusPreventScroll: true });
  const [saving, setSaving] = useState(false);
  const close = () => { if (!saving) props.onClose(); };
  const previousId = useRef(props.asset.id);
  const { id } = props.asset;
  useEffect(() => {
    if (previousId.current !== id && dialog.current) {
      dialog.current.scrollTop = 0;
      dialog.current.querySelector<HTMLElement>('#studio-inspector-title')?.focus({ preventScroll: true });
    }
    previousId.current = id;
  }, [dialog, id]);

  return (
    <dialog ref={dialog} className={styles.drawer} aria-labelledby="studio-inspector-title"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (isDialogBackdropClick(event)) close(); }}>
      <AssetInspectorContent key={id} {...props} onClose={close} saving={saving} onSaving={setSaving} />
      {children}
    </dialog>
  );
}

function AssetInspectorContent({ asset: initial, client, sheetSource, revision, busy, startEditing, onClose, onNavigate, onViewCategory, onUpdated, onRevert, notify, saving, onSaving }:
  Omit<Props, 'children'> & { saving: boolean; onSaving: (value: boolean) => void }) {
  const [backdrop, setBackdrop] = useState<ThumbnailBackdrop>('checker');
  const [asset, setAsset] = useState(initial);
  const [editing, setEditing] = useState(!!startEditing);
  const editButton = useRef<HTMLButtonElement>(null);
  const [pairedSheet, setPairedSheet] = useState<UnifiedAsset>();
  const [preview, setPreview] = useState<ImmediatePreview>();
  const [reverting, setReverting] = useState(false);
  const [revertedSource, setRevertedSource] = useState<string>();

  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    void client.asset(initial.id, controller.signal).then(async (value) => {
      if (controller.signal.aborted) return;
      setAsset(value);
      setPreview(undefined);
      setRevertedSource(undefined);
      const sheetPeer = !value.sheet && value.matchedPeers.find((peer) => peer.id.startsWith('sheets:'));
      if (sheetPeer) {
        const sibling = await client.asset(sheetPeer.id, controller.signal);
        if (!controller.signal.aborted) setPairedSheet(sibling);
      } else {
        setPairedSheet(undefined);
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) notify(messageOf(error), 'danger');
    });
    return () => controller.abort();
  }, [client, initial.id, notify, revision]);

  const resolve = (url: string) => resolveStudioMediaUrl(client?.baseUrl, url);
  const sheetAsset = asset.sheet ? asset : pairedSheet;
  const sheet = sheetAsset?.sheet;
  const sheetPeer = asset.sheet ? asset : asset.matchedPeers.find((peer) => peer.id.startsWith('sheets:'));
  const original = asset.sheet
    ? asset.matchedPeers.find((peer) => peer.sourceKey === preferredOverrideTarget(asset)) ?? asset.matchedPeers[0]
    : asset;
  const itemOverride = asset.appliedOverride ?? (asset.sheet ? sheetAsset?.appliedOverride : undefined);
  const previewApplies = preview?.sheetId === asset.id || preview?.override?.sourceKey === asset.sourceKey && !!preview?.override;
  const candidateOverride = (previewApplies ? preview?.override : undefined) ?? itemOverride;
  const applied = candidateOverride?.sourceKey === revertedSource ? undefined : candidateOverride;
  const candidatePromotion = (previewApplies ? preview?.promotion : undefined) ?? asset.promotedRecord;
  const promotion = candidatePromotion?.replacesSource && candidatePromotion.replacesSource === revertedSource ? undefined : candidatePromotion;
  const publicUrl = applied?.entry.publicUrl ?? promotion?.publicUrl;
  const displayImage = assetDisplayImage(asset);
  const displayUrl = asset.studioEdit?.image?.previewUrl ?? asset.preferredImage?.previewUrl
    ?? (publicUrl && client ? studioPublicPreview(publicUrl) : publicUrl ?? displayImage.previewUrl);
  const sourcePath = sheet?.path ?? applied?.entry.sheetPath ?? promotion?.sheetPath ?? asset.sourceKey ?? asset.previewUrl;
  const cell = sheet?.cell ?? applied?.entry.sheetCell ?? promotion?.sheetCell;
  const originalPreview = sheetPeer?.previewUrl ?? asset.catalogImages?.find(({ role }) => role === 'original')?.previewUrl ?? asset.previewUrl;
  const originalDownload = originalPreview.startsWith('/media/')
    ? resolve(originalPreview) + '?download=1' : asset.sourceUrl ?? originalPreview;
  const character = asset.matchedCharacter;
  const parentId = character?.assetId === asset.id ? undefined : character?.assetId;
  const details = [
    ['SHA-256', sheetAsset?.sha256 ?? displayImage.sha256], ['크기', formatBytes(sheetAsset?.bytes ?? displayImage.bytes)],
    ['해상도 · 형식', assetDimensions(sheetAsset ?? displayImage)], ['연결된 캐릭터', asset.matchedCharacter?.name ?? sheetAsset?.matchedCharacter?.name],
    ['소스 키', applied?.sourceKey ?? asset.sourceKey], ['원본 경로', sourcePath],
    ['앱에 적용된 이미지', asset.preferredImage?.sourceKey],
    ['앱 이미지 해상도 · 형식', asset.preferredImage ? assetDimensions(asset.preferredImage) : undefined],
  ];

  async function revert(sourceKey: string) {
    setReverting(true);
    try {
      await onRevert(sourceKey);
      setPreview(undefined);
      setRevertedSource(sourceKey);
    } catch {
      // The shared revert action reports the error.
    } finally {
      setReverting(false);
    }
  }

  function closeEditor() {
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }

  return (
    <>
      <div className={styles.drawerHeader}>
        <div>
          {parentId && character && <nav aria-label="카탈로그 경로">
            <button type="button" className={styles.inspectorBack} disabled={saving} onClick={() => onNavigate(parentId, editing)}>
              <ArrowLeft size={15} aria-hidden="true" />{character.name} 캐릭터로 돌아가기
            </button>
          </nav>}
          <span className={styles.muted}>{CATEGORY_LABELS[asset.category]}</span>
          <h2 id="studio-inspector-title" tabIndex={-1}>{asset.title}</h2>
          {asset.category === 'characters' && character?.englishName && character.englishName !== asset.title &&
            <p className={styles.muted}>{character.englishName}</p>}
        </div>
        <div className={styles.editorHeaderActions}>
          {client && <button ref={editButton} type="button" className={styles.secondary} disabled={busy || editing || reverting}
            onClick={() => setEditing(true)}><Pencil size={16} aria-hidden="true" />에셋 편집</button>}
          <button type="button" className={styles.iconButton} data-close-drawer aria-label="에셋 상세 닫기" disabled={saving} onClick={onClose}><X size={22} /></button>
        </div>
      </div>
      <div className={styles.drawerBody}>
        {editing && client ? <>
          <StudioAssetEditor client={client} asset={asset} busy={busy} onCancel={closeEditor} onSaving={onSaving}
            onSave={(updated) => { setAsset(updated); closeEditor(); onUpdated(); notify('에셋 변경을 저장했어요.'); }} />
          {asset.relatedAssets && <RelatedCatalogAssets compact related={asset.relatedAssets} baseUrl={client.baseUrl}
            disabled={saving} onNavigate={(id) => onNavigate(id, true)} />}
        </> : <>
        <div className={styles.drawerPreview}>
          <AssetThumbnail src={resolve(displayUrl)} fallbackSrc={asset.fallbackPreviewUrl ? resolve(asset.fallbackPreviewUrl) : undefined}
            label={asset.title} backdrop={backdrop} eager />
        </div>
        <div className={styles.previewTools}>
          <div className={styles.assetBadges}>
            <AssetOriginBadge asset={{ ...asset, appliedOverride: applied, promotedRecord: promotion }} />
            {asset.baseAppearance && <Badge>기본 외형</Badge>}
            <UnlinkedAssetBadge reason={asset.catalogUnlinked} />
            {asset.catalogPreview && <span className={styles.assetDimensions}>{assetDimensions(displayImage)}</span>}
          </div>
          <div className={styles.segments} role="group" aria-label="미리보기 배경">
            {(Object.keys(backdrops) as ThumbnailBackdrop[]).map((key) => (
              <button key={key} type="button" aria-pressed={backdrop === key} onClick={() => setBackdrop(key)}>{backdrops[key]}</button>
            ))}
          </div>
        </div>
        {asset.studioEdit?.originalCategory && <button type="button" className={styles.textButton}
          onClick={() => onViewCategory(asset.category)}>{CATEGORY_LABELS[asset.category]} 분류에서 보기 <ArrowUpRight size={15} aria-hidden="true" /></button>}
        {(sourcePath || originalDownload || cell) && <div className={styles.actions}>
          {sourcePath && <button type="button" className={styles.secondary} onClick={() => void copyText(sourcePath, '경로를 복사했어요.', notify)}><Copy size={16} />경로 복사</button>}
          {originalDownload && <a className={styles.secondary} href={originalDownload} download target="_blank" rel="noreferrer"><Download size={16} />원본 다운로드</a>}
          {cell && <a className={styles.secondary} href={sheet?.placements.find((item) => item.cell === cell)?.url ?? sheetLink(sheetSource, cell)}
            target="_blank" rel="noreferrer">Google Sheets 셀 열기 <ArrowUpRight size={16} /></a>}
        </div>}

        {sheetPeer && original && <Comparison original={original} sheet={sheetPeer} resolve={resolve} backdrop={backdrop} />}
        {!!asset.catalogImages?.length && (
          <section className={styles.drawerSection}>
            <h3>연결된 원본</h3>
            <ul className={styles.catalogSources}>
              {asset.catalogImages.map((image) => (
                <CatalogSource key={image.id} image={image} selected={displayUrl === image.previewUrl} resolve={resolve} backdrop={backdrop} />
              ))}
            </ul>
          </section>
        )}
        {asset.relatedAssets && <RelatedCatalogAssets related={asset.relatedAssets} baseUrl={client?.baseUrl} backdrop={backdrop} onNavigate={onNavigate} />}
        {asset.reviewedId && asset.matchedPeers.length > 0 && (
          <section className={styles.drawerSection}>
            <h3>연결된 원본</h3>
            <div className={styles.actions}>
              {asset.matchedPeers.map((peer) => (
                <a key={peer.id} className={styles.toggleChip} href={resolve(peer.previewUrl)} target="_blank" rel="noreferrer"
                  title={peer.sha256 ?? peer.title}>{peer.sourceKey ?? peer.subtitle} · {assetDimensions(peer)}</a>
              ))}
            </div>
          </section>
        )}

        {(sheetAsset || applied || promotion) && (
          <section className={styles.drawerSection}>
            <div className={styles.sectionHead}>
              <div><h3>오버라이드 관리</h3>{publicUrl && <p><code>{publicUrl}</code></p>}</div>
              {(applied || promotion) && <Badge tone="success" dot>앱 적용 중</Badge>}
            </div>
            {applied && (
              <div className={styles.actions}>
                <span className={styles.muted}>적용 {formatTimestamp(applied.entry.appliedAt)}</span>
                <button type="button" className={styles.dangerButton} disabled={!client || busy || reverting} onClick={() => void revert(applied.sourceKey)}>
                  <RotateCcw size={16} />{reverting ? '복원 중' : '기본(Thanos)으로 복원'}
                </button>
              </div>
            )}
            {sheetAsset?.sheet && !sheetAsset.preferredImage && <ApplyPanel key={sheetAsset.id} asset={sheetAsset} client={client} busy={busy || reverting}
              selectedSource={asset.sheet ? undefined : asset.promotedRecord ? asset.promotedRecord.replacesSource : asset.sourceKey} notify={notify}
              onApplied={(value) => { setPreview(value); setRevertedSource(undefined); onUpdated(); }} />}
          </section>
        )}
        {sheet?.placements.length ? (
          <section className={styles.drawerSection}>
            <h3>시트 위치</h3>
            <div className={styles.actions}>
              {sheet.placements.map((placement) => <a key={placement.cell} className={styles.toggleChip} href={placement.url}
                target="_blank" rel="noreferrer" title={placement.section}>{placement.cell} · {placement.label}<ArrowUpRight size={14} /></a>)}
            </div>
          </section>
        ) : null}
        <section className={styles.drawerSection}>
          <div className={styles.sectionHead}><h3>파일 정보</h3>{asset.matchedCharacter?.id && <Badge><Search size={12} />{asset.matchedCharacter.id}</Badge>}</div>
          <dl className={styles.detailsGrid}>
            {details.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value || '—'}</dd></div>)}
          </dl>
        </section>
        </>}
      </div>
    </>
  );
}
