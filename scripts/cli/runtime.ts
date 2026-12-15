import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

type RunOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
};

export const ROOT = path.resolve(__dirname, "../..");

export const WEB_DIR = path.join(ROOT, "apps", "web");

export const MOBILE_DIR = path.join(ROOT, "apps", "mobile");

export const DEFAULT_HOST = process.env.MFF_DEV_HOST || "127.0.0.1";

export const DEFAULT_PORT = Number(process.env.MFF_DEV_PORT || 3700);

function npmCommand(): string {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

function commandName(name: string): string {
  if (process.platform === "win32" && name === "npm") {
    return "npm.cmd";
  }
  return name;
}

export function run(command: string, args: string[], options: RunOptions = {}): Promise<number> {
  return new Promise((resolve) => {
    const resolvedCommand = commandName(command);
    const child = spawn(resolvedCommand, args, {
      cwd: options.cwd ?? ROOT,
      env: { ...process.env, ...(options.env ?? {}) },
      shell: process.platform === "win32" && resolvedCommand.endsWith(".cmd"),
      stdio: "inherit",
      windowsHide: true,
    });

    child.on("error", (error) => {
      console.error(`[mff] Failed to start ${command}: ${error.message}`);
      resolve(1);
    });
    child.on("close", (code) => resolve(code ?? 1));
  });
}

export function runNpm(args: string[], options: RunOptions = {}): Promise<number> {
  if (process.env.npm_execpath && existsSync(process.env.npm_execpath)) {
    return run(process.execPath, [process.env.npm_execpath, ...args], options);
  }
  return run("npm", args, options);
}

export async function runSequence(steps: Array<{ label: string; args: string[]; cwd?: string; env?: NodeJS.ProcessEnv }>): Promise<number> {
  for (const step of steps) {
    console.log(`\n[mff] ${step.label}`);
    const code = await runNpm(step.args, { cwd: step.cwd, env: step.env });
    if (code !== 0) {
      console.error(`[mff] ${step.label} failed with exit code ${code}.`);
      return code;
    }
  }
  return 0;
}

export function readEnvFile(filePath: string): Record<string, string> {
  return existsSync(filePath) ? parseEnv(readFileSync(filePath, 'utf8')) : {};
}

export function parseEnv(source: string): Record<string, string> {
  const env: Record<string, string> = {};
  const lines = source.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const equalsIndex = trimmed.indexOf("=");
    if (equalsIndex < 1) {
      continue;
    }
    const key = trimmed.slice(0, equalsIndex).trim();
    let value = trimmed.slice(equalsIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

export function projectEnv(): NodeJS.ProcessEnv {
  const rootEnv = readEnvFile(path.join(ROOT, ".env.local"));
  const webEnv = readEnvFile(path.join(WEB_DIR, ".env.local"));
  return { ...rootEnv, ...webEnv, ...process.env };
}

export function executablePath(name: string): string | undefined {
  const probe = process.platform === "win32"
    ? spawnSync("where.exe", [name], { encoding: "utf8" })
    : spawnSync("which", [name], { encoding: "utf8" });

  if (probe.status !== 0 || !probe.stdout.trim()) {
    return undefined;
  }
  return probe.stdout.trim().split(/\r?\n/)[0];
}

export function getNpmVersion(): string | undefined {
  const userAgentMatch = process.env.npm_config_user_agent?.match(/npm\/([^\s]+)/);
  if (userAgentMatch) {
    return userAgentMatch[1];
  }

  const probe = spawnSync(npmCommand(), ["--version"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (probe.status !== 0 || !probe.stdout.trim()) {
    return undefined;
  }
  return probe.stdout.trim();
}

export function openTarget(target: string): void {
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", target], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    return;
  }
  if (process.platform === "darwin") {
    spawn("open", [target], { detached: true, stdio: "ignore" }).unref();
    return;
  }
  spawn("xdg-open", [target], { detached: true, stdio: "ignore" }).unref();
}
