import {
  catalogCharacters,
  supportTierCells,
  worldBosses,
  type CatalogCharacter,
  type TierListMode,
  type WorldBossMode,
} from '@mff-data-hub/data';
import { accountStorage } from './accountStorage';
import { readStoredJson } from './browserStorage';
import { isRecord } from './valueGuards';
import { readCachedPublishedContent } from './collaboration';
import type { ContentEntity } from './collaborationTypes';
import { maxMyCharacterLevel } from './myCharacterBuild';
import {
  tierOrder,
  tierLabels,
  uniformRankOrder,
  type AnalysisRow,
  type AnalysisTier,
  type UniformRank,
  type GearState,
} from './characterAnalysis';
import {
  ctpDefinitions,
  ctpGradeLabels,
  getCtpIconSrc,
  parseCtpName,
  type CtpGrade,
  type CtpRole,
} from './ctpInventory';
import {
  applyTierEditorState,
  createTierSeed,
  hideLegacySupportTier,
  tierEntitiesToRows,
  withSupportTierGroups,
} from './collabTier';
import {
  readTierListEditorState,
  type EditableTierRow,
} from './tierListEditor';
import {
  allianceCatalogId,
  sheetCustomizationStorageKey,
  type ScheduleContent,
  type SheetCustomizations,
  type TeamKind,
  type UsageRoleGroup,
} from './allianceBattleSheet';
import {
  allianceEntitiesToView,
  allianceNoCtpId,
  createAllianceSeed,
  resolveAllianceReadEntities,
} from './collabAlliance';
import {
  hasWorldBossStageTeams,
  migrateLegacyWorldBossStagePicks,
  normalizeWorldBossStageTeamStore,
  type WorldBossStageTeamStore,
} from './worldBossTeams';
import {
  getWorldBossConquestSummary,
  parseWorldBossAccountStats,
  worldBossAccountStatsStorageKey,
  type WorldBossAccountStats,
} from './worldBossAccountStats';
import { pvpDecks } from './data';
import { getPvpDeckRows } from './pvpDeck';
import { parsePvpDeckOverrideStore, pvpDeckStorageKey, type PvpDeckMember, type PvpDeckOverrideStore } from './pvpDeckState';
import { getOtherworldBestRows } from './otherworldDeck';
import { getTimelineBestSlots } from './timelineDeck';
import { getTeamBattleBestRows, getTeamBattleRows } from './teamBattleDeck';

const WORLD_BOSS_STAGE_TEAMS_KEY = 'mff-data-hub:world-boss-stage-teams:v3';
const WORLD_BOSS_LEGACY_PICKS_KEY = 'mff-data-hub:world-boss-stage-picks:v2';
const WORLD_BOSS_PROGRESS_KEY = 'mff-data-hub:world-boss-progress:v1';

export const analysisContentStorageKeys = [
  sheetCustomizationStorageKey,
  WORLD_BOSS_STAGE_TEAMS_KEY,
  WORLD_BOSS_LEGACY_PICKS_KEY,
  WORLD_BOSS_PROGRESS_KEY,
  worldBossAccountStatsStorageKey,
  pvpDeckStorageKey,
  'mff-data-hub:tier-list-editor:v1:pve',
  'mff-data-hub:tier-list-editor:v1:pvp',
  'mff-data-hub:tier-list-editor:v1:support',
] as const;

// The in-game badges come from Netmarble forum posts 1830587 and 1726302.
export const tierIconPaths: Record<AnalysisTier, string> = {
  T4: '/mff-assets/tier/ingame-tier-4.png',
  T3: '/mff-assets/tier/ingame-tier-3.png',
  초월: '/mff-assets/tier/ingame-transcended.png',
  T2: '/mff-assets/tier/ingame-tier-2.png',
  T1: '/mff-assets/tier/tier-1-silver.svg',
};

export const tierColors: Record<AnalysisTier, string> = {
  T4: '#08694c',
  T3: '#158062',
  초월: '#7c3aed',
  T2: '#2563eb',
  T1: '#64748b',
};

export const uniformGradeMeta: Record<UniformRank, { label: string; color: string }> = {
  normal: { label: '일반', color: '#475569' },
  advanced: { label: '고급', color: '#15803d' },
  rare: { label: '희귀', color: '#1d4ed8' },
  heroic: { label: '영웅', color: '#7c3aed' },
  legendary: { label: '전설', color: '#b45309' },
  mythic: { label: '신화', color: '#dc2626' },
};

const ctpById = new Map(ctpDefinitions.map((item) => [item.id, item]));
const equippedGearIcon = (gear?: GearState) => gear?.kind === 'ctp' ? getCtpIconSrc(gear.ctpId) : gear?.kind === 'obelisk' ? gear.iconSrc : undefined;
const catalogById = new Map(catalogCharacters.map((item) => [item.id, item]));

