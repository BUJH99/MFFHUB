'use client';

import { accountStorage, getAccountScope, isCurrentAccountScope, subscribeAccountData, type AccountScope } from '@/lib/accountStorage';

import Image from '@/components/ui/MffImage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, MoreVertical, PencilLine, Plus, PlusCircle, Trash2, Users } from 'lucide-react';
import { catalogCharacters, thanosvibsAttributeIconUrl, type CatalogCharacter, type CatalogUniform, worldBosses, type WorldBoss, type WorldBossStageRule } from '@mff-data-hub/data';
import {
  createWorldBossStageTeam,
  hasWorldBossStageTeams,
  migrateLegacyWorldBossStagePicks,
  normalizeWorldBossStageTeamStore,
  replaceWorldBossStageTeamMember,
  WORLD_BOSS_TEAM_SIZE,
  type WorldBossStagePick,
  type WorldBossStageTeam,
  type WorldBossStageTeamStore,
} from '@/lib/worldBossTeams';
import { findWorldBossStage, getWorldBossRestrictionLabel, getWorldBossStageUnlocks, getWorldBossUnlockPortrait } from '@/lib/worldBossView';
import { getWorldBossConquestSummary } from '@/lib/worldBossAccountStats';
import { WorldBossAccountHeader } from '../WorldBossAccountHeader';
import { WorldBossTeamPicker, type WorldBossPickerCharacter } from '../WorldBossTeamPicker';
import { CardSelect } from '../ui/CardSelect';
import styles from './WorldBossSection.module.css';

const noRestrictionIcon = thanosvibsAttributeIconUrl('nores');
const stageTeamsStorageKey = 'mff-data-hub:world-boss-stage-teams:v3';
const legacyPicksStorageKey = 'mff-data-hub:world-boss-stage-picks:v2';
const worldBossProgressStorageKey = 'mff-data-hub:world-boss-progress:v1';
const worldBossIds = worldBosses.map((boss) => boss.id);

type BossProgress = {
  currentStage: string;
  conquestLevel: string;
};
type BossProgressStore = Record<string, BossProgress>;
type BossProgressField = keyof BossProgress;
type PickerState = {
  stageKey: string;
  bossName: string;
  stage: WorldBossStageRule;
} | null;
type MemberReplacement = NonNullable<PickerState> & {
  team: WorldBossStageTeam;
  slot: number;
  owner: AccountScope;
};

function makeStageKey(bossId: string, stageRange: string) {
  return `${bossId}:${stageRange}`;
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
}

function displayRestrictionLabel(label: string) {
  return getWorldBossRestrictionLabel(label);
}

function characterMatchesRestriction(character: CatalogCharacter, label: string) {
  const normalizedLabel = normalizeText(label);
  if (!normalizedLabel) return true;
  const acceptedLabels = normalizedLabel === 'weaponsmaster' ? [normalizedLabel, 'weaponmaster'] : [normalizedLabel];

  if (acceptedLabels.includes(normalizeText(character.type))) return true;
  if (acceptedLabels.includes(normalizeText(character.side))) return true;
  return character.tags.some((tag) => acceptedLabels.includes(normalizeText(tag.replace(/^Gender:/, '').replace(/^Species:/, ''))));
}

function uniformMatchesRestriction(character: CatalogCharacter, uniform: CatalogUniform, label: string) {
  if (characterMatchesRestriction(character, label)) return true;

  const normalizedLabel = normalizeText(label);
  const acceptedLabels = normalizedLabel === 'weaponsmaster' ? [normalizedLabel, 'weaponmaster'] : [normalizedLabel];
  const uniformWithTags = uniform as CatalogUniform & {
    gender?: string;
    side?: string;
    species?: string;
    tags?: string[];
    type?: string;
  };
  const uniformLabels = [
    uniformWithTags.type,
    uniformWithTags.side,
    uniformWithTags.gender,
    uniformWithTags.species,
    ...(uniformWithTags.tags ?? []),
  ];

  return uniformLabels.some((value) => value ? acceptedLabels.includes(normalizeText(value.replace(/^Gender:/, '').replace(/^Species:/, ''))) : false);
}

