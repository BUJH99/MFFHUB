import { useEffect, useRef, type CSSProperties } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { StudioJob, StudioJobName } from '@mff-data-hub/data/studio';
import { formatRelativeTime } from '@/lib/syncStudioClient';
import { copyText, JOB_LABELS, JOB_STATUS, type Notify } from './StudioUi';
import styles from './SyncTab.module.css';

export function JobLog({ job, onClose, notify }: { job: StudioJob; onClose?: () => void; notify: Notify }) {
  const output = useRef<HTMLPreElement>(null);
  const follow = useRef(true);
  const text = [...job.logs, ...job.error ? [job.error] : []].join('\n');
  // Stay on the newest line unless the reader has scrolled up.
  useEffect(() => { if (follow.current && output.current) output.current.scrollTop = output.current.scrollHeight; }, [text]);
  const total = job.totalSteps ?? 1, running = job.status === 'running';
  const step = job.name === 'all' && job.status !== 'succeeded' && job.currentStep ? JOB_LABELS[job.currentStep as StudioJobName] : undefined;
  return <section className={styles.log} aria-label="작업 로그">
    <header><strong>{step ?? JOB_LABELS[job.name]}</strong><span>{running ? total > 1 ? `${job.stepIndex ?? 1} / ${total}` : '실행 중' : JOB_STATUS[job.status]}</span>
      {text ? <button type="button" aria-label="로그 복사" title="로그 복사" onClick={() => void copyText(text, '로그 복사 완료', notify)}><Copy size={15} aria-hidden="true" /></button> : null}
      {onClose ? <button type="button" aria-label="로그 닫기" title="닫기" onClick={onClose}><X size={17} aria-hidden="true" /></button> : null}</header>
    <i style={{ '--p': `${job.status === 'succeeded' ? 100 : 100 * ((job.stepIndex ?? 1) - 1) / total}%` } as CSSProperties} />
    <pre ref={output} tabIndex={0} onScroll={(event) => { const box = event.currentTarget; follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40; }}>{text || '시작하는 중'}</pre>
  </section>;
}

export function JobList({ jobs, selected, onSelect }: { jobs: StudioJob[]; selected?: string; onSelect?: (id: string) => void }) {
  return <section className={styles.card}><h2>최근 작업</h2><ul className={styles.jobs}>{jobs.slice(0, 6).map((job) => <li key={job.id}>
    <button type="button" aria-pressed={selected === job.id} disabled={!onSelect} data-status={job.status} onClick={() => onSelect?.(job.id)}>
      {job.status === 'succeeded' ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : <X size={15} strokeWidth={3} aria-hidden="true" />}
      <strong>{JOB_LABELS[job.name]}</strong>{job.status === 'succeeded' ? null : <em>{JOB_STATUS[job.status]}</em>}<time>{formatRelativeTime(job.completedAt ?? job.startedAt)}</time>
    </button></li>)}</ul></section>;
}
