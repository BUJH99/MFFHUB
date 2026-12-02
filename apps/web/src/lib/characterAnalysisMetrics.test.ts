import { describe, expect, it } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { emptyAnalysisFilters, normalizeAnalysisRow } from './characterAnalysis';
import { buildAnalysisDistributions, comparisonCsv, comparisonMetrics, evaluateMetric, selectComparisonGroup, setupChecks, tierSettingMatrix, typeCtpMatrix, typeTierMatrix, uruSlotDistribution } from './characterAnalysisMetrics';

const base: CatalogCharacter = { id: 'fixture', name: 'Fixture', imageUrl: '/test.webp', type: 'Blast', side: 'Hero', tags: [], sourceStatus: 'manual', uniforms: [{ name: 'Uniform' }] };
const row = (id: string, patch: Record<string, unknown>) => normalizeAnalysisRow({ ...base, id }, patch);
const rows = [
  row('a', { tier: 'T4', level: 80, ctp: 'Mighty Rage', artifactStars: 6, ownedUniforms: { '0:Uniform': true }, uniformRanks: { '0:Uniform': ['mythic'] }, selectedUniformKey: '0:Uniform', typeEnhancement: 6, eliteGearUnlocked: true, eliteGearLevel: 20, iso8Set: 'overdrive', uruSlots: Array(20).fill('odin:heal') }),
  row('b', { tier: 'T4', level: 80, ctp: 'Ultimate Obelisk', artifactStars: 0, ownedUniforms: { '0:Uniform': false }, typeEnhancement: 0, eliteGearUnlocked: false, uruSlots: Array(20).fill('none') }),
  row('c', { tier: 'T3', ctp: 'Rage', artifactStars: 4 }),
  row('d', { tier: 'T3' }),
  row('e', { tier: 'invalid', ctp: 'Unrecognized' }),
];

describe('comparison denominator contracts', () => {
  it('compares only verified gear states and keeps unknown input visible', () => {
    const metric = evaluateMetric(rows, 'ctp');
    expect(metric).toMatchObject({ matched: 2, known: 3, unknown: 2, total: 5, matchedIds: ['a', 'c'], unmatchedIds: ['b'], unknownIds: ['d', 'e'] });
    expect(metric.percent).toBeCloseTo(66.6667, 3);
  });

  it('uses different explicit denominators for different measures', () => {
    expect(evaluateMetric(rows, 'artifact4')).toMatchObject({ matched: 2, known: 3, unknown: 2 });
    expect(evaluateMetric(rows, 'level80')).toMatchObject({ matched: 2, known: 2, unknown: 3, percent: 100 });
    expect(evaluateMetric(rows, 'mythic')).toMatchObject({ matched: 1, known: 2, unknown: 3, percent: 50 });
    expect(evaluateMetric(rows, 'iso8')).toMatchObject({ matched: 1, known: 1, unknown: 4, percent: 100 });
  });

  it('does not turn an empty or all-unknown group into zero percent', () => {
    expect(evaluateMetric([], 'ctp')).toMatchObject({ percent: null, known: 0, matched: 0, unknown: 0 });
    expect(evaluateMetric([rows[3]], 'ctp')).toMatchObject({ percent: null, known: 0, unknown: 1 });
    expect(evaluateMetric([rows[1]], 'ctp')).toMatchObject({ percent: 0, known: 1, unknown: 0 });
  });

  it('partitions every metric into matched, unmatched and unknown without duplicate people', () => {
    for (const definition of comparisonMetrics) {
      const metric = evaluateMetric(rows, definition.key);
      expect(metric.matchedIds.length + metric.unmatchedIds.length + metric.unknownIds.length).toBe(rows.length);
      expect(metric.known + metric.unknown).toBe(rows.length);
      expect(metric.matched).toBeLessThanOrEqual(metric.known);
      if (metric.percent !== null) { expect(metric.percent).toBeGreaterThanOrEqual(0); expect(metric.percent).toBeLessThanOrEqual(100); }
    }
  });

  it('supports preset and custom groups without including unknown tiers in non-T4', () => {
    expect(selectComparisonGroup(rows, 'T4').map(item => item.id)).toEqual(['a', 'b']);
    expect(selectComparisonGroup(rows, 'nonT4').map(item => item.id)).toEqual(['c', 'd']);
    expect(selectComparisonGroup(rows, 'withoutCtp').map(item => item.id)).toEqual(['b']);
    expect(selectComparisonGroup(rows, 'custom', { ...emptyAnalysisFilters, tier: 'T3', gear: 'ctp' }).map(item => item.id)).toEqual(['c']);
    expect(selectComparisonGroup(rows, 'all')).toHaveLength(5);
  });

  it('evaluates full slots and Odin ownership independently for legacy data', () => {
    const legacy = row('old', { odinBlessingCount: 3 });
    expect(evaluateMetric([legacy], 'uru20')).toMatchObject({ percent: null, unknown: 1 });
    expect(evaluateMetric([legacy], 'odin')).toMatchObject({ matched: 1, percent: 100 });
    expect(uruSlotDistribution([legacy], 'odin')).toEqual([]);
  });

  it('treats locked elite equipment as not at level 20, but an opened missing level as unknown', () => {
    const opened = row('opened', { eliteGearUnlocked: true });
    expect(evaluateMetric([rows[0], rows[1], opened], 'elite20')).toMatchObject({ matched: 1, known: 2, unknown: 1, percent: 50 });
  });
});

