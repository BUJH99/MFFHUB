import Image from '@/components/ui/MffImage';
import type { MffAttributeIcon } from '@/lib/mffAttributeIcons';
import type { CharacterTraitGroup } from '@/lib/myCharacterLedger';
import styles from './CharacterTraits.module.css';

/** The name with type, species, gender and side underneath; `note` follows the icons. */
export function CharacterNameTraits({ name, basics, note }: { name: string; basics: CharacterTraitGroup[]; note?: string }) {
  return <span className={styles.identity}>
    <strong title={name}>{name}</strong>
    <span className={styles.basics}>{basics.flatMap((group) => group.icons.map((icon) =>
      <Image key={`${group.key}:${icon.key}`} src={icon.src} alt={icon.label} title={`${group.label} · ${icon.label}`} width={16} height={16} unoptimized />))}
      {note ? <small title={note}>{note}</small> : null}</span>
  </span>;
}

export function AbilityTraits({ icons, className = '' }: { icons: MffAttributeIcon[]; className?: string }) {
  return <span className={`${styles.abilities} ${className}`}>{icons.map((icon) =>
    <Image key={icon.key} src={icon.src} alt={icon.label} title={`능력 · ${icon.label}`} width={21} height={21} unoptimized />)}</span>;
}

export function InstinctTrait({ icon, className = '' }: { icon?: MffAttributeIcon; className?: string }) {
  return <span className={`${styles.instinct} ${className}`} title={icon ? `천성 · ${icon.label}` : undefined}>{icon ? <>
    <Image src={icon.src} alt={icon.label} width={22} height={22} unoptimized /><small aria-hidden="true">{icon.label}</small></> : null}</span>;
}
