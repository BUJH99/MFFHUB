import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { ROOT, WEB_DIR, MOBILE_DIR, projectEnv, executablePath, getNpmVersion } from './runtime';
import { parseCsv } from '../../packages/data/scripts/csv';

type CheckLevel = "ok" | "warn" | "fail";

type Check = {
  level: CheckLevel;
  label: string;
  detail: string;
};

function formatDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function safeReadJson(filePath: string): unknown | undefined {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return undefined;
  }
}

function countValue(value: unknown): number {
  if (Array.isArray(value)) {
    return value.length;
  }
  if (value && typeof value === "object") {
    return 1;
  }
  return value == null ? 0 : 1;
}

export function countCsvRows(filePath: string): number {
  if (!existsSync(filePath)) {
    return 0;
  }
  return Math.max(0, parseCsv(readFileSync(filePath, 'utf8')).length - 1);
}

function countFilesRecursive(dirPath: string): number {
  if (!existsSync(dirPath)) {
    return 0;
  }
  let count = 0;
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    const entryPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      count += countFilesRecursive(entryPath);
    } else {
      count += 1;
    }
  }
  return count;
}

export function dataStatusObject() {
  const thanosPath = path.join(ROOT, "packages", "data", "generated", "thanosvibs.json");
  const worldbossPath = path.join(ROOT, "packages", "data", "generated", "worldboss.json");
  const importsDir = path.join(ROOT, "supabase", "imports");
  const assetsDir = path.join(ROOT, "apps", "web", "public", "mff-assets");
  const debugDir = path.join(ROOT, "packages", "data", "generated", "debug");

  const generated = [thanosPath, worldbossPath]
    .filter((filePath) => existsSync(filePath))
    .map((filePath) => {
      const json = safeReadJson(filePath);
      const counts = json && typeof json === "object"
        ? Object.fromEntries(Object.entries(json as Record<string, unknown>).map(([key, value]) => [key, countValue(value)]))
        : {};
      const stat = statSync(filePath);
      return {
        file: path.relative(ROOT, filePath),
        size: stat.size,
        modified: stat.mtime.toISOString(),
        counts,
      };
    });

  const csv = existsSync(importsDir)
    ? readdirSync(importsDir)
      .filter((name) => name.toLowerCase().endsWith(".csv"))
      .sort()
      .map((name) => {
        const filePath = path.join(importsDir, name);
        const stat = statSync(filePath);
        return {
          file: path.relative(ROOT, filePath),
          rows: countCsvRows(filePath),
          size: stat.size,
          modified: stat.mtime.toISOString(),
        };
      })
    : [];

  const assets = existsSync(assetsDir)
    ? readdirSync(assetsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => {
        const dirPath = path.join(assetsDir, entry.name);
        return {
          dir: path.relative(ROOT, dirPath),
          files: countFilesRecursive(dirPath),
        };
      })
    : [];

  const debugFiles = existsSync(debugDir)
    ? readdirSync(debugDir).filter((name) => name.toLowerCase().endsWith(".html")).length
    : 0;

  return { generated, csv, assets, debugFiles };
}

export function printDataStatus(asJson: boolean): void {
  const status = dataStatusObject();
  if (asJson) {
    console.log(JSON.stringify(status, null, 2));
    return;
  }

  console.log("[mff] Generated JSON");
  if (status.generated.length === 0) {
    console.log("  none");
  }
  for (const item of status.generated) {
    console.log(`  ${item.file} (${formatBytes(item.size)}, ${formatDate(new Date(item.modified))})`);
    const visibleCounts = Object.entries(item.counts)
      .filter(([, value]) => typeof value === "number")
      .map(([key, value]) => `${key}:${value}`)
      .join(" ");
    if (visibleCounts) {
      console.log(`    ${visibleCounts}`);
    }
  }

  console.log("\n[mff] Supabase CSV imports");
  if (status.csv.length === 0) {
    console.log("  none");
  }
  for (const item of status.csv) {
    console.log(`  ${item.file}: ${item.rows} rows (${formatBytes(item.size)}, ${formatDate(new Date(item.modified))})`);
  }

  console.log("\n[mff] Cached asset files");
  if (status.assets.length === 0) {
    console.log("  none");
  }
  for (const item of status.assets) {
    console.log(`  ${item.dir}: ${item.files}`);
  }
  console.log(`\n[mff] Debug HTML files: ${status.debugFiles}`);
}

