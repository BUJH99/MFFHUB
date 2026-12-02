export type PvpScoreContent = 'Team Battle Arena' | 'Otherworld' | 'Timeline Battle';
export type PveWeeklyContent = 'ABX' | 'ABL' | 'Infinity Challenge';

export const pveWeeklyModes: Array<{ content: PveWeeklyContent; label: string; shortLabel: string; accent: string }> = [
  { content: 'ABX', label: 'ABX', shortLabel: 'ABX', accent: 'bg-orange-50 text-orange-700 ring-orange-100' },
  { content: 'ABL', label: 'ABL', shortLabel: 'ABL', accent: 'bg-purple-50 text-purple-700 ring-purple-100' },
  { content: 'Infinity Challenge', label: '인피니티 챌린지', shortLabel: 'IC', accent: 'bg-blue-50 text-blue-700 ring-blue-100' },
];
