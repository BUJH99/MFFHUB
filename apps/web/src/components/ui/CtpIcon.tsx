import type { CtpGrade } from '@/lib/ctpInventory';
import Image from './MffImage';
import styles from './CtpIcon.module.css';

/** A CTP image wrapped in its reforge effect; the caller names the grade in text for assistive tech. */
export function CtpIcon({ src, grade, size }: { src: string; grade: CtpGrade; size: number }) {
  return <span className={styles.icon} data-grade={grade === 'normal' ? undefined : grade}><Image src={src} alt="" width={size} height={size} unoptimized /></span>;
}
