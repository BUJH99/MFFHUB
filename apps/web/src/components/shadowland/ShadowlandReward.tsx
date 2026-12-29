import { getShadowlandReward, shadowland } from '@mff-data-hub/data/shadowland';
import { Check } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import styles from './Shadowland.module.css';

export const rewardImage = (id: string) => `/brand/shadowland/reward-${id}.webp`;

export function rewardOf(floor: number) {
  const reward = getShadowlandReward(floor);
  return reward && { id: reward.item.id, label: `${reward.item.name}${reward.count > 1 ? ` ×${reward.count.toLocaleString('ko-KR')}` : ''}`, milestone: reward.item.id !== shadowland.rewards.defaultItem };
}

export function RewardIcon({ id, claimed }: { id: string; claimed: boolean }) {
  return <span className={styles.gift} data-claimed={claimed || undefined}><Image src={rewardImage(id)} alt="" width={32} height={32} unoptimized />{claimed ? <i><Check aria-hidden="true" /></i> : null}</span>;
}

export function FloorReward({ floor, claimed }: { floor: number; claimed: boolean }) {
  const reward = rewardOf(floor);
  if (!reward) return null;
  return <div className={styles.reward} data-claimed={claimed || undefined}><RewardIcon id={reward.id} claimed={claimed} /><span><small>{claimed ? '수령 완료' : '첫 클리어'}</small>{reward.label}</span></div>;
}
