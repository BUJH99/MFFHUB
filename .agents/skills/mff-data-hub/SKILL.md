---
name: mff-data-hub
description: Maintain the MFF Data Hub app, shared packages, catalog data, and Supabase-backed workflows. Use for feature work, debugging, persistence changes, and source-data sync in the MFFHUB repository.
---

# MFF Data Hub

Work from the checkout containing `mff.bat`, `apps/web`, `packages/data`, and `supabase`. Resolve paths from that root on any machine. Read [the project map](references/project-map.md) for the affected area and use `npm run hub -- map list` when the route is unclear. For release and terminal procedures, open the neighboring [mff-data-hub-cli skill](../mff-data-hub-cli/SKILL.md) when available.

## Boundaries that matter

- The product is the Next.js static-export web app in `apps/web`. `apps/mobile` is an independent Expo shell. Windows launchers live in `MFF_GUI.bat`, `MFF_HUB.bat`, `mff.bat`, and `scripts/windows/`.
- Account data crosses guest, signed-in, and offline states. Use `apps/web/src/lib/accountStorage.ts` for scoped access and `personalDataScope.ts` for identity checks. Preserve logical keys, legacy reads, and pending-write recovery. ABX/ABL and tier lists also have separate personal and collaborative document flows. Verify the reader and writer for the path you change.
- Reuse the existing selection, identity, and asset helpers. PvP formation rules are owned by each mode. Team Battle Arena's Lineup and BEST have separate order, names, and slot keys. Older shared members seed BEST before a Lineup write or reset. An explicit empty slot is valid persisted data.
- Catalog sync and a release are separate. Runtime catalog JSON and hashed public images are generated from checked-in inputs. The production app can render the catalog from its static bundle. Live Supabase seed tables, collaborative documents, and personal storage have their own owners and update paths.
- Use `output/<task>/` for temporary screenshots, logs, mockups, SQL staging files, and diagnostic scripts. Put maintained runtime assets in `apps/web/public/`. Keep local env files, `supabase/.temp/`, and Pages build output out of public Git.

## Work and verify

1. Locate the feature and its persistence boundary in the project map and CLI registry. Check the actual source when the map and the implementation differ.
2. Reproduce the affected route. Use a separate browser origin or test profile for saves that would otherwise touch existing personal data.
3. Run the nearest existing tests and the affected workspace typecheck. For a release, use the [release workflow](../mff-data-hub-cli/references/release.md).
4. Update the smallest relevant map entry when you move a feature or change a storage contract. Repository copies under `.agents/skills/` are the source for installed or shared copies.
