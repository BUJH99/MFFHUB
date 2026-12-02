import type { ReactNode } from 'react';
import { contentMeta, usageTeamKinds, usageTeamLabels, type ScheduleContent, type TeamKind } from '@/lib/allianceBattleSheet';
import { SheetHeader, type SheetHeaderSwitcher } from './ui/SheetHeader';

type Switcher<Value extends string> = Omit<SheetHeaderSwitcher<Value>, 'label' | 'options'>;

type Props = {
  content: ScheduleContent | 'all';
  today: string;
  reset?: ReactNode;
  teamSwitch?: Switcher<TeamKind>;
  contentSwitch?: Switcher<ScheduleContent>;
  exportTeamKind?: TeamKind;
};

const teamOptions = usageTeamKinds.map((kind) => ({ value: kind, label: usageTeamLabels[kind] }));
const contentOptions = [{ value: 'ABX', label: 'ABX' }, { value: 'ABL', label: 'ABL' }] as const;

export function AllianceBattleSheetHeader({ content, today, reset, teamSwitch, contentSwitch, exportTeamKind }: Props) {
  const title = contentSwitch ? 'ABX & ABL' : content === 'all' ? 'ABL + ABX' : contentMeta[content].title;
  return <SheetHeader title={title}
    metadata={<time dateTime={today}>{today}</time>} leadingAction={reset}
    trailingText={exportTeamKind ? exportTeamKind === 'tagPlay' ? 'Tag' : 'Solo' : undefined}
    switcher={teamSwitch ? { ...teamSwitch, label: '조합 방식', options: teamOptions } : undefined}
    centerSwitcher={contentSwitch ? { ...contentSwitch, label: '얼라이언스 배틀 모드', options: contentOptions } : undefined} />;
}
