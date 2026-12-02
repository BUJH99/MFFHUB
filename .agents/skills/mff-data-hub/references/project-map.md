# MFF Data Hub project map

All file locations are relative to the repository. Web component and helper paths use `apps/web/src/` unless shown in full.

| Area | Start here | Behavior to preserve |
| --- | --- | --- |
| App entry, navigation | `app/page.tsx`, `components/AppEntry.tsx`, `components/AppShell.tsx`, `lib/navigation.ts`, `lib/navigationMeta.ts`, `components/Sidebar.tsx`, `components/MobileNav.tsx`, `components/layout/Header.tsx` | Splash entry, route grouping, mobile navigation, and shared account state |
| Cards, X Swords, team-up | `components/AccountInsights.tsx`, `components/AccountSectionHeader.tsx`, `components/XSwordFolio.tsx`, `components/TeamUpCollectionPanel.tsx`, `lib/useAccountEditors.ts` | Shared summary layout and caller-owned aggregation. Selector assets are under `apps/web/public/mff-assets/items/` |
| CTP and artifacts | `components/CtpInventoryPanel.tsx`, `lib/ctpInventory.ts`, `lib/ctpInventoryView.ts`, `components/sections/ArtifactInventorySection.tsx` | CTP role IDs drive inventory grouping. Display labels are owned by `ctpInventoryView.ts` |
| Character DB and builds | `components/EnhancedCharacterDB.tsx`, `components/MyCharactersLedger.tsx`, `lib/myCharacterBuild.ts`, `lib/myCharacterLedger.ts`, `lib/mffAttributeIcons.ts` | Use appearance identity for uniforms and effects. Preserve account-scoped builds and legacy normalization |
| ABX/ABL and image export | `components/AllianceBattleSchedule.tsx`, `components/AllianceBattleImageExport.tsx`, `lib/allianceBattle.ts`, `lib/allianceBattleSheet.ts`, `lib/collabAlliance.ts` | KST rotation, independent Tag and Solo modes, selected-mode export using the rendered table, personal/public document boundaries |
| PvP | `components/sections/PvpModeSection.tsx`, `components/pvp/`, `lib/pvpSelection.ts`, `lib/pvpDeck.ts`, `lib/pvpDeckState.ts`, `lib/usePvpDeckOverrides.ts` | Mode adapters live in `otherworldDeck.ts`, `timelineDeck.ts`, and `teamBattleDeck.ts`. Keep BEST slot keys independent. `.\mff.bat test pvp` covers all three modes |
| World Boss | `components/sections/WorldBossSection.tsx`, `components/WorldBossTeamPicker.tsx`, `lib/worldBossTeams.ts`, `lib/worldBossView.ts`, `packages/data/src/worldBoss.ts` | Stage restrictions, unlock characters, saved three-member teams, and existing-slot versus team-create picker entry |
| Tier lists | `components/sections/TierListSection.tsx` (workspace and drag-and-drop), `TierListCards.tsx` (sortable cards and grids), `TierEntryDetails.tsx` (details overlay), `lib/tierListEditor.ts`, `lib/tierListResolver.ts`, `lib/collabTier.ts`, `packages/data/src/tierList.ts` | Sortable UI, PVE/PVP data, appearance identity, personal draft and published revision |
| Records, rankings, analysis, board | `components/sections/RecordSection.tsx`, `UserScoreSection.tsx`, `AnalysisSection.tsx`, `BoardSection.tsx`, `lib/scoreRecords.ts`, `lib/userScores.ts`, `lib/characterAnalysis.ts`, `lib/boardPosts.ts` | Normalize local and Supabase row shapes at the boundary |

## Storage and collaboration

- `lib/accountStorage.ts`, `lib/personalDataScope.ts`, `lib/personalization.ts`, `lib/accountEditorStores.ts`, `lib/useStoredEditor.ts`, and `lib/supabase.ts` own scoped state and cloud sync. A server error should retain unsent edits and keep the account boundary intact. Use `readStoredJson`/`readStoredList` from `lib/browserStorage.ts` for tolerant JSON reads and `subscribeScopedAccountData` when a view must rehydrate on account switches.
- Shared UI plumbing: `lib/useModalDialog.ts` owns dialog lifecycles (`useModalDialog` for native `<dialog>`, `openOverlayFocus` for portal overlays, `isDialogBackdropClick`), and `lib/imageFallback.ts` owns missing-image handling (`portraitFallback`, local `initialsAvatarFallback`). Reuse them instead of re-implementing focus traps, scroll locks, or avatar URLs.
- `lib/collaboration.ts`, `lib/useCollaborativeDocument.ts`, `lib/collaborationJournal.ts`, `lib/collabAlliance.ts`, and `lib/collabTier.ts` connect edits, proposals, and released snapshots. Document membership is separate from the global `app_profiles.role`. Use the existing RPCs and verify permissions and payload validation when changing contracts.
- `supabase/schema.sql` is the bootstrap snapshot. `supabase/migrations/` contains incremental SQL. `packages/db/src/schema.ts` and `collaborationSchema.ts` describe Drizzle types. Generated CSVs in `supabase/imports/` are seed inputs. [Release and DB procedure](../../mff-data-hub-cli/references/release.md)

## Packages and generated inputs

- `packages/account/src/{cards,xSwords,teamUps,stats,types}.ts` stores account definitions and calculations. `index.ts` is the public entry point. `packages/core/src/{calculator,optimizer,rankings,roster}.ts` owns shared computation.
- `packages/data/scripts/thanosvibs-sync.ts` and `scripts/thanosvibs/` within that package handle fetch, identity join, appearance coverage, and asset validation. `packages/data/scripts/worldboss-sync.ts` owns World Boss seed generation. A suspicious row-count drop warrants inspecting the source responses and sync diagnostics before replacing known-good data.
- Web predev and prebuild run `packages/data/scripts/build-runtime-catalog.ts`. `packages/data/generated/catalog-runtime.json`, `catalog-diagnostics.json`, `image-assets.json`, and `font-assets.json` accompany the source snapshots. `scripts/sync-web-assets.ts` assembles the hashed cache. Use `components/ui/MffImage.tsx` and `packages/data/src/imageUrls.ts` for URL resolution. Keep `apps/web/public/_headers` as the Pages source for cache rules.
- `packages/types/src/index.ts` holds cross-package domain contracts. The Expo shell has a separate dependency installation and its own `mff mobile` commands.
