import { buildAllianceBoard, pvpRunnerIds } from './analysisBoards';
import type { TeamKind } from './allianceBattleSheet';
import { readLiveAllianceSources, readLivePvpOverrides, type AllianceSourceBundle } from './characterAnalysisContent';
import type { PvpDeckOverrideStore } from './pvpDeckState';

// Characters the account fields in each content, for the Artifact list's runner filter.
export const artifactRunnerOptions = [
  { value: 'alliance', label: 'ABX·ABL 주자' },
  { value: 'tlb', label: '타임라인 주자' },
  { value: 'owb', label: '아더월드 주자' },
  { value: 'tba', label: 'Team Battle Arena 주자' },
] as const;

export type ArtifactRunnerFilter = typeof artifactRunnerOptions[number]['value'];
export type ArtifactRunners = Record<ArtifactRunnerFilter, ReadonlySet<string>>;

const teamKinds: TeamKind[] = ['tagPlay', 'soloDeal'];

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

export function readArtifactRunners(): ArtifactRunners {
  return collectArtifactRunners(readLiveAllianceSources(), readLivePvpOverrides());
}
