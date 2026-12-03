import { analysisCsv } from './analysisCsv';
import { ctpDefinitions, ctpGradeLabels, ctpRoleOrder } from './ctpInventory';
import { iso8SetOptions, normalUruOptions, odinBlessingOptions } from './myCharacterBuild';
import {
  artifactDistribution, combatTypeLabels, ctpDistribution, distribution, gearDistribution, hasMythicUniform, hasOwnedUniform,
  knownGear, matchesAnalysisFilters, sideLabels, tierDistribution, uniformDistribution, emptyAnalysisFilters,
  type AnalysisFilters, type AnalysisRow, type ChartDatum,
} from './characterAnalysis';

export type ComparisonMetricKey = 'ctp' | 'reforged' | 'artifact4' | 'artifact6' | 'uniform' | 'mythic' | 'selectedMythic' | 'level80' | 'enhancement6' | 'elite' | 'elite20' | 'uru20' | 'odin' | 'iso8';
export type ComparisonMetric = { key: ComparisonMetricKey; label: string; detail: string; evaluate: (row: AnalysisRow) => boolean | null };

export const comparisonMetrics: ComparisonMetric[] = [
  { key: 'ctp', label: 'CTP 장착', detail: '특수장비 상태가 확인된 캐릭터 중 CTP 장착', evaluate: row => knownGear(row) ? row.gear.kind === 'ctp' : null },
  { key: 'reforged', label: '재련 CTP 장착', detail: '강력 또는 찬란 CTP · 오벨리스크 제외', evaluate: row => knownGear(row) ? row.gear.kind === 'ctp' && row.gear.grade !== 'normal' : null },
  { key: 'artifact4', label: '4성 이상 아티팩트', detail: '별 수를 입력한 캐릭터 기준 · 전용 여부는 미판정', evaluate: row => row.build.artifactStars === null ? null : row.build.artifactStars >= 4 },
  { key: 'artifact6', label: '6성 아티팩트', detail: '별 수를 입력한 캐릭터 중 6성', evaluate: row => row.build.artifactStars === null ? null : row.build.artifactStars === 6 },
  { key: 'uniform', label: '유니폼 보유 캐릭터', detail: '보유 표시 1개 이상 · 기본 외형 제외', evaluate: hasOwnedUniform },
  { key: 'mythic', label: '신화 유니폼 보유 캐릭터', detail: '신화 등급 1개 이상 · 캐릭터 중복 제외', evaluate: hasMythicUniform },
  { key: 'selectedMythic', label: '선택 유니폼 신화', detail: '저장된 선택 외형·보유·등급 기준', evaluate: row => row.appearance.status !== 'selected' ? null : row.appearance.base || row.appearance.owned === false ? false : row.appearance.rank === null ? null : row.appearance.rank === 'mythic' },
  { key: 'level80', label: '레벨 80', detail: '레벨 입력 캐릭터 중 80레벨', evaluate: row => row.build.level === null ? null : row.build.level === 80 },
  { key: 'enhancement6', label: '타입강화 6단계', detail: '타입강화 입력 캐릭터 기준', evaluate: row => row.build.typeEnhancement === null ? null : row.build.typeEnhancement === 6 },
  { key: 'elite', label: '엘리트장비 개방', detail: '개방 여부를 입력한 캐릭터 기준', evaluate: row => row.build.eliteGearUnlocked },
  { key: 'elite20', label: '엘리트장비 20레벨', detail: '미개방은 미충족 · 개방 후 레벨 누락은 미입력', evaluate: row => row.build.eliteGearUnlocked === false ? false : row.build.eliteGearUnlocked === null || row.build.eliteGearLevel === null ? null : row.build.eliteGearLevel === 20 },
  { key: 'uru20', label: '우루 20슬롯 장착', detail: '20슬롯 전체 상태를 확인할 수 있는 캐릭터 기준', evaluate: row => row.uru.knownSlots === 20 ? row.uru.equipped === 20 : null },
  { key: 'odin', label: '오딘의 축복 장착', detail: '1개 이상 · 능력치 줄 수가 아닌 슬롯/저장 개수', evaluate: row => row.uru.odin > 0 ? true : row.uru.odinKnown ? false : null },
  { key: 'iso8', label: '공격 옵션 ISO-8 세트', detail: '분노한 헐크·오버드라이브·매의 눈 · 입력 세트 기준', evaluate: row => row.build.iso8Set === null ? null : ['power-of-angry-hulk', 'overdrive', 'hawks-eye'].includes(row.build.iso8Set) },
];

