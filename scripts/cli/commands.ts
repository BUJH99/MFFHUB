import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { TEST_ALIASES, MAP_TOPICS } from './registry';
import { hasFlag, getOption } from './arguments';
import {
  ROOT,
  WEB_DIR,
  MOBILE_DIR,
  DEFAULT_HOST,
  DEFAULT_PORT,
  runNpm,
  runSequence,
  projectEnv,
  executablePath,
  openTarget,
} from './runtime';
import { printDataStatus, collectDoctorChecks, printChecks } from './diagnostics';
import { listSourceReviewManifests } from '../../packages/data/scripts/sourceReview';

export async function commandDoctor(args: string[]): Promise<number> {
  const host = getOption(args, ["--host"], DEFAULT_HOST) ?? DEFAULT_HOST;
  const port = Number(getOption(args, ["--port", "-p"], String(DEFAULT_PORT)));
  const asJson = hasFlag(args, ["--json"]);
  const strict = hasFlag(args, ["--strict"]);
  const checks = await collectDoctorChecks(host, port);
  printChecks(checks, asJson);
  const hasFailure = checks.some((check) => check.level === "fail");
  const hasWarning = checks.some((check) => check.level === "warn");
  return hasFailure || (strict && hasWarning) ? 1 : 0;
}

export async function commandDev(args: string[]): Promise<number> {
  const host = getOption(args, ["--host"], DEFAULT_HOST) ?? DEFAULT_HOST;
  const port = Number(getOption(args, ["--port", "-p"], String(DEFAULT_PORT)));
  const shouldOpen = hasFlag(args, ["--open"]);
  if (shouldOpen) {
    openTarget(`http://${host}:${port}`);
  }
  return runNpm(
    ["run", "dev", "-w", "@mff-data-hub/web", "--", "--hostname", host, "-p", String(port)],
    { env: projectEnv() },
  );
}

export async function commandCheck(args: string[]): Promise<number> {
  const fast = hasFlag(args, ["--fast"]);
  const full = hasFlag(args, ["--full"]);
  const steps = fast
    ? [
      { label: "typecheck", args: ["run", "typecheck"] },
      { label: "test", args: ["test"] },
    ]
    : [
      { label: "typecheck", args: ["run", "typecheck"] },
      { label: "lint", args: ["run", "lint"] },
      { label: "test", args: ["test"] },
      ...(full ? [{ label: "build", args: ["run", "build"] }] : []),
    ];
  return runSequence(steps);
}

export async function commandSync(args: string[]): Promise<number> {
  const target = args.find((arg) => !arg.startsWith("-")) ?? "thanosvibs";
  const skipFfmpegCheck = hasFlag(args, ["--skip-ffmpeg-check"]);
  if ((target === "thanosvibs" || target === "all") && !skipFfmpegCheck && !executablePath("ffmpeg")) {
    console.error("[mff] ffmpeg was not found in PATH. Install ffmpeg or pass --skip-ffmpeg-check.");
    return 1;
  }

  if (target === "thanosvibs") {
    return runNpm(["run", "sync:thanosvibs"], { env: projectEnv() });
  }
  if (target === "worldboss") {
    const syncArgs = args.filter((_, index) => index !== args.indexOf(target));
    return runNpm(["run", "sync:worldboss", ...(syncArgs.length ? ["--", ...syncArgs] : [])], { env: projectEnv() });
  }
  if (target === "assets" || target === "sheets") {
    const syncArgs = args.filter((_, index) => index !== args.indexOf(target));
    return runNpm(["run", `sync:${target}`, ...(syncArgs.length ? ["--", ...syncArgs] : [])], { env: projectEnv() });
  }
  if (target === "all") {
    return runSequence([
      { label: "sync:thanosvibs", args: ["run", "sync:thanosvibs"], env: projectEnv() },
      { label: "sync:worldboss", args: ["run", "sync:worldboss"], env: projectEnv() },
      { label: "sync:sheets", args: ["run", "sync:sheets"], env: projectEnv() },
      { label: "build:runtime", args: ["run", "build:runtime", "-w", "@mff-data-hub/data"], env: projectEnv() },
      { label: "sync:assets", args: ["run", "sync:assets"], env: projectEnv() },
    ]);
  }

  console.error(`[mff] Unknown sync target "${target}". Use thanosvibs, worldboss, sheets, assets, or all.`);
  return 1;
}

