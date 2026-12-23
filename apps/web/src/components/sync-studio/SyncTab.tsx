import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpRight, Check, ChevronDown, CircleAlert, Copy, Database, FileSpreadsheet, Images, Package, Play, RefreshCw, Settings2, Skull, TriangleAlert, UsersRound, X, type LucideIcon,
} from 'lucide-react';
import type { SheetSourceConfig, StudioDoctorCheck, StudioJob, StudioOverviewResponse } from '@mff-data-hub/data/studio';
import { assetState, displayAssetUrl, fallbackAssetUrl, type AssetState } from '@/lib/studioAssets';
import { readWarnings } from '@/lib/studioReview';
import { formatBytes, formatRelativeTime, formatTimestamp, sheetLink, type StudioClient, type StudioJobOptions } from '@/lib/syncStudioClient';
import { JobList, JobLog } from './SyncJobLog';
import { SyncReviews } from './SyncReviews';
import { copyText, messageOf, number, StateMark, Thumb, type Notify, type RunJob } from './StudioUi';
import type { useStudioAssets } from './useStudioAssets';
import styles from './SyncTab.module.css';

type Step = {
  id: 'thanosvibs' | 'worldboss' | 'sheets' | 'runtime' | 'assets';
  name: string; icon: LucideIcon; files: string[];
  facts: (counts: StudioOverviewResponse['counts']) => [label: string, value: number][];
  at: (overview: StudioOverviewResponse) => string | undefined;
  extra?: { label: string; options: StudioJobOptions };
};

const modified = (key: string) => (overview: StudioOverviewResponse) => overview.datasets.find((row) => row.key === key)?.modifiedAt;
/** Same order the full sync runs in. */
const steps: Step[] = [
  { id: 'thanosvibs', name: 'THANO$VIB$', icon: UsersRound, files: ['thanos', 'charactersCsv', 'abCsv'], at: ({ freshness }) => freshness.thanosSyncedAt,
    facts: (counts) => [['캐릭터', counts.characters], ['유니폼', counts.uniforms], ['아티팩트', counts.artifacts]] },
  { id: 'worldboss', name: '월드보스', icon: Skull, files: ['worldboss'], at: ({ freshness }) => freshness.worldbossSyncedAt, facts: (counts) => [['보스', counts.worldBosses]] },
  { id: 'sheets', name: 'Google 시트', icon: FileSpreadsheet, files: ['sheets', 'sheetIndex'], at: ({ freshness }) => freshness.sheetsSyncedAt,
    facts: (counts) => [['이미지', counts.sheetsImages], ['셀', counts.sheetsCells]], extra: { label: '저장본으로 재정리', options: { offline: true } } },
  { id: 'runtime', name: '앱 데이터 생성', icon: Database, files: ['runtime', 'diagnostics'], at: modified('runtime'), facts: () => [] },
  { id: 'assets', name: '웹 이미지 생성', icon: Images, files: ['mapping', 'metadata', 'quality', 'overrides', 'studioEdits'],
    at: (overview) => overview.freshness.assetsSyncedAt ?? modified('metadata')(overview), facts: (counts) => [['이미지', counts.cachedImages]],
    extra: { label: '전부 새로 받기', options: { refresh: true } } },
];
const buildCommands = ['.\\mff.bat check --full', 'npm run build'];

type StepState = 'done' | 'run' | 'wait' | 'failed' | 'cancelled';
const stateLabels: Partial<Record<StepState, string>> = { run: '진행 중', wait: '대기', failed: '실패', cancelled: '중단됨' };
/** Where one step stands in a job; steps the job does not touch have no state. */
export function stepState(job: StudioJob | undefined, id: Step['id']): StepState | undefined {
  if (!job) return;
  const place = job.name === 'all' ? steps.findIndex((step) => step.id === id) : job.name === id ? 0 : -1;
  if (place < 0) return;
  if (job.status === 'succeeded') return 'done';
  const at = (job.stepIndex ?? 1) - 1;
  if (place < at) return 'done';
  if (place === at) return job.status === 'running' ? 'run' : job.status;
  return job.status === 'running' ? 'wait' : undefined;
}

