import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import type { StudioJob, StudioJobName } from '../../packages/data/src/syncStudioTypes';
import { projectEnv } from '../cli/runtime';

const steps = {
  thanosvibs: { label: 'THANO$VIB$', args: ['run', 'sync:thanosvibs'] },
  worldboss: { label: 'World Boss', args: ['run', 'sync:worldboss'] },
  sheets: { label: 'Google Sheets', args: ['run', 'sync:sheets'] },
  runtime: { label: 'Runtime catalog', args: ['run', 'build:runtime', '-w', '@mff-data-hub/data'] },
  assets: { label: 'Asset cache', args: ['run', 'sync:assets'] },
} as const;
const allSteps = Object.keys(steps) as Array<keyof typeof steps>;
const MAX_LINES = 2_000;
const MAX_JOBS = 20;

type JobOptions = { offline?: boolean; refresh?: boolean };
type ActiveJob = { job: StudioJob; child?: ChildProcess; cancelled: boolean; done: Promise<void> };
export type StudioEvent =
  | { type: 'job:started' | 'job:finished' | 'job:progress'; data: StudioJob }
  | { type: 'job:log'; data: { id: string; line: string; stream: 'stdout' | 'stderr' } }
  | { type: 'assets:updated'; data: { jobId?: string } };

export class JobConflictError extends Error {}

export function isStudioJobName(value: unknown): value is StudioJobName {
  return typeof value === 'string' && (value === 'all' || Object.hasOwn(steps, value));
}

function copy(job: StudioJob): StudioJob {
  return { ...job, logs: [...job.logs] };
}

async function killTree(child: ChildProcess): Promise<void> {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    try {
      const killer = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      const [code] = await once(killer, 'close');
      if (code === 0) return;
    } catch {
      // Fall back to terminating the direct child if taskkill cannot run.
    }
    if (child.exitCode === null && child.signalCode === null && !child.kill('SIGKILL')) {
      throw new Error('Could not cancel the Studio process');
    }
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
  }
}

export function createStudioJobRunner(root: string, invalidate: () => void) {
  const listeners = new Set<(event: StudioEvent) => void>();
  const recentJobs: StudioJob[] = [];
  let active: ActiveJob | undefined;

  function publish(event: StudioEvent) {
    for (const listener of listeners) listener(event);
  }

  function snapshot() {
    return { activeJob: active ? copy(active.job) : null, recentJobs: recentJobs.map(copy) };
  }

  async function run(state: ActiveJob, options: JobOptions) {
    const { job } = state;
    try {
      const queue = job.name === 'all' ? allSteps : [job.name];
      for (const [index, stepName] of queue.entries()) {
        if (state.cancelled) break;
        const step = steps[stepName];
        job.currentStep = stepName;
        job.stepIndex = index + 1;
        publish({ type: 'job:progress', data: copy(job) });
        const args = [...step.args] as string[];
        if (stepName === 'sheets' && options.offline) args.push('--', '--offline');
        if (stepName === 'assets' && options.refresh) args.push('--', '--refresh');

        // Only the fixed script arguments above are passed to the Windows command shell.
        const windows = process.platform === 'win32';
        const command = windows ? ['npm.cmd', ...args].join(' ') : 'npm';
        const child = spawn(command, windows ? [] : args, {
          cwd: root, env: projectEnv(), windowsHide: true, shell: windows, detached: !windows,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        state.child = child;
        for (const stream of ['stdout', 'stderr'] as const) {
          const input = child[stream];
          if (!input) continue;
          createInterface({ input, crlfDelay: Infinity }).on('line', (line: string) => {
            job.logs.push(line);
            if (job.logs.length > MAX_LINES) job.logs.shift();
            publish({ type: 'job:log', data: { id: job.id, line, stream } });
          });
        }
        const [exitCode] = await once(child, 'close') as [number | null, NodeJS.Signals | null];
        state.child = undefined;
        if (exitCode !== null) job.exitCode = exitCode;
        if (state.cancelled) break;
        if (exitCode !== 0) throw new Error(`${step.label} exited with ${exitCode ?? 'a signal'}`);
        invalidate();
        publish({ type: 'assets:updated', data: { jobId: job.id } });
      }
      job.status = state.cancelled ? 'cancelled' : 'succeeded';
    } catch (error) {
      job.status = state.cancelled ? 'cancelled' : 'failed';
      if (!state.cancelled) job.error = error instanceof Error ? error.message : String(error);
    } finally {
      job.completedAt = new Date().toISOString();
      invalidate();
      recentJobs.unshift(job);
      if (recentJobs.length > MAX_JOBS) recentJobs.pop();
      active = undefined;
      publish({ type: 'job:finished', data: copy(job) });
      publish({ type: 'assets:updated', data: { jobId: job.id } });
    }
  }

  function startJob(name: StudioJobName, options: JobOptions = {}): StudioJob {
    if (active) throw new JobConflictError('A Studio job is already running');
    if (!isStudioJobName(name)) throw new Error('Unknown Studio job');
    const job: StudioJob = {
      id: randomUUID(), name, label: name === 'all' ? 'Sync all sources' : steps[name].label, status: 'running',
      startedAt: new Date().toISOString(), totalSteps: name === 'all' ? allSteps.length : 1, logs: [],
    };
    const state: ActiveJob = { job, cancelled: false, done: Promise.resolve() };
    active = state;
    state.done = Promise.resolve().then(() => run(state, options));
    publish({ type: 'job:started', data: copy(job) });
    return copy(job);
  }

  async function cancelJob(id: string): Promise<StudioJob | undefined> {
    const state = active;
    if (!state || state.job.id !== id) return undefined;
    state.cancelled = true;
    try {
      if (state.child) await killTree(state.child);
    } catch (error) {
      state.cancelled = false;
      throw error;
    }
    await state.done;
    return copy(state.job);
  }

  return {
    startJob, snapshot, cancelJob, publish,
    activeJobId: () => active?.job.id ?? null,
    subscribe(listener: (event: StudioEvent) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async close() {
      if (active) await cancelJob(active.job.id);
      listeners.clear();
    },
  };
}
