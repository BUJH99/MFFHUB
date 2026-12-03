'use client';

import { Layers3 } from 'lucide-react';
import { catalogCharacters } from '@mff-data-hub/data';
import { useMemo } from 'react';
import { BADGE, BADGE_LABEL } from '@/lib/effectArt';
import { coverage } from '@/lib/effectParse';
import { EffectArt, EffectChip, EffectTile, SkillCondition, SkillEffects, effectCategories, effectLabel, parseSkillLine } from './EffectIcons';
import styles from './EffectIconReference.module.css';

const badgeExamples = Object.keys(BADGE_LABEL).map((badge) => ({
  badge,
  label: BADGE_LABEL[badge as keyof typeof BADGE_LABEL],
  keys: Object.entries(BADGE).filter(([, type]) => type === badge).map(([key]) => key).slice(0, 3),
}));
const example = parseSkillLine('Skilled Assassin | Target: Self | Activation: 30% chance when attacking | Increases all Basic Attacks by 45% | Cooldown 5s');

export function EffectIconReference() {
  const conversion = useMemo(() => coverage(catalogCharacters), []);
  return <div className={styles.reference} aria-label="효과 아이콘">
    <header><span><Layers3 size={24} aria-hidden="true" /></span><h3>효과 아이콘</h3>
      <dl className={styles.metrics}><div><dt>효과 문장</dt><dd>{conversion.total.toLocaleString('ko-KR')}</dd></div>
        <div><dt>효과 아이콘</dt><dd>{effectCategories.reduce((count, category) => count + category.effects.length, 0)}종</dd></div>
        <div><dt>자동 변환</dt><dd>{conversion.pct}%</dd></div></dl></header>
    <section><h4>물리 vs 에너지</h4><div className={styles.attack}>{['phys', 'energy', 'allAtk'].map((key, index) => <article key={key}>
      <EffectArt effectKey={key} size={35} /><strong>{effectLabel(key)}</strong><span>{['주먹', '마법봉', '주먹과 마법봉'][index]}</span>
      <div><EffectChip effect={{ key, v: [60, 45, 40][index] }} /><EffectArt effectKey={key} size={19} mono /></div>
    </article>)}</div></section>
    <section><h4>피해 증가 계열</h4><div className={styles.catalog}>{['skill', 'boss', 'faction', 'bonus', 'chain', 'vsDebuff'].map((key) => {
      const available = effectCategories.some((category) => category.effects.includes(key));
      return available ? <span key={key}><EffectTile effectKey={key} size={28} />{effectLabel(key)}</span> : null;
    })}</div></section>
    <section><h4>배지 규칙</h4><div className={styles.badges}>{badgeExamples.map(({ badge, label, keys }) => <div key={badge}>
      <strong>{label}</strong><div>{keys.map((key) => <span key={key} title={effectLabel(key)}><EffectTile effectKey={key} size={28} /></span>)}</div>
    </div>)}</div></section>
    <section><h4>읽는 법</h4><div className={styles.example}><strong>Skilled Assassin</strong><SkillCondition skill={example} /><SkillEffects skill={example} />
      <div><EffectChip effect={{ key: 'allAtk', v: 45, timed: true }} /><span>모래시계 · 지속 시간</span></div>
      <div><EffectChip effect={{ key: 'allAtk', v: 45, times: 2 }} /><span>×2 · 같은 효과 중복</span></div>
    </div></section>
    <div className={styles.groups}>{effectCategories.map(({ key, label, effects }) => effects.length ? <section key={key}><h4>{label} <small>{effects.length}</small></h4>
      <div className={styles.catalog}>{effects.map((effect) => <span key={effect}><EffectTile effectKey={effect} size={26} />{effectLabel(effect)}</span>)}</div>
    </section> : null)}</div>
  </div>;
}
