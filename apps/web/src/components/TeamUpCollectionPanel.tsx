'use client';

import { characters } from '@/lib/data';
import { clampTeamUpLevel, clampTeamUpOptionLevel, type EditableTeamUpCollection } from '@/lib/teamUpEditor';
import { getTeamUpLevelEffect, getTeamUpTheme, teamUpLevelEffects, teamUpOptionDefinitions, type TeamUpOptionId } from '@mff-data-hub/account';
import { catalogCharacters } from '@mff-data-hub/data';
import { ArrowLeft, ChevronRight, CircleHelp, LockKeyhole, Minus, Plus, X } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { AccountSectionHeader } from './AccountSectionHeader';
import accountPage from './AccountPage.module.css';
import { TeamUpOptionPicker } from './TeamUpOptionPicker';
import { useModalDialog } from '@/lib/useModalDialog';
import styles from './TeamUpCollectionPanel.module.css';

type TeamUpCollectionPanelProps = {
  collections: EditableTeamUpCollection[];
  onCollectionLevelChange: (collectionIndex: number, collectionLevel: number) => void;
  onOptionLevelChange: (collectionIndex: number, optionLevel: number) => void;
  onOptionChange: (collectionIndex: number, optionIndex: number, optionId: TeamUpOptionId | null) => void;
};

type TeamUpTab = 'runway' | 'options';
type TeamUpDialogKind = 'guide' | 'effects';
type TeamUpHero = { name: string; imageUrl: string };

const teamUpDescriptions: Record<string, string> = {
  'midnight-suns': '어둠에 맞서는 영웅들.\n밤이 깊어질수록 강해지는 팀.',
  'sinister-six': '강력한 적들이 하나로 뭉쳤다.\n여섯 악당의 이름을 잇는 팀.',
  'x-force': '변화를 두려워하지 않는 전사들.\n더 나은 미래를 위해 싸운다.',
  guardians: '서로 다른 별에서 모인 동료들.\n은하계를 지키는 하나의 팀.',
  'avengers-part-1': '혼자 할 수 없는 일도 함께라면.\n지구를 지키는 영웅들의 연합.',
  symbiote: '공생으로 연결된 강력한 존재들.\n한계를 넘어서는 새로운 힘.',
  defenders: '각자의 방식으로 세상을 지킨다.\n함께할 때 더 강한 수호자들.',
  'fantastic-four': '새로운 가능성을 향한 도전.\n함께라서 더욱 특별한 영웅들.',
};

/** Rail colour per team, taken from the dominant colour of each team logo. */
const teamUpAccents: Record<string, string> = {
  'midnight-suns': '#2563eb',
  'sinister-six': '#e34444',
  'x-force': '#0796a8',
  guardians: '#f59e0b',
  'avengers-part-1': '#6557eb',
  symbiote: '#626b7b',
  defenders: '#dc2626',
  'fantastic-four': '#1884d6',
};

const milestoneEffects = teamUpLevelEffects.filter((effect) => effect.pierceIncrease > 0);
const runwayLevels = [0, ...milestoneEffects.map((effect) => effect.level)];
const optionById = new Map(teamUpOptionDefinitions.map((option) => [option.id, option]));
const optionSlots = Array.from({ length: 10 }, (_, index) => index);
const tabs: Array<{ id: TeamUpTab; label: string }> = [
  { id: 'runway', label: '마일스톤' },
  { id: 'options', label: '옵션 설정' },
];

function getTeamUpHeaderSummary(collections: EditableTeamUpCollection[]) {
  let collectionLevel = 0;
  let unlockedOptions = 0;
  for (const collection of collections) {
    collectionLevel += collection.collectionLevel;
    unlockedOptions += collection.optionLevel;
  }
  return {
    collectionCount: collections.length,
    collectionLevel,
    maximumCollectionLevel: collections.length * 18,
    unlockedOptions,
    maximumOptions: collections.length * 10,
  };
}

function normalizeHeroKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
}

const appCharacterByTeamUpKey = new Map<string, TeamUpHero>();
for (const character of characters) {
  const hero = { name: character.name, imageUrl: character.portraitUrl };
  appCharacterByTeamUpKey.set(normalizeHeroKey(character.id), hero);
  appCharacterByTeamUpKey.set(normalizeHeroKey(character.slug), hero);
  appCharacterByTeamUpKey.set(normalizeHeroKey(character.name), hero);
}

