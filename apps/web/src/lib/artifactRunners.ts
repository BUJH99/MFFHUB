import { buildAllianceBoard, pvpRunnerIds } from './analysisBoards';
import { emptySheetCustomizations, type ScheduleContent, type TeamKind } from './allianceBattleSheet';
import { readAllianceUsageSource } from './allianceUsage';
import type { AllianceSourceBundle } from './characterAnalysisContent';
import { readLivePvpOverrides } from './characterAnalysisContent';
import { createAllianceSeed, resolveAllianceReadEntities } from './collabAlliance';
import { readCachedPublishedContent } from './collaboration';
import type { PvpDeckOverrideStore } from './pvpDeckState';

// Characters fielded in each content, for the Artifact list's runner filter.
// ABX/ABL follow the official published boards, not the account's personal sheet.
export const artifactRunnerOptions = [
  { value: 'alliance', label: 'ABX·ABL 주자' },
  { value: 'tlb', label: '타임라인 주자' },
  { value: 'owb', label: '아더월드 주자' },
  { value: 'tba', label: 'Team Battle Arena 주자' },
] as const;

export type ArtifactRunnerFilter = typeof artifactRunnerOptions[number]['value'];
export type ArtifactRunners = Record<ArtifactRunnerFilter, ReadonlySet<string>>;

const teamKinds: TeamKind[] = ['tagPlay', 'soloDeal'];
const contents: ScheduleContent[] = ['ABX', 'ABL'];

/** ABX/ABL members of every rotation round in both Tag and Solo teams, plus each PVP content's saved deck slots. */
export function collectArtifactRunners(alliance: AllianceSourceBundle, pvp: PvpDeckOverrideStore, today?: string): ArtifactRunners {
  const allianceIds = new Set<string>();
  for (const [content, entities] of [['ABX', alliance.abxEntities], ['ABL', alliance.ablEntities]] as const) {
    for (const kind of teamKinds) {
      for (const member of buildAllianceBoard(content, entities, [], kind, today).roster) allianceIds.add(member.id);
    }
  }
  return { alliance: allianceIds, tlb: pvpRunnerIds('tlb', pvp), owb: pvpRunnerIds('owb', pvp), tba: pvpRunnerIds('tba', pvp) };
}

/** Official ABX/ABL from the cached published release (seed before the first read). */
function cachedPublishedAlliance(): AllianceSourceBundle {
  const [abxEntities, ablEntities] = contents.map((content) => {
    const snapshot = readCachedPublishedContent(content === 'ABX' ? 'alliance-abx' : 'alliance-abl');
    return resolveAllianceReadEntities(content, snapshot?.release ? snapshot.entities : createAllianceSeed(content));
  });
  return { abxEntities, ablEntities };
}

export function readArtifactRunners(): ArtifactRunners {
  return collectArtifactRunners(cachedPublishedAlliance(), readLivePvpOverrides());
}

/** Reads the latest published ABX/ABL (a cache hit costs one conditional read) and rebuilds the runners. */
export async function loadArtifactRunners(): Promise<ArtifactRunners> {
  const [abx, abl] = await Promise.all(contents.map((content) => readAllianceUsageSource(content, 'published', emptySheetCustomizations())));
  return collectArtifactRunners({ abxEntities: abx.entities, ablEntities: abl.entities }, readLivePvpOverrides());
}
