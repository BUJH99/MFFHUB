import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mergeWorldBossSnapshot, parseWorldBossApi, parseWorldBossSyncArgs, WORLD_BOSS_API_URL, WORLD_BOSS_CHARACTERS_URL } from './worldboss-api';
import { runSourceSyncWithReview } from './sourceReview';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT_JSON = path.join(ROOT, 'packages/data/generated/worldboss.json');

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`);
  try { return await response.json(); } catch { throw new Error(`Invalid JSON response from ${url}.`); }
}

async function main() {
  const { bossId } = parseWorldBossSyncArgs(process.argv.slice(2));
  // Scoped sync must never replace a missing/corrupt snapshot with one boss.
  const existing: unknown = bossId ? JSON.parse(await readFile(OUT_JSON, 'utf8')) : undefined;
  const [bossResponse, characterResponse] = await Promise.all([fetchJson(WORLD_BOSS_API_URL), fetchJson(WORLD_BOSS_CHARACTERS_URL)]);
  const localBossPortraits: Record<string, string> = {};
  const annihilusPortrait = '/mff-assets/characters/annihilus.webp';
  if (existsSync(path.join(ROOT, 'apps/web/public', annihilusPortrait.slice(1)))) localBossPortraits.annihilus = annihilusPortrait;
  const bosses = parseWorldBossApi(bossResponse, characterResponse, { bossId, localBossPortraits });
  const payload = mergeWorldBossSnapshot(existing, bosses, { bossId, syncedAt: new Date().toISOString() });

  // Complete validation before writing; same-directory rename preserves the old
  // snapshot if fetching, parsing, or writing the temporary file fails.
  await mkdir(path.dirname(OUT_JSON), { recursive: true });
  const temporaryPath = `${OUT_JSON}.${process.pid}.${Date.now()}.tmp`;
  try {
    await writeFile(temporaryPath, `${JSON.stringify(payload, null, 2)}\n`, { flag: 'wx' });
    await rename(temporaryPath, OUT_JSON);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
  console.log(`Wrote ${payload.bosses.length} world bosses to ${OUT_JSON}${bossId ? ` (scoped: ${bossId}; other bosses preserved)` : ''}`);
}

runSourceSyncWithReview({ source: 'worldboss', projectRoot: ROOT, snapshotPath: OUT_JSON }, main).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
