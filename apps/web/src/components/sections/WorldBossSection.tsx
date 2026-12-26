'use client';

import { accountStorage, getAccountScope, isCurrentAccountScope, subscribeAccountData, type AccountScope } from '@/lib/accountStorage';

import { useEffect, useMemo, useRef, useState } from 'react';
import { readStoredJson } from '@/lib/browserStorage';
import { isRecord } from '@/lib/valueGuards';
import { readStoredMyBuilds } from '@/lib/myCharacterBuild';
import { RotateCcw, Trash2 } from 'lucide-react';
import { catalogCharacters, worldBosses, type WorldBoss, type WorldBossStageRule } from '@mff-data-hub/data';
import {
  createWorldBossStageTeam,
  hasWorldBossStageTeams,
  migrateLegacyWorldBossStagePicks,
  normalizeWorldBossStageTeamStore,
  restoreWorldBossStageTeam,
  swapWorldBossStageTeams,
  updateWorldBossStageTeamMembers,
  type WorldBossStagePick,
  type WorldBossStageTeam,
  type WorldBossStageTeamStore,
} from '@/lib/worldBossTeams';
import { findWorldBossStage, getWorldBossStageUnlocks, myWorldBossUniforms, worldBossStageUniforms } from '@/lib/worldBossView';
import { getWorldBossConquestSummary } from '@/lib/worldBossAccountStats';
import { WorldBossAccountHeader } from '../WorldBossAccountHeader';
import { WorldBossTeamPicker, type WorldBossPickerCharacter } from '../WorldBossTeamPicker';
import { emptyBossProgress, WorldBossBar, type BossProgress, type BossProgressField } from '../WorldBossBar';
import { StageConditions, StageUnlocks, teamLabel, WorldBossStageBoard } from '../WorldBossStageBoard';
import styles from './WorldBossSection.module.css';

const stageTeamsStorageKey = 'mff-data-hub:world-boss-stage-teams:v3';
const legacyPicksStorageKey = 'mff-data-hub:world-boss-stage-picks:v2';
const worldBossProgressStorageKey = 'mff-data-hub:world-boss-progress:v1';
const worldBossIds = worldBosses.map((boss) => boss.id);

type BossProgressStore = Record<string, BossProgress>;
/** A new team (no `team`) or a saved team opened at one slot. */
type PickerState = {
  stageKey: string;
  boss: WorldBoss;
  stage: WorldBossStageRule;
  teamIndex: number;
  team?: WorldBossStageTeam;
  slot?: number;
  owner?: AccountScope;
} | null;
type RemovedTeam = { stageKey: string; team: WorldBossStageTeam; index: number; owner: AccountScope } | null;

function makeStageKey(bossId: string, stageRange: string) {
  return `${bossId}:${stageRange}`;
}

