import type { ScheduleContent, TeamKind, UsageRoleGroup } from './allianceBattleSheet';

type PresetCtp = 'Ascent' | 'Competition' | 'Energy' | 'Insight' | 'Judgement' | 'Liberation' | 'Rage';
type PresetSlot = readonly [characterId: string, ctp: PresetCtp, role?: UsageRoleGroup];
export type PresetTeam = readonly [PresetSlot, PresetSlot, PresetSlot];
type BattlePreset = Record<TeamKind, PresetTeam>;

const combo = (tagPlay: PresetTeam, soloDeal = tagPlay): BattlePreset => ({ tagPlay, soloDeal });

// 정보 공유.xlsx · 극레얼 · 고스펙(태그플) / 일반(솔딜) · 2026-12-01
const freeExtreme = combo(
  [['philcoulson', 'Insight'], ['doctorstrange', 'Rage'], ['valkyrie', 'Liberation']],
  [['jeangrey', 'Competition'], ['satana', 'Liberation'], ['dazzler', 'Insight']],
);
const infinityChallenge = combo(
  [['storm', 'Rage'], ['nickfury', 'Liberation'], ['dazzler', 'Ascent']],
  [['mephisto', 'Competition'], ['satana', 'Liberation'], ['ghostpanther', 'Insight']],
);
const universalVillain = combo(
  [['mephisto', 'Competition'], ['hadespluto', 'Competition'], ['hela', 'Liberation']],
  [['mephisto', 'Competition'], ['hadespluto', 'Competition', 'buffer'], ['morganlefay', 'Insight']],
);
const universalHeroMale = combo(
  [['loki', 'Rage'], ['odin', 'Competition'], ['thor', 'Rage']],
  [['doctorvoodoo', 'Insight'], ['odin', 'Competition'], ['novarichardrider', 'Liberation']],
);
const freeLegend = combo(
  [['lunasnow', 'Competition'], ['mistyknight', 'Ascent'], ['ancientone', 'Liberation']],
  [['athena', 'Insight'], ['odin', 'Competition'], ['yondu', 'Liberation']],
);
const universalMale = combo(
  [['odin', 'Competition'], ['zeus', 'Judgement'], ['novarichardrider', 'Ascent']],
  [['doctorvoodoo', 'Insight'], ['odin', 'Competition'], ['novarichardrider', 'Liberation']],
);
const universalHuman = combo(
  [['morganlefay', 'Ascent'], ['scarletwitch', 'Competition'], ['satana', 'Liberation']],
  [['morganlefay', 'Insight'], ['scarletwitch', 'Rage'], ['satana', 'Liberation']],
);

