import { useCallback, useEffect, useRef, useState } from 'react';
import type { StudioJob, StudioJobName, StudioOverviewResponse } from '@mff-data-hub/data/studio';
import {
  buildReadOnlyFallbackOverview, resolveStudioClient, type StudioClient, type StudioJobOptions, type StudioJobs,
} from '@/lib/syncStudioClient';
import { JOB_LABELS, messageOf, type Notify } from './StudioUi';

const emptyJobs: StudioJobs = { activeJob: null, recentJobs: [] };

export function useStudioSession(notify: Notify) {
  const [fallback] = useState(buildReadOnlyFallbackOverview);
  const [client, setClient] = useState<StudioClient | null>(null);
  const [overview, setOverview] = useState<StudioOverviewResponse>(fallback);
  const [jobs, setJobs] = useState<StudioJobs>(emptyJobs);
  const [revision, setRevision] = useState(0);
  const [jobCommand, setJobCommand] = useState(false);
  const jobRequest = useRef(false);
  const refresh = useRef<() => void>(() => {});

  useEffect(() => {
    if (!['127.0.0.1', 'localhost'].includes(window.location.hostname)) return;
    const controller = new AbortController();
    const { signal } = controller;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let snapshot: AbortController | undefined;
    let stopEvents: (() => void) | undefined;
    let jobRevision = 0;
    let checking = false;

    async function connect() {
      const resolved = await resolveStudioClient(signal);
      if (signal.aborted) return;
      if (!resolved) {
        retry = setTimeout(() => { void connect(); }, 5000);
        return;
      }
      const connection = resolved;

      function loadSnapshot() {
        snapshot?.abort();
        const current = new AbortController();
        snapshot = current;
        const version = jobRevision;
        void connection.overview(current.signal).then((value) => {
          if (!current.signal.aborted) setOverview(value);
        }).catch(() => {});
        void connection.jobs(current.signal).then((value) => {
          if (current.signal.aborted || version !== jobRevision) return;
          setJobs((previous) => {
            if (value.activeJob && previous.activeJob?.id === value.activeJob.id && previous.activeJob.logs.length > value.activeJob.logs.length) {
              return { ...value, activeJob: previous.activeJob };
            }
            return value;
          });
        }).catch(() => {});
        setRevision((value) => value + 1);
      }

      function queueRefresh() {
        if (refreshTimer !== undefined) clearTimeout(refreshTimer);
        refreshTimer = setTimeout(loadSnapshot, 120);
      }

      function checkConnection() {
        if (checking) return;
        checking = true;
        void connection.health(AbortSignal.any([signal, AbortSignal.timeout(1500)])).catch(() => null).then((health) => {
          checking = false;
          if (signal.aborted || health?.service === 'mff-sync-studio') return;
          stopEvents?.();
          snapshot?.abort();
          clearTimeout(refreshTimer);
          refresh.current = () => {};
          setClient(null);
          setOverview(fallback);
          setJobs(emptyJobs);
          retry = setTimeout(() => { void connect(); }, 3000);
        });
      }

      setClient(connection);
      refresh.current = queueRefresh;
      stopEvents = connection.subscribe((event) => {
        if (event.type === 'assets:updated') {
          queueRefresh();
        } else if (event.type === 'job:log') {
          const { id, line } = event.data;
          setJobs((value) => value.activeJob?.id === id ? {
            ...value, activeJob: { ...value.activeJob, logs: [...value.activeJob.logs.slice(-1999), line] },
          } : value);
        } else {
          const job = event.data;
          jobRevision++;
          if (event.type === 'job:finished') {
            setJobs((value) => ({
              activeJob: value.activeJob?.id === job.id ? null : value.activeJob,
              recentJobs: [job, ...value.recentJobs.filter((item) => item.id !== job.id)].slice(0, 20),
            }));
            notify(JOB_LABELS[job.name] + (job.status === 'succeeded' ? ' 완료' : job.status === 'cancelled' ? ' 중단됨' : ' 실패'),
              job.status === 'failed' ? 'danger' : 'success');
            queueRefresh();
          } else {
            setJobs((value) => ({ ...value, activeJob: job }));
          }
        }
      }, queueRefresh, checkConnection);
      loadSnapshot();
    }

    void connect();
    return () => {
      controller.abort();
      snapshot?.abort();
      stopEvents?.();
      clearTimeout(retry);
      clearTimeout(refreshTimer);
      refresh.current = () => {};
    };
  }, [fallback, notify]);

  const refreshData = useCallback(() => refresh.current(), []);

  async function command(action: () => Promise<StudioJob>, onResult: (job: StudioJob) => void) {
    if (jobRequest.current) return;
    jobRequest.current = true;
    setJobCommand(true);
    try {
      onResult(await action());
      refreshData();
    } catch (error) {
      notify(messageOf(error), 'danger');
      refreshData();
    } finally {
      jobRequest.current = false;
      setJobCommand(false);
    }
  }

  function runJob(target: StudioJobName, options?: StudioJobOptions) {
    if (!client || jobs.activeJob) return;
    void command(() => client.startJob(target, options), (job) => {
      setJobs((value) => value.activeJob || value.recentJobs.some((item) => item.id === job.id) ? value : { ...value, activeJob: job });
    });
  }

  function cancelJob() {
    const activeJob = jobs.activeJob;
    if (!activeJob || !client) return;
    void command(() => client.cancelJob(activeJob.id), (job) => {
      setJobs((value) => ({
        activeJob: value.activeJob?.id === job.id ? null : value.activeJob,
        recentJobs: [job, ...value.recentJobs.filter((item) => item.id !== job.id)].slice(0, 20),
      }));
    });
  }

  return { client, overview, ...jobs, revision, refreshData, runJob, cancelJob, jobCommand };
}