const catalogCharacterByTeamUpKey = new Map<string, TeamUpHero>();
for (const character of catalogCharacters) {
  const hero = { name: character.name, imageUrl: character.imageUrl };
  catalogCharacterByTeamUpKey.set(normalizeHeroKey(character.id), hero);
  catalogCharacterByTeamUpKey.set(normalizeHeroKey(character.name), hero);
}

function getTeamUpHeroIcon(heroId: string, heroName?: string): TeamUpHero {
  const idKey = normalizeHeroKey(heroId);
  const nameKey = normalizeHeroKey(heroName ?? heroId);
  return appCharacterByTeamUpKey.get(idKey)
    ?? appCharacterByTeamUpKey.get(nameKey)
    ?? catalogCharacterByTeamUpKey.get(idKey)
    ?? catalogCharacterByTeamUpKey.get(nameKey)
    ?? { name: heroName ?? heroId, imageUrl: '/icon.svg' };
}

// Milestones have equal visual spacing; interpolate levels within their actual intervals.
function runwayPosition(value: number) {
  const level = clampTeamUpLevel(value);
  if (level === 18) return 100;
  const segment = runwayLevels.findIndex((start, index) => level >= start && level < runwayLevels[index + 1]);
  const start = runwayLevels[segment];
  const end = runwayLevels[segment + 1];
  return ((segment + (level - start) / (end - start)) / (runwayLevels.length - 1)) * 100;
}

function HeroPortrait({ hero, size }: { hero: TeamUpHero; size: 'row' | 'member' }) {
  return (
    <span className={styles.hero} data-size={size} title={hero.name}>
      <Image src={hero.imageUrl} alt={size === 'member' ? '' : hero.name} fill sizes={size === 'member' ? '56px' : '24px'} unoptimized />
    </span>
  );
}

function LevelStepper({ label, value, max, onChange }: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className={styles.levelBox}>
      <div className={styles.levelTop}>
        <span className={styles.levelLabel}>{label}</span>
        <span className={styles.stepButtons} role="group" aria-label={`${label} 조절`}>
          <button type="button" className={accountPage.iconButton} aria-label={`${label} 낮추기`} disabled={value <= 0} onClick={() => onChange(value - 1)}><Minus size={14} aria-hidden="true" /></button>
          <button type="button" className={accountPage.iconButton} aria-label={`${label} 올리기`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={14} aria-hidden="true" /></button>
        </span>
      </div>
      <label className={styles.levelValue}>
        <span aria-hidden="true">Lv.</span>
        <input aria-label={label} type="number" inputMode="numeric" min={0} max={max} step={1} value={value} onChange={(event) => onChange(Number(event.target.value))} />
        <span className={styles.levelMax} aria-hidden="true">/ {max}</span>
      </label>
    </div>
  );
}

function CollectionRail({ level }: { level: number }) {
  return (
    <span className={styles.collectionRail} role="progressbar" aria-label="컬렉션 레벨 진행" aria-valuemin={0} aria-valuemax={18} aria-valuenow={level} style={{ '--team-progress': `${runwayPosition(level)}%` } as CSSProperties}>
      <span className={styles.railTrack}><span className={styles.railFill} /></span>
      <span className={styles.railDots} aria-hidden="true">
        {runwayLevels.map((milestone) => <span key={milestone} data-complete={milestone > 0 && level >= milestone} />)}
      </span>
    </span>
  );
}

