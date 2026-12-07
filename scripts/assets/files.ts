import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const PUBLIC_ROOT = 'apps/web/public';
export const SHEET_LIBRARY = 'output/mff-sheet-assets/MFF-Sheets-Assets';

export class UnsafePathError extends Error {}

export function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';
}

export function resolveInside(root: string, relative: string): string {
  const invalid = relative.split('/').some((part) =>
    !part || part === '.' || part === '..' || /[\\:<>"|?*#%\x00-\x1f]|[. ]$/u.test(part)
    || /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(part));
  if (invalid || path.isAbsolute(relative)) throw new UnsafePathError('Unsafe relative path');
  const target = path.resolve(root, relative);
  const difference = path.relative(root, target);
  if (!difference || difference === '..' || difference.startsWith('..' + path.sep) || path.isAbsolute(difference)) {
    throw new UnsafePathError('Path is outside the permitted directory');
  }
  return target;
}

/** Resolve beneath a trusted workspace and reject symlinks/junctions in the requested path. */
export async function workspacePath(root: string, relative: string): Promise<string> {
  const base = await realpath(root);
  const target = resolveInside(base, relative);
  let current = base;
  for (const part of relative.split('/')) {
    current = path.join(current, part);
    const info = await lstat(current).catch((error: unknown) => {
      if (!isMissing(error)) throw error;
    });
    if (!info) break;
    if (info.isSymbolicLink()) throw new UnsafePathError('Symbolic links are outside the permitted path');
  }
  return target;
}

export async function readOptional(file: string): Promise<Buffer | undefined> {
  try {
    return await readFile(file);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}

export async function readJson<T>(file: string): Promise<T | undefined> {
  const data = await readOptional(file);
  return data && JSON.parse(data.toString('utf8')) as T;
}

export function jsonBytes(value: unknown, pretty = true): string {
  return JSON.stringify(value, null, pretty ? 2 : undefined) + '\n';
}

export async function atomicWrite(file: string, data: string | Buffer): Promise<void> {
  const temporary = `${file}.${randomUUID()}.tmp`;
  await mkdir(path.dirname(file), { recursive: true });
  try {
    await writeFile(temporary, data, { flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch((error: unknown) => {
      if (!isMissing(error)) throw error;
    });
  }
}

export async function replaceFiles(files: Array<[string, string | Buffer]>): Promise<void> {
  const originals = await Promise.all(files.map(([file]) => readOptional(file)));
  let written = 0;
  try {
    for (const [file, data] of files) {
      await atomicWrite(file, data);
      written++;
    }
  } catch (error) {
    const failures: unknown[] = [];
    for (let index = written - 1; index >= 0; index--) {
      const [file] = files[index];
      const original = originals[index];
      try {
        if (original === undefined) await unlink(file);
        else await atomicWrite(file, original);
      } catch (rollbackError) {
        failures.push(rollbackError);
      }
    }
    if (failures.length) throw new AggregateError([error, ...failures], 'File update and rollback failed');
    throw error;
  }
}
