import { Amphora } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { renderArt, type EffectMark } from '@/lib/effectArt';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { shadowlandEffectLabel, type ShadowlandStageInfo } from '@/lib/shadowland';
import type { ShadowlandEffect } from '@mff-data-hub/data/shadowland';
import { shadowlandStageName, type ShadowlandHeroInfo } from './shadowlandHeroes';
import styles from './Shadowland.module.css';

export function HeroPortrait({ hero, size }: { hero: ShadowlandHeroInfo; size: number }) {
  return hero.imageUrl ? <Image src={hero.imageUrl} alt="" width={size} height={size} unoptimized /> : <span className={styles.unknown} aria-hidden="true">?</span>;
}
export function HeroType({ hero }: { hero: ShadowlandHeroInfo }) {
  return hero.type ? <Image className={styles.type} src={hero.type.src} alt="" width={20} height={20} unoptimized /> : null;
}

/** The boss, or a question mark for a stage that is unlisted or not picked yet. */
export function StagePortrait({ stage, size }: { stage?: ShadowlandStageInfo; size: number }) {
  return stage?.boss ? <Image src={`/mff-assets/uniforms/${stage.boss.portraitId}.webp`} alt="" width={size} height={size} unoptimized /> : <span className={styles.unknown} aria-hidden="true">?</span>;
}

const attribute = (trait: string) => getMffAttributeIcon(trait === 'Energy' ? 'Energyprojection' : trait);
function Trait({ effect }: { effect: ShadowlandEffect }) {
  const icon = effect.trait ? attribute(effect.trait) : undefined;
  if (!icon) return null;
  const image = <Image src={icon.src} alt="" width={28} height={28} unoptimized />;
  return effect.except ? <span className={styles.except}>{image}</span> : image;
}
function Art({ name, size, mark }: { name: 'reflect' | 'dodge' | 'immune'; size: number; mark?: EffectMark }) {
  return <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: renderArt(name, size, name === 'immune' ? 'imm' : 'def', mark) }} />;
}
const Up = () => <svg className={styles.up} viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M5 .6 9.600 5.800H6.700V9.600H3.300V5.800H.4z" /></svg>;
const Then = () => <svg className={styles.then} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 1l4 4-4 4" /></svg>;

/** `full` also draws what sets the rule off (jar → dodge down); tables show the outcome only. */
function EffectDrawing({ effect, full }: { effect: ShadowlandEffect; full: boolean }) {
  const size = full ? 30 : 20;
  switch (effect.effect) {
    case 'advantage': return <><Trait effect={effect} /><Up /></>;
    case 'reflect': return <>{full ? <Trait effect={effect} /> : null}<Art name="reflect" size={size} /></>;
    case 'dodge': return <>{full && effect.when ? <><span className={styles.jar}><Amphora aria-hidden="true" /></span><Then /></> : null}<Art name="dodge" size={size} mark={effect.change} /></>;
    case 'immune': return <>{effect.when ? (full ? <><Art name="dodge" size={size} /><Then /></> : null) : <Trait effect={effect} />}<Art name="immune" size={size} /></>;
  }
}

/** With `onExplain` every rule is a button, since a phone shows no tooltip. */
export function StageEffects({ stage, onExplain }: { stage?: ShadowlandStageInfo; onExplain?: (label: string) => void }) {
  return stage?.effects.map((effect, index) => {
    const label = shadowlandEffectLabel(effect);
    return onExplain
      ? <button key={index} type="button" className={styles.effect} data-full title={label} aria-label={label} onClick={() => onExplain(label)}><EffectDrawing effect={effect} full /></button>
      : <span key={index} className={styles.effect} role="img" title={label} aria-label={label}><EffectDrawing effect={effect} full={false} /></span>;
  });
}

export function AdvantageMark({ effect }: { effect: ShadowlandEffect }) {
  return <span className={styles.effect} aria-hidden="true"><Trait effect={effect} /><Up /></span>;
}

/** The one rule that tells two stages of the same boss apart in the rail. */
export function StageBadge({ stage }: { stage: ShadowlandStageInfo }) {
  // A boss with several rules shows the last one that is not a plain advantage: 로켓 라쿤 turns immune when it dodges.
  const effect = stage.effects.filter((item) => item.effect !== 'advantage').at(-1) ?? stage.effects[0];
  if (!effect) return null;
  return <em className={styles.badge} aria-hidden="true">{effect.effect === 'advantage' || effect.trait === 'Poison' ? <Trait effect={effect} /> : <Art name={effect.effect} size={20} mark={effect.change} />}</em>;
}

export const stageTitle = (stage: ShadowlandStageInfo) => [shadowlandStageName(stage), ...stage.effects.map(shadowlandEffectLabel)].join(' · ');