export type MetricResult = { key: ComparisonMetricKey; label: string; matched: number; known: number; unknown: number; total: number; percent: number | null; matchedIds: string[]; unmatchedIds: string[]; unknownIds: string[] };
export function evaluateMetric(rows: readonly AnalysisRow[], key: ComparisonMetricKey): MetricResult {
  const metric = comparisonMetrics.find(item => item.key === key)!;
  const matchedIds: string[] = [], unmatchedIds: string[] = [], unknownIds: string[] = [];
  for (const row of rows) {
    const value = metric.evaluate(row);
    (value === null ? unknownIds : value ? matchedIds : unmatchedIds).push(row.id);
  }
  const known = matchedIds.length + unmatchedIds.length;
  return { key, label: metric.label, matched: matchedIds.length, known, unknown: unknownIds.length, total: rows.length,
    percent: known ? matchedIds.length / known * 100 : null, matchedIds, unmatchedIds, unknownIds };
}

export const comparisonGroups = [
  { key: 'T4', label: '티어 4' }, { key: 'nonT4', label: 'T3·초월·T2·T1' }, { key: 'T3', label: '티어 3' },
  { key: '초월', label: '초월' }, { key: 'T2', label: '티어 2' }, { key: 'T1', label: '티어 1' },
  ...Object.entries(combatTypeLabels).filter(([key]) => key !== 'Unknown').map(([key, label]) => ({ key, label })),
  { key: 'Hero', label: '영웅' }, { key: 'Villain', label: '빌런' }, { key: 'ctp', label: 'CTP 장착' },
  { key: 'withoutCtp', label: '오벨리스크·미장착' }, { key: 'all', label: '전체 저장 캐릭터' }, { key: 'custom', label: '직접 조건 지정' },
];
export function selectComparisonGroup(rows: readonly AnalysisRow[], key: string, filters: AnalysisFilters = emptyAnalysisFilters) {
  return rows.filter(row => {
    if (key === 'custom') return matchesAnalysisFilters(row, filters);
    if (key === 'all') return true;
    if (key === 'nonT4') return row.build.tier !== null && row.build.tier !== 'T4';
    if (key === 'ctp') return row.gear.kind === 'ctp';
    if (key === 'withoutCtp') return row.gear.kind === 'obelisk' || row.gear.kind === 'empty';
    return row.build.tier === key || row.type === key || row.side === key;
  });
}

function numericBins(rows: readonly AnalysisRow[], field: 'level' | 'typeEnhancement' | 'eliteGearLevel', bins: Array<[string, string, number, number]>) {
  return distribution(rows, bins.map(([key, label, min, max]) => ({ key, label, matches: (row: AnalysisRow) => {
    const value = row.build[field];
    return value !== null && value >= min && value <= max;
  } })).concat([{ key: 'unknown', label: '미입력 / 오류', matches: row => row.build[field] === null }]));
}