function uniformMatchesStage(character: CatalogCharacter, uniform: CatalogUniform, stage: WorldBossStageRule) {
  return stage.restrictions.every((restriction) => uniformMatchesRestriction(character, uniform, restriction.label));
}


function getCharacterOptions(stage: WorldBossStageRule): WorldBossPickerCharacter[] {
  return catalogCharacters
    .map((character) => ({
      key: character.id,
      character,
      uniforms: character.uniforms.filter((uniform) => uniformMatchesStage(character, uniform, stage)),
    }))
    .filter((option) => option.uniforms.length > 0);
}

function parseStoredTeams(raw: string | null): WorldBossStageTeamStore {
  if (raw === null) return {};

  const parsed = JSON.parse(raw) as unknown;
  const normalized = normalizeWorldBossStageTeamStore(parsed);
  return hasWorldBossStageTeams(normalized) ? normalized : migrateLegacyWorldBossStagePicks(parsed);
}

function readStoredTeams(): WorldBossStageTeamStore {
  if (typeof window === 'undefined') return {};

  try {
    const currentRaw = accountStorage.getItem(stageTeamsStorageKey);
    if (currentRaw !== null) {
      const current = parseStoredTeams(currentRaw);
      if (hasWorldBossStageTeams(current) || accountStorage.getItem(legacyPicksStorageKey) === null) return current;
    }
    return parseStoredTeams(accountStorage.getItem(legacyPicksStorageKey));
  } catch {
    return {};
  }
}

function sanitizeNumericInput(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.max(0, Math.round(value)));
  if (typeof value !== 'string') return '';
  return value.replace(/\D/g, '').slice(0, 3);
}

function numericProgressValue(value: string) {
  const sanitized = sanitizeNumericInput(value);
  return sanitized ? Number(sanitized) : undefined;
}

function parseStageRange(range: string) {
  const [start, end] = range.split('-').map((part) => Number(part));
  if (!Number.isFinite(start)) return undefined;
  return { start, end: Number.isFinite(end) ? end : start };
}

function createEmptyBossProgress(): BossProgress {
  return { currentStage: '', conquestLevel: '' };
}

function normalizeBossProgress(value: unknown): BossProgress {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return createEmptyBossProgress();
  const progress = value as Partial<Record<BossProgressField, unknown>>;

  return {
    currentStage: sanitizeNumericInput(progress.currentStage),
    conquestLevel: sanitizeNumericInput(progress.conquestLevel),
  };
}

function readStoredProgress(): BossProgressStore {
  if (typeof window === 'undefined') return {};

  try {
    const parsed = JSON.parse(accountStorage.getItem(worldBossProgressStorageKey) ?? '{}') as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([bossId]) => worldBosses.some((boss) => boss.id === bossId))
        .map(([bossId, value]) => [bossId, normalizeBossProgress(value)]),
    );
  } catch {
    return {};
  }
}


