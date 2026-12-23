import React, { useId, type CSSProperties, type ReactNode } from 'react';
import type { AccountStatKey } from '@mff-data-hub/account';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { art } from '@/lib/effectParse';
import { emblemEffectIconHtml } from '@/lib/emblemView';
import type { XSwordOptionId } from '@/lib/xSwordEditor';
import accountPage from './AccountPage.module.css';
import styles from './AccountParts.module.css';

type StatId = AccountStatKey | XSwordOptionId;
const resist = 'All Resistances';
/** Stat → the English buff name the emblem icon renderer already draws. */
const buffNames: Partial<Record<StatId, string>> = {
  allBasicAttack: 'All Basic Attacks', physicalAttack: 'Physical Attack', energyAttack: 'Energy Attack', maxHp: 'HP', ignoreDodge: 'Ignore Dodge', dodge: 'Dodge',
  allBasicDefense: 'All Basic Defenses', physicalDefense: 'Physical Defense', energyDefense: 'Energy Defense', recoveryRate: 'Recovery Rate', movementSpeed: 'Movement Speed', instinctAttack: 'Instinct Attack',
  fireResist: resist, coldResist: resist, lightningResist: resist, poisonResist: resist, mindResist: resist, flameResist: resist,
  flameDamage: 'Fire Damage', coldDamage: 'Cold Damage', lightningDamage: 'Lightning Damage', mindDamage: 'Mind Damage',
};
const artNames: Partial<Record<StatId, string>> = {
  cooldownDuration: 'cooldown', ignoreDefense: 'ignDef', criticalRate: 'critRate', criticalDamage: 'critDmg', attackSpeed: 'atkSpd', debuffDuration: 'debuffDur', crowdControlTime: 'debuffDur', pierce: 'pierce', concentration: 'gCrit',
};
function buffName(stat: string) {
  const known = buffNames[stat as StatId];
  if (known) return known;
  const versus = /^damage(DealtTo|ReceivedFrom)(.+?)(Instinct)?$/.exec(stat);
  if (!versus) return undefined;
  const target = versus[2].replace(/([a-z])([A-Z])/g, '$1 $2');
  return versus[1] === 'DealtTo' ? `Basic Damage Dealt to ${target}` : `Decreases Basic Damage Received from ${target}`;
}

export function StatIcon({ stat, buff, size = 24 }: { stat?: string; buff?: string; size?: number }) {
  const id = useId().replace(/\W/g, '');
  const name = buff ?? (stat ? buffName(stat) : undefined);
  return <span className={styles.statIcon} aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: name ? emblemEffectIconHtml(name, size, id) : art(artNames[stat as StatId] ?? 'etc', size, { badge: null, id }) }} />;
}

export type Total = { key: string; label: string; value: string; stat?: string; buff?: string; max?: string };
/** Every non-zero total as an icon; pressing one lights up what it comes from. */
export function Totals({ title, groups, picked, onPick, action }: {
  title: string; groups: { label: string; items: Total[] }[]; picked: string | null; onPick: (key: string | null) => void; action?: ReactNode;
}) {
  const filled = groups.filter((group) => group.items.length);
  if (!filled.length && !action) return null;
  return <section className={styles.totals} aria-label={title}>
    {action ? <header><h2>{title}</h2>{action}</header> : null}
    {filled.map((group) => <div key={group.label} className={styles.totalGroup}><h3>{group.label}</h3><div>{group.items.map((item) =>
      <button key={item.key} type="button" aria-pressed={picked === item.key} onClick={() => onPick(picked === item.key ? null : item.key)}>
        <StatIcon stat={item.stat} buff={item.buff} size={30} /><span><small>{item.label}</small><b>{item.value}{item.max ? <em>/ {item.max}</em> : null}</b></span></button>)}</div></div>)}
  </section>;
}

/** Art-first columns side by side; on a phone the art becomes the tabs of the one open column. */
export function Rack({ label, items, picked, onPick, wide }: {
  label: string; items: { key: string; name: string; thumb: ReactNode; node: ReactNode; style?: CSSProperties; testId?: string }[]; picked: number; onPick: (index: number) => void; wide?: boolean;
}) {
  return <div className={styles.rack} style={{ '--columns': items.length } as CSSProperties} data-wide={wide || undefined}>
    <nav className={styles.rackTabs} aria-label={`${label} 선택`}>{items.map((item, index) => <button key={item.key} type="button" aria-label={item.name} aria-pressed={index === picked} style={item.style} onClick={() => onPick(index)}>{item.thumb}</button>)}</nav>
    <ol aria-label={label}>{items.map((item, index) => <li key={item.key} aria-label={item.name} data-testid={item.testId} data-open={index === picked || undefined} style={item.style}>{item.node}</li>)}</ol>
  </div>;
}

/** One stat line inside a rack column: lit when the picked total comes from it, faded otherwise. */
export function rackRow(picked: string | null, matches: boolean) {
  return { className: styles.row, 'data-lit': (picked && matches) || undefined, 'data-dim': (picked && !matches) || undefined };
}
export const rackRows = styles.rows;

export function ResetDialog({ id, title, description, onConfirm, onClose }: { id: string; title: string; description: string; onConfirm: () => void; onClose: () => void }) {
  return <ConfirmDialog titleId={`${id}-title`} descriptionId={`${id}-description`} title={title} description={description} dismissOnBackdrop
    classNames={{ dialog: accountPage.dialog, actions: accountPage.dialogActions, cancel: '', confirm: accountPage.dialogConfirm, error: accountPage.error }} onConfirm={onConfirm} onClose={onClose} />;
}