export function buildAnalysisDistributions(rows: readonly AnalysisRow[]) {
  return {
    tier: tierDistribution(rows), artifact: artifactDistribution(rows), ctp: ctpDistribution(rows), gear: gearDistribution(rows), uniform: uniformDistribution(rows),
    type: distribution(rows, Object.entries(combatTypeLabels).map(([key, label]) => ({ key, label, matches: (row: AnalysisRow) => row.type === key }))),
    side: distribution(rows, Object.entries(sideLabels).map(([key, label]) => ({ key, label, matches: (row: AnalysisRow) => row.side === key }))),
    level: numericBins(rows, 'level', [['under60', '1–59', 1, 59], ['60s', '60–69', 60, 69], ['70', '70', 70, 70], ['70s', '71–79', 71, 79], ['80', '80', 80, 80], ['80s', '81–89', 81, 89], ['90', '90', 90, 90]]),
    enhancement: numericBins(rows, 'typeEnhancement', Array.from({ length: 7 }, (_, value) => [String(value), value + '단계', value, value])),
    elite: distribution(rows, [
      { key: 'open', label: '개방', matches: row => row.build.eliteGearUnlocked === true },
      { key: 'closed', label: '미개방', matches: row => row.build.eliteGearUnlocked === false },
      { key: 'unknown', label: '미입력 / 오류', matches: row => row.build.eliteGearUnlocked === null },
    ]),
    eliteLevel: numericBins(rows.filter(row => row.build.eliteGearUnlocked === true), 'eliteGearLevel', [['0', '0', 0, 0], ['1-9', '1–9', 1, 9], ['10-19', '10–19', 10, 19], ['20', '20', 20, 20]]),
    ctpGrade: distribution(rows.filter(row => row.gear.kind === 'ctp'), Object.entries(ctpGradeLabels).map(([key, label]) => ({ key, label, matches: (row: AnalysisRow) => row.gear.kind === 'ctp' && row.gear.grade === key }))),
    ctpRole: distribution(rows.filter(row => row.gear.kind === 'ctp'), ctpRoleOrder.map(key => ({ key, label: key === 'Support' ? '지원' : key === 'WASTE' ? '기타' : key, matches: (row: AnalysisRow) => row.gear.kind === 'ctp' && row.gear.role === key }))),
    iso8: distribution(rows, [...iso8SetOptions.map(item => ({ key: item.value, label: item.label, matches: (row: AnalysisRow) => row.build.iso8Set === item.value })),
      { key: 'unknown', label: '미입력 / 미인식', matches: row => row.build.iso8Set === null }]),
    appearance: distribution(rows, [
      { key: 'selected', label: '유니폼 선택 저장', matches: row => row.appearance.status === 'selected' && !row.appearance.base },
      { key: 'base', label: '기본 외형 선택', matches: row => row.appearance.status === 'selected' && row.appearance.base },
      { key: 'unspecified', label: '선택 미저장', matches: row => row.appearance.status === 'unspecified' },
      { key: 'unresolved', label: '선택 외형 미확인', matches: row => row.appearance.status === 'unresolved' },
    ]),
    uniformCount: distribution(rows, [
      { key: '0', label: '보유 표시 0벌', matches: row => row.uniforms.every(item => item.owned !== true) },
      { key: '1', label: '보유 표시 1벌', matches: row => row.uniforms.filter(item => item.owned).length === 1 },
      { key: '2', label: '보유 표시 2벌', matches: row => row.uniforms.filter(item => item.owned).length === 2 },
      { key: '3+', label: '보유 표시 3벌 이상', matches: row => row.uniforms.filter(item => item.owned).length >= 3 },
    ]),
    uruCompleteness: distribution(rows, [
      { key: 'full', label: '20슬롯 입력', matches: row => row.uru.knownSlots === 20 },
      { key: 'partial', label: '일부 슬롯 입력', matches: row => row.uru.knownSlots > 0 && row.uru.knownSlots < 20 },
      { key: 'legacy', label: '이전 오딘 저장 형식', matches: row => row.uru.source === 'legacy-odin' || row.uru.source === 'legacy-count' },
      { key: 'missing', label: '슬롯 정보 없음', matches: row => row.uru.knownSlots === 0 && row.uru.source !== 'legacy-odin' && row.uru.source !== 'legacy-count' },
    ]),
  };
}

