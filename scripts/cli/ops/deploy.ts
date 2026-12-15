import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { ROOT, WEB_DIR, run, runNpm } from '../runtime';
import { flag, parseArgs } from './args';
import { databaseUrl, runRaw } from './bridge';

// One-command release of the static app: pushed main → checks → build → Cloudflare Pages upload.
// Supabase migrations are only reported; they are applied through the connector or SQL editor.

const PAGES_PROJECT = 'mff-data-hub';
const PRODUCTION_URL = 'https://mff-data-hub.pages.dev/';
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');

const git = (...args: string[]) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });

export function localMigrationNames() {
  return readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith('.sql')).sort()
    .map((file) => file.replace(/^\d+_/, '').replace(/\.sql$/, ''));
}

async function reportMigrations() {
  const local = localMigrationNames();
  if (!databaseUrl()) {
    console.log(`[mff] Supabase · DATABASE_URL 없음 → 최근 로컬 마이그레이션 적용 여부 커넥터로 확인: ${local.slice(-3).join(', ')}`);
    return;
  }
  const rows = await runRaw('select name from supabase_migrations.schema_migrations');
  const applied = new Set((rows ?? []).map((row) => String(row.name)));
  const pending = local.filter((name) => !applied.has(name));
  console.log(pending.length ? `[mff] Supabase 미적용 마이그레이션: ${pending.join(', ')} → 커넥터·SQL Editor로 적용` : '[mff] Supabase 마이그레이션 · 모두 적용됨');
}

export async function commandDeploy(args: string[]) {
  const parsed = parseArgs(args);
  const dry = flag(parsed, '--dry-run');
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim();
  if (branch !== 'main') throw new Error(`main 브랜치에서만 배포 · 현재 ${branch}`);
  // Local-only launcher config under .claude/ never ships; anything else uncommitted blocks the release.
  const dirty = git('status', '--porcelain', '--untracked-files=no').stdout.split(/\r?\n/).filter(Boolean)
    .filter((line) => !line.slice(3).startsWith('.claude/'));
  if (dirty.length) throw new Error(`커밋 안 된 변경 → 커밋 후 배포\n${dirty.join('\n')}`);
  const sha = git('rev-parse', 'HEAD').stdout.trim();
  const subject = git('log', '-1', '--format=%s').stdout.trim();
  const ahead = Number(git('rev-list', '--count', '@{u}..HEAD').stdout.trim() || '0');
  const wrangler = path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  if (!existsSync(wrangler)) throw new Error('wrangler 없음 → npm install');

  const steps: Array<{ label: string; skip?: boolean; action: () => Promise<number> }> = [
    { label: `git push (${ahead}개 커밋)`, skip: !ahead || flag(parsed, '--no-push'), action: () => run('git', ['push', 'origin', 'main']) },
    { label: '타입·테스트', skip: flag(parsed, '--skip-checks'), action: () => runNpm(['run', 'hub', '--', 'check', '--fast']) },
    { label: 'lint', skip: flag(parsed, '--skip-checks'), action: () => runNpm(['run', 'lint']) },
    { label: '빌드 (.next 초기화)', action: () => {
      rmSync(path.join(WEB_DIR, '.next'), { recursive: true, force: true });
      return runNpm(['run', 'build']);
    } },
    { label: `Pages 업로드 ${sha.slice(0, 7)}`, action: () => run(process.execPath, [wrangler, 'pages', 'deploy', 'apps/web/out',
      `--project-name=${PAGES_PROJECT}`, '--branch=main', `--commit-hash=${sha}`, `--commit-message=${subject}`]) },
    { label: '운영 사이트 확인', action: async () => {
      const response = await fetch(PRODUCTION_URL, { method: 'GET' });
      console.log(`[mff] ${PRODUCTION_URL} → ${response.status}`);
      return response.ok ? 0 : 1;
    } },
  ];

  console.log(`[mff] 배포 ${sha.slice(0, 7)} · ${subject}`);
  for (const step of steps) {
    if (step.skip) continue;
    if (dry) {
      console.log(`  · ${step.label}`);
      continue;
    }
    console.log(`\n[mff] ${step.label}`);
    const code = await step.action();
    if (code !== 0) {
      console.error(`[mff] ${step.label} 실패 (exit ${code})`);
      return code;
    }
  }
  await reportMigrations();
  if (!dry) console.log('[mff] 빌드가 apps/web/.next 덮어씀 → 실행 중인 dev 서버 재시작');
  return 0;
}
