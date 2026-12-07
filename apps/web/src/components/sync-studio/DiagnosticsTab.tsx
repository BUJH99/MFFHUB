import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, Copy, RefreshCw, Square, Terminal, TriangleAlert } from 'lucide-react';
import type { StudioDoctorCheck, StudioJob, StudioOverviewResponse } from '@mff-data-hub/data/studio';
import { formatTimestamp, type StudioClient } from '@/lib/syncStudioClient';
import { Badge, copyText, JOB_LABELS, JobStatus, messageOf, number, type Notify } from './StudioUi';
import styles from './SyncStudio.module.css';

const checkAppearance = {
  ok: { icon: CheckCircle2, label: '정상', tone: 'success' },
  warn: { icon: TriangleAlert, label: '경고', tone: 'warning' },
  fail: { icon: CircleAlert, label: '실패', tone: 'danger' },
} as const;

type Props = {
  client: StudioClient | null;
  overview: StudioOverviewResponse;
  activeJob: StudioJob | null;
  recentJobs: StudioJob[];
  revision: number;
  jobCommand: boolean;
  selectedJobId: string | null;
  onSelectJob: (id: string | null) => void;
  onCancel: () => void;
  notify: Notify;
};

export default function DiagnosticsTab({ client, overview, activeJob, recentJobs, revision, jobCommand, selectedJobId, onSelectJob, onCancel, notify }: Props) {
  const [checks, setChecks] = useState<StudioDoctorCheck[]>([]);
  const [doctorRun, setDoctorRun] = useState(0);
  const [loading, setLoading] = useState(!!client);
  const [checkError, setCheckError] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const terminal = useRef<HTMLPreElement>(null);
  const latest = activeJob ?? recentJobs[0];
  const selected = selectedJobId ? ([activeJob, ...recentJobs].find((job) => job?.id === selectedJobId) ?? latest) : latest;
  const logText = selected?.logs.join('\n') ?? '';

  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    setLoading(true);
    setCheckError('');
    void client.doctor(controller.signal).then((value) => {
      if (!controller.signal.aborted) setChecks(value);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setCheckError(messageOf(error));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [client, doctorRun, revision]);

  useEffect(() => {
    if (autoScroll && terminal.current) terminal.current.scrollTop = terminal.current.scrollHeight;
  }, [autoScroll, logText, selected?.id]);

  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <div className={styles.sectionHead}>
          <div><h2>Doctor 환경 점검</h2><p>Studio 작업 실행 환경</p></div>
          <button type="button" className={styles.softButton} disabled={!client || loading} onClick={() => setDoctorRun((value) => value + 1)}>
            <RefreshCw size={16} />{loading ? '점검 중' : '다시 점검'}
          </button>
        </div>
        {checkError && <p className={styles.notice} role="alert">{checkError}</p>}
        {!client && <p className={styles.empty}>로컬 Studio를 실행하면 환경 점검 결과를 볼 수 있어요.</p>}
        {client && (
          <div className={styles.doctorGrid} aria-busy={loading}>
            {checks.map((check) => {
              const { icon: Icon, label, tone } = checkAppearance[check.level];
              return (
                <article key={check.label} className={styles.doctorCard}>
                  <div><Icon size={19} aria-hidden="true" /><strong>{check.label}</strong><Badge tone={tone}>{label}</Badge></div>
                  <p>{check.detail}</p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.sectionHead}><h2>카탈로그 · 에셋 품질 경고</h2>
          <Badge tone={overview.warnings.length || overview.assetQualityFailures.length ? 'warning' : 'success'}>
            {number(overview.warnings.length + overview.assetQualityFailures.length)}건
          </Badge>
        </div>
        <div className={styles.stackSmall}>
          {(overview.warnings.length > 0 || overview.assetQualityFailures.length > 0) && (
            <ul className={styles.warningList}>
              {overview.warnings.map((warning, index) => <li key={'warning-' + index}><TriangleAlert size={17} /><span>{warning}</span></li>)}
              {overview.assetQualityFailures.map(({ source, error }, index) => (
                <li key={'failure-' + index}><CircleAlert size={17} /><span><strong>{source}</strong><br />{error}</span></li>
              ))}
            </ul>
          )}
          {!client && <p className={styles.empty}>로컬 Studio에서 최신 에셋 품질 검사를 확인할 수 있어요.</p>}
          {client && !overview.warnings.length && !overview.assetQualityFailures.length && <p className={styles.empty}>확인할 품질 경고가 없어요.</p>}
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.sectionHead}><div><h2>작업 로그</h2><p>{activeJob ? JOB_LABELS[activeJob.name] + ' 실행 중' : '현재 실행 중인 작업이 없어요.'}</p></div>
          {activeJob && <button type="button" className={styles.dangerButton} disabled={jobCommand} onClick={onCancel}><Square size={15} />작업 중단</button>}
        </div>
        <div className={styles.jobChips} role="group" aria-label="작업 로그 선택">
          {activeJob && <button type="button" className={styles.toggleChip} aria-pressed={selected?.id === activeJob.id} onClick={() => onSelectJob(activeJob.id)}>
            <span className={styles.spinner} aria-hidden="true" />실행 중 · {JOB_LABELS[activeJob.name]}
          </button>}
          {recentJobs.map((job) => (
            <button type="button" className={styles.toggleChip} key={job.id} aria-pressed={selected?.id === job.id} onClick={() => onSelectJob(job.id)}>
              {JOB_LABELS[job.name]} <small>{formatTimestamp(job.startedAt)}</small>
            </button>
          ))}
        </div>
        <div className={styles.console}>
          <div className={styles.consoleHeader}>
            <span><Terminal size={17} />{selected ? JOB_LABELS[selected.name] : 'Studio 로그'}</span>
            {selected && <JobStatus status={selected.status} />}
          </div>
          <pre ref={terminal} tabIndex={0} aria-label="작업 로그 출력">{logText || selected?.error || (client ? '표시할 로그가 없어요.' : 'Studio 연결을 기다리는 중이에요.')}{logText && selected?.error ? '\n' + selected.error : ''}</pre>
          <div className={styles.consoleActions}>
            <label><input type="checkbox" checked={autoScroll} onChange={(event) => setAutoScroll(event.target.checked)} />자동 스크롤</label>
            <button type="button" className={styles.consoleButton} disabled={!logText && !selected?.error}
              onClick={() => void copyText([logText, selected?.error].filter(Boolean).join('\n'), '작업 로그를 복사했어요.', notify)}><Copy size={15} />로그 복사</button>
          </div>
        </div>
      </section>
    </div>
  );
}
