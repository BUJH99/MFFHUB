'use client';

import React, { useId, useState, type CSSProperties } from 'react';
import { CircleHelp, Lock, Plus, X } from 'lucide-react';
import { getTeamUpLevelEffect, getTeamUpTheme, teamUpLevelEffects, teamUpOptionDefinitions, type TeamUpOptionId } from '@mff-data-hub/account';
import { catalogCharacters } from '@mff-data-hub/data';
import { characters } from '@/lib/data';
import { teamUpMaxOptionLevel, type EditableTeamUpCollection } from '@/lib/teamUpEditor';
import { useModalDialog } from '@/lib/useModalDialog';
import Image from '@/components/ui/MffImage';
import { CardSelect } from '@/components/ui/CardSelect';
import { Segment, Stepper } from '@/components/ui/Controls';
import { AccountSectionHeader } from './AccountSectionHeader';
import accountPage from './AccountPage.module.css';
import styles from './TeamUpCollectionPanel.module.css';

type Props = {
  collections: EditableTeamUpCollection[];
  onCollectionLevelChange: (collectionIndex: number, collectionLevel: number) => void;
  onOptionLevelChange: (collectionIndex: number, optionLevel: number) => void;
  onOptionChange: (collectionIndex: number, optionIndex: number, optionId: TeamUpOptionId | null) => void;
};
type Hero = { name: string; imageUrl: string };
type Sort = 'base' | 'level';

const accents: Record<string, string> = {
  'midnight-suns': '#2563eb', 'sinister-six': '#e34444', 'x-force': '#0796a8', guardians: '#e08a00',
  'avengers-part-1': '#6557eb', symbiote: '#4b5563', defenders: '#c62828', 'fantastic-four': '#1884d6',
};
const maxLevel = teamUpLevelEffects.length;
const milestones = teamUpLevelEffects.filter((effect) => effect.pierceIncrease > 0);
const isMilestone = (level: number) => milestones.some((effect) => effect.level === level);
const optionById = new Map(teamUpOptionDefinitions.map((option) => [option.id as string, option]));
const shortNames: Record<string, string> = { 'max-hp': 'HP', 'basic-damage': '기본피해' };
const optionShort = (id: string) => shortNames[id] ?? optionById.get(id)?.shortLabel ?? '';
const optionName = (label: string) => label.replace('스킬 재사용 시간 감소', '쿨타임').replace('추가 관통 피해', '관통').replace('최대 생명력', 'HP').replace('받는 피해 감소', '피해 감소');
const lockValue = 'lock';

const heroKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
const heroes = new Map<string, Hero>();
for (const { id, name, imageUrl } of catalogCharacters) for (const key of [id, name]) heroes.set(heroKey(key), { name, imageUrl });
for (const { id, slug, name, portraitUrl } of characters) for (const key of [id, slug, name]) heroes.set(heroKey(key), { name, imageUrl: portraitUrl });

export function summarizeTeamUps(collections: EditableTeamUpCollection[]) {
  return {
    level: collections.reduce((sum, team) => sum + team.collectionLevel, 0), maxLevel: collections.length * maxLevel,
    options: collections.reduce((sum, team) => sum + team.optionLevel, 0), maxOptions: collections.length * teamUpMaxOptionLevel,
  };
}

/** Row order for a sort; `level` puts the furthest team first and keeps ties in their saved order. */
export function orderTeamUps(collections: EditableTeamUpCollection[], sort: Sort) {
  const order = collections.map((_, index) => index);
  return sort === 'base' ? order : order.sort((a, b) => collections[b].collectionLevel - collections[a].collectionLevel || collections[b].optionLevel - collections[a].optionLevel || a - b);
}

function TeamUpGuide({ onClose }: { onClose: () => void }) {
  const dialogRef = useModalDialog();
  const titleId = useId();
  return <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} onCancel={onClose} onClose={(event) => { if (!event.currentTarget.open) onClose(); }}>
    <header><h2 id={titleId}>팀업 가이드</h2><button type="button" className={accountPage.iconButton} aria-label="닫기" onClick={onClose}><X size={17} aria-hidden="true" /></button></header>
    <h3>컬렉션 레벨 → 팀 멤버 공격력·관통</h3>
    <table><thead><tr><th scope="col">레벨</th><th scope="col">모든 공격력</th><th scope="col">관통</th></tr></thead>
      <tbody>{teamUpLevelEffects.map((effect) => <tr key={effect.level}><th scope="row">{effect.level}</th><td>+{effect.allBasicAttack}%</td><td>+{effect.pierce}%</td></tr>)}</tbody></table>
    <h3>옵션 슬롯</h3>
    <ul><li>컬렉션 레벨과 별도로 해금</li><li>한 팀 안에서 같은 옵션 중복 불가</li><li>슬롯을 잠그면 그 뒤 슬롯의 옵션도 해제</li></ul>
  </dialog>;
}

