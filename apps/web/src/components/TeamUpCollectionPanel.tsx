'use client';

import { characters } from '@/lib/data';
import { clampTeamUpLevel, clampTeamUpOptionLevel, type EditableTeamUpCollection } from '@/lib/teamUpEditor';
import { getTeamUpLevelEffect, getTeamUpTheme, teamUpLevelEffects, teamUpOptionDefinitions, type TeamUpOptionId } from '@mff-data-hub/account';
import { catalogCharacters } from '@mff-data-hub/data';
import { ArrowLeft, Check, ChevronRight, LockKeyhole, Minus, Plus, X } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { AccountSectionHeader } from './AccountSectionHeader';
import { TeamUpOptionPicker } from './TeamUpOptionPicker';
import styles from './TeamUpCollectionPanel.module.css';

type TeamUpCollectionPanelProps = {
  collections: EditableTeamUpCollection[];
  onCollectionLevelChange: (collectionIndex: number, collectionLevel: number) => void;
  onOptionLevelChange: (collectionIndex: number, optionLevel: number) => void;
  onOptionChange: (collectionIndex: number, optionIndex: number, optionId: TeamUpOptionId | null) => void;
};

type TeamUpTab = 'runway' | 'options';
type TeamUpDialogKind = 'guide' | 'members' | 'effects';
type TeamUpHero = { name: string; imageUrl: string };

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

