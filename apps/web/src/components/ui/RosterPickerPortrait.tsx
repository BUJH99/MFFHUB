import { Check } from 'lucide-react';
import Image from './MffImage';
import { portraitFallback } from '@/lib/imageFallback';
import styles from './RosterPickerPortrait.module.css';

type Props = {
  src: string;
  fallbackUrl?: string;
  size: number;
  selected?: boolean;
  className?: string;
};

export function RosterPickerPortrait({ src, fallbackUrl, size, selected, className }: Props) {
  return (
    <span className={className ? `${styles.portrait} ${className}` : styles.portrait}>
      <Image key={src} src={src} data-fallback={fallbackUrl} alt="" width={size} height={size} unoptimized onError={portraitFallback} />
      {selected ? <span className={styles.check}><Check size={11} strokeWidth={2.5} aria-hidden="true" /></span> : null}
    </span>
  );
}