describe('expanded distribution invariants', () => {
  it('preserves populations across type/equipment and tier/setting cross views', () => {
    const ctp = typeCtpMatrix(rows);
    expect(ctp.groups.reduce((sum, group) => sum + group.total, 0)).toBe(5);
    expect(ctp.groups[0].cells.reduce((sum, cell) => sum + cell.ids.length, 0)).toBe(5);
    const tiers = tierSettingMatrix(rows);
    expect(tiers.reduce((sum, tier) => sum + tier.total, 0)).toBe(5);
    expect(tiers.find(tier => tier.tier === 'T4')?.metrics.find(metric => metric.key === 'ctp')).toMatchObject({ matched: 1, known: 2, percent: 50 });
  });

  it('exports comparison denominators and leaves unavailable deltas blank', () => {
    const csv = comparisonCsv([rows[0]], [rows[3]], 'A', 'B');
    expect(csv.split('\r\n')).toHaveLength(15);
    expect(csv).toContain('"CTP 장착","A","1","1","1","0","100","B","1","0","0","1","",""');
    expect(csv).not.toContain('NaN');
  });

  it('keeps person-grain bins summing to the exact row population', () => {
    const data = buildAnalysisDistributions(rows);
    for (const key of ['tier', 'artifact', 'gear', 'type', 'side', 'level', 'enhancement', 'elite', 'iso8', 'appearance', 'uniformCount', 'uruCompleteness'] as const) {
      expect(data[key].reduce((sum, item) => sum + item.value, 0), key).toBe(rows.length);
    }
    expect(data.ctpGrade.reduce((sum, item) => sum + item.value, 0)).toBe(2);
    expect(data.ctpRole.reduce((sum, item) => sum + item.value, 0)).toBe(2);
    expect(data.uniform.reduce((sum, item) => sum + item.value, 0)).toBe(1);
  });

  it('keeps type/tier cross-table row and column totals consistent', () => {
    const matrix = typeTierMatrix(rows);
    expect(matrix.reduce((sum, item) => sum + item.rows.length, 0)).toBe(rows.length);
    expect(matrix[0].cells.map(item => item.ids.length)).toEqual([2, 2, 0, 0, 0, 1]);
    expect(rows.map(item => item.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('counts blessing slots once even when each has two stat contributions', () => {
    expect(uruSlotDistribution([rows[0]], 'odin')).toEqual([{ key: 'odin:heal', label: 'Heal', value: 20, ids: ['a'], color: expect.any(String) }]);
  });

  it('provides actionable saved-state checks without treating unknown as empty', () => {
    const checks = setupChecks(rows);
    expect(checks.find(item => item.key === 't4-gear')?.ids).toEqual(['b']);
    expect(checks.find(item => item.key === 'gear-unknown')?.ids).toEqual(['d', 'e']);
    expect(checks.find(item => item.key === 'artifact-missing')?.ids).toEqual(['d', 'e']);
  });
});
