import { ArrowDown, CircleHelp, CircleOff, Shield, Swords, UserRound } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { allianceCatalogId } from '@/lib/allianceBattleSheet';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel } from '@/lib/allianceUsage';
import { allianceNoCtpId, battlePayloadMember, normalizeAllianceCtp, type BattleMemberPayload } from '@/lib/collabAlliance';
import type { ContentPayload } from '@/lib/collaborationTypes';
import { isRecord } from '@/lib/valueGuards';
import styles from './AllianceTeamComparison.module.css';

type Slot = BattleMemberPayload | null;
type Highlights = { portrait: boolean; equipment: boolean; role: boolean };

function readSlots(team?: ContentPayload | null): Slot[] {
  const members = Array.isArray(team?.members) ? team.members : [];
  return Array.from({ length: 3 }, (_, index) => {
    const member: unknown = members[index];
    if (!isRecord(member) || (!member.characterId && !member.legacyName)) return null;
    return {
      characterId: typeof member.characterId === 'string' ? member.characterId : '',
      appearanceId: typeof member.appearanceId === 'string' ? member.appearanceId : '',
      ctpId: typeof member.ctpId === 'string' ? member.ctpId : '',
      ctpGrade: member.ctpGrade === 'mighty' || member.ctpGrade === 'brilliant' ? member.ctpGrade : 'normal',
      role: member.role === 'dealer' ? 'dealer' : 'buffer',
      legacyName: typeof member.legacyName === 'string' ? member.legacyName : undefined,
      legacyPortraitUrl: typeof member.legacyPortraitUrl === 'string' ? member.legacyPortraitUrl : undefined,
    };
  });
}

function equipmentKey(slot: Slot) {
  const id = normalizeAllianceCtp(slot?.ctpId ?? '');
  return id && id !== allianceNoCtpId ? `${id}:${slot?.ctpGrade ?? 'normal'}` : id;
}

function compareSlot(before: Slot, after: Slot): Highlights {
  return {
    portrait: (allianceCatalogId(before?.characterId ?? '') || before?.legacyName)
      !== (allianceCatalogId(after?.characterId ?? '') || after?.legacyName)
      || (before?.appearanceId || before?.legacyPortraitUrl) !== (after?.appearanceId || after?.legacyPortraitUrl),
    equipment: equipmentKey(before) !== equipmentKey(after),
    role: before?.role !== after?.role,
  };
}

function Lineup({ slots, highlights, label, proposed }: {
  slots: Slot[];
  highlights: Highlights[];
  label: string;
  proposed?: boolean;
}) {
  const changedSlots = highlights.filter(({ portrait, equipment, role }) => portrait || equipment || role).length;
  return (
    <section className={styles.lineup} data-proposed={proposed || undefined} aria-label={label}>
      <header className={styles.lineupHeading}>
        <h4>{label}</h4>
        {proposed && changedSlots > 0 ? <span>{changedSlots}슬롯 변경</span> : null}
      </header>
      <ol className={styles.slots}>
        {slots.map((slot, index) => {
          const member = slot ? battlePayloadMember(slot) : null;
          const changed = highlights[index];
          const hasChange = changed.portrait || changed.equipment || changed.role;
          const dealer = slot?.role === 'dealer';
          const RoleIcon = dealer ? Swords : Shield;
          const ctpLabel = slot?.ctpId && member ? allianceUsageEquipmentLabel(member.ctp) : 'CTP 미기록';
          const EmptyCtpIcon = slot?.ctpId === allianceNoCtpId ? CircleOff : CircleHelp;
          return (
            <li key={index} className={styles.slot} data-slot={index + 1} data-changed={hasChange || undefined}>
              <span className={styles.slotNumber} aria-label={`${index + 1}번 슬롯`}>{index + 1}</span>
              <div className={styles.portrait} data-changed={changed.portrait || undefined} data-empty={!member || undefined}>
                {member
                  ? <Image src={member.portraitUrl} alt="" width={76} height={76} unoptimized />
                  : <UserRound size={24} aria-hidden="true" />}
              </div>
              <strong className={styles.name}>{member?.name ?? '빈 슬롯'}</strong>
              {member && slot ? <>
                <span className={styles.uniform} title={member.uniformName}>{member.uniformName}</span>
                <div className={styles.markers}>
                  <span className={styles.gear} title={ctpLabel} data-changed={changed.equipment || undefined} data-grade={slot.ctpId === allianceNoCtpId ? undefined : slot.ctpGrade}>
                    {slot.ctpId && slot.ctpId !== allianceNoCtpId
                      ? <Image src={allianceUsageEquipmentIcon(member.ctp)} alt={ctpLabel} width={20} height={20} unoptimized />
                      : <EmptyCtpIcon size={15} role="img" aria-label={ctpLabel} />}
                  </span>
                  <span className={styles.role} data-changed={changed.role || undefined}>
                    <RoleIcon size={13} aria-hidden="true" />{dealer ? '딜러' : '버퍼'}
                  </span>
                </div>
              </> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function AllianceTeamComparison({ before, after, beforeLabel, afterLabel }: {
  before?: ContentPayload | null;
  after: ContentPayload | null;
  beforeLabel: string;
  afterLabel: string;
}) {
  const previous = readSlots(before);
  const next = readSlots(after);
  const highlights = previous.map((slot, index) => compareSlot(slot, next[index]));
  return (
    <div className={styles.comparison} data-testid="alliance-team-comparison">
      <Lineup slots={previous} highlights={highlights} label={beforeLabel} />
      <ArrowDown className={styles.arrow} size={18} aria-hidden="true" />
      <Lineup slots={next} highlights={highlights} label={afterLabel} proposed />
    </div>
  );
}
