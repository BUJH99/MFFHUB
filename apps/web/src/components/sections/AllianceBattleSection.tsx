import { AllianceBattleSchedule } from '@/components/AllianceBattleSchedule';

type AllianceBattleSectionProps = {
  today: string;
};

export function AllianceBattleSection({ today }: AllianceBattleSectionProps) {
  return (
    <section>
      <AllianceBattleSchedule today={today} />
    </section>
  );
}
