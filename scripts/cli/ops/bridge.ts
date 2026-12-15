import postgres from 'postgres';
import { projectEnv } from '../runtime';
import { dryRun } from './sql';

// Runs ops SQL directly when DATABASE_URL is set (Supabase session pooler string in the root
// .env.local); otherwise prints it for the Supabase SQL editor or the Supabase connector.

export type OpsOptions = { print: boolean; dryRun: boolean };
export type OpsOutcome = { printed: true } | { printed: false; values: unknown[]; dryRun: boolean };

class Rollback extends Error {
  constructor(readonly values: unknown[]) {
    super('dry-run rollback');
  }
}

export const databaseUrl = () => projectEnv().DATABASE_URL?.trim() || undefined;

function connect(url: string) {
  return postgres(url, {
    max: 1, prepare: false, connect_timeout: 15, idle_timeout: 5, onnotice: () => undefined,
    ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(url) ? false : 'require',
  });
}

export function printStatements(statements: readonly string[], options: OpsOptions) {
  const text = (options.dryRun ? statements.map(dryRun) : statements).join(';\n');
  console.log(`${text};`);
}

/** All statements share one transaction; --dry-run rolls it back after collecting the results. */
export async function runOps(statements: readonly string[], options: OpsOptions): Promise<OpsOutcome> {
  const url = databaseUrl();
  if (options.print || !url) {
    if (!url && !options.print) console.error('[mff] DATABASE_URL 없음 → SQL 출력 · Supabase SQL Editor·커넥터에서 실행');
    printStatements(statements, options);
    return { printed: true };
  }
  const sql = connect(url);
  const values: unknown[] = [];
  try {
    await sql.begin(async (tx) => {
      for (const statement of statements) {
        const rows = await tx.unsafe(statement);
        const row = rows[0] as Record<string, unknown> | undefined;
        values.push(row ? Object.values(row)[0] : null);
      }
      if (options.dryRun) throw new Rollback(values);
    });
    return { printed: false, values, dryRun: false };
  } catch (error) {
    if (error instanceof Rollback) return { printed: false, values: error.values, dryRun: true };
    throw error;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Arbitrary SQL for `ops sql`; returns every row. */
export async function runRaw(query: string): Promise<Record<string, unknown>[] | undefined> {
  const url = databaseUrl();
  if (!url) {
    console.error('[mff] DATABASE_URL 없음 → SQL 출력 · Supabase SQL Editor·커넥터에서 실행');
    console.log(query);
    return undefined;
  }
  const sql = connect(url);
  try {
    return [...(await sql.unsafe(query))] as Record<string, unknown>[];
  } finally {
    await sql.end({ timeout: 5 });
  }
}
