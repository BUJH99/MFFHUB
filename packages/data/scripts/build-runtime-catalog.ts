import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRuntimeCatalog } from './catalogBuilder';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function writeIfChanged(file: string, value: unknown) {
  const serialized = JSON.stringify(value) + '\n';
  try { if (await readFile(file, 'utf8') === serialized) return Buffer.byteLength(serialized); } catch { /* First build. */ }
  await writeFile(file, serialized, 'utf8');
  return Buffer.byteLength(serialized);
}

export async function writeRuntimeCatalog(payload?: unknown, destination = path.join(packageRoot, 'generated')) {
  const source = payload ?? JSON.parse(await readFile(path.join(packageRoot, 'generated/thanosvibs.json'), 'utf8'));
  const result = buildRuntimeCatalog(source);
  const ids = new Set(result.catalogCharacters.map((character) => character.id));
  const diagnostics = {
    manualCatalogCharacters: result.manualCatalogCharacters,
    placeholderCatalogCharacters: result.placeholderCatalogCharacters,
    additionalCharacters: result.catalogCharactersWithPlaceholders.filter((character) => !ids.has(character.id)),
    characterOrder: result.catalogCharactersWithPlaceholders.map((character) => character.id),
    syncedCatalogCharacterCount: result.syncedCatalogCharacterCount,
    duplicateCharacterIds: result.duplicateCharacterIds,
    catalogStats: result.catalogStats,
  };
  await mkdir(destination, { recursive: true });
  const [catalogBytes, diagnosticBytes] = await Promise.all([
    writeIfChanged(path.join(destination, 'catalog-runtime.json'), result.catalogCharacters),
    writeIfChanged(path.join(destination, 'catalog-diagnostics.json'), diagnostics),
  ]);
  return { characters: result.catalogCharacters.length, appearances: result.catalogCharacters.reduce((sum, character) => sum + character.uniforms.length, 0), catalogBytes, diagnosticBytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void writeRuntimeCatalog().then((result) => console.log('[catalog]', result)).catch((error) => { console.error(error); process.exitCode = 1; });
}
