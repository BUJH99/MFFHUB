import Image from '@/components/ui/MffImage';
import { Shirt, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { obeliskOptionFor } from '@/lib/ctpInventory';
import { ctpBaseOptions, ctpGradeOptions, odinBlessingOptions, tierIconOptions, uniformRankOptions } from '@/lib/myCharacterBuild';
import { tallyTotal, type LedgerTally, type tallyLedger } from '@/lib/myCharacterLedger';
import styles from './MyCharactersSummary.module.css';

type Item = { key: string; label: string; count: number; icon: ReactNode };

const asset = (src: string, size = 24) => <Image src={src} alt="" width={size} height={size} unoptimized />;
const artifactStars = [6, 5, 4, 3, 2, 1] as const;
const starIcon = (star: number | string) => <span className={styles.star}>{asset('/mff-assets/tier/tier-1.webp', 28)}<b>{star}</b></span>;
const shirt = (color: string) => <Shirt size={21} color={color} fill={color} fillOpacity={.18} aria-hidden="true" />;
const [normalRank, ...higherRanks] = uniformRankOptions;
const mythicRank = higherRanks[higherRanks.length - 1];
const middleRanks = higherRanks.slice(0, -1);

/** Kinds somebody has, most used first; equal counts keep the catalog order. */
const used = (items: Item[]) => items.filter((item) => item.count).sort((a, b) => b.count - a.count);

function Group({ label, icon, total, unit, note, items, wide }: { label: string; icon: ReactNode; total: number; unit?: string; note?: string; items: Item[]; wide?: boolean }) {
  return <section className={styles.group} data-wide={wide} aria-label={label}>
    <h3>{icon}<span>{label}</span><strong>{total}</strong>{unit ? <small>{unit}</small> : null}{note ? <small className={styles.note}>{note}</small> : null}</h3>
    {items.length ? <ul>{items.map((item) => <li key={item.key} title={`${item.label} ${item.count}`} data-empty={!item.count || undefined}>{item.icon}<span className="sr-only">{item.label}</span><b>{item.count}</b></li>)}</ul> : null}
  </section>;
}

/** Owned characters broken down by tier, artifact stars, uniform rank, blessing and CTP. */
export function MyCharactersSummary({ id, owned, total, uniformTotal, tally, open }: { id: string; owned: number; total: number; uniformTotal: number; tally: ReturnType<typeof tallyLedger>; open: boolean }) {
  const of = (counts: LedgerTally, key: string | number) => counts[key] ?? 0;
  const middleUniforms = middleRanks.reduce((sum, rank) => sum + of(tally.uniforms, rank.value), 0);
  const grades = [...ctpGradeOptions].reverse().filter((grade) => grade.value !== 'normal' && of(tally.ctpGrades, grade.value)).map((grade) => `${grade.label} ${of(tally.ctpGrades, grade.value)}`).join(' · ');

  return <div id={id} className={styles.summary} data-open={open || undefined} data-testid="my-character-summary">
    <Group label="보유" icon={<UsersRound size={18} aria-hidden="true" />} total={owned} unit={`/ ${total}`}
      items={[...tierIconOptions].reverse().map((tier) => ({ key: tier.value, label: tier.label, count: of(tally.tiers, tier.value), icon: asset(tier.iconSrc) }))} />
    <Group label="아티팩트" icon={asset('/mff-assets/sheets/items/selector-6-star-artifact.png', 22)} total={tallyTotal(tally.artifacts)}
      items={[
        ...artifactStars.filter((star) => star >= 3 || of(tally.artifacts, star)).map((star) => ({ key: String(star), label: `${star}성`, count: of(tally.artifacts, star), icon: starIcon(star) })),
        ...(of(tally.artifacts, 0) ? [{ key: '0', label: '성급 미입력', count: of(tally.artifacts, 0), icon: starIcon('?') }] : []),
      ]} />
    <Group label="유니폼" icon={<Shirt size={18} aria-hidden="true" />} total={tallyTotal(tally.uniforms)} unit={`/ ${uniformTotal}`}
      items={[
        { key: mythicRank.value, label: mythicRank.label, count: of(tally.uniforms, mythicRank.value), icon: <>{shirt(mythicRank.color)}<em>{mythicRank.label}</em></> },
        ...(middleUniforms ? [{ key: 'middle', label: middleRanks.map((rank) => `${rank.label} ${of(tally.uniforms, rank.value)}`).join(' · ') + ' · 합계', count: middleUniforms, icon: <>{shirt(middleRanks[1].color)}<em>중간</em></> }] : []),
        { key: normalRank.value, label: normalRank.label, count: of(tally.uniforms, normalRank.value), icon: <>{shirt(normalRank.color)}<em>{normalRank.label}</em></> },
      ]} />
    <Group wide label="오축" icon={null} total={tallyTotal(tally.blessings)}
      items={used(odinBlessingOptions.flatMap((option) => option.iconSrc ? [{ key: option.value, label: option.label, count: of(tally.blessings, `odin:${option.value}`), icon: asset(option.iconSrc) }] : []))} />
    <Group wide label="CTP" icon={null} total={tallyTotal(tally.ctps)} note={grades}
      items={used(ctpBaseOptions.map((option) => ({ key: option.value, label: obeliskOptionFor(option.value)?.label ?? option.label, count: of(tally.ctps, option.value), icon: option.iconSrc ? asset(option.iconSrc, 26) : null })))} />
  </div>;
}