function SheetForm({ source, client, busy, onSaved, notify }: { source: SheetSourceConfig; client: StudioClient; busy: boolean; onSaved: () => void; notify: Notify }) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ spreadsheetId: source.spreadsheetId, gid: String(source.gid), tab: source.tab });
  const changed = form.spreadsheetId !== source.spreadsheetId || form.gid !== String(source.gid) || form.tab !== source.tab;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || saving || !changed) return;
    setSaving(true);
    try {
      await client.configureSheets({ spreadsheetId: form.spreadsheetId.trim(), gid: Number(form.gid), tab: form.tab.trim() });
      notify('시트 연결 저장 완료');
      onSaved();
    } catch (error) {
      notify(messageOf(error), 'danger');
      setSaving(false);
    }
  }

  return <form className={styles.form} onSubmit={(event) => void save(event)}>
    <label>시트 ID<input required pattern="[A-Za-z0-9_\x2D]+" value={form.spreadsheetId} disabled={saving} onChange={(event) => setForm({ ...form, spreadsheetId: event.target.value })} /></label>
    <label>GID<input required type="number" inputMode="numeric" min={0} max={Number.MAX_SAFE_INTEGER} step={1} value={form.gid} disabled={saving} onChange={(event) => setForm({ ...form, gid: event.target.value })} /></label>
    <label>탭<input required maxLength={100} value={form.tab} disabled={saving} onChange={(event) => setForm({ ...form, tab: event.target.value })} /></label>
    <button type="submit" disabled={busy || saving || !changed}>{saving ? '저장 중' : '저장'}</button>
  </form>;
}

const checkDetails: Record<string, string> = { 'not set': '설정 안 됨', set: '설정됨', present: '있음', available: '사용 가능' };
const checkIcons = { ok: Check, warn: TriangleAlert, fail: CircleAlert };

