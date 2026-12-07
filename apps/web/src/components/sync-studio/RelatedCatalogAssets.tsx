import { ChevronRight } from 'lucide-react';
import type { RelatedCatalogAsset, UnifiedAsset } from '@mff-data-hub/data/studio';
import { assetDimensions, resolveStudioMediaUrl } from '@/lib/syncStudioClient';
import AssetThumbnail, { type ThumbnailBackdrop } from './AssetThumbnail';
import { AssetOriginBadge, Badge, number } from './StudioUi';
import styles from './SyncStudio.module.css';

type Props = {
  related: NonNullable<UnifiedAsset['relatedAssets']>;
  baseUrl?: string;
  backdrop?: ThumbnailBackdrop;
  compact?: boolean;
  disabled?: boolean;
  onNavigate: (id: string) => void;
};

function RelatedAssetSection({ title, assets, baseUrl, backdrop, compact, disabled, onNavigate }:
  Omit<Props, 'related'> & { title: string; assets: RelatedCatalogAsset[] }) {
  return <section className={styles.drawerSection} aria-label={title}>
    <div className={styles.sectionHead}><h3>{title}</h3><Badge tone="indigo">{number(assets.length)}종</Badge></div>
    {assets.length ? <ul className={styles.relatedAssets}>
      {assets.map((item) => <li key={item.id}>
        <button type="button" className={styles.relatedAsset} disabled={disabled} onClick={() => onNavigate(item.id)}>
          <AssetThumbnail src={resolveStudioMediaUrl(baseUrl, item.previewUrl)}
            fallbackSrc={item.fallbackPreviewUrl && resolveStudioMediaUrl(baseUrl, item.fallbackPreviewUrl)}
            label={item.title} backdrop={backdrop} decorative />
          <span className={styles.relatedInfo}>
            <strong>{item.title}</strong>
            {!compact && <span className={styles.assetSpec}>{assetDimensions(item)}</span>}
            {(!compact || item.baseAppearance) && <span className={styles.assetBadges}>
              {!compact && <AssetOriginBadge asset={item} />}{item.baseAppearance && <Badge>기본 외형</Badge>}
            </span>}
          </span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </li>)}
    </ul> : <p className={styles.muted}>등록된 {title} 항목이 없어요.</p>}
  </section>;
}

export default function RelatedCatalogAssets({ related, ...props }: Props) {
  return <div className={props.compact ? styles.editorRelations : styles.stackSmall}>
    <RelatedAssetSection title="유니폼" assets={related.uniforms} {...props} />
    {(props.compact || related.artifacts.length > 0) && <RelatedAssetSection title="아티팩트" assets={related.artifacts} {...props} />}
  </div>;
}
