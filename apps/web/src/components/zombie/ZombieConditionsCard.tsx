'use client';

import { Plus, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Stepper } from '@/components/ui/Controls';
import { noZombieConditions, zombieLastStage, zombieSkills, type ZombieConditions } from '@/lib/zombieSurvival';
import { BanPortrait, HazardIcon, SkillLock } from './ZombieIcons';
import styles from './ZombieConditionsCard.module.css';

function Rule({ label, from, onFrom, disabled, children }: { label: string; /** Given only when the rule exists. */ from?: number; onFrom?: (stage: number) => void; disabled?: boolean; children: ReactNode }) {
  return <div className={styles.rule} role="group" aria-label={label}>
    <h3>{label}</h3>
    <div>
      <div className={styles.value}>{children}</div>
      {from !== undefined && onFrom ? <span className={styles.from}><Stepper label={`${label} 시작 단계`} value={from} min={1} max={zombieLastStage} disabled={disabled} onChange={onFrom} />단계부터</span> : null}
    </div>
  </div>;
}

function HazardField({ value, disabled, onSave }: { value: string; disabled: boolean; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() !== value) onSave(draft.trim());
    setDraft(null);
  };
  return <input value={draft ?? value} maxLength={20} placeholder="없음" aria-label="위험 요소 이름" disabled={disabled} onChange={(event) => setDraft(event.target.value)} onBlur={commit}
    onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur(); }} />;
}

type Props = {
  conditions?: ZombieConditions;
  disabled: boolean;
  onChange: (patch: Partial<ZombieConditions>) => void;
  onEditBans: () => void;
};

/** This week's rules on one line, edited in place; every stage reads them from here. */
export function ZombieConditionsCard({ conditions, disabled, onChange, onEditBans }: Props) {
  const { lockedSkills, bans, bansFrom, hazard, hazardFrom } = conditions ?? noZombieConditions;
  return <section className={styles.card} aria-labelledby="zombie-conditions-title">
    <h2 id="zombie-conditions-title">이번 주 조건{conditions || disabled ? null : <em>미입력</em>}</h2>
    <Rule label="스킬 제한">
      {zombieSkills.map((skill) => {
        const locked = lockedSkills.includes(skill);
        return <button key={skill} type="button" className={styles.skill} aria-pressed={locked} aria-label={`${skill}번 스킬 봉인`} title={`${skill}번 스킬`} disabled={disabled}
          onClick={() => onChange({ lockedSkills: locked ? lockedSkills.filter((item) => item !== skill) : [...lockedSkills, skill].sort() })}>{locked ? <SkillLock skill={skill} /> : skill}</button>;
      })}
    </Rule>
    <Rule label="금지 영웅" from={bans.length ? bansFrom : undefined} onFrom={(stage) => onChange({ bansFrom: stage })} disabled={disabled}>
      {bans.map((ban) => <span key={ban.id} className={styles.ban}><BanPortrait ban={ban} />
        <button type="button" aria-label={`${ban.name} 금지 해제`} disabled={disabled} onClick={() => onChange({ bans: bans.filter((item) => item.id !== ban.id) })}><X size={10} strokeWidth={3} aria-hidden="true" /></button>
      </span>)}
      <button type="button" className={styles.add} aria-label="금지 영웅 추가" title="금지 영웅 추가" aria-haspopup="dialog" disabled={disabled} onClick={onEditBans}><Plus size={16} aria-hidden="true" /></button>
    </Rule>
    <Rule label="위험 요소" from={hazard ? hazardFrom : undefined} onFrom={(stage) => onChange({ hazardFrom: stage })} disabled={disabled}>
      {hazard ? <HazardIcon name={hazard} size={36} /> : null}
      <HazardField value={hazard} disabled={disabled} onSave={(name) => onChange({ hazard: name })} />
    </Rule>
  </section>;
}
