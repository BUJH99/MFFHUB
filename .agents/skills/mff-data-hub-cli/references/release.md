# MFF Data Hub release workflow

MFFHUB uses `main`, a Next.js static export, and Cloudflare Pages Direct Upload. The Pages project is `mff-data-hub` and production is `https://mff-data-hub.pages.dev/`. Use `wrangler.jsonc`, the installed Wrangler, and `package-lock.json`. A Git push and a Pages upload are separate operations.

## Prepare

1. Compare local `main` with `origin/main`. Review staged and unstaged changes, including generated runtime data and public assets needed by source. Check the remote visibility before publishing. Keep `.env*` values, diagnostic output, `supabase/.temp/`, and the compiled `apps/web/out` out of Git. `.env.example` files are templates.
2. Run `npm run hub -- check --fast`, `npm run lint`, and `npm run build` for the release source. To keep a running dev server intact, use an isolated checkout or source snapshot with the same lockfile and run `npm ci` there. Provide the intended web build environment in that workspace. Verify the build and Git upload represent the same app source.
3. `apps/web/.env.local` or the build environment supplies compile-time `NEXT_PUBLIC_*` values. Use the project's publishable/anon key for the web app. Supabase management tokens, DB URLs, service role keys, and account credentials belong in the operator's host, outside the repository and build artifacts.

## Supabase

- Resolve the destination project from the configured Supabase host. Inspect live migration history and the SQL objects required by the app before publishing. Some early migrations were recorded under provider-assigned timestamps. Compare names and live definitions when version numbers differ, and document the mapping. Existing schema and account data can be verified without replaying historical migrations.
- `supabase/schema.sql` bootstraps a fresh project. Apply pending, reviewed SQL from `supabase/migrations/` through the linked migration workflow or the Supabase connector. Check RLS, grants, affected RPCs, and relevant read queries after a change. `mff db push` is a separate Drizzle path and may propose schema reconciliation beyond a release migration.
- CSVs in `supabase/imports/` are generated seed inputs. For normalized appearances, `scripts/import-appearance-catalog.ps1` wraps `supabase/imports/import_appearance_catalog.psql` and needs `psql` and `DATABASE_URL`. Inspect its dry-run and prune options before use. During a catalog refresh, validate constraints and foreign keys, then use source keys for idempotent upserts. Preserve unrelated rows and separate user tables. Apply in dependency order with characters before their appearances and abilities before ability effects. `supports.csv` is source data for generated effects. ABX/ABL collaborative releases have their own publishing paths.

### Recorded production migration versions

The local and production versions below identify the same named migrations. Compare live history and definitions before processing a pending migration.

| Migration name | Local version | Production version |
| --- | --- | --- |
| `normalize_appearance_abilities` | `202608300001` | `20261017133922` |
| `collaborative_content` | `20261017131821` | `20261017134037` |
| `allow_tier_context_roles` | `20261017135117` | `20261017135653` |
| `allow_ascent_ctp` | `20261017193847` | `20261017194936` |
| `allow_four_star_passive_source` | `20261202035100` | `20261202035154` |
| `allow_alliance_no_ctp` | `20261202173352` | `20261202174104` |
| `conditional_published_content` | `20261203043654` | `20261203180943` |
| `add_support_tier_document` | `20261203050016` | `20261203180945` |
| `organize_support_tier_contexts` | `20261203051800` | `20261203180947` |
| `collab_public_history` | `20261203230000` | `20261203180948` |
| `review_selected_alliance_request_slots` | `20261203230001` | `20261203180950` |
| `tier_release_request_notices` | `20261204011730` | `20261203180952` |
| `require_account_invitations` | `20261203043648` | `20261203182041` |
| `compact_personal_sync_requests` | `20261203043651` | `20261203182043` |
| `fix_alliance_species_tag_validation` | `20261210073000` | `20261210073037` |
| `review_tier_requests` | `20261214090000` | `20261214081340` |
| `harden_member_content` | `20261214100000` | `20261214094755` |
| `shorten_personal_save_request_retention` | `20261215090000` | `20261215085834` |
| `ops_terminal_functions` | `20261215100000` | `20261215093440` |
| `ops_alliance_and_personal` | `20261215100100` | `20261215093741` |

## Publish and verify

`npm run hub -- deploy` runs the Pages half below in one step from a clean, committed `main`: push if ahead, `check --fast`, lint, a fresh `.next` build, a Wrangler upload labelled with the HEAD SHA, and a production status check. It then lists local migrations that production lacks (with `DATABASE_URL`) or the latest ones to verify through the connector. `deploy --dry-run` prints the plan. It never applies migrations.

1. Commit and push the reviewed source, then verify the SHA on `origin/main`. For a clean local direct upload, `npm run deploy:cloudflare` builds and uploads the app. To upload the already verified static build and label it with the source SHA, use the installed Wrangler.

   ```powershell
   npx --no-install wrangler whoami
   npx --no-install wrangler pages deployment list --project-name=mff-data-hub --environment=production
   npx --no-install wrangler pages deploy apps/web/out --project-name=mff-data-hub --branch=main --commit-hash=<sha>
   ```

   Pass the verified export directory if the build was isolated. Check Wrangler help for options supported by the installed version.
2. Record the new Pages deployment ID, immutable deployment URL, source SHA, and previous production deployment. Verify the production alias, a generated asset, and the feature that triggered the release. For authentication changes, verify the legacy login in a fresh browser session, reload to check session persistence, and check the production callback allowlist. Keep authentication credentials outside the checkout and deployment output. Use read-only checks on the production origin unless a production write is part of the request.
3. Pages rollback restores the selected static deployment. Supabase schema and data have an independent recovery path, so assess them separately before any rollback.