function Environment({ client, revision }: { client: StudioClient; revision: number }) {
  const [checks, setChecks] = useState<StudioDoctorCheck[]>();
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void client.doctor(controller.signal).then((value) => {
      if (!controller.signal.aborted) { setChecks(value); setError(''); }
    }).catch((problem: unknown) => {
      if (!controller.signal.aborted) setError(messageOf(problem));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [client, revision, run]);

  const count = (level: StudioDoctorCheck['level']) => checks?.filter((check) => check.level === level).length ?? 0;
  const bad = [...checks ?? []].filter((check) => check.level !== 'ok').sort((a, b) => Number(b.level === 'fail') - Number(a.level === 'fail'));
  const shown = open ? [...bad, ...(checks ?? []).filter((check) => check.level === 'ok')] : bad;
  return <section className={styles.card} aria-busy={loading}>
    <div className={styles.envHead}>
      <button type="button" aria-expanded={open} disabled={!checks} onClick={() => setOpen(!open)}><h2>실행 환경</h2>
        {checks ? <><span data-level="ok">정상 {count('ok')}</span>{count('warn') ? <span data-level="warn">경고 {count('warn')}</span> : null}{count('fail') ? <span data-level="fail">실패 {count('fail')}</span> : null}</> : null}
        <ChevronDown size={16} aria-hidden="true" /></button>
      <button type="button" className={styles.icon} aria-label="다시 점검" title="다시 점검" disabled={loading} onClick={() => setRun((value) => value + 1)}><RefreshCw size={15} data-spin={loading || undefined} aria-hidden="true" /></button>
    </div>
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    {shown.length ? <ul className={styles.env}>{shown.map((check) => {
      const Icon = checkIcons[check.level];
      return <li key={check.label} data-level={check.level} title={check.detail}><Icon size={14} strokeWidth={2.6} aria-hidden="true" /><code>{check.label.replace(/^env /, '')}</code><small>{checkDetails[check.detail] ?? check.detail.replace(/ exists$/, '')}</small></li>;
    })}</ul> : null}
  </section>;
}

export type SyncTabProps = {
  client: StudioClient | null; overview: StudioOverviewResponse; activeJob: StudioJob | null; recentJobs: StudioJob[]; revision: number; busy: boolean;
  library: ReturnType<typeof useStudioAssets>; onRun: RunJob; onUpdated: () => void; onAsset: (id: string) => void; onState: (state: AssetState) => void; notify: Notify;
};

export default function SyncTab({ client, overview, activeJob, recentJobs, revision, busy, library, onRun, onUpdated, onAsset, onState, notify }: SyncTabProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const { assets, byId } = library;
  const { counts, datasets, sheetSource, warnings, assetQualityFailures } = overview;
  const off = !client || busy;
  const activeId = activeJob?.id;
  // A finished job stays on screen until it is closed.
  useEffect(() => { if (activeId) setJobId(activeId); }, [activeId]);
  const job = activeJob ?? recentJobs.find((item) => item.id === jobId);

  const waiting = useMemo(() => (['new', 'diff'] as const).map((state) => ({ state, items: assets.filter((asset) => assetState(asset) === state) })).filter(({ items }) => items.length), [assets]);
  const notices = useMemo(() => readWarnings(warnings, assets), [warnings, assets]);
  const problems = [...notices.messages.map((text) => ({ title: text, detail: '' })), ...assetQualityFailures.map(({ source, error }) => ({ title: source.split('/').at(-1) ?? source, detail: error }))];
  const face = (id: string) => byId.get(id);
  const copy = (text: string, message = '명령어 복사 완료') => void copyText(text, message, notify);

  return <div className={styles.layout}>
    <ol className={styles.flow} aria-label="동기화 순서">
      {steps.map((step) => {
        const state = stepState(job, step.id), Icon = step.icon, when = step.at(overview), expanded = open === step.id;
        const files = step.files.flatMap((key) => datasets.filter((row) => row.key === key));
        const extra = step.extra;
        return <li key={step.id} data-state={state}>
          <span className={styles.node} aria-hidden="true">{state === 'done' ? <Check size={18} strokeWidth={3} /> : state === 'run' ? <i className={styles.spin} /> : state === 'failed' || state === 'cancelled' ? <X size={18} strokeWidth={2.6} /> : <Icon size={18} />}</span>
          <button type="button" className={styles.name} aria-expanded={expanded} disabled={!files.length} onClick={() => setOpen(expanded ? null : step.id)}>
            <strong>{step.name}{files.length ? <ChevronDown size={14} aria-hidden="true" /> : null}</strong>
            <small title={when ? formatTimestamp(when) : undefined}>{state && stateLabels[state] || (when ? formatRelativeTime(when) : '')}</small>
          </button>
          <span className={styles.facts}>{step.facts(counts).map(([label, value]) => <span key={label}><b>{number(value)}</b>{label}</span>)}</span>
          <span className={styles.acts}>
            {step.id === 'sheets' ? <>
              <a className={styles.icon} href={sheetLink(sheetSource)} target="_blank" rel="noreferrer" aria-label="시트 열기" title="시트 열기"><ArrowUpRight size={17} aria-hidden="true" /></a>
              {client ? <button type="button" className={styles.icon} aria-label="시트 연결 설정" title="시트 연결 설정" aria-expanded={settings} onClick={() => setSettings(!settings)}><Settings2 size={16} aria-hidden="true" /></button> : null}
            </> : null}
            {extra ? <button type="button" className={styles.ghost} disabled={off} onClick={() => onRun(step.id, extra.options)}>{extra.label}</button> : null}
            <button type="button" className={styles.run} disabled={off} aria-label={`${step.name} 실행`} onClick={() => onRun(step.id)}><Play size={13} fill="currentColor" aria-hidden="true" />실행</button>
          </span>
          {step.id === 'sheets' && settings && client ? <SheetForm source={sheetSource} client={client} busy={busy} notify={notify} onSaved={() => { setSettings(false); onUpdated(); }} /> : null}
          {expanded ? <ul className={styles.files}>
            {files.map((file) => <li key={file.key} data-gone={!file.exists || undefined}>
              <code title={file.file}>{file.file.split('/').at(-1)}</code><span>{file.rowsOrCount === undefined ? '' : number(file.rowsOrCount)}</span>
              <span>{!file.exists ? '없음' : file.sizeBytes === undefined ? '' : formatBytes(file.sizeBytes)}</span><time>{file.modifiedAt ? formatRelativeTime(file.modifiedAt) : ''}</time>
              <button type="button" className={styles.icon} aria-label={`${file.file} 경로 복사`} title="경로 복사" onClick={() => copy(file.file, '경로 복사 완료')}><Copy size={14} aria-hidden="true" /></button>
            </li>)}
            {extra ? <li className={styles.extra}><button type="button" disabled={off} onClick={() => onRun(step.id, extra.options)}>{extra.label}</button></li> : null}
          </ul> : null}
        </li>;
      })}
      <li data-last="">
        <span className={styles.node} aria-hidden="true"><Package size={18} /></span>
        <span className={styles.name}><strong>빌드 · 배포</strong><small>터미널에서 실행</small></span>
        <span className={styles.commands}>{buildCommands.map((command) => <button key={command} type="button" aria-label={`${command} 복사`} onClick={() => copy(command)}><code>{command}</code><Copy size={13} aria-hidden="true" /></button>)}</span>
      </li>
    </ol>
    <aside className={styles.side}>
      {job ? <JobLog key={job.id} job={job} onClose={activeJob ? undefined : () => setJobId(null)} notify={notify} /> : null}
      {waiting.length || notices.missing.length || problems.length ? <section className={styles.card}><h2>확인할 것</h2><ul className={styles.todo}>
        {waiting.map(({ state, items }) => <li key={state}><button type="button" onClick={() => onState(state)}><StateMark state={state} />
          <span><strong>{state === 'new' ? '앱에 없는 시트 이미지' : '시트와 파일이 다른 이미지'}</strong><span className={styles.stack}>{items.slice(0, 6).map((asset) => <Thumb key={asset.id} src={displayAssetUrl(asset, client?.baseUrl)} fallback={fallbackAssetUrl(asset, client?.baseUrl)} label={asset.title} />)}</span></span><b>{number(items.length)}</b></button></li>)}
        {notices.missing.map(({ id, asset, what }) => <li key={id}><button type="button" disabled={!asset} onClick={() => asset && onAsset(asset.id)}>
          <Thumb cover label={asset?.title ?? id} src={asset && displayAssetUrl(asset, client?.baseUrl)} fallback={asset && fallbackAssetUrl(asset, client?.baseUrl)} />
          <span><strong>{asset ? [asset.matchedCharacter && (face(asset.matchedCharacter.assetId ?? '')?.title ?? asset.matchedCharacter.name), asset.title].filter(Boolean).join(' · ') : id}</strong><small>THANO$VIB$ 미공개 · {what}</small></span></button></li>)}
        {problems.map(({ title, detail }) => <li key={title + detail} className={styles.problem}><TriangleAlert size={18} aria-hidden="true" /><span><strong>{title}</strong>{detail ? <small>{detail}</small> : null}</span></li>)}
      </ul></section> : null}
      {client ? <Environment client={client} revision={revision} /> : null}
      {recentJobs.length ? <JobList jobs={recentJobs} selected={job?.id} onSelect={activeJob ? undefined : setJobId} /> : null}
    </aside>
    <SyncReviews client={client} initial={overview.recentReviews} revision={revision} library={library} onAsset={onAsset} />
  </div>;
}