export const allianceBattlePresets: Record<ScheduleContent, Partial<Record<number, BattlePreset>>> = {
  ABX: {
    1: combo(
      [['lunasnow', 'Competition'], ['mistyknight', 'Ascent'], ['whitefox', 'Liberation']],
      [['lunasnow', 'Competition'], ['mistyknight', 'Insight'], ['whitefox', 'Liberation']],
    ),
    2: freeExtreme,
    4: combo(
      [['valkyrie', 'Rage'], ['deathbird', 'Rage'], ['athena', 'Insight']],
      [['athena', 'Insight'], ['deathbird', 'Rage'], ['valkyrie', 'Liberation']],
    ),
    5: combo(
      [['blackcat', 'Insight'], ['bullseye', 'Rage'], ['sin', 'Liberation']],
      [['bullseye', 'Rage'], ['blackcat', 'Insight'], ['sin', 'Liberation']],
    ),
    6: universalVillain,
    7: combo(
      [['wolverine', 'Energy'], ['magneto', 'Rage'], ['cyclops', 'Liberation']],
      [['silversamurai', 'Insight'], ['magneto', 'Rage'], ['cyclops', 'Liberation']],
    ),
    8: combo(
      [['gladiator', 'Rage'], ['hulk', 'Competition'], ['mbaku', 'Ascent']],
      [['mbaku', 'Insight'], ['hulk', 'Rage'], ['valkyrie', 'Liberation']],
    ),
    9: freeExtreme,
    11: combo(
      [['mbaku', 'Ascent'], ['hulk', 'Competition'], ['redshehulk', 'Liberation']],
      [['mbaku', 'Insight'], ['hulk', 'Rage'], ['taskmaster', 'Liberation']],
    ),
    12: universalHeroMale,
    13: combo(
      [['philcoulson', 'Insight'], ['doctorstrange', 'Rage'], ['cyclops', 'Liberation']],
      [['philcoulson', 'Insight'], ['magneto', 'Rage'], ['cyclops', 'Liberation']],
    ),
    14: combo(
      [['jeangrey', 'Competition'], ['polaris', 'Insight'], ['cyclops', 'Liberation']],
      [['jeangrey', 'Competition'], ['polaris', 'Insight'], ['mystique', 'Liberation']],
    ),
    15: universalVillain,
    16: freeExtreme,
    18: combo(
      [['mysterio', 'Insight'], ['annihilus', 'Competition'], ['redskull', 'Liberation']],
      [['mysterio', 'Insight'], ['doctorstrange', 'Rage'], ['redskull', 'Liberation']],
    ),
    19: universalHeroMale,
    20: combo([['lilandra', 'Insight'], ['deathbird', 'Rage'], ['valkyrie', 'Liberation']]),
    21: combo(
      [['sistergrimm', 'Competition'], ['echo', 'Ascent'], ['ancientone', 'Liberation']],
      [['sistergrimm', 'Competition'], ['echo', 'Insight'], ['ancientone', 'Liberation']],
    ),
    22: combo(
      [['greengoblin', 'Competition'], ['bullseye', 'Rage'], ['scarletspider', 'Insight']],
      [['scarletspider', 'Insight'], ['greengoblin', 'Competition'], ['nickfury', 'Liberation']],
    ),
    23: freeExtreme,
    25: combo(
      [['loki', 'Rage'], ['odin', 'Competition'], ['thor', 'Rage']],
      [['ronan', 'Insight'], ['odin', 'Competition'], ['yondu', 'Liberation']],
    ),
    26: combo(
      [['deathbird', 'Rage'], ['ares', 'Rage'], ['hulk', 'Liberation']],
      [['sandman', 'Insight'], ['deathbird', 'Rage'], ['taskmaster', 'Liberation']],
    ),
    27: universalHuman,
    28: combo(
      [['enchantress', 'Ascent'], ['deathbird', 'Rage'], ['sin', 'Liberation']],
      [['enchantress', 'Insight'], ['deathbird', 'Rage'], ['sin', 'Liberation']],
    ),
  },
  ABL: {
    1: universalMale,
    2: freeLegend,
    3: infinityChallenge,
    4: combo(
      [['morganlefay', 'Ascent'], ['scarletwitch', 'Competition'], ['sin', 'Liberation']],
      [['morganlefay', 'Insight'], ['scarletwitch', 'Rage'], ['sin', 'Liberation']],
    ),
    5: combo(
      [['sistergrimm', 'Competition'], ['echo', 'Ascent'], ['ancientone', 'Liberation']],
      [['sistergrimm', 'Competition'], ['echo', 'Insight'], ['ancientone', 'Liberation']],
    ),
    6: combo(
      [['wintersoldier', 'Rage'], ['ares', 'Rage'], ['hulk', 'Liberation']],
      [['sandman', 'Insight'], ['ares', 'Rage'], ['taskmaster', 'Liberation']],
    ),
    7: combo(
      [['ares', 'Rage'], ['hadespluto', 'Competition'], ['enchantress', 'Ascent']],
      [['enchantress', 'Insight'], ['deathbird', 'Rage'], ['proximamidnight', 'Liberation']],
    ),
    8: universalHuman,
    9: freeLegend,
    10: infinityChallenge,
    11: combo([['mephisto', 'Competition'], ['redhulk', 'Insight'], ['redskull', 'Liberation']]),
    12: combo(
      [['lunasnow', 'Competition'], ['mistyknight', 'Ascent'], ['ancientone', 'Liberation']],
      [['lunasnow', 'Competition'], ['mistyknight', 'Insight'], ['whitefox', 'Liberation']],
    ),
    13: combo(
      [['dazzler', 'Ascent'], ['jeangrey', 'Competition'], ['storm', 'Liberation']],
      [['dazzler', 'Insight'], ['jeangrey', 'Competition'], ['storm', 'Liberation']],
    ),
    14: combo([['greengoblin', 'Competition'], ['nickfury', 'Liberation'], ['scarletspider', 'Insight']]),
    15: combo(
      [['bullseye', 'Rage'], ['spidermanmilesmorales', 'Competition'], ['sin', 'Liberation']],
      [['blackcat', 'Insight'], ['spidermanmilesmorales', 'Competition'], ['sin', 'Liberation']],
    ),
    16: freeLegend,
    17: infinityChallenge,
    18: combo(
      [['lunasnow', 'Competition'], ['mistyknight', 'Ascent'], ['whitefox', 'Liberation']],
      [['lunasnow', 'Competition'], ['mistyknight', 'Insight'], ['whitefox', 'Liberation']],
    ),
    19: combo(
      [['ares', 'Rage'], ['deathbird', 'Rage'], ['athena', 'Insight']],
      [['athena', 'Insight'], ['deathbird', 'Rage'], ['valkyrie', 'Liberation']],
    ),
    20: combo([['philcoulson', 'Insight'], ['magneto', 'Rage'], ['cyclops', 'Liberation']]),
    21: combo(
      [['msmarvelkamalakhan', 'Competition'], ['crystal', 'Competition'], ['medusa', 'Ascent']],
      [['crystal', 'Competition'], ['blackbolt', 'Insight'], ['medusa', 'Liberation']],
    ),
    22: universalMale,
    23: freeLegend,
    24: infinityChallenge,
    25: combo(
      [['jeangrey', 'Competition'], ['satana', 'Liberation'], ['morganlefay', 'Ascent']],
      [['jeangrey', 'Competition'], ['satana', 'Liberation'], ['morganlefay', 'Insight']],
    ),
    26: combo([['athena', 'Insight'], ['odin', 'Competition'], ['yondu', 'Liberation']]),
    27: combo(
      [['gambit', 'Rage'], ['magneto', 'Rage'], ['cyclops', 'Liberation']],
      [['silversamurai', 'Insight'], ['magneto', 'Rage'], ['cyclops', 'Liberation']],
    ),
    28: combo(
      [['mbaku', 'Ascent'], ['hulk', 'Competition'], ['redshehulk', 'Liberation']],
      [['mbaku', 'Insight'], ['hulk', 'Rage'], ['taskmaster', 'Liberation']],
    ),
  },
};