function getCharacterOptions(boss: WorldBoss, stage: WorldBossStageRule): WorldBossPickerCharacter[] {
  return catalogCharacters
    .map((character) => ({
      key: character.id,
      character,
      uniforms: worldBossStageUniforms(boss, stage, character),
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

function normalizeBossProgress(value: unknown): BossProgress {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return emptyBossProgress;
  const progress = value as Partial<Record<BossProgressField, unknown>>;

  return {
    currentStage: sanitizeNumericInput(progress.currentStage),
    conquestLevel: sanitizeNumericInput(progress.conquestLevel),
  };
}

function readStoredProgress(): BossProgressStore {
  const parsed = readStoredJson(worldBossProgressStorageKey);
  if (!isRecord(parsed)) return {};
  return Object.fromEntries(
    Object.entries(parsed)
      .filter(([bossId]) => worldBosses.some((boss) => boss.id === bossId))
      .map(([bossId, value]) => [bossId, normalizeBossProgress(value)]),
  );
}


function StagePicker({ picker, onClose, onSave }: { picker: NonNullable<PickerState>; onClose: () => void; onSave: (members: WorldBossStagePick[]) => void }) {
  const { boss, stage } = picker;
  const options = useMemo(() => getCharacterOptions(boss, stage), [boss, stage]);
  const mine = useMemo(() => {
    const builds = readStoredMyBuilds();
    return new Map(options.map(({ key, character, uniforms }) => [key, myWorldBossUniforms(boss, character, uniforms, builds[character.id])]));
  }, [boss, options]);
  return <WorldBossTeamPicker boss={boss} stage={stage} options={options} mine={mine} teamLabel={teamLabel(picker.teamIndex)}
    restrictions={<StageConditions boss={boss} stage={stage} />}
    unlocks={getWorldBossStageUnlocks(boss.unlocks, stage.range).length ? <StageUnlocks boss={boss} stage={stage} /> : null}
    initialMembers={picker.team?.members} initialSlot={picker.slot} onClose={onClose} onSave={onSave} />;
}

export function WorldBossSection() {
  const [selectedId, setSelectedId] = useState(worldBosses[0]?.id ?? '');
  const [openRange, setOpenRange] = useState<string | null>(null);
  const [stageTeams, setStageTeams] = useState<WorldBossStageTeamStore>({});
  const [bossProgress, setBossProgress] = useState<BossProgressStore>({});
  const [teamsReady, setTeamsReady] = useState(false);
  const [progressReady, setProgressReady] = useState(false);
  const lastPersistedTeams = useRef<string | null>(null);
  const lastPersistedProgress = useRef<string | null>(null);
  const [picker, setPicker] = useState<PickerState>(null);
  const [removed, setRemoved] = useState<RemovedTeam>(null);
  const selectedBoss = useMemo(
    () => worldBosses.find((boss) => boss.id === selectedId) ?? worldBosses[0],
    [selectedId],
  );
  const challengeFloor = numericProgressValue(selectedBoss ? bossProgress[selectedBoss.id]?.currentStage ?? '' : '');
  const challengeStage = selectedBoss && challengeFloor !== undefined ? findWorldBossStage(selectedBoss.stages, challengeFloor) : undefined;
  const challengeBounds = challengeStage ? parseStageRange(challengeStage.range) : undefined;
  const challenge = challengeStage && challengeBounds && challengeFloor !== undefined && challengeFloor >= challengeBounds.start && challengeFloor <= challengeBounds.end
    ? { range: challengeStage.range, floor: challengeFloor } : undefined;

  useEffect(() => {
    const hydratePersonalData = () => {
      const teams = readStoredTeams();
      const progress = readStoredProgress();
      lastPersistedTeams.current = JSON.stringify(teams);
      lastPersistedProgress.current = JSON.stringify(progress);
      setStageTeams(teams);
      setBossProgress(progress);
      setRemoved(null);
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
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(null), 6000);
    return () => window.clearTimeout(timer);
  }, [removed]);

  if (!selectedBoss) return null;
  const stageKeyOf = (range: string) => makeStageKey(selectedBoss.id, range);
  const teamsOf = (range: string) => stageTeams[stageKeyOf(range)] ?? [];

  const saveTeam = (members: WorldBossStagePick[]) => {
    if (!picker) return;
    const { stageKey, team, owner } = picker;
    if (team) {
      setStageTeams((stored) => owner && isCurrentAccountScope(owner) ? updateWorldBossStageTeamMembers(stored, stageKey, team.id, team.members, members) : stored);
      setPicker(null);
      return;
    }
    const teamId = `${stageKey}:team:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    const created = createWorldBossStageTeam(teamId, members);
    setStageTeams((current) => ({
      ...current,
      [stageKey]: [...(current[stageKey] ?? []), created],
    }));
    setPicker(null);
  };

  const removeTeam = (stage: WorldBossStageRule, teamId: string) => {
    const stageKey = stageKeyOf(stage.range);
    const index = teamsOf(stage.range).findIndex((team) => team.id === teamId);
    if (index < 0) return;
    setRemoved({ stageKey, team: teamsOf(stage.range)[index], index, owner: getAccountScope() });
    setStageTeams((current) => ({
      ...current,
      [stageKey]: (current[stageKey] ?? []).filter((team) => team.id !== teamId),
    }));
  };

  const restoreTeam = () => {
    if (removed && isCurrentAccountScope(removed.owner)) setStageTeams((current) => restoreWorldBossStageTeam(current, removed.stageKey, removed.team, removed.index));
    setRemoved(null);
  };

  const openTeamEditor = (stage: WorldBossStageRule, teamIndex: number, slot?: number) => {
    const team = teamsOf(stage.range)[teamIndex];
    setPicker({ stageKey: stageKeyOf(stage.range), boss: selectedBoss, stage, teamIndex, ...(team ? { team, slot, owner: getAccountScope() } : {}) });
  };

  const updateBossProgress = (bossId: string, field: BossProgressField, value: string) => {
    const nextValue = sanitizeNumericInput(value);
    setBossProgress((current) => {
      const nextProgress = {
        ...(current[bossId] ?? emptyBossProgress),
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
      <WorldBossBar bosses={worldBosses} selected={selectedBoss} progress={bossProgress} onProgressChange={updateBossProgress}
        onSelect={(bossId) => { setSelectedId(bossId); setOpenRange(null); }} />
      <WorldBossStageBoard boss={selectedBoss} teamsOf={teamsOf} challenge={challenge} openRange={openRange} onOpenRange={setOpenRange}
        onEdit={openTeamEditor} onRemove={removeTeam}
        onSwap={(stage, from, to) => setStageTeams((current) => swapWorldBossStageTeams(current, stageKeyOf(stage.range), from, to))} />
      {picker ? <StagePicker key={`${picker.stageKey}:${picker.team?.id ?? 'new'}:${picker.slot ?? ''}`} picker={picker} onClose={() => setPicker(null)} onSave={saveTeam} /> : null}
      {removed ? <div className={styles.toast} role="status"><Trash2 size={15} aria-hidden="true" /><span>{teamLabel(removed.index)} 삭제됨</span><button type="button" onClick={restoreTeam}><RotateCcw size={13} aria-hidden="true" />되돌리기</button></div> : null}
    </section>
  );
}