function pct(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

export function isPveCtpRole(role: CtpRole) {
  return role === 'PVE' || role === 'SEMI PVE';
}

export function isPvpCtpRole(role: CtpRole) {
  return role === 'PVP' || role === 'SEMI PVP';
}

export function isSupportCtpRole(role: CtpRole) {
  return role === 'Support';
}

/* ============================================================================
 * 1. OVERVIEW: Pure Tier Distribution & Uniform Ownership / Grade Distribution
 * ========================================================================== */

export type OverviewTierItem = {
  key: AnalysisTier | 'lv90' | 'unowned' | 'unranked';
  label: string;
  count: number;
  percent: number;
  iconSrc?: string;
  color: string;
  ids: string[];
};

export type OverviewTierSummary = {
  items: OverviewTierItem[];
  totalWithTier: number;
  totalSaved: number;
  catalogCount: number;
  unregisteredCount: number;
  t4Count: number;
  t3AndTransCount: number;
};

export function buildOverviewTierSummary(
  rows: readonly AnalysisRow[],
  catalog: readonly CatalogCharacter[] = catalogCharacters,
): OverviewTierSummary {
  const byTier = new Map<AnalysisTier, string[]>(tierOrder.map((tier) => [tier, []]));
  const savedIds = new Set(rows.map((row) => row.id));
  const unownedIds = catalog.filter((character) => !savedIds.has(character.id)).map((character) => character.id);
  const lv90Ids: string[] = [];
  const unrankedIds: string[] = [];
  for (const row of rows) {
    if (row.build.tier === 'T4' && row.build.level === maxMyCharacterLevel) lv90Ids.push(row.id);
    else if (row.build.tier) byTier.get(row.build.tier)?.push(row.id);
    else unrankedIds.push(row.id);
  }
  const totalWithTier = Array.from(byTier.values()).reduce((sum, list) => sum + list.length, lv90Ids.length);
  const items: OverviewTierItem[] = tierOrder.map((tier) => {
    const ids = byTier.get(tier) ?? [];
    return {
      key: tier,
      label: tierLabels[tier],
      count: ids.length,
      percent: pct(ids.length, catalog.length),
      iconSrc: tierIconPaths[tier],
      color: tierColors[tier],
      ids,
    };
  });
  items.unshift({
    key: 'lv90',
    label: 'LV90',
    count: lv90Ids.length,
    percent: pct(lv90Ids.length, catalog.length),
    iconSrc: '/mff-assets/tier/level-90-emerald.svg',
    color: '#218359',
    ids: lv90Ids,
  });
  items.push({
    key: 'unowned',
    label: '미보유',
    count: unownedIds.length,
    percent: pct(unownedIds.length, catalog.length),
    iconSrc: '/mff-assets/tier/unowned-silver.svg',
    color: '#bdc7d4',
    ids: unownedIds,
  });
  if (unrankedIds.length) {
    items.push({
      key: 'unranked',
      label: '티어 미입력',
      count: unrankedIds.length,
      percent: pct(unrankedIds.length, catalog.length),
      color: '#91a4b7',
      ids: unrankedIds,
    });
  }
  return {
    items,
    totalWithTier,
    totalSaved: rows.length,
    catalogCount: catalog.length,
    unregisteredCount: unownedIds.length,
    t4Count: (byTier.get('T4')?.length ?? 0) + lv90Ids.length,
    t3AndTransCount: (byTier.get('T3')?.length ?? 0) + (byTier.get('초월')?.length ?? 0),
  };
}

export type UniformScope = 'catalog' | 'owned';

export type OverviewUniformItem = {
  key: 'unowned' | UniformRank | 'unranked';
  label: string;
  count: number;
  percentOfTotal: number;
  percentOfOwned: number | null;
  color: string;
  owned: boolean;
  ids: string[];
};

export type OverviewUniformSummary = {
  scope: UniformScope;
  totalUniforms: number;
  ownedCount: number;
  unownedCount: number;
  ownedPercent: number;
  unownedPercent: number;
  mythicCount: number;
  unownedItem: OverviewUniformItem;
  gradeItems: OverviewUniformItem[];
  allItems: OverviewUniformItem[];
};

export function buildOverviewUniformSummary(
  rows: readonly AnalysisRow[],
  catalog: readonly CatalogCharacter[] = catalogCharacters,
  scope: UniformScope = 'catalog',
): OverviewUniformSummary {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const gradeCounts = new Map<UniformRank, { count: number; ids: Set<string> }>(
    uniformRankOrder.map((rank) => [rank, { count: 0, ids: new Set<string>() }]),
  );
  let unrankedCount = 0;
  const unrankedIds = new Set<string>();
  let unownedCount = 0;
  const unownedIds = new Set<string>();
  let ownedCount = 0;

  const charactersInScope = scope === 'catalog' ? catalog : rows.map((row) => row.character);

  for (const character of charactersInScope) {
    const row = rowById.get(character.id);
    if (row) {
      for (const uniform of row.uniforms) {
        if (uniform.owned === true) {
          ownedCount += 1;
          if (uniform.rank && gradeCounts.has(uniform.rank)) {
            const bucket = gradeCounts.get(uniform.rank)!;
            bucket.count += 1;
            bucket.ids.add(row.id);
          } else {
            unrankedCount += 1;
            unrankedIds.add(row.id);
          }
        } else {
          unownedCount += 1;
          unownedIds.add(row.id);
        }
      }
    } else {
      const nonBaseCount = character.uniforms.filter((uniform) => !uniform.baseCharacter).length;
      if (nonBaseCount > 0) {
        unownedCount += nonBaseCount;
      }
    }
  }

  const totalUniforms = ownedCount + unownedCount;
  const unownedItem: OverviewUniformItem = {
    key: 'unowned',
    label: '미보유',
    count: unownedCount,
    percentOfTotal: pct(unownedCount, totalUniforms),
    percentOfOwned: null,
    color: '#94a3b8',
    owned: false,
    ids: [...unownedIds],
  };

  // Display Mythic -> Normal (highest to lowest) for intuitive MFF reading
  const gradeItems: OverviewUniformItem[] = [...uniformRankOrder].reverse().map((rank) => {
    const meta = uniformGradeMeta[rank];
    const bucket = gradeCounts.get(rank)!;
    return {
      key: rank,
      label: meta.label,
      count: bucket.count,
      percentOfTotal: pct(bucket.count, totalUniforms),
      percentOfOwned: pct(bucket.count, ownedCount),
      color: meta.color,
      owned: true,
      ids: [...bucket.ids],
    };
  });

  if (unrankedCount > 0) {
    gradeItems.push({
      key: 'unranked',
      label: '등급 미지정',
      count: unrankedCount,
      percentOfTotal: pct(unrankedCount, totalUniforms),
      percentOfOwned: pct(unrankedCount, ownedCount),
      color: '#64748b',
      owned: true,
      ids: [...unrankedIds],
    });
  }

  return {
    scope,
    totalUniforms,
    ownedCount,
    unownedCount,
    ownedPercent: pct(ownedCount, totalUniforms),
    unownedPercent: pct(unownedCount, totalUniforms),
    mythicCount: gradeCounts.get('mythic')?.count ?? 0,
    unownedItem,
    gradeItems,
    allItems: [...gradeItems, unownedItem],
  };
}

/* ============================================================================
 * 2. TIER LIST INTEGRATION (PVE / PVP / Support)
 * ========================================================================== */

export type TierBadgeTone = 'meta' | 'niche' | 's' | 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'poop';

export type BuildGap = {
  code: string;
  label: string;
  severity: 'high' | 'medium' | 'low';
};

export type TierCharacterEval = {
  key: string;
  mode: TierListMode;
  characterId: string;
  name: string;
  imageUrl: string;
  combatType: string;
  rankKey: string;
  rankTitle: string;
  rankShort: string;
  rankTone: TierBadgeTone;
  rankPriority: number;
  supportContext?: 'pve' | 'pvp' | 'shared';
  recommendedCtpId: string;
  recommendedCtpLabel: string;
  recommendedCtpIconSrc?: string;
  recommendedUniformName: string;
  hasRecommendedUniform: boolean;
  owned: boolean;
  currentTier: AnalysisTier | null;
  level: number | null;
  equippedCtpLabel: string;
  equippedCtpIconSrc?: string;
  equippedCtpGrade?: CtpGrade;
  artifactStars: number | null;
  typeEnhancement: number | null;
  status: 'ready' | 'needs_gear' | 'needs_tier' | 'unowned';
  readinessScore: number;
  priorityScore: number;
  gaps: BuildGap[];
};

export type TierRankSummary = {
  rankKey: string;
  title: string;
  shortLabel: string;
  tone: TierBadgeTone;
  total: number;
  t4Count: number;
  t3TransCount: number;
  t2t1Count: number;
  unownedCount: number;
  readyCount: number;
  ids: string[];
  t4Ids: string[];
  gapIds: string[];
};

export type TierModeAnalysis = {
  mode: TierListMode;
  label: string;
  totalEntries: number;
  ownedCount: number;
  t4Count: number;
  metaTotal: number;
  metaT4Count: number;
  metaReadyCount: number;
  metaReadinessPercent: number;
  topTierTotal: number;
  topTierReadyCount: number;
  ranks: TierRankSummary[];
  entries: TierCharacterEval[];
  upgradeQueue: TierCharacterEval[];
};

export type TierListAnalysisBundle = Record<TierListMode, TierModeAnalysis>;

export type TierSourceModeData = {
  rows: EditableTierRow[];
  ctpByKey: Record<string, string>;
};

export type TierListSourceBundle = Record<TierListMode, TierSourceModeData>;

function classifyTierRank(title: string): { short: string; tone: TierBadgeTone; priority: number; isTop: boolean; isMeta: boolean } {
  const upper = title.toUpperCase();
  // PVP ranks by letter: SS is its top tier, and D–F sit between C and Poop.
  if (/^SS(-TIER)?$/.test(upper)) return { short: 'SS', tone: 'meta', priority: 0, isTop: true, isMeta: true };
  const low = /^([DEF])(-TIER)?$/.exec(upper)?.[1];
  if (low) return { short: low, tone: low.toLowerCase() as TierBadgeTone, priority: { D: 5.25, E: 5.5, F: 5.75 }[low] ?? 5.75, isTop: false, isMeta: false };
  if (upper.includes('META')) return { short: upper.includes('PVE') ? 'PVE META' : upper.includes('PVP') ? 'PVP META' : 'META', tone: 'meta', priority: 0, isTop: true, isMeta: true };
  if (upper.includes('NICHE')) return { short: 'NICHE', tone: 'niche', priority: 1, isTop: true, isMeta: false };
  if (upper.startsWith('S') || upper.includes('S-TIER')) return { short: 'S', tone: 's', priority: 2, isTop: true, isMeta: false };
  if (upper.includes('PVE A')) return { short: 'PVE A', tone: 'a', priority: 3, isTop: true, isMeta: false };
  if (upper.includes('PVP A')) return { short: 'PVP A', tone: 'a', priority: 3, isTop: true, isMeta: false };
  if (upper.startsWith('A') || upper.includes('A-TIER')) return { short: 'A', tone: 'a', priority: 3, isTop: false, isMeta: false };
  if (upper.includes('PVE B')) return { short: 'PVE B', tone: 'b', priority: 4, isTop: false, isMeta: false };
  if (upper.includes('PVP B')) return { short: 'PVP B', tone: 'b', priority: 4, isTop: false, isMeta: false };
  if (upper.startsWith('B') || upper.includes('B-TIER')) return { short: 'B', tone: 'b', priority: 4, isTop: false, isMeta: false };
  if (upper.startsWith('C') || upper.includes('C-TIER')) return { short: 'C', tone: 'c', priority: 5, isTop: false, isMeta: false };
  return { short: upper.includes('POOR') ? 'POOR' : 'POOP', tone: 'poop', priority: 6, isTop: false, isMeta: false };
}

function getSupportContext(tierId: string, title: string): 'pve' | 'pvp' | 'shared' | undefined {
  const cell = supportTierCells.find((item) => item.id === tierId || item.title === title);
  if (cell) {
    if (cell.context === 'PVE') return 'pve';
    if (cell.context === 'PVP') return 'pvp';
    return 'shared';
  }
  const upper = title.toUpperCase();
  if (upper.includes('PVE')) return 'pve';
  if (upper.includes('PVP')) return 'pvp';
  return undefined;
}

function evaluateTierCharacter(
  mode: TierListMode,
  rowTitle: string,
  tierId: string,
  entry: EditableTierRow['entries'][number],
  recommendedCtpId: string,
  analysisRow?: AnalysisRow,
): TierCharacterEval {
  const rankMeta = classifyTierRank(rowTitle);
  const supportContext = mode === 'support' ? getSupportContext(tierId, rowTitle) : undefined;
  const recDef = ctpById.get(recommendedCtpId);
  const recommendedCtpLabel = recDef?.koreanName ?? (recommendedCtpId === 'ultimate-obelisk' ? '오벨리스크' : recommendedCtpId);
  const recommendedCtpIconSrc = recDef ? getCtpIconSrc(recDef.id) : undefined;
  const characterId = entry.character?.id ?? entry.catalogId ?? entry.key;
  const recommendedUniformName = entry.latestUniform?.name ?? entry.sourceLabel;

  const gaps: BuildGap[] = [];
  let readinessScore = 0;

  if (!analysisRow) {
    gaps.push({ code: 'unowned', label: '미보유 / 미등록', severity: rankMeta.isMeta ? 'high' : 'medium' });
    return {
      key: entry.key,
      mode,
      characterId,
      name: entry.displayName,
      imageUrl: entry.imageUrl,
      combatType: entry.type,
      rankKey: tierId,
      rankTitle: rowTitle,
      rankShort: rankMeta.short,
      rankTone: rankMeta.tone,
      rankPriority: rankMeta.priority,
      supportContext,
      recommendedCtpId,
      recommendedCtpLabel,
      recommendedCtpIconSrc,
      recommendedUniformName,
      hasRecommendedUniform: false,
      owned: false,
      currentTier: null,
      level: null,
      equippedCtpLabel: '미보유',
      artifactStars: null,
      typeEnhancement: null,
      status: 'unowned',
      readinessScore: 0,
      priorityScore: (6 - rankMeta.priority) * 20 + (rankMeta.isMeta ? 25 : 5),
      gaps,
    };
  }

  const tier = analysisRow.build.tier;
  const isT4 = tier === 'T4';
  const isT3OrTrans = tier === 'T3' || tier === '초월';

  // 1) Tier readiness (40 pts)
  if (mode === 'support') {
    if (isT4) {
      readinessScore += 40;
    } else if (isT3OrTrans) {
      readinessScore += 34;
      if (rankMeta.isMeta) gaps.push({ code: 'tier-t4-opt', label: 'T4 승급 시 WBL+ 활용 확대', severity: 'low' });
    } else {
      readinessScore += 10;
      gaps.push({ code: 'tier', label: 'T3/초월 승급 필요', severity: rankMeta.isMeta ? 'high' : 'medium' });
    }
  } else {
    if (isT4) {
      readinessScore += 40;
    } else if (isT3OrTrans) {
      readinessScore += 20;
      gaps.push({ code: 'tier', label: 'T4 승급 필요', severity: rankMeta.isTop ? 'high' : 'medium' });
    } else {
      readinessScore += 5;
      gaps.push({ code: 'tier', label: `T4 미달성 (현재 ${tier ?? '미지정'})`, severity: rankMeta.isTop ? 'high' : 'medium' });
    }
  }

  // 2) CTP readiness (35 pts)
  const gear = analysisRow.gear;
  const equippedCtpLabel = gear.kind === 'ctp'
    ? `${ctpGradeLabels[gear.grade]} ${gear.label}`
    : gear.kind === 'obelisk'
      ? gear.label
      : '미장착';
  const equippedCtpIconSrc = equippedGearIcon(gear);
  const equippedCtpGrade = gear.kind === 'ctp' ? gear.grade : undefined;

  if (recommendedCtpId === 'ultimate-obelisk') {
    if (gear.kind === 'ctp' || gear.kind === 'obelisk') {
      readinessScore += 35;
    } else {
      gaps.push({ code: 'gear', label: '특수장비 미장착', severity: 'low' });
    }
  } else if (gear.kind !== 'ctp') {
    gaps.push({
      code: 'ctp-missing',
      label: `CTP 미장착 (권장: ${recommendedCtpLabel})`,
      severity: rankMeta.isTop ? 'high' : 'medium',
    });
  } else {
    const exactMatch = gear.ctpId === recommendedCtpId;
    const roleMatch =
      mode === 'pve' ? isPveCtpRole(gear.role)
        : mode === 'pvp' ? isPvpCtpRole(gear.role)
          : isSupportCtpRole(gear.role);

    if (exactMatch) {
      readinessScore += 35;
    } else if (roleMatch) {
      readinessScore += 28;
      if (rankMeta.isMeta) {
        gaps.push({ code: 'ctp-alt', label: `추천 CTP 차이 (권장: ${recommendedCtpLabel})`, severity: 'low' });
      }
    } else {
      readinessScore += 10;
      gaps.push({
        code: 'ctp-role',
        label: `${mode.toUpperCase()} 용도 불일치 (${gear.label} → ${recommendedCtpLabel})`,
        severity: rankMeta.isTop ? 'high' : 'medium',
      });
    }

    if (mode === 'pvp' && rankMeta.isTop && gear.grade === 'normal' && isPvpCtpRole(gear.role)) {
      readinessScore = Math.max(0, readinessScore - 8);
      gaps.push({ code: 'ctp-reforge', label: 'PVP CTP 제련 권장 (일반 → 강력/찬란)', severity: 'medium' });
    }
  }

  // 3) Uniform readiness (15 pts)
  const hasAnyUniform = analysisRow.uniforms.some((u) => u.owned === true);
  const featuredUniform = analysisRow.uniforms.find(
    (u) => u.name.toLowerCase() === recommendedUniformName.toLowerCase(),
  );
  const hasRecommendedUniform = featuredUniform ? featuredUniform.owned === true : hasAnyUniform;

  if (analysisRow.uniforms.length === 0) {
    readinessScore += 15;
  } else if (hasRecommendedUniform) {
    readinessScore += 15;
    const activeRank = featuredUniform?.rank ?? analysisRow.appearance.rank;
    if (rankMeta.isMeta && activeRank !== 'mythic') {
      gaps.push({ code: 'uniform-mythic', label: '유니폼 신화 미달성', severity: 'low' });
    }
  } else if (hasAnyUniform) {
    readinessScore += 8;
    if (rankMeta.isTop) {
      gaps.push({ code: 'uniform-latest', label: '추천 유니폼 미보유', severity: 'medium' });
    }
  } else {
    gaps.push({ code: 'uniform-none', label: '유니폼 미보유', severity: rankMeta.isTop ? 'high' : 'medium' });
  }

  // 4) Artifact & Growth bonus (10 pts)
  const stars = analysisRow.build.artifactStars ?? 0;
  if (mode === 'pvp') {
    if (stars >= 4) {
      readinessScore += 10;
    } else if (stars === 3) {
      readinessScore += 6;
      if (rankMeta.isMeta) gaps.push({ code: 'artifact-low', label: '아티팩트 3성 (4성+ 권장)', severity: 'low' });
    } else {
      if (rankMeta.isTop) {
        gaps.push({ code: 'artifact-none', label: '전용 아티팩트 미보유 (PVP 핵심)', severity: rankMeta.isMeta ? 'high' : 'medium' });
      }
    }
  } else {
    readinessScore += stars >= 3 || analysisRow.uru.equipped >= 16 ? 10 : 5;
  }

  const hasTierGap = gaps.some((g) => g.code === 'tier');
  const hasHighOrMedGap = gaps.some((g) => g.severity === 'high' || g.severity === 'medium');
  const status: TierCharacterEval['status'] = hasTierGap
    ? 'needs_tier'
    : hasHighOrMedGap
      ? 'needs_gear'
      : 'ready';

  const highCount = gaps.filter((g) => g.severity === 'high').length;
  const medCount = gaps.filter((g) => g.severity === 'medium').length;
  const priorityScore =
    (hasTierGap || hasHighOrMedGap ? (6 - rankMeta.priority) * 25 : 0) +
    highCount * 20 +
    medCount * 8 +
    (rankMeta.isMeta ? 20 : 0);

  return {
    key: entry.key,
    mode,
    characterId,
    name: entry.displayName,
    imageUrl: analysisRow.imageUrl || entry.imageUrl,
    combatType: entry.type,
    rankKey: tierId,
    rankTitle: rowTitle,
    rankShort: rankMeta.short,
    rankTone: rankMeta.tone,
    rankPriority: rankMeta.priority,
    supportContext,
    recommendedCtpId,
    recommendedCtpLabel,
    recommendedCtpIconSrc,
    recommendedUniformName,
    hasRecommendedUniform,
    owned: true,
    currentTier: tier,
    level: analysisRow.build.level,
    equippedCtpLabel,
    equippedCtpIconSrc,
    equippedCtpGrade,
    artifactStars: analysisRow.build.artifactStars,
    typeEnhancement: analysisRow.build.typeEnhancement,
    status,
    readinessScore,
    priorityScore,
    gaps,
  };
}

export function buildTierModeAnalysis(
  mode: TierListMode,
  source: TierSourceModeData,
  rows: readonly AnalysisRow[],
): TierModeAnalysis {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const entries: TierCharacterEval[] = [];
  const ranks: TierRankSummary[] = [];

  for (const tierRow of source.rows) {
    const title = tierRow.title ?? tierRow.tier;
    const meta = classifyTierRank(title);
    const seenInRank = new Set<string>();
    const rankEvals: TierCharacterEval[] = [];

    for (const entry of tierRow.entries) {
      const charId = entry.character?.id ?? entry.catalogId ?? entry.key;
      if (seenInRank.has(charId)) continue;
      seenInRank.add(charId);
      const recCtp = source.ctpByKey[entry.key] ?? (mode === 'support' ? 'insight' : mode === 'pvp' ? 'authority' : 'rage');
      const evaluated = evaluateTierCharacter(mode, title, tierRow.tier, entry, recCtp, rowById.get(charId));
      rankEvals.push(evaluated);
      entries.push(evaluated);
    }

    const t4Ids = rankEvals.filter((e) => e.currentTier === 'T4').map((e) => e.characterId);
    const t3TransCount = rankEvals.filter((e) => e.currentTier === 'T3' || e.currentTier === '초월').length;
    const t2t1Count = rankEvals.filter((e) => e.owned && e.currentTier !== 'T4' && e.currentTier !== 'T3' && e.currentTier !== '초월').length;
    const unownedCount = rankEvals.filter((e) => !e.owned).length;
    const readyCount = rankEvals.filter((e) => e.status === 'ready').length;

    ranks.push({
      rankKey: tierRow.tier,
      title,
      shortLabel: meta.short,
      tone: meta.tone,
      total: rankEvals.length,
      t4Count: t4Ids.length,
      t3TransCount,
      t2t1Count,
      unownedCount,
      readyCount,
      ids: rankEvals.map((e) => e.characterId),
      t4Ids,
      gapIds: rankEvals.filter((e) => e.status !== 'ready' && e.owned).map((e) => e.characterId),
    });
  }

  // Deduplicate by characterId keeping best rank for summary totals
  const bestByChar = new Map<string, TierCharacterEval>();
  for (const item of entries) {
    const prev = bestByChar.get(item.characterId);
    if (!prev || item.rankPriority < prev.rankPriority) {
      bestByChar.set(item.characterId, item);
    }
  }
  const uniqueEntries = [...bestByChar.values()];
  const metaEntries = uniqueEntries.filter((e) => e.rankTone === 'meta');
  const topEntries = uniqueEntries.filter((e) => e.rankPriority <= (mode === 'support' ? 3 : 2));
  const metaReadyCount = metaEntries.filter((e) => e.status === 'ready').length;
  const metaT4Count = metaEntries.filter((e) => e.currentTier === 'T4').length;

  const upgradeQueue = uniqueEntries
    .filter((e) => e.rankPriority <= (mode === 'support' ? 3 : 2) && e.status !== 'ready')
    .sort((a, b) => b.priorityScore - a.priorityScore || a.rankPriority - b.rankPriority || a.name.localeCompare(b.name, 'ko'));

  return {
    mode,
    label: mode === 'pve' ? 'PVE 티어리스트' : mode === 'pvp' ? 'PVP 티어리스트' : 'Support 티어리스트',
    totalEntries: uniqueEntries.length,
    ownedCount: uniqueEntries.filter((e) => e.owned).length,
    t4Count: uniqueEntries.filter((e) => e.currentTier === 'T4').length,
    metaTotal: metaEntries.length,
    metaT4Count,
    metaReadyCount,
    metaReadinessPercent: pct(metaReadyCount, metaEntries.length),
    topTierTotal: topEntries.length,
    topTierReadyCount: topEntries.filter((e) => e.status === 'ready').length,
    ranks,
    entries: uniqueEntries,
    upgradeQueue,
  };
}

export function buildTierListAnalysisBundle(
  rows: readonly AnalysisRow[],
  sources: TierListSourceBundle,
): TierListAnalysisBundle {
  return {
    pve: buildTierModeAnalysis('pve', sources.pve, rows),
    pvp: buildTierModeAnalysis('pvp', sources.pvp, rows),
    support: buildTierModeAnalysis('support', sources.support, rows),
  };
}

export function readLiveTierListSources(): TierListSourceBundle {
  const readMode = (mode: TierListMode): TierSourceModeData => {
    const cached = typeof window !== 'undefined' ? readCachedPublishedContent(`tier-${mode}`) : null;
    const base: ContentEntity[] = cached?.entities?.length ? cached.entities : createTierSeed(mode);
    const personal = typeof window !== 'undefined' ? readTierListEditorState(mode) : null;
    const hasPersonal = Boolean(
      personal && (
        personal.entities?.length ||
        Object.keys(personal.rows).length ||
        Object.keys(personal.ctpByKey).length ||
        Object.keys(personal.uniformByKey).length
      ),
    );
    const entities = hasPersonal && personal
      ? (personal.entities?.length ? personal.entities : applyTierEditorState(base, personal))
      : base;
    const normalized = mode === 'support' ? withSupportTierGroups(entities) : hideLegacySupportTier(entities);
    const view = tierEntitiesToRows(normalized);
    return { rows: view.rows, ctpByKey: view.ctpByKey };
  };
  return {
    pve: readMode('pve'),
    pvp: readMode('pvp'),
    support: readMode('support'),
  };
}

/* ============================================================================
 * 3. PVE INTEGRATION: ABX & ABL + World Boss
 * ========================================================================== */

export type AllianceUsageRow = {
  characterId: string;
  name: string;
  imageUrl: string;
  combatType: string;
  role: UsageRoleGroup;
  usageCount: number;
  abxCount: number;
  ablCount: number;
  assignedCtpId: string;
  assignedCtpLabel: string;
  assignedCtpIconSrc?: string;
  owned: boolean;
  currentTier: AnalysisTier | null;
  equippedCtpLabel: string;
  equippedCtpIconSrc?: string;
  ctpMatch: 'exact' | 'role_ok' | 'mismatch' | 'missing';
  status: 'ready' | 'ctp_gap' | 'tier_gap' | 'unowned';
  gapText: string;
  roiScore: number;
};

export type AllianceRequiredCtp = {
  ctpId: string;
  label: string;
  iconSrc: string;
  needed: number;
  matched: number;
  shortage: number;
  ids: string[];
};

export type AllianceContentAnalysis = {
  teamKind: TeamKind;
  contentFilter: 'ALL' | ScheduleContent;
  totalSlots: number;
  readySlots: number;
  readyPercent: number;
  dealers: AllianceUsageRow[];
  buffers: AllianceUsageRow[];
  requiredCtps: AllianceRequiredCtp[];
  roiTop: AllianceUsageRow[];
};

export type AllianceSourceBundle = {
  abxEntities: ContentEntity[];
  ablEntities: ContentEntity[];
};

export function buildAllianceContentAnalysis(
  rows: readonly AnalysisRow[],
  sources: AllianceSourceBundle,
  teamKind: TeamKind = 'tagPlay',
  contentFilter: 'ALL' | ScheduleContent = 'ALL',
): AllianceContentAnalysis {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const abxView = allianceEntitiesToView('ABX', sources.abxEntities);
  const ablView = allianceEntitiesToView('ABL', sources.ablEntities);

  type Acc = {
    characterId: string;
    name: string;
    imageUrl: string;
    combatType: string;
    role: UsageRoleGroup;
    abxCount: number;
    ablCount: number;
    ctpVotes: Map<string, number>;
  };

  const accMap = new Map<string, Acc>();
  let totalSlots = 0;
  let readySlots = 0;

  const processView = (content: ScheduleContent, view: ReturnType<typeof allianceEntitiesToView>) => {
    if (contentFilter !== 'ALL' && contentFilter !== content) return;
    for (const [teamKey, members] of Object.entries(view.teamsByKey)) {
      const [, roundStr, kind] = teamKey.split(':');
      if (kind !== teamKind) continue;
      members.forEach((member, idx) => {
        if (!member || !member.id) return;
        const charId = allianceCatalogId(member.id);
        const slotKey = `${content}:${roundStr}:${teamKind}:${idx}`;
        const role: UsageRoleGroup = view.roleOverrides[slotKey] ?? (idx === 1 ? 'dealer' : 'buffer');
        const mapKey = `${role}:${charId}`;
        const catalogChar = catalogById.get(charId);
        const ctpParsed = parseCtpName(member.ctp);
        const ctpId = member.ctp === allianceNoCtpId ? allianceNoCtpId : (ctpParsed?.ctpId ?? member.ctp.toLowerCase());

        let acc = accMap.get(mapKey);
        if (!acc) {
          acc = {
            characterId: charId,
            name: catalogChar?.name ?? member.name,
            imageUrl: member.portraitUrl || catalogChar?.imageUrl || '/icon.svg',
            combatType: catalogChar?.type ?? 'Universal',
            role,
            abxCount: 0,
            ablCount: 0,
            ctpVotes: new Map(),
          };
          accMap.set(mapKey, acc);
        }
        if (content === 'ABX') acc.abxCount += 1;
        else acc.ablCount += 1;
        if (ctpId && ctpId !== allianceNoCtpId) {
          acc.ctpVotes.set(ctpId, (acc.ctpVotes.get(ctpId) ?? 0) + 1);
        }

        // Slot-level readiness check
        totalSlots += 1;
        const myRow = rowById.get(charId);
        if (myRow) {
          const tierOk = role === 'dealer' ? myRow.build.tier === 'T4' : (myRow.build.tier === 'T4' || myRow.build.tier === 'T3' || myRow.build.tier === '초월');
          const ctpOk = ctpId === allianceNoCtpId || (myRow.gear.kind === 'ctp' && (myRow.gear.ctpId === ctpId || (role === 'dealer' ? isPveCtpRole(myRow.gear.role) : isSupportCtpRole(myRow.gear.role))));
          if (tierOk && ctpOk) readySlots += 1;
        }
      });
    }
  };

  processView('ABX', abxView);
  processView('ABL', ablView);

  const dealers: AllianceUsageRow[] = [];
  const buffers: AllianceUsageRow[] = [];
  const ctpTracker = new Map<string, { needed: Set<string>; matched: Set<string> }>();

  for (const acc of accMap.values()) {
    const usageCount = acc.abxCount + acc.ablCount;
    const assignedCtpId = [...acc.ctpVotes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? allianceNoCtpId;
    const assignedDef = ctpById.get(assignedCtpId);
    const assignedCtpLabel = assignedDef?.koreanName ?? (assignedCtpId === allianceNoCtpId ? '지정 없음' : assignedCtpId);
    const assignedCtpIconSrc = assignedDef ? getCtpIconSrc(assignedDef.id) : undefined;
    const myRow = rowById.get(acc.characterId);

    const currentTier = myRow?.build.tier ?? null;
    const gear = myRow?.gear;
    const equippedCtpLabel = gear?.kind === 'ctp'
      ? `${ctpGradeLabels[gear.grade]} ${gear.label}`
      : gear?.kind === 'obelisk'
        ? gear.label
        : myRow
          ? '미장착'
          : '미보유';
    const equippedCtpIconSrc = equippedGearIcon(gear);

    let ctpMatch: AllianceUsageRow['ctpMatch'] = 'missing';
    if (assignedCtpId === allianceNoCtpId) {
      ctpMatch = 'exact';
    } else if (gear?.kind === 'ctp') {
      if (gear.ctpId === assignedCtpId) ctpMatch = 'exact';
      else if (acc.role === 'dealer' ? isPveCtpRole(gear.role) : isSupportCtpRole(gear.role)) ctpMatch = 'role_ok';
      else ctpMatch = 'mismatch';
    }

    // Track required CTP per unique character
    if (assignedDef) {
      let track = ctpTracker.get(assignedDef.id);
      if (!track) {
        track = { needed: new Set(), matched: new Set() };
        ctpTracker.set(assignedDef.id, track);
      }
      track.needed.add(acc.characterId);
      if (gear?.kind === 'ctp' && gear.ctpId === assignedDef.id) {
        track.matched.add(acc.characterId);
      }
    }

    let status: AllianceUsageRow['status'] = 'ready';
    let gapText = '준비 완료';
    if (!myRow) {
      status = 'unowned';
      gapText = '미보유';
    } else if (acc.role === 'dealer' && currentTier !== 'T4') {
      status = 'tier_gap';
      gapText = ctpMatch === 'missing' || ctpMatch === 'mismatch' ? 'T4 · CTP 보완 필요' : 'T4 승급 필요';
    } else if (acc.role === 'buffer' && currentTier !== 'T4' && currentTier !== 'T3' && currentTier !== '초월') {
      status = 'tier_gap';
      gapText = 'T3/초월 승급 필요';
    } else if (ctpMatch === 'missing') {
      status = 'ctp_gap';
      gapText = `${assignedCtpLabel} 미장착`;
    } else if (ctpMatch === 'mismatch') {
      status = 'ctp_gap';
      gapText = `CTP 불일치 (${assignedCtpLabel} 권장)`;
    } else if (ctpMatch === 'role_ok') {
      status = 'ready';
      gapText = `대체 CTP (${gear?.kind === 'ctp' ? gear.label : ''})`;
    }

    const gapWeight = status === 'unowned' ? 3.2 : status === 'tier_gap' ? 3 : status === 'ctp_gap' ? 2.2 : 0;
    const roleBonus = acc.role === 'dealer' ? 1.3 : 1.0;

    const item: AllianceUsageRow = {
      characterId: acc.characterId,
      name: acc.name,
      imageUrl: myRow?.imageUrl || acc.imageUrl,
      combatType: myRow?.type ?? acc.combatType,
      role: acc.role,
      usageCount,
      abxCount: acc.abxCount,
      ablCount: acc.ablCount,
      assignedCtpId,
      assignedCtpLabel,
      assignedCtpIconSrc,
      owned: Boolean(myRow),
      currentTier,
      equippedCtpLabel,
      equippedCtpIconSrc,
      ctpMatch,
      status,
      gapText,
      roiScore: Math.round(usageCount * gapWeight * roleBonus * 10) / 10,
    };

    if (acc.role === 'dealer') dealers.push(item);
    else buffers.push(item);
  }

  const sortUsage = (a: AllianceUsageRow, b: AllianceUsageRow) =>
    b.usageCount - a.usageCount || b.roiScore - a.roiScore || a.name.localeCompare(b.name, 'ko');
  dealers.sort(sortUsage);
  buffers.sort(sortUsage);

  const requiredCtps: AllianceRequiredCtp[] = [...ctpTracker.entries()]
    .map(([ctpId, track]) => {
      const def = ctpById.get(ctpId)!;
      const needed = track.needed.size;
      const matched = track.matched.size;
      return {
        ctpId,
        label: def.koreanName,
        iconSrc: getCtpIconSrc(def.id),
        needed,
        matched,
        shortage: Math.max(0, needed - matched),
        ids: [...track.needed],
      };
    })
    .sort((a, b) => b.needed - a.needed || b.shortage - a.shortage || a.label.localeCompare(b.label, 'ko'));

  const roiTop = [...dealers, ...buffers]
    .filter((item) => item.status !== 'ready')
    .sort((a, b) => b.roiScore - a.roiScore || b.usageCount - a.usageCount)
    .slice(0, 8);

  return {
    teamKind,
    contentFilter,
    totalSlots,
    readySlots,
    readyPercent: pct(readySlots, totalSlots),
    dealers,
    buffers,
    requiredCtps,
    roiTop,
  };
}

export type WorldBossSummaryRow = {
  id: string;
  name: string;
  mode: WorldBossMode;
  portraitUrl: string;
  currentStage: number | null;
  conquestLevel: number | null;
  savedTeams: number;
  readyTeams: number;
};

export type WorldBossMemberEval = {
  characterId: string;
  name: string;
  imageUrl: string;
  combatType: string;
  teamCount: number;
  bossNames: string[];
  owned: boolean;
  currentTier: AnalysisTier | null;
  equippedCtpLabel: string;
  equippedCtpIconSrc?: string;
  status: 'ready' | 'needs_work' | 'unowned';
  gaps: string[];
};

export type WorldBossSourceData = {
  stageTeams: WorldBossStageTeamStore;
  progress: Record<string, { currentStage?: string; conquestLevel?: string }>;
  accountStats: WorldBossAccountStats;
};

export type WorldBossAnalysis = {
  raidLevel: number | null;
  valor: number | null;
  conquestTotal: number | null;
  totalSavedTeams: number;
  readySavedTeams: number;
  configuredBossCount: number;
  bosses: WorldBossSummaryRow[];
  deployedMembers: WorldBossMemberEval[];
  wblFiveClear: {
    readyDealers: number;
    targetDealers: number;
    readySupports: number;
    targetSupports: number;
    dealerIds: string[];
    supportIds: string[];
    clearEstimate: number;
  };
};

export function buildWorldBossAnalysis(
  rows: readonly AnalysisRow[],
  source: WorldBossSourceData,
  tierBundle: TierListAnalysisBundle,
): WorldBossAnalysis {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const bossById = new Map(worldBosses.map((boss) => [boss.id, boss]));
  const conquest = getWorldBossConquestSummary(worldBosses.map((b) => b.id), source.progress);

  const bossTeamsCount = new Map<string, { total: number; ready: number }>();
  const memberAcc = new Map<string, { name: string; imageUrl: string; teamCount: number; bossNames: Set<string> }>();
  let totalSavedTeams = 0;
  let readySavedTeams = 0;

  for (const [stageKey, teams] of Object.entries(source.stageTeams)) {
    const bossId = stageKey.split(':')[0];
    const boss = bossById.get(bossId);
    const bossName = boss?.name ?? bossId;
    const stats = bossTeamsCount.get(bossId) ?? { total: 0, ready: 0 };

    for (const team of teams) {
      totalSavedTeams += 1;
      stats.total += 1;
      let teamReady = team.members.length === 3;
      for (const pick of team.members) {
        const myRow = rowById.get(pick.characterId);
        const tierOk = myRow && (myRow.build.tier === 'T4' || myRow.build.tier === 'T3' || myRow.build.tier === '초월');
        if (!tierOk) teamReady = false;

        let entry = memberAcc.get(pick.characterId);
        if (!entry) {
          entry = {
            name: pick.characterName,
            imageUrl: pick.uniformImageUrl ?? pick.characterImageUrl,
            teamCount: 0,
            bossNames: new Set(),
          };
          memberAcc.set(pick.characterId, entry);
        }
        entry.teamCount += 1;
        entry.bossNames.add(bossName);
      }
      if (teamReady) {
        readySavedTeams += 1;
        stats.ready += 1;
      }
    }
    bossTeamsCount.set(bossId, stats);
  }

  const bosses: WorldBossSummaryRow[] = worldBosses.map((boss) => {
    const prog = source.progress[boss.id];
    const currentStage = prog?.currentStage && /^\d+$/.test(prog.currentStage.trim()) ? Number(prog.currentStage) : null;
    const conquestLevel = prog?.conquestLevel && /^\d+$/.test(prog.conquestLevel.trim()) ? Number(prog.conquestLevel) : null;
    const counts = bossTeamsCount.get(boss.id) ?? { total: 0, ready: 0 };
    return {
      id: boss.id,
      name: boss.name,
      mode: boss.mode,
      portraitUrl: boss.portraitUrl,
      currentStage,
      conquestLevel,
      savedTeams: counts.total,
      readyTeams: counts.ready,
    };
  });

  const deployedMembers: WorldBossMemberEval[] = [...memberAcc.entries()]
    .map(([characterId, acc]): WorldBossMemberEval => {
      const myRow = rowById.get(characterId);
      const catalogChar = catalogById.get(characterId);
      const gaps: string[] = [];
      if (!myRow) {
        gaps.push('미보유');
      } else {
        if (myRow.build.tier !== 'T4' && myRow.build.tier !== 'T3' && myRow.build.tier !== '초월') {
          gaps.push('WBL 입장 불가 (T3/초월 이상 필요)');
        }
        if (myRow.gear.kind !== 'ctp' && myRow.gear.kind !== 'obelisk') {
          gaps.push('특수장비 미장착');
        }
        if (myRow.uniforms.length > 0 && !myRow.uniforms.some((u) => u.owned === true)) {
          gaps.push('유니폼 미보유');
        }
      }
      const equippedCtpLabel = myRow?.gear.kind === 'ctp'
        ? `${ctpGradeLabels[myRow.gear.grade]} ${myRow.gear.label}`
        : myRow?.gear.kind === 'obelisk'
          ? myRow.gear.label
          : myRow
            ? '미장착'
            : '미보유';

      return {
        characterId,
        name: catalogChar?.name ?? acc.name,
        imageUrl: myRow?.imageUrl || acc.imageUrl,
        combatType: myRow?.type ?? catalogChar?.type ?? 'Universal',
        teamCount: acc.teamCount,
        bossNames: [...acc.bossNames],
        owned: Boolean(myRow),
        currentTier: myRow?.build.tier ?? null,
        equippedCtpLabel,
        equippedCtpIconSrc: equippedGearIcon(myRow?.gear),
        status: !myRow ? 'unowned' : gaps.length ? 'needs_work' : 'ready',
        gaps,
      };
    })
    .sort((a, b) => (a.status === 'ready' ? 1 : 0) - (b.status === 'ready' ? 1 : 0) || b.teamCount - a.teamCount || a.name.localeCompare(b.name, 'ko'));

  // Daily 5-clear WBL readiness from player's PVE + Support tier pool
  const readyDealerIds = tierBundle.pve.entries
    .filter((e) => e.rankPriority <= 3 && e.owned && (e.currentTier === 'T4' || e.currentTier === 'T3' || e.currentTier === '초월') && (e.equippedCtpLabel !== '미장착'))
    .map((e) => e.characterId);
  const readySupportIds = tierBundle.support.entries
    .filter((e) => e.supportContext !== 'pvp' && e.rankPriority <= 3 && e.owned && (e.currentTier === 'T4' || e.currentTier === 'T3' || e.currentTier === '초월'))
    .map((e) => e.characterId);

  const clearEstimate = Math.min(5, Math.min(readyDealerIds.length, Math.max(readyDealerIds.length > 0 && readySupportIds.length === 0 ? 1 : 0, Math.floor(readySupportIds.length / 2))));

  return {
    raidLevel: source.accountStats.raidLevel ? Number(source.accountStats.raidLevel) : null,
    valor: source.accountStats.valor ? Number(source.accountStats.valor) : null,
    conquestTotal: conquest.total,
    totalSavedTeams,
    readySavedTeams,
    configuredBossCount: bosses.filter((b) => b.savedTeams > 0).length,
    bosses,
    deployedMembers,
    wblFiveClear: {
      readyDealers: readyDealerIds.length,
      targetDealers: 5,
      readySupports: readySupportIds.length,
      targetSupports: 10,
      dealerIds: readyDealerIds,
      supportIds: readySupportIds,
      clearEstimate,
    },
  };
}

export function readLiveAllianceSources(): AllianceSourceBundle {
  const stored = typeof window !== 'undefined' ? readStoredJson(sheetCustomizationStorageKey) : null;
  const customizations = isRecord(stored)
    ? ({
      memberOverrides: isRecord(stored.memberOverrides) ? stored.memberOverrides : {},
      ctpOverrides: isRecord(stored.ctpOverrides) ? stored.ctpOverrides : {},
      characterCtpOverrides: isRecord(stored.characterCtpOverrides) ? stored.characterCtpOverrides : undefined,
      roleOverrides: isRecord(stored.roleOverrides) ? stored.roleOverrides : {},
      documents: isRecord(stored.documents) ? stored.documents : undefined,
    } as SheetCustomizations)
    : undefined;

  const readContent = (content: ScheduleContent) => {
    const docId = content === 'ABX' ? 'alliance-abx' : 'alliance-abl';
    const cached = typeof window !== 'undefined' ? readCachedPublishedContent(docId) : null;
    const base = cached?.entities?.length ? cached.entities : createAllianceSeed(content);
    return resolveAllianceReadEntities(content, base, customizations);
  };

  return {
    abxEntities: readContent('ABX'),
    ablEntities: readContent('ABL'),
  };
}

export function readLiveWorldBossSources(): WorldBossSourceData {
  if (typeof window === 'undefined') {
    return { stageTeams: {}, progress: {}, accountStats: { raidLevel: '', valor: '' } };
  }
  const rawTeams = accountStorage.getItem(WORLD_BOSS_STAGE_TEAMS_KEY);
  let stageTeams: WorldBossStageTeamStore = {};
  try {
    if (rawTeams !== null) {
      const parsed: unknown = JSON.parse(rawTeams);
      const normalized = normalizeWorldBossStageTeamStore(parsed);
      stageTeams = hasWorldBossStageTeams(normalized) ? normalized : migrateLegacyWorldBossStagePicks(parsed);
    } else {
      const legacyRaw = accountStorage.getItem(WORLD_BOSS_LEGACY_PICKS_KEY);
      if (legacyRaw !== null) {
        stageTeams = migrateLegacyWorldBossStagePicks(JSON.parse(legacyRaw));
      }
    }
  } catch {
    stageTeams = {};
  }

  const rawProgress = readStoredJson(WORLD_BOSS_PROGRESS_KEY);
  const progress: Record<string, { currentStage?: string; conquestLevel?: string }> = {};
  if (isRecord(rawProgress)) {
    for (const [bossId, entry] of Object.entries(rawProgress)) {
      if (isRecord(entry)) {
        progress[bossId] = {
          currentStage: typeof entry.currentStage === 'string' ? entry.currentStage : undefined,
          conquestLevel: typeof entry.conquestLevel === 'string' ? entry.conquestLevel : undefined,
        };
      }
    }
  }

  const accountStats = parseWorldBossAccountStats(accountStorage.getItem(worldBossAccountStatsStorageKey));
  return { stageTeams, progress, accountStats };
}

/* ============================================================================
 * 4. PVP INTEGRATION: Timeline Battle / Otherworld / Team Battle Arena
 * ========================================================================== */

export type PvpModeKey = 'tlb' | 'owb' | 'tba';
export type PvpModeBadge = 'TLB' | 'OWB' | 'TBA';

export type PvpMemberDiagnostic = {
  characterId: string;
  name: string;
  imageUrl: string;
  combatType: string;
  modes: PvpModeBadge[];
  pvpRankLabel?: string;
  pvpRankTone?: TierBadgeTone;
  owned: boolean;
  currentTier: AnalysisTier | null;
  level: number | null;
  equippedCtpLabel: string;
  equippedCtpIconSrc?: string;
  equippedCtpGrade?: CtpGrade;
  isPvpCtp: boolean;
  isReforgedPvpCtp: boolean;
  artifactStars: number | null;
  typeEnhancement: number | null;
  eliteGearUnlocked: boolean | null;
  eliteGearLevel: number | null;
  uruEquipped: number;
  odinCount: number;
  status: 'ready' | 'needs_work' | 'unowned';
  readinessScore: number;
  gaps: BuildGap[];
};

export type PvpModeCardSummary = {
  key: PvpModeKey;
  badge: PvpModeBadge;
  title: string;
  subtitle: string;
  uniqueCount: number;
  filledSlots: number;
  totalSlots: number;
  t4Count: number;
  t4Percent: number;
  pvpCtpCount: number;
  reforgedPvpCtpCount: number;
  pvpCtpPercent: number;
  reforgedPercent: number;
  artifactOwnedCount: number;
  artifactPercent: number;
  avgTypeEnhancement: number | null;
  preview: Array<{ characterId: string; name: string; imageUrl: string; status: 'ready' | 'needs_work' | 'unowned' }>;
  ids: string[];
};

export type PvpAnalysis = {
  modes: PvpModeCardSummary[];
  deployed: PvpMemberDiagnostic[];
  undeployedMeta: TierCharacterEval[];
  overallT4Percent: number;
  overallReforgedPvpPercent: number;
  overallArtifactPercent: number;
};

function resolvePvpMemberCatalogId(member: PvpDeckMember): string {
  if (member.catalogId && catalogById.has(member.catalogId)) return member.catalogId;
  if (catalogById.has(member.id)) return member.id;
  const normalized = member.name.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
  const found = catalogCharacters.find(
    (c) => c.name.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '') === normalized || c.id === normalized,
  );
  return found?.id ?? member.catalogId ?? member.id;
}

function evaluatePvpCharacter(
  characterId: string,
  fallbackName: string,
  fallbackImage: string,
  modes: PvpModeBadge[],
  myRow: AnalysisRow | undefined,
  pvpTierEval: TierCharacterEval | undefined,
): PvpMemberDiagnostic {
  const catalogChar = catalogById.get(characterId);
  const name = catalogChar?.name ?? fallbackName;
  const imageUrl = myRow?.imageUrl || fallbackImage || catalogChar?.imageUrl || '/icon.svg';
  const combatType = myRow?.type ?? catalogChar?.type ?? 'Universal';
  const gaps: BuildGap[] = [];

  if (!myRow) {
    gaps.push({ code: 'unowned', label: '미보유 / 미등록', severity: 'high' });
    return {
      characterId,
      name,
      imageUrl,
      combatType,
      modes,
      pvpRankLabel: pvpTierEval?.rankShort,
      pvpRankTone: pvpTierEval?.rankTone,
      owned: false,
      currentTier: null,
      level: null,
      equippedCtpLabel: '미보유',
      isPvpCtp: false,
      isReforgedPvpCtp: false,
      artifactStars: null,
      typeEnhancement: null,
      eliteGearUnlocked: null,
      eliteGearLevel: null,
      uruEquipped: 0,
      odinCount: 0,
      status: 'unowned',
      readinessScore: 0,
      gaps,
    };
  }

  let score = 0;
  const isT4 = myRow.build.tier === 'T4';
  if (isT4) {
    score += 30;
  } else {
    score += myRow.build.tier === 'T3' || myRow.build.tier === '초월' ? 14 : 4;
    gaps.push({ code: 'tier', label: `T4 미달성 (${myRow.build.tier ?? '미지정'})`, severity: 'high' });
  }

  const gear = myRow.gear;
  const isPvpCtp = gear.kind === 'ctp' && isPvpCtpRole(gear.role);
  const isReforgedPvpCtp = isPvpCtp && (gear.grade === 'mighty' || gear.grade === 'brilliant');
  const equippedCtpLabel = gear.kind === 'ctp'
    ? `${ctpGradeLabels[gear.grade]} ${gear.label}`
    : gear.kind === 'obelisk'
      ? gear.label
      : '미장착';

  if (isReforgedPvpCtp) {
    score += 35;
  } else if (isPvpCtp) {
    score += 22;
    gaps.push({ code: 'ctp-reforge', label: 'PVP CTP 제련 권장 (일반→강력/찬란)', severity: 'medium' });
  } else if (gear.kind === 'ctp') {
    score += 8;
    gaps.push({ code: 'ctp-pve', label: `PVE/지원 CTP 장착 중 (${gear.label})`, severity: 'high' });
  } else {
    gaps.push({ code: 'ctp-none', label: 'PVP CTP 미장착', severity: 'high' });
  }

  const stars = myRow.build.artifactStars ?? 0;
  if (stars >= 4) {
    score += 20;
  } else if (stars === 3) {
    score += 14;
  } else {
    gaps.push({ code: 'artifact', label: '전용 아티팩트 미보유', severity: 'medium' });
  }

  const te = myRow.build.typeEnhancement ?? 0;
  if (te >= 5) score += 8;
  else if (te >= 3) score += 5;
  else gaps.push({ code: 'type-enhance', label: `타입강화 ${te}단계 (5~6단계 권장)`, severity: 'low' });

  if (myRow.build.eliteGearUnlocked || myRow.uru.equipped >= 16) score += 7;
  else score += 2;

  const hasImportantGap = gaps.some((g) => g.severity === 'high' || g.severity === 'medium');

  return {
    characterId,
    name,
    imageUrl,
    combatType,
    modes,
    pvpRankLabel: pvpTierEval?.rankShort,
    pvpRankTone: pvpTierEval?.rankTone,
    owned: true,
    currentTier: myRow.build.tier,
    level: myRow.build.level,
    equippedCtpLabel,
    equippedCtpIconSrc: equippedGearIcon(gear),
    equippedCtpGrade: gear.kind === 'ctp' ? gear.grade : undefined,
    isPvpCtp,
    isReforgedPvpCtp,
    artifactStars: myRow.build.artifactStars,
    typeEnhancement: myRow.build.typeEnhancement,
    eliteGearUnlocked: myRow.build.eliteGearUnlocked,
    eliteGearLevel: myRow.build.eliteGearLevel,
    uruEquipped: myRow.uru.equipped,
    odinCount: myRow.uru.odin,
    status: hasImportantGap ? 'needs_work' : 'ready',
    readinessScore: score,
    gaps,
  };
}

export function buildPvpAnalysis(
  rows: readonly AnalysisRow[],
  overrideStore: PvpDeckOverrideStore,
  tierBundle: TierListAnalysisBundle,
): PvpAnalysis {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const pvpTierById = new Map(tierBundle.pvp.entries.map((entry) => [entry.characterId, entry]));

  const modeMembers = new Map<PvpModeKey, { members: Map<string, PvpDeckMember>; filledSlots: number; totalSlots: number }>();

  const collect = (key: PvpModeKey, slots: Array<{ member: PvpDeckMember | null }>) => {
    const members = new Map<string, PvpDeckMember>();
    let filledSlots = 0;
    for (const slot of slots) {
      if (!slot.member) continue;
      filledSlots += 1;
      const cid = resolvePvpMemberCatalogId(slot.member);
      if (!members.has(cid)) members.set(cid, slot.member);
    }
    modeMembers.set(key, { members, filledSlots, totalSlots: slots.length });
  };

  // Timeline Battle: Main 3 + BEST 3 (if filled, count both; if BEST empty, use main 3 as baseline slots)
  const tlbDeck = pvpDecks.find((d) => d.content === 'Timeline Battle');
  const tlbOverrides = overrideStore['Timeline Battle'] ?? {};
  const tlbMainSlots = tlbDeck ? getPvpDeckRows(tlbDeck, tlbOverrides).flatMap((r) => r.members) : [];
  const tlbBestSlots = getTimelineBestSlots(tlbOverrides);
  const tlbHasBest = tlbBestSlots.some((s) => s.member !== null);
  collect('tlb', tlbHasBest ? [...tlbMainSlots, ...tlbBestSlots] : tlbMainSlots);

  // Otherworld Battle: 2 leagues × 5 slots, plus each league's BEST once it is filled
  const owbDeck = pvpDecks.find((d) => d.content === 'Otherworld');
  const owbOverrides = overrideStore.Otherworld ?? {};
  const owbRows = owbDeck ? getPvpDeckRows(owbDeck, owbOverrides) : [];
  const owbBestSlots = getOtherworldBestRows(owbRows, owbOverrides).filter((r) => r.members.some((s) => s.member)).flatMap((r) => r.members);
  collect('owb', [...owbRows.flatMap((r) => r.members), ...owbBestSlots]);

  // Team Battle Arena: 5 teams × 3 slots (lineup + best)
  const tbaDeck = pvpDecks.find((d) => d.content === 'Team Battle Arena');
  const tbaOverrides = overrideStore['Team Battle Arena'] ?? {};
  const tbaBaseRows = tbaDeck ? getPvpDeckRows(tbaDeck, tbaOverrides) : [];
  const tbaLineupSlots = getTeamBattleRows(tbaBaseRows).flatMap((r) => r.members);
  const tbaBestSlots = getTeamBattleBestRows(tbaBaseRows, tbaOverrides).flatMap((r) => r.members);
  const tbaSlots = tbaLineupSlots.some((s) => s.member !== null) ? tbaLineupSlots : tbaBestSlots;
  collect('tba', tbaSlots);

  // Build unified multi-mode membership map
  const modeMeta: Array<{ key: PvpModeKey; badge: PvpModeBadge; title: string; subtitle: string }> = [
    { key: 'tlb', badge: 'TLB', title: '타임라인 배틀', subtitle: tlbHasBest ? '메인 · BEST 덱' : '핵심 3인 메인 덱' },
    { key: 'owb', badge: 'OWB', title: '아더월드 배틀', subtitle: owbBestSlots.length ? '리그별 5인 덱 · BEST 덱' : '브론즈–챌린저 5인 덱' },
    { key: 'tba', badge: 'TBA', title: '팀 배틀 아레나', subtitle: '5팀 15인 다중 편성' },
  ];

  const charModes = new Map<string, { badges: Set<PvpModeBadge>; sample: PvpDeckMember }>();
  for (const { key, badge } of modeMeta) {
    const data = modeMembers.get(key);
    if (!data) continue;
    for (const [cid, member] of data.members) {
      const entry = charModes.get(cid) ?? { badges: new Set(), sample: member };
      entry.badges.add(badge);
      charModes.set(cid, entry);
    }
  }

  const deployed: PvpMemberDiagnostic[] = [...charModes.entries()]
    .map(([cid, info]) =>
      evaluatePvpCharacter(cid, info.sample.name, info.sample.portraitUrl, [...info.badges], rowById.get(cid), pvpTierById.get(cid)),
    )
    .sort((a, b) =>
      b.modes.length - a.modes.length ||
      (a.status === 'ready' ? 1 : 0) - (b.status === 'ready' ? 1 : 0) ||
      a.readinessScore - b.readinessScore ||
      a.name.localeCompare(b.name, 'ko'),
    );

  const diagById = new Map(deployed.map((item) => [item.characterId, item]));

  const modes: PvpModeCardSummary[] = modeMeta.map(({ key, badge, title, subtitle }) => {
    const data = modeMembers.get(key) ?? { members: new Map(), filledSlots: 0, totalSlots: 0 };
    const list = [...data.members.keys()].map((cid) => diagById.get(cid)).filter((x): x is PvpMemberDiagnostic => Boolean(x));
    const uniqueCount = list.length;
    const t4Count = list.filter((x) => x.currentTier === 'T4').length;
    const pvpCtpCount = list.filter((x) => x.isPvpCtp).length;
    const reforgedPvpCtpCount = list.filter((x) => x.isReforgedPvpCtp).length;
    const artifactOwnedCount = list.filter((x) => (x.artifactStars ?? 0) >= 3).length;
    const teValues = list.map((x) => x.typeEnhancement).filter((v): v is number => v !== null);
    const avgTypeEnhancement = teValues.length ? Math.round((teValues.reduce((s, v) => s + v, 0) / teValues.length) * 10) / 10 : null;

    return {
      key,
      badge,
      title,
      subtitle,
      uniqueCount,
      filledSlots: data.filledSlots,
      totalSlots: data.totalSlots,
      t4Count,
      t4Percent: pct(t4Count, uniqueCount),
      pvpCtpCount,
      reforgedPvpCtpCount,
      pvpCtpPercent: pct(pvpCtpCount, uniqueCount),
      reforgedPercent: pct(reforgedPvpCtpCount, uniqueCount),
      artifactOwnedCount,
      artifactPercent: pct(artifactOwnedCount, uniqueCount),
      avgTypeEnhancement,
      preview: list.slice(0, 6).map((item) => ({
        characterId: item.characterId,
        name: item.name,
        imageUrl: item.imageUrl,
        status: item.status,
      })),
      ids: list.map((item) => item.characterId),
    };
  });

  const deployedIds = new Set(deployed.map((d) => d.characterId));
  const undeployedMeta = tierBundle.pvp.entries
    .filter((entry) => entry.rankPriority <= 1 && !deployedIds.has(entry.characterId))
    .sort((a, b) => a.rankPriority - b.rankPriority || b.readinessScore - a.readinessScore);

  return {
    modes,
    deployed,
    undeployedMeta,
    overallT4Percent: pct(deployed.filter((d) => d.currentTier === 'T4').length, deployed.length),
    overallReforgedPvpPercent: pct(deployed.filter((d) => d.isReforgedPvpCtp).length, deployed.length),
    overallArtifactPercent: pct(deployed.filter((d) => (d.artifactStars ?? 0) >= 3).length, deployed.length),
  };
}

export function readLivePvpOverrides(): PvpDeckOverrideStore {
  if (typeof window === 'undefined') return {};
  try {
    return parsePvpDeckOverrideStore(accountStorage.getItem(pvpDeckStorageKey));
  } catch {
    return {};
  }
}

export type LiveAnalysisContext = {
  tierSources: TierListSourceBundle;
  allianceSources: AllianceSourceBundle;
  worldBossSources: WorldBossSourceData;
  pvpOverrides: PvpDeckOverrideStore;
};

export function readLiveAnalysisContext(): LiveAnalysisContext {
  return {
    tierSources: readLiveTierListSources(),
    allianceSources: readLiveAllianceSources(),
    worldBossSources: readLiveWorldBossSources(),
    pvpOverrides: readLivePvpOverrides(),
  };
}