export function uruSlotDistribution(rows: readonly AnalysisRow[], kind: 'normal' | 'odin'): ChartDatum[] {
  const options = kind === 'normal' ? normalUruOptions : odinBlessingOptions.filter(item => item.value !== 'none');
  return options.map((option, index) => {
    const value = kind + ':' + option.value;
    const ids = rows.filter(row => row.uru.slots.includes(value)).map(row => row.id);
    return { key: value, label: option.label, ids, value: rows.reduce((sum, row) => sum + row.uru.slots.filter(slot => slot === value).length, 0), color: index % 2 ? '#5aa99c' : '#007456' };
  }).filter(item => item.value > 0);
}

export function typeTierMatrix(rows: readonly AnalysisRow[]) {
  return Object.entries(combatTypeLabels).map(([type, label]) => ({
    type, label, rows: rows.filter(row => row.type === type),
    cells: ['T4', 'T3', '초월', 'T2', 'T1', 'unknown'].map(tier => ({
      tier, ids: rows.filter(row => row.type === type && (tier === 'unknown' ? row.build.tier === null : row.build.tier === tier)).map(row => row.id),
    })),
  })).filter(item => item.rows.length > 0);
}

export const fieldCoverage = [
  { key: 'tier', label: '티어', known: (row: AnalysisRow) => row.build.tier !== null },
  { key: 'level', label: '레벨', known: (row: AnalysisRow) => row.build.level !== null },
  { key: 'gear', label: '특수장비', known: knownGear },
  { key: 'artifact', label: '아티팩트 별', known: (row: AnalysisRow) => row.build.artifactStars !== null },
  { key: 'typeEnhancement', label: '타입강화', known: (row: AnalysisRow) => row.build.typeEnhancement !== null },
  { key: 'elite', label: '엘리트 개방 여부', known: (row: AnalysisRow) => row.build.eliteGearUnlocked !== null },
  { key: 'uniform', label: '유니폼 보유 상태', known: (row: AnalysisRow) => row.uniforms.every(item => item.owned !== null) },
  { key: 'iso8', label: 'ISO-8 세트', known: (row: AnalysisRow) => row.build.iso8Set !== null },
  { key: 'uru', label: '우루 20슬롯', known: (row: AnalysisRow) => row.uru.knownSlots === 20 },
  { key: 'appearance', label: '선택 외형', known: (row: AnalysisRow) => row.appearance.status === 'selected' },
];

export function setupChecks(rows: readonly AnalysisRow[]) {
  return [
    { key: 't4-gear', label: 'T4 · CTP 대신 오벨리스크/미장착', detail: '세팅 현황 확인용이며 CTP가 반드시 필요한 캐릭터라는 뜻은 아닙니다.', ids: rows.filter(row => row.build.tier === 'T4' && (row.gear.kind === 'obelisk' || row.gear.kind === 'empty')).map(row => row.id) },
    { key: 'gear-unknown', label: '특수장비 미입력·분류 미확인', detail: '종류를 판단할 수 없어 장착률 계산에서 제외됩니다.', ids: rows.filter(row => !knownGear(row)).map(row => row.id) },
    { key: 'artifact-missing', label: '아티팩트 별 수 미입력', detail: '전용 아티팩트의 보유 여부는 별 수만으로 확인하지 않습니다.', ids: rows.filter(row => row.build.artifactStars === null).map(row => row.id) },
    { key: 'uniform-rank', label: '보유 유니폼 등급 미입력', detail: '보유로 저장했지만 유효한 등급이 없는 유니폼이 있습니다.', ids: rows.filter(row => row.uniforms.some(item => item.owned === true && item.rank === null)).map(row => row.id) },
    { key: 'uniform-selected', label: '선택 외형과 보유 표시 불일치', detail: '미보유 유니폼을 선택했거나 카탈로그에서 외형을 찾지 못했습니다.', ids: rows.filter(row => row.issues.some(issue => issue.startsWith('uniform:'))).map(row => row.id) },
    { key: 'uru-partial', label: '우루 전체 슬롯 확인 필요', detail: '일부 슬롯이나 이전 형식만 있어 전체 장착률을 확정할 수 없습니다.', ids: rows.filter(row => row.uru.knownSlots < 20).map(row => row.id) },
    { key: 'elite-level', label: '엘리트장비 개방 후 레벨 미입력', detail: '개방 상태와 장비 레벨을 함께 확인하세요.', ids: rows.filter(row => row.build.eliteGearUnlocked === true && row.build.eliteGearLevel === null).map(row => row.id) },
    { key: 'invalid', label: '형식·범위 확인이 필요한 저장값', detail: '잘못된 값을 자동으로 0이나 최대치로 바꾸지 않았습니다.', ids: rows.filter(row => row.issues.some(issue => issue.endsWith(':invalid') || issue === 'ctp:unrecognized')).map(row => row.id) },
  ];
}