/** All-team option tally: how many collections picked each option, most-used first. */
function OptionSummary({ collections, headingId }: { collections: EditableTeamUpCollection[]; headingId: string }) {
  const counts = new Map<TeamUpOptionId, number>();
  for (const row of collections) for (const optionId of row.selectedOptions.slice(0, row.optionLevel)) if (optionId) counts.set(optionId, (counts.get(optionId) ?? 0) + 1);
  const unlocked = collections.reduce((sum, row) => sum + row.optionLevel, 0);
  const selected = [...counts.values()].reduce((sum, value) => sum + value, 0);
  const summary = teamUpOptionDefinitions.map((option, order) => ({ option, order, count: counts.get(option.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.order - b.order);
  return (
    <section className={`${accountPage.panel} ${styles.optionSummary}`} aria-labelledby={headingId}>
      <div className={accountPage.panelHeading}>
        <h2 id={headingId}>전체 옵션 요약</h2>
        <span className={accountPage.badge}>선택 {selected} / {unlocked}</span>
      </div>
      <ul>{summary.map(({ option, count }) => (
        <li key={option.id} data-empty={count === 0 || undefined} title={option.label}>
          <div><span>{option.label}</span><strong>{count}<small>팀</small></strong></div>
          <span className={styles.summaryBar} aria-hidden="true">{collections.map((row, index) => <i key={row.themeId} data-on={index < count || undefined} />)}</span>
        </li>
      ))}</ul>
    </section>
  );
}

function OptionCells({ collection }: { collection: EditableTeamUpCollection }) {
  return (
    <span className={styles.optionCells} aria-hidden="true">
      {optionSlots.map((slotIndex) => {
        const optionId = collection.selectedOptions[slotIndex];
        const option = optionId ? optionById.get(optionId) : undefined;
        const locked = slotIndex >= collection.optionLevel;
        return <span key={slotIndex} data-state={locked ? 'locked' : option ? 'filled' : 'empty'} title={locked ? `${slotIndex + 1}번: 옵션 레벨 ${slotIndex + 1}에서 해금` : `${slotIndex + 1}번: ${option?.label ?? '비어 있음'}`}>
          {locked ? <LockKeyhole /> : option ? option.shortLabel : <Plus />}
        </span>;
      })}
    </span>
  );
}

function TeamUpDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useModalDialog();
  const titleId = useId();
  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} onCancel={onClose} onClose={(event) => { if (!event.currentTarget.open) onClose(); }}>
      <header className={styles.dialogHeader}><h3 id={titleId}>{title}</h3><button type="button" className={styles.closeButton} aria-label="닫기" onClick={onClose}><X aria-hidden="true" /></button></header>
      <div className={styles.dialogBody}>{children}</div>
    </dialog>
  );
}

