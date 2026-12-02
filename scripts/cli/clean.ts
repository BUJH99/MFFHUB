import { existsSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { hasFlag } from './arguments';
import { ROOT } from './runtime';

export function assertInsideRoot(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  const relative = path.relative(ROOT, resolved);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Refusing to clean the repo root or an outside path: ${resolved}`);
  }
  return resolved;
}

export function cleanTargets(target: string): string[] {
  const targets: string[] = [];
  const debugDir = path.join(ROOT, "packages", "data", "generated", "debug");
  const generatedDir = path.join(ROOT, "packages", "data", "generated");
  const importsDir = path.join(ROOT, "supabase", "imports");
  const assetsDir = path.join(ROOT, "apps", "web", "public", "mff-assets");

  if (target === "debug" || target === "generated") {
    if (existsSync(debugDir)) {
      for (const name of readdirSync(debugDir)) {
        targets.push(path.join(debugDir, name));
      }
    }
  }

  if (target === "generated") {
    for (const name of ["thanosvibs.json", "worldboss.json"]) {
      const filePath = path.join(generatedDir, name);
      if (existsSync(filePath)) {
        targets.push(filePath);
      }
    }
    if (existsSync(importsDir)) {
      for (const name of readdirSync(importsDir).filter((entry) => entry.toLowerCase().endsWith(".csv"))) {
        targets.push(path.join(importsDir, name));
      }
    }
  }

  if (target === "assets") {
    if (existsSync(assetsDir)) {
      for (const name of readdirSync(assetsDir)) {
        targets.push(path.join(assetsDir, name));
      }
    }
  }

  return targets.map(assertInsideRoot);
}

export async function commandClean(args: string[]): Promise<number> {
  const target = args.find((arg) => !arg.startsWith("-")) ?? "debug";
  if (!["debug", "generated", "assets"].includes(target)) {
    console.error(`[mff] Unknown clean target "${target}". Use debug, generated, or assets.`);
    return 1;
  }

  const confirmed = hasFlag(args, ["--confirm", "--yes"]);
  const targets = cleanTargets(target);
  if (targets.length === 0) {
    console.log(`[mff] Nothing to clean for ${target}.`);
    return 0;
  }

  console.log(`[mff] ${confirmed ? "Cleaning" : "Dry run for"} ${target}:`);
  for (const filePath of targets) {
    console.log(`  ${path.relative(ROOT, filePath)}`);
  }

  if (!confirmed) {
    console.log("\n[mff] Pass --confirm to delete these files.");
    return 0;
  }

  for (const filePath of targets) {
    rmSync(filePath, { recursive: true, force: true });
  }
  console.log("[mff] Clean complete.");
  return 0;
}
