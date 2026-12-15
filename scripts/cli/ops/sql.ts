// SQL text for the ops.* functions. Values are inlined as literals (not bind parameters) so the
// exact same statement can be printed for the Supabase SQL editor / connector or executed here.

export function lit(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'null';
  return `'${value.replace(/\0/g, '').replace(/'/g, "''")}'`;
}

export const textArray = (values: readonly string[]) => `array[${values.map(lit).join(', ')}]::text[]`;

export const jsonLit = (value: unknown) => (value === undefined ? 'null' : `${lit(JSON.stringify(value))}::jsonb`);

export function int(value: number | string): string {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`정수 필요: ${value}`);
  return String(parsed);
}

export function uuid(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new Error(`id 형식 오류: ${value}`);
  return `${lit(value.toLowerCase())}::uuid`;
}

export const bool = (value: boolean) => (value ? 'true' : 'false');

export function call(fn: string, args: readonly string[] = []): string {
  if (!/^[a-z_]+$/.test(fn)) throw new Error(`ops 함수 이름 오류: ${fn}`);
  return `select ops.${fn}(${args.join(', ')})`;
}

/** Wraps one ops call so the database runs it and rolls it back (SQL editor / connector path). */
export function dryRun(statement: string): string {
  let tag = '$ops$';
  for (let index = 1; statement.includes(tag); index += 1) tag = `$ops${index}$`;
  return `select ops.dry_run(${tag}${statement}${tag})`;
}

/** "members.0.ctpId" → ['members', '0', 'ctpId']. */
export function jsonPath(path: string): string[] {
  const parts = path.split('.').map((part) => part.trim());
  if (!path || parts.some((part) => !part)) throw new Error(`경로 오류: ${path}`);
  return parts;
}

/** CLI value → JSON: valid JSON stays JSON, anything else becomes a string. */
export function parseValue(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