export function TeamUpCollectionPanel({ collections, onCollectionLevelChange, onOptionLevelChange, onOptionChange }: TeamUpCollectionPanelProps) {
  const id = useId();
  const rootRef = useRef<HTMLElement>(null);
  const overviewRef = useRef<HTMLElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const [activeTab, setActiveTab] = useState<TeamUpTab>('runway');
  const [selectedThemeId, setSelectedThemeId] = useState('x-force');
  const [dialog, setDialog] = useState<TeamUpDialogKind | null>(null);
  const requestedIndex = collections.findIndex((collection) => collection.themeId === selectedThemeId);
  const collectionIndex = requestedIndex >= 0 ? requestedIndex : 0;
  const collection = collections[collectionIndex];
  const theme = collection ? getTeamUpTheme(collection.themeId) : undefined;
  const heroes = theme?.targetHeroIds.map((heroId, index) => getTeamUpHeroIcon(heroId, theme.targetHeroes[index])) ?? [];
  const effect = getTeamUpLevelEffect(collection?.collectionLevel ?? 0);
  const selectedOptionCount = collection?.selectedOptions.slice(0, collection.optionLevel).filter(Boolean).length ?? 0;
  const headerSummary = getTeamUpHeaderSummary(collections);
  const runway = activeTab === 'runway';

  function scrollToPanel(panel: HTMLElement | null) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      || document.documentElement.dataset.mffMotion === 'reduce';
    panel?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  function selectTeam(themeId: string) {
    setSelectedThemeId(themeId);
    if (rootRef.current && rootRef.current.getBoundingClientRect().width <= 930) {
      requestAnimationFrame(() => {
        scrollToPanel(inspectorRef.current);
        inspectorRef.current?.focus({ preventScroll: true });
      });
    }
  }

  function returnToTeams() {
    scrollToPanel(overviewRef.current);
    overviewRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, tabIndex: number) {
    let nextIndex = tabIndex;
    if (event.key === 'ArrowRight') nextIndex = (tabIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (tabIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    setActiveTab(tabs[nextIndex].id);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  }

  return (
    <section ref={rootRef} className={`${accountPage.surface} ${styles.root}`} data-testid="account-team-up-page" aria-labelledby={`${id}-heading`}>
      <AccountSectionHeader
        headingId={`${id}-heading`}
        headingLevel={1}
        title="팀업"
        icon="team"
        primary={{ label: '누적 컬렉션 레벨', value: headerSummary.collectionLevel, suffix: `/ ${headerSummary.maximumCollectionLevel}`, testId: 'teamup-total-collection-level' }}
        secondary={[
          { label: '팀업 컬렉션', value: headerSummary.collectionCount, testId: 'teamup-collection-count' },
          { label: '해금 옵션', value: headerSummary.unlockedOptions, suffix: `/ ${headerSummary.maximumOptions}`, testId: 'teamup-unlocked-options' },
        ]}
        action={<button type="button" onClick={() => setDialog('guide')} aria-label="팀업 가이드" title="팀업 가이드"><CircleHelp size={16} aria-hidden="true" /></button>}
      />
      <div className={styles.layout}>
        <div className={styles.mainColumn}>
        <section ref={overviewRef} className={`${accountPage.panel} ${styles.overview}`} aria-labelledby={`${id}-collections`}>
          <div className={accountPage.panelHeading}>
            <h2 id={`${id}-collections`}>팀 컬렉션</h2>
            <span className={accountPage.badge}>{collections.length}</span>
            <div className={`${accountPage.segmented} ${styles.tabs}`} role="tablist" aria-label="팀업 보기">
              {tabs.map((tab, tabIndex) => (
                <button key={tab.id} id={`${id}-tab-${tab.id}`} type="button" role="tab" aria-selected={activeTab === tab.id} aria-controls={`${id}-panel-${tab.id}`} tabIndex={activeTab === tab.id ? 0 : -1} onClick={() => setActiveTab(tab.id)} onKeyDown={(event) => handleTabKey(event, tabIndex)}>{tab.label}</button>
              ))}
            </div>
          </div>
          <div id={`${id}-panel-${activeTab}`} role="tabpanel" aria-labelledby={`${id}-tab-${activeTab}`} className={styles.listPanel}>
            <div className={styles.columnHeader} aria-hidden="true">
              <span>컬렉션</span><span>멤버</span><span>{runway ? '레벨' : '옵션 레벨'}</span>
              {runway ? (
                <span className={styles.axis}>
                  {runwayLevels.map((level) => <span key={level}><strong>Lv.{level}</strong><small>{level > 0 ? `${level === 6 ? '관통 ' : ''}+${getTeamUpLevelEffect(level)?.pierce ?? 0}%` : ''}</small></span>)}
                </span>
              ) : (
                <span className={styles.slotAxis}>{optionSlots.map((slotIndex) => <span key={slotIndex}>{slotIndex + 1}</span>)}</span>
              )}
            </div>
            <ol className={styles.teamList} aria-label="팀 컬렉션 선택">
              {collections.map((row, originalIndex) => {
                const rowTheme = getTeamUpTheme(row.themeId);
                if (!rowTheme) return null;
                const selected = originalIndex === collectionIndex;
                const rowHeroes = rowTheme.targetHeroIds.map((heroId, index) => getTeamUpHeroIcon(heroId, rowTheme.targetHeroes[index]));
                const level = runway ? row.collectionLevel : row.optionLevel;
                return (
                  <li key={row.themeId}>
                    <button type="button" className={styles.teamRow} data-selected={selected} aria-pressed={selected} aria-label={`${rowTheme.name} 선택, 컬렉션 레벨 ${row.collectionLevel}, 옵션 레벨 ${row.optionLevel}, 멤버 ${rowHeroes.length}명`} aria-controls={`${id}-inspector`} onClick={() => selectTeam(row.themeId)} style={{ '--team-accent': teamUpAccents[row.themeId] } as CSSProperties}>
                      <span className={styles.teamLogo}><Image src={rowTheme.iconImageUrl} alt="" width={104} height={32} unoptimized /></span>
                      <span className={styles.rowHeroes}>{rowHeroes.map((hero, index) => <HeroPortrait key={`${row.themeId}-${index}`} hero={hero} size="row" />)}</span>
                      <span className={styles.rowLevel} data-zero={level === 0}>Lv. {level}<small> /{runway ? 18 : 10}</small></span>
                      {runway ? <CollectionRail level={row.collectionLevel} /> : <OptionCells collection={row} />}
                    </button>
                  </li>
                );
              })}
            </ol>
            {!collections.length ? <p className={styles.emptyState}>표시할 팀 컬렉션 없음</p> : null}
          </div>
        </section>
        {!runway ? <OptionSummary collections={collections} headingId={`${id}-option-total`} /> : null}
        </div>
        {collection && theme ? (
          <aside ref={inspectorRef} id={`${id}-inspector`} className={`${accountPage.panel} ${styles.inspector}`} tabIndex={-1} aria-labelledby={`${id}-inspector-title`}>
            <button type="button" className={styles.mobileBack} onClick={returnToTeams} aria-label="팀 컬렉션 목록으로 돌아가기"><ArrowLeft aria-hidden="true" />팀 목록</button>
            <header className={styles.inspectorHeader}>
              <span className={styles.inspectorLogo}><Image src={theme.iconImageUrl} alt="" width={80} height={34} unoptimized /></span>
              <div>
                <h2 id={`${id}-inspector-title`}>{theme.name}</h2>
                <p>{(teamUpDescriptions[theme.id] ?? '함께 성장하는 팀 컬렉션.').split('\n')[0]}</p>
              </div>
            </header>
            {runway ? (
              <>
                <section className={styles.box} aria-label="컬렉션 레벨">
                  <LevelStepper label="컬렉션 레벨" value={collection.collectionLevel} max={18} onChange={(value) => onCollectionLevelChange(collectionIndex, clampTeamUpLevel(value))} />
                  <dl className={styles.effectStats}>
                    <div><dt>모든 공격력</dt><dd>+{effect?.allBasicAttack ?? 0}%</dd></div>
                    <div><dt>관통</dt><dd>+{effect?.pierce ?? 0}%</dd></div>
                  </dl>
                </section>
                <section className={styles.members} aria-labelledby={`${id}-members-label`}>
                  <div className={styles.sectionHeading}><h3 id={`${id}-members-label`}>팀업 멤버</h3><span className={accountPage.badge}>{heroes.length}</span></div>
                  <ul className={styles.memberGrid}>
                    {heroes.map((hero, index) => <li key={`${theme.id}-${index}`}><HeroPortrait hero={hero} size="member" /><span>{hero.name}</span></li>)}
                  </ul>
                </section>
                <section className={styles.box} aria-labelledby={`${id}-option-summary`}>
                  <div className={styles.levelTop}>
                    <h3 id={`${id}-option-summary`} className={styles.levelLabel}>옵션 레벨</h3>
                    <strong className={styles.inlineLevel}>{collection.optionLevel}<span> / 10</span></strong>
                  </div>
                  <span className={styles.optionProgress} role="progressbar" aria-label="옵션 슬롯 해금 진행" aria-valuemin={0} aria-valuemax={10} aria-valuenow={collection.optionLevel}><span style={{ width: `${collection.optionLevel * 10}%` }} /></span>
                  <div className={styles.summaryHeading}>
                    <span>선택 옵션 {selectedOptionCount} / 10</span>
                    <button type="button" className={styles.linkButton} onClick={() => setActiveTab('options')}>옵션 설정<ChevronRight aria-hidden="true" /></button>
                  </div>
                  <ul className={styles.optionChips} aria-label="선택 옵션 요약">
                    {optionSlots.map((slotIndex) => {
                      const locked = slotIndex >= collection.optionLevel;
                      const optionId = collection.selectedOptions[slotIndex];
                      const option = optionId ? optionById.get(optionId) : undefined;
                      return <li key={slotIndex} data-state={locked ? 'locked' : option ? 'filled' : 'empty'} title={locked ? `${slotIndex + 1}번 슬롯: 옵션 레벨 ${slotIndex + 1}에서 해금` : `${slotIndex + 1}번 슬롯: ${option?.label ?? '비어 있음'}`}>
                        {locked ? <LockKeyhole aria-label="잠김" /> : option?.shortLabel ?? <span className={accountPage.srOnly}>비어 있음</span>}
                      </li>;
                    })}
                  </ul>
                </section>
              </>
            ) : (
              <>
                <section className={styles.box} aria-label="옵션 레벨">
                  <LevelStepper label="옵션 레벨" value={collection.optionLevel} max={10} onChange={(value) => onOptionLevelChange(collectionIndex, clampTeamUpOptionLevel(value))} />
                  <div className={styles.optionRail} aria-hidden="true">
                    {optionSlots.map((slotIndex) => <span key={slotIndex} data-unlocked={slotIndex < collection.optionLevel}><span />{slotIndex + 1}</span>)}
                  </div>
                </section>
                <section className={styles.slots} aria-labelledby={`${id}-slots-label`}>
                  <div className={styles.sectionHeading}>
                    <h3 id={`${id}-slots-label`}>팀업 옵션</h3>
                    <span className={accountPage.badge} data-tone="accent">{selectedOptionCount} / 10</span>
                    <button type="button" className={styles.linkButton} onClick={() => setDialog('effects')}>옵션 효과<ChevronRight aria-hidden="true" /></button>
                  </div>
                  <ol className={styles.slotList}>
                    {optionSlots.map((optionIndex) => {
                      const slotNumber = optionIndex + 1;
                      const unlocked = slotNumber <= collection.optionLevel;
                      return <li key={`${theme.id}-${optionIndex}`} data-unlocked={unlocked}>
                        <span className={styles.slotNumber} aria-hidden="true">{slotNumber}</span>
                        {unlocked ? (
                          <TeamUpOptionPicker themeName={theme.name} optionIndex={optionIndex} selectedOptions={collection.selectedOptions.slice(0, collection.optionLevel)} onChange={(optionId) => onOptionChange(collectionIndex, optionIndex, optionId)} />
                        ) : (
                          <span className={styles.lockedSlot}><LockKeyhole aria-hidden="true" />옵션 레벨 {slotNumber}에서 해금</span>
                        )}
                      </li>;
                    })}
                  </ol>
                </section>
              </>
            )}
          </aside>
        ) : null}
      </div>
      {dialog ? (
        <TeamUpDialog title={dialog === 'guide' ? '팀업 가이드' : '팀업 옵션 효과'} onClose={() => setDialog(null)}>
          {dialog === 'guide' ? (
            <div className={styles.guide}>
              <h4>컬렉션 레벨 · 0–18</h4><p>컬렉션 레벨에 따라 해당 팀 멤버의 모든 공격력과 관통 효과가 증가합니다. 아래 수치는 각 레벨의 누적 효과입니다.</p>
              <table className={styles.effectTable}><thead><tr><th>레벨</th><th>모든 공격력</th><th>관통</th></tr></thead><tbody>{teamUpLevelEffects.map((levelEffect) => <tr key={levelEffect.level}><th>Lv. {levelEffect.level}</th><td>+{levelEffect.allBasicAttack}%</td><td>+{levelEffect.pierce}%</td></tr>)}</tbody></table>
              <h4>옵션 레벨 · 0–10</h4><p>컬렉션 레벨과 별도로 설정 · 옵션 레벨만큼 슬롯이 열리며, 각 슬롯에는 중복되지 않는 옵션 한 개 선택 가능 · 옵션 레벨을 낮추면 잠기는 슬롯의 선택이 해제됨</p>
            </div>
          ) : (
            <div className={styles.guide}>
              <p>해금된 슬롯에서 아래 옵션 선택 가능 · 현재 화면은 옵션 종류를 기록하며, 개별 옵션의 상세 수치는 합산하지 않음</p>
              <dl className={styles.optionDefinitions}>{teamUpOptionDefinitions.map((option) => <div key={option.id}><dt>{option.shortLabel}</dt><dd>{option.label}</dd></div>)}</dl>
              <p>컬렉션의 공격력·관통 보너스는 컬렉션 레벨을 기준으로 별도 계산됩니다.</p>
            </div>
          )}
        </TeamUpDialog>
      ) : null}
    </section>
  );
}
