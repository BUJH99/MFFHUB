import { memo } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Check } from 'lucide-react';
import { assetDisplayImage } from '@mff-data-hub/data/studio-catalog-assets';
import type { UnifiedAsset } from '@mff-data-hub/data/studio';
import { assetOwner, assetState, assetStates, assetSubtitle, displayAssetUrl, fallbackAssetUrl, type StudioCategory } from '@/lib/studioAssets';
import { CATEGORY_LABELS, formatBytes } from '@/lib/syncStudioClient';
import { number, StateMark, Thumb } from './StudioUi';
import styles from './AssetsTab.module.css';

export type AssetView = 'grid' | 'list';
const ratio = (asset: UnifiedAsset) => { const { width, height } = assetDisplayImage(asset); return width && height ? width / height : 1; };
export const gridShape = (category: StudioCategory, first?: UnifiedAsset) => category === 'comic-cards' ? 'card' : category !== 'all' && first && ratio(first) > 1.6 ? 'wide' : undefined;
export const imageSize = ({ width, height }: { width?: number; height?: number }) => width && height ? `${width}×${height}` : '';

export const AssetTile = memo(function AssetTile({ asset, view, baseUrl, current, checked, picking, movable, showCategory, onPress }: {
  asset: UnifiedAsset; view: AssetView; baseUrl?: string; current: boolean; checked: boolean; picking: boolean; movable: boolean; showCategory: boolean;
  onPress: (asset: UnifiedAsset, multi: boolean) => void;
}) {
  const drag = useDraggable({ id: asset.id, disabled: !movable });
  const state = assetState(asset), owner = assetOwner(asset), image = assetDisplayImage(asset), portrait = asset.category === 'characters' || asset.category === 'uniforms';
  return <button ref={drag.setNodeRef} {...drag.listeners} type="button" className={view === 'grid' ? styles.tile : styles.row} title={asset.title}
    aria-label={[asset.title, owner?.name, state && assetStates[state].label].filter(Boolean).join(' · ')} aria-pressed={picking ? checked : current}
    data-current={current || undefined} data-lifted={drag.isDragging || undefined} onClick={(event) => onPress(asset, event.ctrlKey || event.metaKey)}>
    <span className={styles.art}>
      <Thumb cover={portrait} label={asset.title} src={displayAssetUrl(asset, baseUrl)} fallback={fallbackAssetUrl(asset, baseUrl)} />
      {picking ? <i className={styles.check} data-on={checked || undefined} aria-hidden="true">{checked ? <Check size={13} strokeWidth={3.4} /> : null}</i> : null}
      {state ? <span className={styles.badge}><StateMark state={state} /></span> : null}
    </span>
    <strong data-two={!owner || undefined}>{asset.title}</strong>
    {view === 'grid' ? owner ? <small>{owner.name}</small> : null
      : <><small>{assetSubtitle(asset)}</small><span>{showCategory ? CATEGORY_LABELS[asset.category] : asset.sheet?.cell}</span><span>{imageSize(image)}</span><span>{image.bytes === undefined ? '' : formatBytes(image.bytes)}</span></>}
  </button>;
});

export function AssetFolder({ id, count, current, dragging, onChoose }: { id: StudioCategory; count: number; current: boolean; dragging: boolean; onChoose: (id: StudioCategory) => void }) {
  const drop = useDroppable({ id, disabled: id === 'all' });
  return <button ref={drop.setNodeRef} type="button" aria-current={current || undefined} data-empty={!count || undefined} data-over={drop.isOver || undefined}
    data-target={(dragging && id !== 'all') || undefined} onClick={() => onChoose(id)}><span>{id === 'all' ? '전체' : CATEGORY_LABELS[id]}</span><small>{number(count)}</small></button>;
}
