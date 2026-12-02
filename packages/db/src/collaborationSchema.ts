import { sql } from 'drizzle-orm';
import { bigint, boolean, check, foreignKey, index, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { appProfiles } from './schema';

/** Item/team rows are mutable drafts; release payloads are immutable RPC-created snapshots. */
export const collabDocuments = pgTable('collab_documents', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  mode: text('mode').notNull(),
  rotationId: text('rotation_id'),
  visibility: text('visibility').notNull().default('public'),
  draftRevision: bigint('draft_revision', { mode: 'number' }).notNull().default(0),
  publishedReleaseId: uuid('published_release_id'),
  needsReview: boolean('needs_review').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('collab_documents_kind_check', sql`${t.kind} in ('tier', 'alliance')`),
  check('collab_documents_visibility_check', sql`${t.visibility} in ('public', 'members')`),
  check('collab_documents_draft_revision_check', sql`${t.draftRevision} >= 0`),
  foreignKey({ name: 'collab_documents_release_fk', columns: [t.id, t.publishedReleaseId], foreignColumns: [collabReleases.documentId, collabReleases.id] }),
]);

export const collabMembers = pgTable('collab_members', {
  documentId: text('document_id').notNull().references(() => collabDocuments.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => appProfiles.userId, { onDelete: 'cascade' }),
  role: text('role').notNull(),
}, (t) => [primaryKey({ columns: [t.documentId, t.userId] }), index('collab_members_user_idx').on(t.userId), check('collab_members_role_check', sql`${t.role} in ('editor', 'publisher')`)]);

export const collabEntities = pgTable('collab_entities', {
  documentId: text('document_id').notNull().references(() => collabDocuments.id, { onDelete: 'cascade' }),
  id: text('id').notNull(),
  payload: jsonb('payload').notNull(),
  version: bigint('version', { mode: 'number' }).notNull().default(1),
  deleted: boolean('deleted').notNull().default(false),
  updatedBy: uuid('updated_by').references(() => appProfiles.userId, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.documentId, t.id] }), check('collab_entities_version_check', sql`${t.version} > 0`), check('collab_entities_id_check', sql`length(${t.id}) between 1 and 200`)]);

export const collabReleases = pgTable('collab_releases', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: text('document_id').notNull().references((): AnyPgColumn => collabDocuments.id, { onDelete: 'cascade' }),
  version: bigint('version', { mode: 'number' }).notNull(),
  draftRevision: bigint('draft_revision', { mode: 'number' }).notNull(),
  payload: jsonb('payload').notNull(),
  summary: text('summary').notNull(),
  createdBy: uuid('created_by').references(() => appProfiles.userId, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique('collab_releases_document_id_version_key').on(t.documentId, t.version), unique('collab_releases_document_id_id_key').on(t.documentId, t.id), check('collab_releases_version_check', sql`${t.version} > 0`)]);

export const collabEvents = pgTable('collab_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: text('document_id').notNull().references(() => collabDocuments.id, { onDelete: 'cascade' }),
  actorId: uuid('actor_id').references(() => appProfiles.userId, { onDelete: 'set null' }),
  operation: text('operation').notNull(),
  revision: bigint('revision', { mode: 'number' }).notNull(),
  summary: text('summary').notNull().default(''),
  changes: jsonb('changes').notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('collab_events_document_date_idx').on(t.documentId, t.createdAt.desc())]);

export const collabRequests = pgTable('collab_requests', {
  actorId: uuid('actor_id').notNull().references(() => appProfiles.userId, { onDelete: 'cascade' }),
  requestId: uuid('request_id').notNull(),
  documentId: text('document_id').notNull().references(() => collabDocuments.id, { onDelete: 'cascade' }),
  operation: text('operation').notNull(),
  input: jsonb('input').notNull(),
  response: jsonb('response').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.actorId, t.requestId] }), index('collab_requests_document_idx').on(t.documentId)]);

export const collabProposals = pgTable('collab_proposals', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: text('document_id').notNull().references(() => collabDocuments.id, { onDelete: 'cascade' }),
  authorId: uuid('author_id').references(() => appProfiles.userId, { onDelete: 'set null' }),
  message: text('message').notNull(),
  changes: jsonb('changes').notNull(),
  baseRevision: bigint('base_revision', { mode: 'number' }).notNull(),
  status: text('status').notNull().default('pending'),
  reviewedBy: uuid('reviewed_by').references(() => appProfiles.userId, { onDelete: 'set null' }),
  reviewMessage: text('review_message'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
}, (t) => [index('collab_proposals_document_status_idx').on(t.documentId, t.status), check('collab_proposals_status_check', sql`${t.status} in ('pending', 'accepted', 'rejected')`)]);

export const collabSourceRuns = pgTable('collab_source_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: text('document_id').notNull().references(() => collabDocuments.id, { onDelete: 'cascade' }),
  source: text('source').notNull(),
  status: text('status').notNull(),
  summary: text('summary').notNull().default(''),
  changes: jsonb('changes').notNull().default([]),
  createdBy: uuid('created_by').references(() => appProfiles.userId, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  reviewedBy: uuid('reviewed_by').references(() => appProfiles.userId, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
}, (t) => [index('collab_source_runs_document_date_idx').on(t.documentId, t.createdAt.desc()), check('collab_source_runs_status_check', sql`${t.status} in ('running', 'succeeded', 'failed')`)]);

export const userSettingsRequests = pgTable('user_settings_requests', {
  userId: uuid('user_id').notNull().references(() => appProfiles.userId, { onDelete: 'cascade' }),
  requestId: uuid('request_id').notNull(),
  contentKey: text('content_key').notNull(),
  input: jsonb('input').notNull(),
  response: jsonb('response').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.requestId] })]);