export function TeamUpCollectionPanel({ collections, onCollectionLevelChange, onOptionLevelChange, onOptionChange }: Props) {
  const headingId = useId();
  const [lit, setLit] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('base');
  // Sorted when the order is chosen, so a row never jumps away while its level is edited.
  const [order, setOrder] = useState(() => orderTeamUps(collections, 'base'));
  const [guide, setGuide] = useState(false);
  const total = summarizeTeamUps(collections);
  const used = new Set(collections.flatMap((team) => team.selectedOptions.slice(0, team.optionLevel)));

  return <section className={accountPage.surface} data-testid="account-team-up-page" aria-labelledby={headingId}>
    <AccountSectionHeader headingId={headingId} headingLevel={1} icon="team" title="팀업"
      action={<><Segment label="정렬" value={sort} options={[['base', '기본순'], ['level', '진행순']]} onChange={(next) => { setSort(next); setOrder(orderTeamUps(collections, next)); }} />
        <button type="button" aria-label="팀업 가이드" title="팀업 가이드" onClick={() => setGuide(true)}><CircleHelp size={16} aria-hidden="true" /></button></>}
      primary={{ label: '컬렉션 레벨', value: total.level, suffix: `/ ${total.maxLevel}`, testId: 'teamup-total-collection-level' }}
      secondary={[{ label: '해금 옵션', value: total.options, suffix: `/ ${total.maxOptions}`, testId: 'teamup-unlocked-options' }]} />
    {used.size > (used.has(null) ? 1 : 0) ? <div className={styles.legend} role="group" aria-label="옵션 찾기">{teamUpOptionDefinitions.filter((option) => used.has(option.id)).map((option) =>
      <button key={option.id} type="button" aria-pressed={lit === option.id} onClick={() => setLit(lit === option.id ? null : option.id)}>{optionName(option.label)}</button>)}</div> : null}
    <section className={styles.board} aria-label="팀업 진행 비교">
      <div className={styles.axis} aria-hidden="true"><span /><span>레벨</span>
        <div className={styles.scale}>{teamUpLevelEffects.map(({ level }) => <b key={level} data-mark={isMilestone(level) || undefined}>{level}</b>)}
          <small>관통</small>{milestones.map((effect) => <small key={effect.level} style={{ gridColumn: effect.level }}>{effect.pierce}%</small>)}</div>
        <span>모든 공격력</span><span>관통</span><span>옵션</span></div>
      <ol>{order.map((index) => {
        const team = collections[index], theme = team && getTeamUpTheme(team.themeId);
        if (!theme) return null;
        const effect = getTeamUpLevelEffect(team.collectionLevel), attack = effect?.allBasicAttack ?? 0, pierce = effect?.pierce ?? 0;
        const setLevel = (level: number) => onCollectionLevelChange(index, level);
        return <li key={team.themeId} className={styles.team} style={{ '--tone': accents[team.themeId] } as CSSProperties} data-empty={(!team.collectionLevel && !team.optionLevel) || undefined}>
          <div className={styles.who}><h2>{theme.name}</h2><div className={styles.faces}>{theme.targetHeroIds.map((id, at) => {
            const name = theme.targetHeroes[at] ?? id, hero = heroes.get(heroKey(id)) ?? heroes.get(heroKey(name)) ?? { name, imageUrl: '/icon.svg' };
            return <Image key={`${id}-${at}`} src={hero.imageUrl} alt={hero.name} title={hero.name} width={28} height={28} loading="lazy" unoptimized />;
          })}</div></div>
          <Stepper label={`${theme.name} 컬렉션 레벨`} value={team.collectionLevel} max={maxLevel} onChange={setLevel} />
          <div className={styles.track} role="group" aria-label={`${theme.name} 레벨 ${team.collectionLevel}/${maxLevel}`}>{teamUpLevelEffects.map((step) =>
            <button key={step.level} type="button" data-on={step.level <= team.collectionLevel || undefined} data-mark={isMilestone(step.level) || undefined} aria-label={`${theme.name} Lv.${step.level}`}
              title={`Lv.${step.level} · 모든 공격력 +${step.allBasicAttack}% · 관통 +${step.pierce}%`} onClick={() => setLevel(team.collectionLevel === step.level ? step.level - 1 : step.level)} />)}</div>
          <b className={styles.gain} data-label="모든 공격력" data-zero={!attack || undefined}>+{attack}%</b>
          <b className={styles.gain} data-label="관통" data-zero={!pierce || undefined}>+{pierce}%</b>
          <div className={styles.options}>{Array.from({ length: teamUpMaxOptionLevel }, (_, at) => {
            const id = team.selectedOptions[at] ?? null, name = `${theme.name} 옵션 ${at + 1}`;
            if (at >= team.optionLevel) return <button key={at} type="button" className={styles.lock} data-next={at === team.optionLevel || undefined} title={`${at + 1}번 슬롯까지 해금`} aria-label={`${name} 해금`} onClick={() => onOptionLevelChange(index, at + 1)}><Lock size={13} aria-hidden="true" /></button>;
            return <span key={at} className={styles.option} data-lit={(lit && lit === id) || undefined} data-dim={(lit && lit !== id) || undefined} title={id ? optionById.get(id)?.label : '옵션 선택'}>
              <CardSelect variant="icon" label={name} menuMinWidth={210} value={id ?? ''} fallbackIcon={<Plus size={15} aria-hidden="true" />} renderOptionIcon={(option) => optionById.has(option.value) ? <em className={styles.optionName}>{optionShort(option.value)}</em> : null}
                options={[{ value: '', label: '비움' }, ...teamUpOptionDefinitions.map((option) => ({ value: option.id, label: option.label, disabled: option.id !== id && team.selectedOptions.includes(option.id) })), { value: lockValue, label: `${at + 1}번 슬롯부터 잠금` }]}
                onChange={(next) => { if (next === lockValue) onOptionLevelChange(index, at); else onOptionChange(index, at, (next || null) as TeamUpOptionId | null); }} /></span>;
          })}</div>
        </li>;
      })}</ol>
    </section>
    {guide ? <TeamUpGuide onClose={() => setGuide(false)} /> : null}
  </section>;
}
