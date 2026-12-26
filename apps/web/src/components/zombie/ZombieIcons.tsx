import { TriangleAlert } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { portraitFallback } from '@/lib/imageFallback';
import { pvpCatalogOptions } from '@/lib/pvpDeck';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { getPvpRestrictionPortrait } from '@/lib/pvpSelection';
import { findPvpTrait } from '@/lib/pvpTraitRestrictions';
import { zombieBombHazard } from '@/lib/zombieSurvival';
import styles from './ZombieIcons.module.css';

/** The game's locked-skill orb: a padlock over the skill number. */
export function SkillLock({ skill }: { skill: number }) {
  return <span className={styles.orb} role="img" aria-label={`${skill}번 스킬 봉인`}>
    <svg viewBox="0 0 16 14" aria-hidden="true"><path d="M4.6 6V4.4a3.4 3.4 0 0 1 6.8 0V6" fill="none" stroke="currentColor" strokeWidth="2" /><rect x="2.6" y="6" width="10.8" height="7.4" rx="1" fill="currentColor" /></svg>
    <b aria-hidden="true">{skill}</b>
  </span>;
}

export function HazardIcon({ name, size }: { name: string; size: number }) {
  return name === zombieBombHazard
    ? <Image className={styles.hazard} src="/brand/zombie-survival/hazard-bomb.webp" alt={`위험 요소 ${name}`} title={name} width={size} height={size} style={{ width: size, height: size }} unoptimized />
    : <span className={styles.hazard} style={{ width: size, height: size }} role="img" aria-label={`위험 요소 ${name}`} title={name}><TriangleAlert size={size * 0.6} aria-hidden="true" /></span>;
}

export function BanPortrait({ ban }: { ban: PvpRestrictionCharacter }) {
  const trait = findPvpTrait(ban.id);
  const { imageUrl, fallbackUrl } = trait ? { imageUrl: trait.src, fallbackUrl: undefined } : getPvpRestrictionPortrait(ban, pvpCatalogOptions);
  return imageUrl ? <Image className={styles.portrait} data-trait={trait ? '' : undefined} src={imageUrl} data-fallback={fallbackUrl} alt={`금지 ${ban.name}`} title={ban.name} width={36} height={36} unoptimized onError={portraitFallback} />
    : <span className={styles.portrait} title={ban.name}>{ban.name.slice(0, 2)}</span>;
}