export async function commandStudio(args: string[]): Promise<number> {
  return runNpm(["run", "studio", ...(args.length ? ["--", ...args] : [])], { env: projectEnv() });
}

export async function commandData(args: string[]): Promise<number> {
  const subcommand = args.find((arg) => !arg.startsWith("-")) ?? "status";
  if (subcommand === 'review') {
    const reviews = await listSourceReviewManifests(ROOT);
    if (hasFlag(args, ['--json'])) console.log(JSON.stringify(reviews, null, 2));
    else if (!reviews.length) console.log('[mff] 수집 검토 파일이 없습니다. 다음 mff sync 실행부터 자동 생성됩니다.');
    else for (const review of reviews) console.log(`[${review.status}] ${review.completedAt} ${review.summary}\n${review.path}`);
    return 0;
  }
  if (subcommand !== "status") {
    console.error(`[mff] Unknown data command "${subcommand}". Use: mff data status | review`);
    return 1;
  }
  printDataStatus(hasFlag(args, ["--json"]));
  return 0;
}

export async function commandDb(args: string[]): Promise<number> {
  const subcommand = args.find((arg) => !arg.startsWith("-")) ?? "check";
  const env = projectEnv();
  const hasDatabaseUrl = Boolean(env.DATABASE_URL);

  if (subcommand === "check") {
    console.log(hasDatabaseUrl ? "[OK] DATABASE_URL is set." : "[WARN] DATABASE_URL is not set.");
    console.log(existsSync(path.join(ROOT, ".env.local")) ? "[OK] root .env.local exists." : "[WARN] root .env.local is missing.");
    console.log("Schema: packages/db/src/schema.ts");
    console.log("SQL snapshot: supabase/schema.sql");
    return 0;
  }

  if (!hasDatabaseUrl) {
    console.error("[mff] DATABASE_URL is required. Set it in the shell or root .env.local.");
    return 1;
  }

  if (subcommand === "push") {
    return runNpm(["run", "db:push"], { env });
  }
  if (subcommand === "studio") {
    return runNpm(["run", "db:studio"], { env });
  }

  console.error(`[mff] Unknown db command "${subcommand}". Use check, push, or studio.`);
  return 1;
}

export async function commandTest(args: string[]): Promise<number> {
  if (hasFlag(args, ["--list"])) {
    console.log(Object.keys(TEST_ALIASES).sort().join("\n"));
    return 0;
  }

  const target = args.find((arg) => !arg.startsWith("-")) ?? "all";
  if (target === "all") {
    const forwarded = args.filter((_, index) => index !== args.indexOf(target));
    return runNpm(["test", ...(forwarded.length ? ["--", ...forwarded] : [])]);
  }

  const alias = TEST_ALIASES[target];
  if (alias) {
    return runNpm(["test", "--", ...alias, ...args.filter((_, index) => index !== args.indexOf(target))]);
  }

  const candidate = path.resolve(ROOT, target);
  if (existsSync(candidate)) {
    return runNpm(["test", "--", target, ...args.filter((_, index) => index !== args.indexOf(target))]);
  }

  console.error(`[mff] Unknown test alias or path "${target}". Run "mff test --list".`);
  return 1;
}

export async function commandOpen(args: string[]): Promise<number> {
  const host = getOption(args, ["--host"], DEFAULT_HOST) ?? DEFAULT_HOST;
  const port = Number(getOption(args, ["--port", "-p"], String(DEFAULT_PORT)));
  openTarget(`http://${host}:${port}`);
  return 0;
}

