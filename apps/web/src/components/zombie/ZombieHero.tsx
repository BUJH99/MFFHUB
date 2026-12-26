import Image from '@/components/ui/MffImage';
import { zombieLastStage } from '@/lib/zombieSurvival';
import { AccountSectionHeader } from '../AccountSectionHeader';
import styles from './ZombieHero.module.css';

const reached = (cleared: number) => cleared ? { value: cleared, suffix: `/ ${zombieLastStage}단계` } : { value: '—' };

/** The shared section header with the game's key art fading into its right side. */
export function ZombieHero({ cleared, previous, remaining }: { cleared: number; previous: number; remaining: string }) {
  return <div className={styles.hero}>
    <AccountSectionHeader headingId="zombie-title" headingLevel={1} title="좀비 서바이벌" icon="zombie" density="regular"
      primary={{ label: '클리어', ...reached(cleared) }}
      secondary={[{ label: '지난주', ...reached(previous) }, { label: '새 습격까지', value: remaining }]} />
    <Image className={styles.art} src="/brand/zombie-survival/key-art.webp" alt="" width={1752} height={923} unoptimized priority />
  </div>;
}
