export const pvpTiers = [
  { id: 'bronze', label: '브론즈' },
  { id: 'silver', label: '실버' },
  { id: 'gold', label: '골드' },
  { id: 'platinum', label: '플래티넘' },
  { id: 'vibranium', label: '비브라늄' },
  { id: 'challenger', label: '챌린저' },
] as const;

export type PvpTierId = (typeof pvpTiers)[number]['id'];
export const defaultPvpTier: PvpTierId = 'vibranium';

export function normalizePvpTier(value: unknown): PvpTierId {
  return pvpTiers.find(({ id }) => id === value)?.id ?? defaultPvpTier;
}

export function pvpTierIconUrl(tier: PvpTierId) {
  return `/mff-assets/pvp/tier-${tier}.svg`;
}