export async function commandPreview(args: string[]): Promise<number> {
  const target = args.find((arg) => !arg.startsWith("-")) ?? "root";
  const previewPath = target === "standalone"
    ? path.join(ROOT, "standalone", "index.html")
    : target === "web"
      ? path.join(WEB_DIR, "OPEN_ME_FIRST.html")
      : path.join(ROOT, "OPEN_ME_FIRST.html");

  if (!existsSync(previewPath)) {
    console.error(`[mff] Preview file not found: ${path.relative(ROOT, previewPath)}`);
    return 1;
  }

  console.log(`[mff] Opening static preview: ${path.relative(ROOT, previewPath)}`);
  openTarget(pathToFileURL(previewPath).href);
  return 0;
}

export async function commandMobile(args: string[]): Promise<number> {
  const subcommand = args.find((arg) => !arg.startsWith("-")) ?? "start";
  if (!existsSync(path.join(MOBILE_DIR, "package.json"))) {
    console.error("[mff] apps/mobile/package.json was not found.");
    return 1;
  }

  if (subcommand === "note") {
    return runNpm(["run", "ios:note"]);
  }
  if (subcommand === "install") {
    return runNpm(["install"], { cwd: MOBILE_DIR });
  }
  if (["start", "ios", "android", "typecheck"].includes(subcommand)) {
    if (!existsSync(path.join(MOBILE_DIR, 'node_modules', 'expo'))) {
      console.error('[mff] Mobile dependencies are not installed. Run "mff mobile install" first; the future mobile shell is outside the root workspaces.');
      return 1;
    }
    return runNpm(["run", subcommand], { cwd: MOBILE_DIR, env: projectEnv() });
  }

  console.error(`[mff] Unknown mobile command "${subcommand}". Use note, install, start, ios, android, or typecheck.`);
  return 1;
}

export async function commandMap(args: string[]): Promise<number> {
  const topic = args.find((arg) => !arg.startsWith("-")) ?? "all";
  if (topic === "all" || topic === "list") {
    console.log("Available map topics:");
    for (const key of Object.keys(MAP_TOPICS).sort()) {
      console.log(`  ${key} - ${MAP_TOPICS[key].title}`);
    }
    return 0;
  }

  const map = MAP_TOPICS[topic];
  if (!map) {
    console.error(`[mff] Unknown map topic "${topic}". Run "mff map list".`);
    return 1;
  }

  console.log(`[mff] ${map.title}`);
  for (const file of map.files) {
    console.log(`  ${file}`);
  }
  if (map.note) {
    console.log(`\n${map.note}`);
  }
  return 0;
}

export function printHelp(): void {
  console.log(`MFF Data Hub CLI

Usage:
  npm run hub -- <command> [options]
  .\\mff.bat <command> [options]

Core:
  doctor [--strict] [--json] [--host 127.0.0.1] [--port 3700]
  dev [--host 127.0.0.1] [--port 3700] [--open]
  open [--host 127.0.0.1] [--port 3700]
  preview [root|web|standalone]
  install
  build
  start [--port 3700]

Validation:
  check [--fast] [--full]
  typecheck
  lint
  test [alias|path|--list]

Data and DB:
  sync [thanosvibs|worldboss|all] [--skip-ffmpeg-check]
  sync sheets [--offline]
  sync assets [--reviewed-only]
  studio [--port 3710] [--open]
  sync assets [--refresh] [--report output/asset-cache-sync/qa/asset-quality.json]
  data status [--json]
  data review [--json]  List source-sync review files for the collaboration admin screen
  db check
  db push
  db studio

Mobile:
  ios note
  mobile [note|install|start|ios|android|typecheck]

Maintenance:
  map [topic|list]
  routes [topic|list]
  clean [debug|generated|assets] [--confirm]
`);
}
