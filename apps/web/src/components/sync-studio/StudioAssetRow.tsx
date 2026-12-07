import { useDraggable } from '@dnd-kit/core';
import { ArrowUpRight, GripVertical } from 'lucide-react';
import { assetDisplayImage } from '@mff-data-hub/data/studio-catalog-assets';
import type { UnifiedAsset } from '@mff-data-hub/data/studio';
import { assetDimensions, CATEGORY_LABELS, formatBytes, resolveStudioMediaUrl, studioPublicPreview } from '@/lib/syncStudioClient';
import AssetThumbnail from './AssetThumbnail';
import { AssetOriginBadge, Badge, number, UnlinkedAssetBadge } from './StudioUi';
import styles from './SyncStudio.module.css';

export function displayAssetUrl(asset: UnifiedAsset, baseUrl?: string) {
  const applied = asset.appliedOverride?.entry.publicUrl ?? asset.promotedRecord?.publicUrl;
  const src = asset.studioEdit?.image?.previewUrl ?? asset.preferredImage?.previewUrl
    ?? (baseUrl && applied ? studioPublicPreview(applied) : assetDisplayImage(asset).previewUrl);
  return resolveStudioMediaUrl(baseUrl, src);
}

export default function StudioAssetRow({ asset, baseUrl, focused, moveSelected, locked, batchSelected, onOpen, onMove, onBatch, onNavigate }: {
  asset: UnifiedAsset; baseUrl?: string; focused: boolean; moveSelected: boolean; locked: boolean; batchSelected: boolean;
  onOpen: (asset: UnifiedAsset) => void; onMove: (asset: UnifiedAsset) => void; onBatch: (asset: UnifiedAsset) => void;
  onNavigate: (id: string) => void;
}) {
  const display = assetDisplayImage(asset);
  const sourceCategory = asset.studioEdit?.originalCategory ?? asset.category;
  const parent = sourceCategory === 'uniforms' ? asset.matchedCharacter : undefined;
  const parentId = parent?.assetId;
  const { isDragging, setNodeRef, setActivatorNodeRef, attributes, listeners } = useDraggable({
    id: asset.id, data: { asset }, disabled: !baseUrl || locked,
  });

  return <article ref={setNodeRef} className={styles.assetCard} data-focused={focused || undefined} data-dragging={isDragging || undefined}>
    {baseUrl && <button ref={setActivatorNodeRef} type="button" className={styles.assetGrip} {...attributes} {...listeners}
      aria-label={`${asset.title} 분류 이동`} aria-pressed={moveSelected} disabled={locked}
      title="드래그하거나 눌러서 분류 이동" onClick={() => onMove(asset)}><GripVertical size={19} aria-hidden="true" /></button>}
    {asset.sheet && !asset.preferredImage && baseUrl && <label className={styles.assetCheckbox} title="일괄 적용에 추가">
      <input type="checkbox" aria-label={asset.title + ' 선택'} checked={batchSelected} disabled={locked} onChange={() => onBatch(asset)} />
    </label>}
    <button type="button" className={styles.assetOpen} onClick={() => onOpen(asset)} onMouseDown={(event) => listeners?.onMouseDown?.(event)}
      aria-pressed={baseUrl ? focused : undefined}>
      <div className={styles.assetPreview}><AssetThumbnail src={displayAssetUrl(asset, baseUrl)}
        fallbackSrc={resolveStudioMediaUrl(baseUrl, asset.preferredImage ? asset.previewUrl : asset.fallbackPreviewUrl ?? asset.previewUrl)} label={asset.title} decorative /></div>
      <div className={styles.assetInfo}>
        <strong title={asset.title}>{asset.title}</strong>
        {!parentId && asset.subtitle !== asset.title && <span className={styles.assetSubtitle} title={asset.subtitle}>{asset.subtitle}</span>}
        <span className={styles.assetBadges}>
          <AssetOriginBadge asset={asset} />
          {asset.relatedAssets && <Badge tone="indigo">유니폼 {number(asset.relatedAssets.uniforms.length)}종</Badge>}
          {asset.baseAppearance && <Badge>기본 외형</Badge>}
          <UnlinkedAssetBadge reason={asset.catalogUnlinked} />
        </span>
      </div>
      <span className={styles.assetSpec}><span className={styles.assetCategoryLabel}>{CATEGORY_LABELS[asset.category]}</span><span>{assetDimensions(display)} · {formatBytes(display.bytes)}</span></span>
    </button>
    {parent && parentId && <button type="button" className={styles.cardParent} disabled={locked} onClick={() => onNavigate(parentId)}
      aria-label={parent.name + ' 캐릭터 상세 열기'} title={parent.name}>
      <span>{parent.name}</span><ArrowUpRight size={14} aria-hidden="true" />
    </button>}
  </article>;
}
