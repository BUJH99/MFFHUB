'use client';

import { Check, CircleAlert, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getAccountScope, isCurrentAccountScope } from '@/lib/accountStorage';
import { pvpCatalogOptions, restrictionFromSelection } from '@/lib/pvpDeck';
import { pvpTraitRestriction } from '@/lib/pvpTraitRestrictions';
import { useOwnedPvpOptions } from '@/lib/useOwnedPvpOptions';
import { useZombieSurvival } from '@/lib/useZombieSurvival';
import {
  applyZombieSlots, formatZombieRemaining, nearestZombieTeam, setZombieCleared, setZombieConditions, setZombieTeam, zombieConditionsOf, zombieLastStage,
  zombieSlotNames, zombieStageConditions, zombieTeamSlots, zombieWeekAt, type ZombieConditions, type ZombieSurvivalStore, type ZombieTeam,
} from '@/lib/zombieSurvival';
import { PvpRestrictionDialog } from '../pvp/PvpRestrictionDialog';
import { PvpTeamPicker } from '../pvp/PvpTeamPicker';
import pvpStyles from '../pvp/PvpWorkspace.module.css';
import { ZombieConditionsCard } from '../zombie/ZombieConditionsCard';
import { ZombieHero } from '../zombie/ZombieHero';
import { ZombieStageBar } from '../zombie/ZombieStageBar';
import { ZombieStageTeam } from '../zombie/ZombieStageTeam';
import styles from './ZombieSurvivalSection.module.css';

const unrestricted: ReadonlySet<string> = new Set();
type Toast = { text: string; undo?: () => void };

export function ZombieSurvivalSection() {
  const { store, ready, update } = useZombieSurvival();
  const owned = useOwnedPvpOptions(pvpCatalogOptions);
  const [now, setNow] = useState(() => Date.now());
  const [chosen, setChosen] = useState<number | null>(null);
  const [slotKey, setSlotKey] = useState<string | null>(null);
  const [banning, setBanning] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const week = zombieWeekAt(now);
  const cleared = store.weeks[week.key]?.cleared ?? 0;
  // Opens on the stage to try next.
  const stage = chosen ?? Math.min(zombieLastStage, cleared + 1);
  const conditions = zombieConditionsOf(store, week.key);
  const conditionsAt = (at: number) => conditions && zombieStageConditions(conditions, at);
  const restrictedIds = conditionsAt(stage)?.restrictedIds ?? unrestricted;
  const slots = zombieTeamSlots(store, stage);

  const save = (change: (current: ZombieSurvivalStore) => ZombieSurvivalStore) => {
    const saved = update(change);
    if (!saved) setToast({ text: '저장 실패 · 다시 시도' });
    return saved;
  };
  const saveConditions = (patch: Partial<ZombieConditions>) => save((current) => setZombieConditions(current, week.key, patch));
  /** The dialog shows its own error, so a failed save is thrown there. */
  const saveBans = (bans: ZombieConditions['bans']) => { if (!saveConditions({ bans })) throw new Error('storage'); };
  const replaceTeam = (team: ZombieTeam | undefined, text: string) => {
    const before = store.teams[stage];
    const owner = getAccountScope();
    if (save((current) => setZombieTeam(current, stage, team))) setToast({ text, undo: () => {
      if (isCurrentAccountScope(owner)) save((current) => setZombieTeam(current, stage, before));
      setToast(null);
    } });
  };
  const bans = conditions?.bans ?? [];

  return <section className={styles.page} data-testid="zombie-survival">
    <ZombieHero cleared={cleared} previous={store.weeks[week.previousKey]?.cleared ?? 0} remaining={formatZombieRemaining(week.endsAt - now)} />
    <ZombieConditionsCard conditions={conditions} disabled={!ready} onChange={saveConditions} onEditBans={() => setBanning(true)} />
    <section className={styles.board} aria-label="단계별 편성">
      <ZombieStageBar stage={stage} cleared={cleared} conditionsAt={conditionsAt} onSelect={setChosen} />
      <ZombieStageTeam stage={stage} slots={slots} restrictedIds={restrictedIds} cleared={stage <= cleared} disabled={!ready} copyFrom={nearestZombieTeam(store, stage)}
        onOpen={setSlotKey} onSwap={(from, to) => save((current) => applyZombieSlots(current, stage, { [from.slotKey]: to.member, [to.slotKey]: from.member }))}
        onCopy={(from) => replaceTeam(store.teams[from], `${from}단계 팀 복사됨`)} onClear={() => replaceTeam(undefined, `${stage}단계 편성 비움`)}
        onCleared={(done) => {
          // Stay on this stage; without a chosen one the page would jump to the next.
          setChosen(stage);
          save((current) => setZombieCleared(current, week.key, done ? stage : stage - 1));
        }} />
    </section>
    {slotKey ? <PvpTeamPicker key={slotKey} title={`좀비 서바이벌 ${stage}단계`} slotNames={zombieSlotNames} scopes={[{ key: 'zombie', label: '좀비 서바이벌', unique: 'team', restrictedIds, teams: [{ key: 'team', label: `${stage}단계`, slots }] }]}
      initialScope="zombie" initialTeam="team" initialSlotKey={slotKey} options={pvpCatalogOptions} owned={owned} leader={false}
      onSave={(changes) => update((current) => applyZombieSlots(current, stage, changes))} onClose={() => setSlotKey(null)} /> : null}
    {banning ? <PvpRestrictionDialog options={pvpCatalogOptions} restrictions={bans} onAdd={(option) => saveBans([...bans, restrictionFromSelection('Team Battle Arena', option)])}
      onAddTrait={(icon) => saveBans([...bans, pvpTraitRestriction(icon)])} onRemove={(id) => saveBans(bans.filter((ban) => ban.id !== id))} onClear={() => saveBans([])} onClose={() => setBanning(false)} /> : null}
    {toast ? <div className={pvpStyles.toast} role="status" data-error={toast.undo ? undefined : true}>
      {toast.undo ? <Check size={15} aria-hidden="true" /> : <CircleAlert size={15} aria-hidden="true" />}<span>{toast.text}</span>
      {toast.undo ? <button type="button" onClick={toast.undo}><RotateCcw size={13} aria-hidden="true" />되돌리기</button> : null}
    </div> : null}
  </section>;
}
