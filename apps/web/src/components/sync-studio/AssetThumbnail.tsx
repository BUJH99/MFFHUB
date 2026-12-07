import { initialsAvatarFallback, initialsAvatarUrl } from '@/lib/imageFallback';
import styles from './SyncStudio.module.css';

export type ThumbnailBackdrop = 'light' | 'checker' | 'dark';

export default function AssetThumbnail({ src, fallbackSrc, label, backdrop = 'light', eager = false, decorative = false, onDimensions }: {
  src?: string;
  fallbackSrc?: string;
  label: string;
  backdrop?: ThumbnailBackdrop;
  eager?: boolean;
  decorative?: boolean;
  onDimensions?: (width: number, height: number) => void;
}) {
  return (
    <div className={styles.thumbnail} data-backdrop={backdrop}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={src}
        src={src || fallbackSrc || initialsAvatarUrl(label)}
        alt={decorative ? '' : label}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={onDimensions && (({ currentTarget }) => {
          if (currentTarget.getAttribute('src') === src) onDimensions(currentTarget.naturalWidth, currentTarget.naturalHeight);
        })}
        onError={(event) => {
          if (fallbackSrc && event.currentTarget.getAttribute('src') !== fallbackSrc
            && !event.currentTarget.getAttribute('src')?.startsWith('data:')) {
            event.currentTarget.src = fallbackSrc;
          } else {
            initialsAvatarFallback(event, label);
          }
        }}
      />
    </div>
  );
}