export const recognizedCtpCount = ctpDefinitions.length;
export const crossMetricKeys: ComparisonMetricKey[] = ['ctp', 'reforged', 'artifact4', 'mythic', 'level80', 'enhancement6', 'uru20', 'odin'];
export function tierSettingMatrix(rows: readonly AnalysisRow[]) {
  return ['T4', 'T3', '초월', 'T2', 'T1', 'unknown'].map(tier => {
    const group = rows.filter(row => tier === 'unknown' ? row.build.tier === null : row.build.tier === tier);
    return { tier, label: tier === 'unknown' ? '티어 미입력' : tier, total: group.length, metrics: crossMetricKeys.map(key => evaluateMetric(group, key)) };
  }).filter(group => group.total > 0);
}

export function typeCtpMatrix(rows: readonly AnalysisRow[]) {
  const activeCtp = ctpDefinitions.filter(definition => rows.some(row => row.gear.kind === 'ctp' && row.gear.ctpId === definition.id));
  const columns = [
    ...activeCtp.map(definition => ({ key: definition.id, label: definition.koreanName, matches: (row: AnalysisRow) => row.gear.kind === 'ctp' && row.gear.ctpId === definition.id })),
    ...(['obelisk', 'empty', 'missing', 'unrecognized'] as const).map(kind => ({ key: kind, label: { obelisk: '오벨리스크', empty: '미장착', missing: '미입력', unrecognized: '미확인' }[kind], matches: (row: AnalysisRow) => row.gear.kind === kind })),
  ];
  return { columns, groups: Object.entries(combatTypeLabels).map(([type, label]) => {
    const matching = rows.filter(row => row.type === type);
    return { type, label, total: matching.length, cells: columns.map(column => ({ key: column.key, label: column.label, ids: matching.filter(column.matches).map(row => row.id) })) };
  }).filter(group => group.total > 0) };
}

export function comparisonCsv(groupA: readonly AnalysisRow[], groupB: readonly AnalysisRow[], labelA: string, labelB: string) {
  const headers = ['지표', '그룹 A 조건', 'A 전체 인원', 'A 충족', 'A 확인 분모', 'A 미입력 제외', 'A 비율(%)', '그룹 B 조건', 'B 전체 인원', 'B 충족', 'B 확인 분모', 'B 미입력 제외', 'B 비율(%)', 'A-B 차이(%p)', '지표 정의'];
  const result = comparisonMetrics.map(metric => {
    const a = evaluateMetric(groupA, metric.key), b = evaluateMetric(groupB, metric.key);
    return [metric.label, labelA, a.total, a.matched, a.known, a.unknown, a.percent, labelB, b.total, b.matched, b.known, b.unknown, b.percent, a.percent === null || b.percent === null ? null : a.percent - b.percent, metric.detail];
  });
  return analysisCsv(headers, result);
}