function addCheck(checks: Check[], level: CheckLevel, label: string, detail: string): void {
  checks.push({ level, label, detail });
}

async function isPortAvailable(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, host);
  });
}

export async function collectDoctorChecks(host: string, port: number): Promise<Check[]> {
  const checks: Check[] = [];
  const npmVersion = getNpmVersion();
  const ffmpeg = executablePath("ffmpeg");
  const nodeModules = path.join(ROOT, "node_modules");
  const rootEnvPath = path.join(ROOT, ".env.local");
  const webEnvPath = path.join(WEB_DIR, ".env.local");
  const packageJson = path.join(ROOT, "package.json");
  const webPackageJson = path.join(WEB_DIR, "package.json");
  const mobilePackageJson = path.join(MOBILE_DIR, "package.json");
  const thanosGenerated = path.join(ROOT, "packages", "data", "generated", "thanosvibs.json");
  const worldbossGenerated = path.join(ROOT, "packages", "data", "generated", "worldboss.json");
  const csvDir = path.join(ROOT, "supabase", "imports");
  const preview = path.join(ROOT, "OPEN_ME_FIRST.html");
  const standalone = path.join(ROOT, "standalone", "index.html");
  const portAvailable = await isPortAvailable(host, port);

  addCheck(checks, existsSync(packageJson) ? "ok" : "fail", "repo root", existsSync(packageJson) ? ROOT : "package.json not found");
  addCheck(checks, "ok", "node", process.version);
  addCheck(
    checks,
    npmVersion ? "ok" : "fail",
    "npm",
    npmVersion ?? "npm not found",
  );
  addCheck(checks, existsSync(nodeModules) ? "ok" : "fail", "dependencies", existsSync(nodeModules) ? "node_modules exists" : "run npm install");
  addCheck(checks, existsSync(webPackageJson) ? "ok" : "fail", "web workspace", existsSync(webPackageJson) ? "apps/web/package.json exists" : "missing apps/web package");
  addCheck(checks, existsSync(mobilePackageJson) ? "ok" : "warn", "mobile shell", existsSync(mobilePackageJson) ? "apps/mobile/package.json exists" : "mobile shell missing");
  addCheck(checks, ffmpeg ? "ok" : "warn", "ffmpeg", ffmpeg ?? "needed for new THANO$VIB$ image asset sync");
  addCheck(checks, portAvailable ? "ok" : "warn", `port ${host}:${port}`, portAvailable ? "available" : "busy or unavailable");
  addCheck(checks, existsSync(rootEnvPath) ? "ok" : "warn", "root .env.local", existsSync(rootEnvPath) ? "present" : "missing; copy .env.example when DB/Supabase is needed");
  addCheck(checks, existsSync(webEnvPath) ? "ok" : "warn", "web .env.local", existsSync(webEnvPath) ? "present" : "optional if root .env.local is used through CLI");

  const env = projectEnv();
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "DATABASE_URL", "THANOSVIBS_BASE_URL"]) {
    const value = env[key];
    addCheck(checks, value ? "ok" : "warn", `env ${key}`, value ? "set" : "not set");
  }

  addCheck(checks, existsSync(thanosGenerated) ? "ok" : "warn", "thanosvibs.json", existsSync(thanosGenerated) ? "present" : "run mff sync thanosvibs");
  addCheck(checks, existsSync(worldbossGenerated) ? "ok" : "warn", "worldboss.json", existsSync(worldbossGenerated) ? "present" : "run mff sync worldboss");
  addCheck(checks, existsSync(csvDir) ? "ok" : "warn", "supabase imports", existsSync(csvDir) ? `${readdirSync(csvDir).filter((name) => name.endsWith(".csv")).length} csv files` : "missing supabase/imports");
  addCheck(checks, existsSync(preview) ? "ok" : "warn", "root preview", existsSync(preview) ? "OPEN_ME_FIRST.html exists" : "missing");
  addCheck(checks, existsSync(standalone) ? "ok" : "warn", "standalone preview", existsSync(standalone) ? "standalone/index.html exists" : "missing");

  return checks;
}

export function printChecks(checks: Check[], asJson: boolean): void {
  if (asJson) {
    console.log(JSON.stringify(checks, null, 2));
    return;
  }

  for (const check of checks) {
    const prefix = check.level === "ok" ? "[OK]" : check.level === "warn" ? "[WARN]" : "[FAIL]";
    console.log(`${prefix} ${check.label}: ${check.detail}`);
  }
}