function imageFallback(e: React.SyntheticEvent<HTMLImageElement>, label: string) {
  const img = e.currentTarget;
  img.onerror = null;
  img.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(label)}&background=ede9fe&color=6d28d9&bold=true`;
}

function BossButton({
  boss,
  active,
  progress,
  onClick,
}: {
  boss: WorldBoss;
  active: boolean;
  progress: BossProgress;
  onClick: () => void;
}) {
  const currentStageLabel = progress.currentStage ? `도전 ${progress.currentStage}층` : '도전 미입력';
  const conquestLevelLabel = progress.conquestLevel ? `정복 Lv.${progress.conquestLevel}` : '정복 -';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={`${boss.name} · ${currentStageLabel} · ${conquestLevelLabel}`}
      className={`${styles.bossButton} ${active ? styles.bossActive : ''}`}
    >
      <Image src={boss.portraitUrl} alt="" width={64} height={52} unoptimized className={styles.bossThumbnail} />
      <span className={styles.bossButtonText}>
        <span className={styles.bossName}>{boss.name}</span>
        <span className={`${styles.modeBadge} ${boss.mode === 'Mythic' ? styles.mythic : boss.mode === 'Legend+' ? styles.legendPlus : ''}`}>{boss.mode}</span>
      </span>
      <span className={styles.bossCurrentStage} aria-label={currentStageLabel} data-empty={!progress.currentStage} data-testid={`world-boss-current-stage-${boss.id}`}>
        {progress.currentStage ? <><strong className={styles.bossStageNumber}>{progress.currentStage}</strong><span className={styles.bossStageUnit}>층</span></> : '—'}
      </span>
    </button>
  );
}

function adjustProgressValue(value: string, delta: number) {
  const current = numericProgressValue(value) ?? 0;
  return sanitizeNumericInput(current + delta);
}

function stageRestrictions(stage: WorldBossStageRule) {
  return stage.restrictions.length
    ? stage.restrictions
    : [{ label: 'No Restrictions', iconUrl: noRestrictionIcon }];
}

function RestrictionIcons({ stage, iconsOnly = false }: { stage: WorldBossStageRule; iconsOnly?: boolean }) {
  return (
    <span className={styles.restrictions}>
      {stageRestrictions(stage).map((restriction) => {
        const label = displayRestrictionLabel(restriction.label);
        return (
          <span key={restriction.label} className={styles.restriction} title={iconsOnly ? label : undefined}>
            <Image src={restriction.iconUrl} alt="" width={24} height={24} unoptimized />
            {iconsOnly ? null : label}
          </span>
        );
      })}
    </span>
  );
}

function StageUnlockIcons({ boss, stage }: { boss: WorldBoss; stage: WorldBossStageRule }) {
  const unlocks = getWorldBossStageUnlocks(boss.unlocks, stage.range);

  return (
    <span className={styles.unlockPortraits} data-testid="world-boss-unlock-portraits">
      {!unlocks.length && <span aria-label="해금 캐릭터 없음">—</span>}
      {unlocks.map((unlock) => (
        <Image
          key={`${boss.id}-${stage.range}-${unlock.stage}`}
          src={getWorldBossUnlockPortrait(unlock.portraitUrl)}
          alt={unlock.character}
          title={`${stage.range}층 · ${unlock.character}`}
          width={36}
          height={36}
          unoptimized
          className={styles.unlockPortrait}
        />
      ))}
    </span>
  );
}

function StageTeamMember({ pick, slot, onReplace }: {
  pick?: WorldBossStagePick;
  slot: number;
  onReplace: () => void;
}) {
  if (!pick) {
    return (
      <span
        data-testid="world-boss-set-slot"
        className={styles.emptyTeamSlot}
        aria-label={`${slot}번 빈 슬롯`}
      >
        {slot}
      </span>
    );
  }

  return (
    <div
      data-testid="world-boss-set-slot"
      className={styles.teamMember}
    >
      <span className={styles.slotNumber}>{slot}</span>
      <button type="button" className={styles.teamPortraitFrame} aria-haspopup="dialog" aria-label={`${slot}번 ${pick.characterName} 캐릭터 교체`} title="캐릭터·유니폼 교체" onClick={onReplace}>
      <Image
        src={pick.uniformImageUrl ?? pick.characterImageUrl}
        alt=""
        fill
        sizes="(max-width: 650px) 30vw, 160px"
        unoptimized
        onError={(event) => imageFallback(event, pick.characterName)}
        className={styles.teamPortrait}
      />
        <span className={styles.replaceIcon} aria-hidden="true"><PencilLine size={13} /></span>
      </button>
      <span className={styles.teamCharacterName} title={pick.characterName}>{pick.characterName}</span>
      <span className={styles.teamUniformName} title={pick.uniformName}>{pick.uniformName}</span>
    </div>
  );
}

function StageTeamCard({
  bossName,
  stageRange,
  team,
  teamNumber,
  onRemove,
  onReplace,
}: {
  bossName: string;
  stageRange: string;
  team: WorldBossStageTeam;
  teamNumber: number;
  onRemove: () => void;
  onReplace: (slot: number) => void;
}) {
  const complete = team.members.length === WORLD_BOSS_TEAM_SIZE;

  return (
    <div
      data-testid="world-boss-character-set"
      role="group"
      aria-label={`${bossName} ${stageRange}층 Team${teamNumber}`}
      className={`${styles.teamCard} ${!complete ? styles.incompleteTeam : ''}`}
    >
      <span className={styles.teamName}>Team {teamNumber}</span>
      <div className={styles.teamMembers}>
        {Array.from({ length: WORLD_BOSS_TEAM_SIZE }, (_, index) => (
          <StageTeamMember key={`${team.id}:slot:${index + 1}`} pick={team.members[index]} slot={index + 1} onReplace={() => onReplace(index)} />
        ))}
      </div>
      <details className={styles.teamMenu}>
        <summary aria-label={`${bossName} ${stageRange}층 Team${teamNumber} 메뉴`}><MoreVertical size={18} aria-hidden="true" /></summary>
        <button
        type="button"
        onClick={onRemove}
        aria-label={`${bossName} ${stageRange}층 Team${teamNumber} 삭제`}
        title="Team 삭제"
        className={styles.deleteTeam}
      >
        <Trash2 size={15} aria-hidden="true" /> 삭제
      </button>
      </details>
    </div>
  );
}

function StagePickerPanel({
  picker,
  onClose,
  onSubmit,
}: {
  picker: PickerState;
  onClose: () => void;
  onSubmit: (members: WorldBossStagePick[]) => void;
}) {
  const options = useMemo(() => picker ? getCharacterOptions(picker.stage) : [], [picker]);
  if (!picker) return null;
  const boss = worldBosses.find((item) => item.name === picker.bossName);
  if (!boss) return null;
  return (
    <WorldBossTeamPicker
      key={picker.stageKey}
      boss={boss}
      stage={picker.stage}
      options={options}
      restrictions={<RestrictionIcons stage={picker.stage} />}
      unlocks={<StageUnlockIcons boss={boss} stage={picker.stage} />}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
}

function StageMemberPicker({ target, onClose, onSubmit }: {
  target: MemberReplacement;
  onClose: () => void;
  onSubmit: (slot: number, member: Omit<WorldBossStagePick, 'id'>) => void;
}) {
  const { stage, team, slot } = target;
  const initialCharacterId = team.members[slot]?.characterId;
  const options = useMemo(() => getCharacterOptions(stage)
    .sort((a, b) => Number(b.key === initialCharacterId) - Number(a.key === initialCharacterId)
      || a.character.name.localeCompare(b.character.name, 'ko')), [stage, initialCharacterId]);
  const boss = worldBosses.find((item) => item.name === target.bossName);
  if (!boss) return null;

  return <WorldBossTeamPicker
    key={`${target.stageKey}:${team.id}:${slot}`}
    boss={boss}
    stage={stage}
    options={options}
    restrictions={<RestrictionIcons stage={stage} />}
    unlocks={<StageUnlockIcons boss={boss} stage={stage} />}
    replacement={{ members: team.members, initialSlot: slot, onApply: onSubmit }}
    onClose={onClose}
  />;
}

function StageRuleList({
  boss,
  selectedStage,
  challengeRange,
  onSelect,
}: {
  boss: WorldBoss;
  selectedStage: WorldBossStageRule;
  challengeRange?: string;
  onSelect: (range: string) => void;
}) {
  const stageOptions = useMemo(() => boss.stages.map((stage) => ({
    value: stage.range,
    label: `${stage.range}층`,
    trailingIcons: stageRestrictions(stage).map(({ iconUrl, label }) => ({ src: iconUrl, label: displayRestrictionLabel(label) })),
  })), [boss.stages]);
  return (
    <section className={styles.stageColumn} aria-labelledby="world-boss-stage-heading">
      <h2 id="world-boss-stage-heading" className={styles.columnHeading}>난이도</h2>
      <div className={styles.mobileStageSelect} data-testid="world-boss-mobile-stage-select">
        <CardSelect label="난이도 선택" value={selectedStage.range} options={stageOptions} onChange={onSelect} variant="portrait" />
      </div>
      <div className={styles.stageTable}>
        <div className={styles.stageTableHead} aria-hidden="true"><span>난이도</span><span>입장 조건</span><span>해금 캐릭터</span></div>
        {boss.stages.map((stage) => {
          const active = stage.range === selectedStage.range;
          const restrictionText = stage.restrictions.map((restriction) => displayRestrictionLabel(restriction.label)).join(' · ') || '제한 없음';
          const unlockNames = getWorldBossStageUnlocks(boss.unlocks, stage.range).map((unlock) => unlock.character).join(', ');
          return (
            <button
              key={`${boss.id}-${stage.range}`}
              type="button"
              data-testid="world-boss-stage-row"
              data-stage-range={stage.range}
              aria-label={`${boss.name} ${stage.range}층 · ${restrictionText} · 해금 ${unlockNames || '없음'}${challengeRange === stage.range ? ' · 현재 도전 구간' : ''}`}
              aria-pressed={active}
              aria-controls="world-boss-stage-detail"
              onClick={() => onSelect(stage.range)}
              className={`${styles.stageRow} ${active ? styles.stageActive : ''}`}
            >
              <span className={styles.stageRange}>{stage.range}{challengeRange === stage.range && <span className={styles.challengeMarker} title="현재 도전 구간" aria-label="현재 도전 구간" />}</span>
              <RestrictionIcons stage={stage} iconsOnly />
              <StageUnlockIcons boss={boss} stage={stage} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function BossHero({
  boss,
  progress,
  onProgressChange,
}: {
  boss: WorldBoss;
  progress: BossProgress;
  onProgressChange: (bossId: string, field: BossProgressField, value: string) => void;
}) {
  const updateProgress = (field: BossProgressField, value: string) => onProgressChange(boss.id, field, value);

  return (
    <section className={styles.bossSummary} aria-label="선택한 보스">
      <div className={styles.bossIdentity}>
        <Image src={boss.portraitUrl} alt={boss.name} width={140} height={140} loading="eager" fetchPriority="high" unoptimized className={styles.selectedBossPortrait} />
        <div className={styles.selectedBossName}>
          <span className={`${styles.modeBadge} ${boss.mode === 'Mythic' ? styles.mythic : boss.mode === 'Legend+' ? styles.legendPlus : ''}`}>{boss.mode}</span>
          <h3>{boss.name}</h3>
        </div>
      </div>
      <div className={styles.progressControls}>
        <BossProgressControl
          label="현재 난이도"
          value={progress.currentStage}
          ariaLabel={`${boss.name} 현재 난이도`}
          onChange={(value) => updateProgress('currentStage', value)}
        />
        <BossProgressControl
          label="정복 Lv"
          value={progress.conquestLevel}
          ariaLabel={`${boss.name} 현재 정복 레벨`}
          onChange={(value) => updateProgress('conquestLevel', value)}
        />
      </div>
    </section>
  );
}

function BossProgressControl({
  label,
  value,
  ariaLabel,
  onChange,
}: {
  label: string;
  value: string;
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.progressControl}>
      <span className={styles.progressLabel}>{label}</span>
      <span className={styles.stepper}>
        <button
          type="button"
          aria-label={`${label} 감소`}
          onClick={() => onChange(adjustProgressValue(value, -1))}
        >
          <Minus size={13} aria-hidden="true" />
        </button>
        <input
          type="number"
          min={0}
          max={999}
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={ariaLabel}
          placeholder="—"
        />
        <button
          type="button"
          aria-label={`${label} 증가`}
          onClick={() => onChange(adjustProgressValue(value, 1))}
        >
          <Plus size={13} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}

export function WorldBossSection() {
  const [selectedId, setSelectedId] = useState(worldBosses[0]?.id ?? '');
  const [selectedRangeByBoss, setSelectedRangeByBoss] = useState<Record<string, string>>({});
  const [stageTeams, setStageTeams] = useState<WorldBossStageTeamStore>({});
  const [bossProgress, setBossProgress] = useState<BossProgressStore>({});
  const [teamsReady, setTeamsReady] = useState(false);
  const [progressReady, setProgressReady] = useState(false);
  const lastPersistedTeams = useRef<string | null>(null);
  const lastPersistedProgress = useRef<string | null>(null);
  const [picker, setPicker] = useState<PickerState>(null);
  const [memberReplacement, setMemberReplacement] = useState<MemberReplacement | null>(null);
  const selectedBoss = useMemo(
    () => worldBosses.find((boss) => boss.id === selectedId) ?? worldBosses[0],
    [selectedId],
  );
  const bossOptions = useMemo(() => worldBosses.map((boss) => ({
    value: boss.id,
    label: boss.name,
    description: boss.mode,
    iconSrc: boss.portraitUrl,
    meta: bossProgress[boss.id]?.currentStage ? `${bossProgress[boss.id].currentStage}층` : undefined,
  })), [bossProgress]);
  const selectedBossProgress = selectedBoss ? bossProgress[selectedBoss.id] ?? createEmptyBossProgress() : createEmptyBossProgress();
  const selectedCurrentStage = numericProgressValue(selectedBossProgress.currentStage);
  const challengeStage = selectedBoss ? findWorldBossStage(selectedBoss.stages, selectedCurrentStage) : undefined;
  const challengeBounds = challengeStage ? parseStageRange(challengeStage.range) : undefined;
  const challengeRange = selectedCurrentStage !== undefined && challengeBounds && selectedCurrentStage >= challengeBounds.start && selectedCurrentStage <= challengeBounds.end ? challengeStage?.range : undefined;
  const selectedStage = selectedBoss?.stages.find((stage) => stage.range === selectedRangeByBoss[selectedBoss.id]) ?? challengeStage;

  useEffect(() => {
    const hydratePersonalData = () => {
      const teams = readStoredTeams();
      const progress = readStoredProgress();
      lastPersistedTeams.current = JSON.stringify(teams);
      lastPersistedProgress.current = JSON.stringify(progress);
      setStageTeams(teams);
      setBossProgress(progress);
      setTeamsReady(true);
      setProgressReady(true);
    };

    hydratePersonalData();
    return subscribeAccountData([stageTeamsStorageKey, worldBossProgressStorageKey], hydratePersonalData);
  }, []);

  useEffect(() => {
    if (!teamsReady) return;
    const raw = JSON.stringify(stageTeams);
    if (raw === lastPersistedTeams.current) return;
    try {
      accountStorage.setItem(stageTeamsStorageKey, raw);
      lastPersistedTeams.current = raw;
      accountStorage.removeItem(legacyPicksStorageKey);
    } catch {
      // Custom stage teams are local convenience data; the World Boss screen remains usable without storage.
    }
  }, [stageTeams, teamsReady]);

  useEffect(() => {
    if (!progressReady) return;
    const raw = JSON.stringify(bossProgress);
    if (raw === lastPersistedProgress.current) return;
    try {
      accountStorage.setItem(worldBossProgressStorageKey, raw);
      lastPersistedProgress.current = raw;
    } catch {
      // Progress inputs are personal local data; the World Boss screen remains usable without storage.
    }
  }, [bossProgress, progressReady]);

  useEffect(() => {
    if (!picker) return;

    const previousBodyOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPicker(null);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [picker]);

  if (!selectedBoss || !selectedStage) return null;
  const selectedStageKey = makeStageKey(selectedBoss.id, selectedStage.range);
  const selectedTeams = stageTeams[selectedStageKey] ?? [];

  const addTeam = (members: WorldBossStagePick[]) => {
    if (!picker) return;
    const teamId = `${picker.stageKey}:team:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    const team = createWorldBossStageTeam(teamId, members);
    setStageTeams((current) => ({
      ...current,
      [picker.stageKey]: [...(current[picker.stageKey] ?? []), team],
    }));
    setPicker(null);
  };

  const removeTeam = (stageKey: string, teamId: string) => {
    setStageTeams((current) => ({
      ...current,
      [stageKey]: (current[stageKey] ?? []).filter((team) => team.id !== teamId),
    }));
  };

  const openMemberReplacement = (team: WorldBossStageTeam, slot: number) => {
    if (team.members[slot]) setMemberReplacement({ stageKey: selectedStageKey, stage: selectedStage, bossName: selectedBoss.name, team, slot, owner: getAccountScope() });
  };

  const applyMemberReplacement = (slot: number, member: Omit<WorldBossStagePick, 'id'>) => {
    if (!memberReplacement) return;
    const { stageKey, team, owner } = memberReplacement;
    const current = team.members[slot];
    if (!current) return;
    setStageTeams((stored) => isCurrentAccountScope(owner) ? replaceWorldBossStageTeamMember(stored, stageKey, team.id, slot, current, member) : stored);
    setMemberReplacement(null);
  };

  const updateBossProgress = (bossId: string, field: BossProgressField, value: string) => {
    const nextValue = sanitizeNumericInput(value);
    if (field === 'currentStage') {
      const boss = worldBosses.find((item) => item.id === bossId);
      const stage = boss ? findWorldBossStage(boss.stages, numericProgressValue(nextValue)) : undefined;
      if (stage) setSelectedRangeByBoss((current) => ({ ...current, [bossId]: stage.range }));
    }

    setBossProgress((current) => {
      const nextProgress = {
        ...(current[bossId] ?? createEmptyBossProgress()),
        [field]: nextValue,
      };

      return {
        ...current,
        [bossId]: nextProgress,
      };
    });
  };

  return (
    <section className={styles.worldBoss} data-testid="world-boss-workbench">
      <WorldBossAccountHeader conquest={getWorldBossConquestSummary(worldBossIds, bossProgress)} progressReady={progressReady} />
      <div className={styles.workspace}>
        <div className={styles.selectorColumns}>
          <section className={styles.bossColumn} aria-labelledby="world-boss-list-heading">
            <h2 id="world-boss-list-heading" className={styles.columnHeading}>보스 선택 <span>({worldBosses.length})</span></h2>
            <div className={styles.mobileBossSelect} data-testid="world-boss-mobile-select">
              <CardSelect label="보스 선택" value={selectedBoss.id} options={bossOptions} onChange={setSelectedId} variant="portrait" />
            </div>
            <div className={styles.bossList}>
              {worldBosses.map((boss) => (
                <BossButton
                  key={boss.id}
                  boss={boss}
                  active={boss.id === selectedBoss.id}
                  progress={bossProgress[boss.id] ?? createEmptyBossProgress()}
                  onClick={() => setSelectedId(boss.id)}
                />
              ))}
            </div>
          </section>
          <StageRuleList boss={selectedBoss} selectedStage={selectedStage} challengeRange={challengeRange} onSelect={(range) => setSelectedRangeByBoss((current) => ({ ...current, [selectedBoss.id]: range }))} />
        </div>
        <section id="world-boss-stage-detail" className={styles.detailColumn} aria-labelledby="world-boss-detail-heading">
          <h2 id="world-boss-detail-heading" className={styles.columnHeading}>선택한 보스</h2>
          <BossHero boss={selectedBoss} progress={selectedBossProgress} onProgressChange={updateBossProgress} />
          <div className={styles.conditionSummary}>
            <div><span className={styles.detailLabel}>입장 조건</span><RestrictionIcons stage={selectedStage} /></div>
            <div><span className={styles.detailLabel}>해금 캐릭터</span><StageUnlockIcons boss={selectedBoss} stage={selectedStage} /></div>
          </div>
          <section className={styles.savedTeams} aria-labelledby="world-boss-teams-heading">
            <h2 id="world-boss-teams-heading" className={styles.columnHeading}>조합 <span>({selectedTeams.length})</span></h2>
            <div data-testid="world-boss-set-list" data-stage-key={selectedStageKey} className={styles.teamList}>
              {selectedTeams.map((team, index) => (
                <StageTeamCard key={team.id} bossName={selectedBoss.name} stageRange={selectedStage.range} team={team} teamNumber={index + 1} onRemove={() => removeTeam(selectedStageKey, team.id)} onReplace={(slot) => openMemberReplacement(team, slot)} />
              ))}
              {!selectedTeams.length && <div className={styles.emptyTeams}><Users size={26} aria-hidden="true" /><p>이 구간에 저장한 팀이 없습니다.</p><span>조건에 맞는 캐릭터 3명으로 팀을 구성하세요.</span></div>}
            </div>
            <button type="button" className={styles.addTeam} title="Team 추가" aria-label={`${selectedBoss.name} ${selectedStage.range}층 캐릭터 Team 추가`} onClick={() => setPicker({ stageKey: selectedStageKey, bossName: selectedBoss.name, stage: selectedStage })}><PlusCircle size={20} aria-hidden="true" /> 팀 추가</button>
          </section>
        </section>
      </div>
      <StagePickerPanel picker={picker} onClose={() => setPicker(null)} onSubmit={addTeam} />
      {memberReplacement ? <StageMemberPicker target={memberReplacement} onClose={() => setMemberReplacement(null)} onSubmit={applyMemberReplacement} /> : null}
    </section>
  );
}