const milestoneEffects = teamUpLevelEffects.filter((effect) => effect.pierceIncrease > 0);
const runwayLevels = [0, ...milestoneEffects.map((effect) => effect.level)];
const optionById = new Map(teamUpOptionDefinitions.map((option) => [option.id, option]));
const optionSlots = Array.from({ length: 10 }, (_, index) => index);
const tabs: Array<{ id: TeamUpTab; label: string }> = [
  { id: 'runway', label: '마일스톤 런웨이' },
  { id: 'options', label: '팀업 옵션 설정' },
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

function HeroPortrait({ hero, detailed = false }: { hero: TeamUpHero; detailed?: boolean }) {
  return (
    <span className={styles.hero} data-detailed={detailed} title={hero.name}>
      <Image src={hero.imageUrl} alt={hero.name} fill sizes={detailed ? '48px' : '32px'} unoptimized />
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
    <div className={styles.stepper} role="group" aria-label={`${label} 조절`}>
      <button type="button" aria-label={`${label} 낮추기`} disabled={value <= 0} onClick={() => onChange(value - 1)}><Minus aria-hidden="true" /></button>
      <input aria-label={label} type="number" inputMode="numeric" min={0} max={max} step={1} value={value} onChange={(event) => onChange(Number(event.target.value))} />
      <button type="button" aria-label={`${label} 올리기`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus aria-hidden="true" /></button>
    </div>
  );
}

function CollectionRail({ level, detailed = false }: { level: number; detailed?: boolean }) {
  const position = detailed ? (value: number) => (clampTeamUpLevel(value) / 18) * 100 : runwayPosition;
  return (
    <div className={styles.collectionRail} data-detailed={detailed} role="progressbar" aria-label="컬렉션 레벨 진행" aria-valuemin={0} aria-valuemax={18} aria-valuenow={level} style={{ '--team-progress': `${position(level)}%` } as CSSProperties}>
      <span className={styles.railTrack}><span className={styles.railFill} /></span>
      {(detailed || level > 0 ? runwayLevels.slice(1) : runwayLevels).map((milestone) => (
        <span key={milestone} className={styles.railMark} data-complete={level > 0 && level >= milestone} data-current={level > 0 && level === milestone} style={{ left: `${position(milestone)}%` }} aria-hidden="true">
          {level === milestone && level > 0 ? (level === 18 && !detailed ? <Check /> : level) : detailed ? milestone : level > 0 && level >= milestone ? <Check /> : null}
        </span>
      ))}
      {level > 0 && !runwayLevels.includes(level) ? <span className={styles.railCurrent} aria-hidden="true">{level}</span> : null}
    </div>
  );
}

function TeamUpOptionSlot({ collection, themeName, optionIndex, onChange }: {
  collection: EditableTeamUpCollection;
  themeName: string;
  optionIndex: number;
  onChange: (optionId: TeamUpOptionId | null) => void;
}) {
  const slotNumber = optionIndex + 1;
  const unlocked = slotNumber <= collection.optionLevel;
  if (!unlocked) {
    return <div className={`${styles.optionSlot} ${styles.lockedSlot}`} aria-label={`${slotNumber}번 옵션: 옵션 레벨 ${slotNumber}에서 해금`}><span className={styles.slotNumber}>{slotNumber}</span><LockKeyhole aria-hidden="true" /></div>;
  }
  return (
    <TeamUpOptionPicker themeName={themeName} optionIndex={optionIndex} selectedOptions={collection.selectedOptions.slice(0, collection.optionLevel)} onChange={onChange} />
  );
}

function TeamUpDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    return () => { dialog?.close(); previouslyFocused?.focus(); };
  }, []);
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
  const overviewRef = useRef<HTMLDivElement>(null);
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
    <section ref={rootRef} className={styles.root} data-testid="account-team-up-page" aria-labelledby={`${id}-heading`}>
      <AccountSectionHeader
        headingId={`${id}-heading`}
        title="팀업"
        icon="team"
        primary={{ label: '누적 컬렉션 레벨', value: headerSummary.collectionLevel, suffix: `/${headerSummary.maximumCollectionLevel}`, testId: 'teamup-total-collection-level' }}
        secondary={[
          { label: '팀 컬렉션', value: headerSummary.collectionCount, icon: 'collections', testId: 'teamup-collection-count' },
          { label: '해금 옵션', value: `${headerSummary.unlockedOptions}/${headerSummary.maximumOptions}`, icon: 'unlocked', testId: 'teamup-unlocked-options' },
        ]}
        action={<button type="button" className={styles.textButton} onClick={() => setDialog('guide')}>팀업 가이드 <ChevronRight aria-hidden="true" /></button>}
      />
      <div className={styles.layout}>
        <div ref={overviewRef} className={styles.overview}>
          <div className={styles.tabs} role="tablist" aria-label="팀업 보기">
            {tabs.map((tab, tabIndex) => (
              <button key={tab.id} id={`${id}-tab-${tab.id}`} type="button" role="tab" aria-selected={activeTab === tab.id} aria-controls={`${id}-panel-${tab.id}`} tabIndex={activeTab === tab.id ? 0 : -1} onClick={() => setActiveTab(tab.id)} onKeyDown={(event) => handleTabKey(event, tabIndex)}>{tab.label}</button>
            ))}
          </div>
          <section id={`${id}-panel-${activeTab}`} role="tabpanel" aria-labelledby={`${id}-tab-${activeTab}`} className={styles.listPanel} tabIndex={0}>
            <div className={styles.runwayHeader} data-mode={activeTab}>
              <h3>팀 컬렉션 <span>({collections.length})</span></h3>
              {activeTab === 'runway' ? (
                <div className={styles.axis} aria-label="관통 마일스톤: 레벨 6, 9, 12, 15, 18">
                  {runwayLevels.map((level) => <span key={level} style={{ left: `${runwayPosition(level)}%` }}><strong>Lv.{level}</strong>{level > 0 ? <small>{level === 6 ? '관통 ' : ''}+{getTeamUpLevelEffect(level)?.pierce ?? 0}%</small> : null}</span>)}
                </div>
              ) : null}
            </div>
            <div className={styles.teamList} aria-label="팀 컬렉션 선택">
              {collections.map((row, originalIndex) => {
                const rowTheme = getTeamUpTheme(row.themeId);
                if (!rowTheme) return null;
                const selected = originalIndex === collectionIndex;
                const previewHeroes = rowTheme.targetHeroIds.slice(0, 5).map((heroId, index) => getTeamUpHeroIcon(heroId, rowTheme.targetHeroes[index]));
                return (
                  <button key={row.themeId} type="button" className={styles.teamRow} data-mode={activeTab} data-selected={selected} aria-pressed={selected} aria-label={`${rowTheme.name} 선택, 컬렉션 레벨 ${row.collectionLevel}, 옵션 레벨 ${row.optionLevel}`} aria-controls={`${id}-inspector`} onClick={() => selectTeam(row.themeId)} style={{ '--team-accent': teamUpAccents[row.themeId] ?? '#2563eb' } as CSSProperties}>
                    <span className={styles.teamLogo}><Image src={rowTheme.iconImageUrl} alt={rowTheme.name} width={112} height={48} unoptimized /></span>
                    <span className={styles.previewHeroes}>{previewHeroes.map((hero, index) => <HeroPortrait key={`${row.themeId}-${index}`} hero={hero} />)}</span>
                    <span className={styles.rowLevel}>Lv. <strong>{activeTab === 'runway' ? row.collectionLevel : row.optionLevel}</strong> <small>/ {activeTab === 'runway' ? 18 : 10}</small></span>
                    {activeTab === 'runway' ? (
                      <span className={styles.rowTrack}><CollectionRail level={row.collectionLevel} /><small className={styles.maxPierce}>+10%</small></span>
                    ) : (
                      <span className={styles.optionMatrix} aria-hidden="true">{optionSlots.map((slotIndex) => {
                        const optionId = row.selectedOptions[slotIndex];
                        const option = optionId ? optionById.get(optionId) : undefined;
                        return <span key={slotIndex} data-locked={slotIndex >= row.optionLevel} data-filled={Boolean(option)}>{slotIndex >= row.optionLevel ? <LockKeyhole /> : option?.shortLabel ?? <Plus />}</span>;
                      })}</span>
                    )}
                  </button>
                );
              })}
            </div>
            {!collections.length ? <p className={styles.emptyState}>표시할 팀 컬렉션이 없습니다.</p> : null}
          </section>
        </div>
        {collection && theme ? (
          <aside ref={inspectorRef} id={`${id}-inspector`} className={styles.inspector} tabIndex={-1} aria-label={`${theme.name} 팀업 상세 설정`} style={{ '--team-accent': teamUpAccents[collection.themeId] ?? '#2563eb' } as CSSProperties}>
            <button type="button" className={`${styles.textButton} ${styles.mobileBack}`} onClick={returnToTeams} aria-label="팀 컬렉션 목록으로 돌아가기"><ArrowLeft aria-hidden="true" />팀 목록</button>
            <header className={styles.inspectorHeader}><Image src={theme.iconImageUrl} alt={theme.name} width={126} height={64} unoptimized /><div><h3>{theme.name}</h3><p>{teamUpDescriptions[theme.id] ?? '함께 성장하는 팀 컬렉션.'}</p></div></header>
            <section className={styles.detailSection} aria-labelledby={`${id}-collection-label`}>
              <div className={styles.levelHeading}>
                <div><h4 id={`${id}-collection-label`}>컬렉션 레벨</h4><p className={styles.levelValue}>Lv. <strong>{collection.collectionLevel}</strong><span>/ 18</span></p></div>
                <LevelStepper label={`${theme.name} 컬렉션 레벨`} value={collection.collectionLevel} max={18} onChange={(value) => onCollectionLevelChange(collectionIndex, clampTeamUpLevel(value))} />
              </div>
              <div className={styles.detailRail}><CollectionRail level={collection.collectionLevel} detailed /></div>
              <dl className={styles.effectStats}><div><dt>모든 공격력</dt><dd>+{effect?.allBasicAttack ?? 0}%</dd></div><div><dt>관통</dt><dd>+{effect?.pierce ?? 0}%</dd></div></dl>
            </section>
            <section className={styles.detailSection} aria-labelledby={`${id}-members-label`}>
              <div className={styles.sectionHeading}><h4 id={`${id}-members-label`}>팀업 멤버 <span>({heroes.length})</span></h4><button type="button" className={styles.textButton} onClick={() => setDialog('members')}>팀 정보 보기 <ChevronRight aria-hidden="true" /></button></div>
              <div className={styles.memberGrid}>{heroes.map((hero, index) => <HeroPortrait key={`${theme.id}-${index}`} hero={hero} detailed />)}</div>
            </section>
            <section className={`${styles.detailSection} ${styles.optionsSection}`} aria-labelledby={`${id}-option-level-label`}>
              <div className={styles.levelHeading}>
                <div><h4 id={`${id}-option-level-label`}>옵션 레벨</h4><p className={styles.levelValue}>Lv. <strong>{collection.optionLevel}</strong><span>/ 10</span></p></div>
                <LevelStepper label={`${theme.name} 팀업 옵션 레벨`} value={collection.optionLevel} max={10} onChange={(value) => onOptionLevelChange(collectionIndex, clampTeamUpOptionLevel(value))} />
              </div>
              <div className={styles.optionLevelRail} role="progressbar" aria-label="옵션 슬롯 해금 진행" aria-valuemin={0} aria-valuemax={10} aria-valuenow={collection.optionLevel} style={{ '--option-progress': `${collection.optionLevel * 10}%` } as CSSProperties}>
                <span className={styles.railTrack}><span className={styles.railFill} /></span>{collection.optionLevel > 0 ? <span className={styles.optionCurrent} aria-hidden="true">{collection.optionLevel}</span> : null}
                <div className={styles.optionTicks} aria-hidden="true">{optionSlots.map((index) => <span key={index}>{index + 1}</span>)}</div>
              </div>
              <div className={styles.sectionHeading}><h4>팀업 옵션 <span>({selectedOptionCount} / 10)</span></h4><button type="button" className={styles.textButton} onClick={() => setDialog('effects')}>옵션 효과 보기 <ChevronRight aria-hidden="true" /></button></div>
              <div className={styles.optionGrid}>{optionSlots.map((optionIndex) => <TeamUpOptionSlot key={`${theme.id}-${optionIndex}`} collection={collection} themeName={theme.name} optionIndex={optionIndex} onChange={(optionId) => onOptionChange(collectionIndex, optionIndex, optionId)} />)}</div>
            </section>
          </aside>
        ) : null}
      </div>
      {dialog ? (
        <TeamUpDialog title={dialog === 'guide' ? '팀업 가이드' : dialog === 'members' ? `${theme?.name ?? '팀업'} 멤버` : '팀업 옵션 효과'} onClose={() => setDialog(null)}>
          {dialog === 'guide' ? (
            <div className={styles.guide}>
              <h4>컬렉션 레벨 · 0–18</h4><p>컬렉션 레벨에 따라 해당 팀 멤버의 모든 공격력과 관통 효과가 증가합니다. 아래 수치는 각 레벨의 누적 효과입니다.</p>
              <table className={styles.effectTable}><thead><tr><th>레벨</th><th>모든 공격력</th><th>관통</th></tr></thead><tbody>{teamUpLevelEffects.map((levelEffect) => <tr key={levelEffect.level}><th>Lv. {levelEffect.level}</th><td>+{levelEffect.allBasicAttack}%</td><td>+{levelEffect.pierce}%</td></tr>)}</tbody></table>
              <h4>옵션 레벨 · 0–10</h4><p>컬렉션 레벨과 별도로 설정합니다. 옵션 레벨만큼 슬롯이 열리며, 각 슬롯에는 중복되지 않는 옵션 한 개를 선택할 수 있습니다. 옵션 레벨을 낮추면 잠기는 슬롯의 선택이 해제됩니다.</p>
            </div>
          ) : dialog === 'members' ? (
            <div><p className={styles.dialogIntro}>{theme?.name} 컬렉션 효과가 적용되는 팀업 멤버 {heroes.length}명입니다.</p><div className={styles.memberDetails}>{heroes.map((hero, index) => <div key={`${theme?.id}-${index}`}><HeroPortrait hero={hero} detailed /><span>{hero.name}</span></div>)}</div></div>
          ) : (
            <div className={styles.guide}>
              <p>해금된 슬롯에서 아래 옵션을 선택할 수 있습니다. 현재 화면은 옵션 종류를 기록하며, 개별 옵션의 상세 수치는 합산하지 않습니다.</p>
              <dl className={styles.optionDefinitions}>{teamUpOptionDefinitions.map((option) => <div key={option.id}><dt>{option.shortLabel}</dt><dd>{option.label}</dd></div>)}</dl>
              <p>컬렉션의 공격력·관통 보너스는 컬렉션 레벨을 기준으로 별도 계산됩니다.</p>
            </div>
          )}
        </TeamUpDialog>
      ) : null}
    </section>
  );
}
