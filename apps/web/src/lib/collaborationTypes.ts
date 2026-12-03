import type { TierListMode } from '@mff-data-hub/data';

export type ContentMode = 'published' | 'personal' | 'draft';
export type ContentRole = 'viewer' | 'editor' | 'publisher' | 'admin';
export type ContentKind = 'tier' | 'alliance';
export type ContentDocumentId = `tier-${TierListMode}` | 'alliance-abx' | 'alliance-abl';
export type ContentPayload = Record<string, unknown>;

export type ContentEntity = {
  id: string;
  payload: ContentPayload;
  version: number;
  deleted?: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
};

export type ContentSeedEntity = { id: string; payload: ContentPayload };
export type ContentChange = { id: string; expectedVersion: number; payload: ContentPayload | null };
export type ContentDocument = {
  id: string;
  kind: ContentKind;
  title: string;
  mode: string;
  rotationId?: string | null;
  visibility: 'public' | 'members';
  draftRevision: number;
  publishedReleaseId: string | null;
  needsReview?: boolean;
  updatedAt?: string | null;
};
export type ContentRelease = {
  id: string;
  version: number;
  summary: string;
  createdAt: string;
  createdBy?: string | null;
  payload?: { entities: ContentEntity[]; notifyRequesters?: boolean } | ContentEntity[];
};
export type ContentSnapshot = {
  document: ContentDocument;
  role: ContentRole;
  entities: ContentEntity[];
  release: ContentRelease | null;
};
export type ContentConflict = { id: string; expectedVersion?: number; actualVersion?: number; current?: ContentEntity | null };
export type ContentCommandResult = {
  status: 'ok' | 'conflict';
  documentRevision: number;
  entities?: ContentEntity[];
  conflicts?: ContentConflict[];
  releaseId?: string;
  message?: string;
};
export type ContentMember = { userId: string; loginId?: string; nickname?: string; role: 'editor' | 'publisher' };
export type ContentEvent = { id: string; operation: string; summary?: string; actorId?: string | null; createdAt: string; changes?: unknown; documentRevision?: number };
export type ContentProposal = {
  id: string;
  message: string;
  status: 'pending' | 'accepted' | 'rejected';
  changes: ContentChange[];
  createdBy?: string;
  createdAt: string;
  reviewMessage?: string | null;
  reviewedAt?: string | null;
  reviewSelection?: Record<string, number[] | null> | null;
};
export type ContentSourceRun = { id: string; source: string; status: 'running' | 'succeeded' | 'failed'; summary: string; changes: unknown[]; reviewedAt?: string | null; createdAt: string };
export type ContentManagement = { members: ContentMember[]; releases: ContentRelease[]; events: ContentEvent[]; proposals: ContentProposal[]; sourceRuns: ContentSourceRun[] };

export const contentDocuments = {
  'tier-pve': { title: 'PVE 티어리스트', kind: 'tier', mode: 'pve' },
  'tier-pvp': { title: 'PVP 티어리스트', kind: 'tier', mode: 'pvp' },
  'tier-support': { title: 'Support 티어리스트', kind: 'tier', mode: 'support' },
  'alliance-abx': { title: 'ABX 조합표', kind: 'alliance', mode: 'ABX' },
  'alliance-abl': { title: 'ABL 조합표', kind: 'alliance', mode: 'ABL' },
} as const satisfies Record<ContentDocumentId, { title: string; kind: ContentKind; mode: string }>;

export function canEditContent(role: ContentRole) { return role !== 'viewer'; }
export function canPublishContent(role: ContentRole) { return role === 'publisher' || role === 'admin'; }
