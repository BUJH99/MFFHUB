import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowRight, ChevronDown, Copy, Database, FileBox, FileSpreadsheet, Layers3, Play } from 'lucide-react';
import type { SheetSourceConfig, StudioDatasetSummary, StudioJob, StudioJobName, StudioOverviewResponse, StudioReviewItem } from '@mff-data-hub/data/studio';
import { formatBytes, formatTimestamp, type StudioClient } from '@/lib/syncStudioClient';
import { Badge, copyText, JobStatus, messageOf, number, type Notify, type RunJob } from './StudioUi';
import styles from './SyncStudio.module.css';

const stages = [
  { title: '원천 수집', description: 'THANO$VIB$ · World Boss · Google Sheets', icon: FileSpreadsheet,
    targets: [['thanosvibs', 'Thanosvibs'], ['worldboss', 'World Boss'], ['sheets', '시트']] },
  { title: '런타임 카탈로그 빌드', description: 'catalog-runtime.json', icon: Database, targets: [['runtime', '빌드']] },
  { title: '무손실 웹 캐시 · 오버라이드 적용', description: 'sync:assets · asset-overrides.json', icon: Layers3, targets: [['assets', '캐시 생성']] },
  { title: '정적 빌드 · 배포 준비', description: '검증 후 정적 내보내기', icon: FileBox, targets: [] },
] as const;

type Props = {
  overview: StudioOverviewResponse;
  client: StudioClient | null;
  activeJob: StudioJob | null;
  recentJobs: StudioJob[];
  revision: number;
  busy: boolean;
  onRun: RunJob;
  onUpdated: () => void;
  notify: Notify;
};

function DatasetTable({ rows, label }: { rows: StudioDatasetSummary[]; label: string }) {
  if (!rows.length) return <p className={styles.empty}>{label} 정보는 로컬 Studio에서 확인할 수 있어요.</p>;
  return (
    <div className={styles.tableScroll} tabIndex={0} role="region" aria-label={label}>
      <table className={styles.table}>
        <thead><tr><th scope="col">파일</th><th scope="col">상태</th><th scope="col">항목 수</th><th scope="col">크기</th><th scope="col">수정 시간</th></tr></thead>
        <tbody>{rows.map((item) => (
          <tr key={item.key}>
            <th scope="row"><strong>{item.label}</strong><code>{item.file}</code></th>
            <td><Badge tone={item.exists ? 'success' : 'warning'}>{item.exists ? '사용 가능' : '파일 없음'}</Badge></td>
            <td>{item.rowsOrCount === undefined ? '—' : number(item.rowsOrCount)}</td>
            <td>{formatBytes(item.sizeBytes)}</td>
            <td>{formatTimestamp(item.modifiedAt)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function SheetConfig({ source, client, busy, onUpdated, notify }: {
  source: SheetSourceConfig;
  client: StudioClient | null;
  busy: boolean;
  onUpdated: () => void;
  notify: Notify;
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ spreadsheetId: source.spreadsheetId, gid: String(source.gid), tab: source.tab });
  const changed = form.spreadsheetId !== source.spreadsheetId || form.gid !== String(source.gid) || form.tab !== source.tab;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy || saving || !changed) return;
    setSaving(true);
    try {
      const { sheetSource } = await client.configureSheets({ spreadsheetId: form.spreadsheetId.trim(), gid: Number(form.gid), tab: form.tab.trim() });
      setForm({ ...sheetSource, gid: String(sheetSource.gid) });
      notify('시트 원본 설정을 저장했어요.');
      onUpdated();
    } catch (error) {
      notify(messageOf(error), 'danger');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className={styles.configForm} onSubmit={(event) => void save(event)}>
      <label className={styles.field}><span>Spreadsheet ID</span>
        <input required pattern="[A-Za-z0-9_\x2D]+" value={form.spreadsheetId} disabled={!client || saving}
          onChange={(event) => setForm({ ...form, spreadsheetId: event.target.value })} />
      </label>
      <label className={styles.field}><span>GID</span>
        <input required type="number" inputMode="numeric" min={0} max={Number.MAX_SAFE_INTEGER} step={1} value={form.gid} disabled={!client || saving}
          onChange={(event) => setForm({ ...form, gid: event.target.value })} />
      </label>
      <label className={styles.field}><span>탭 이름</span>
        <input required maxLength={100} value={form.tab} disabled={!client || saving}
          onChange={(event) => setForm({ ...form, tab: event.target.value })} />
      </label>
      <button type="submit" className={styles.primary} disabled={!client || busy || saving || !changed}>{saving ? '저장 중' : '설정 저장'}</button>
    </form>
  );
}

function ReviewExplorer({ client, initial, revision }: { client: StudioClient | null; initial: StudioReviewItem[]; revision: number }) {
  const [reviews, setReviews] = useState<StudioReviewItem[]>();
  const [folder, setFolder] = useState('');
  const [detail, setDetail] = useState<StudioReviewItem>();
  const [listError, setListError] = useState('');
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    void client.reviews(controller.signal).then((value) => {
      if (!controller.signal.aborted) { setReviews(value); setListError(''); }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setListError(messageOf(error));
    });
    return () => controller.abort();
  }, [client, revision]);

  useEffect(() => {
    if (!client || !folder) return;
    const controller = new AbortController();
    void client.review(folder, controller.signal).then((value) => {
      if (!controller.signal.aborted) { setDetail(value); setDetailError(''); }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setDetailError(messageOf(error));
    });
    return () => controller.abort();
  }, [client, folder, revision]);

  const items = client ? reviews ?? initial : initial;
  return (
    <section className={styles.card}>
      <div className={styles.sectionHead}><div><h2>수집 검토 기록</h2><p>source-review.json</p></div></div>
      {listError && <p className={styles.notice} role="alert">{listError}</p>}
      {!items.length && <p className={styles.empty}>{client ? '수집 검토 기록이 없어요.' : '로컬 Studio에서 수집 기록과 변경 내역을 확인할 수 있어요.'}</p>}
      <div className={styles.reviewList}>
        {items.map((item) => {
          const expanded = folder === item.folder;
          const changes = detail?.folder === item.folder ? detail.changes : undefined;
          return (
            <div key={item.folder} className={styles.review}>
              <button type="button" className={styles.reviewToggle} aria-expanded={expanded} aria-controls={'review-' + item.folder} disabled={!client}
                onClick={() => { setFolder(expanded ? '' : item.folder); setDetail(undefined); setDetailError(''); }}>
                <span><strong>{item.source === 'thanosvibs' ? 'THANO$VIB$' : 'World Boss'}</strong> <small>{formatTimestamp(item.completedAt)}</small><span>{item.summary}</span></span>
                <Badge tone={item.status === 'succeeded' ? 'success' : 'danger'}>{item.status === 'succeeded' ? '완료' : '실패'}</Badge>
                <ChevronDown size={18} aria-hidden="true" />
              </button>
              <div className={styles.reviewDetail} id={'review-' + item.folder} hidden={!expanded}>
                {expanded && (detailError ? <p role="alert">{detailError}</p> : changes ? (
                  <>
                    <p><strong>변경 {number(item.totalChangedEntities)}건</strong> <code>{item.path}</code></p>
                    {changes.length ? <ul className={styles.changeList}>{changes.map((change, index) => (
                      <li key={change.details.entityId + '-' + index}>
                        <strong>{change.details.entityId} · {change.kind}</strong>
                        <span>추가 {number(change.details.records.added)} · 삭제 {number(change.details.records.removed)} · 수정 {number(change.details.records.updated)}</span>
                        <small>{[change.characterId, change.appearanceId, ...change.details.collections, ...change.details.fields].filter(Boolean).join(' · ')}</small>
                        {change.details.omittedEntities ? <small>외 {number(change.details.omittedEntities)}개</small> : null}
                      </li>
                    ))}</ul> : <p>세부 변경 사항이 없어요.</p>}
                  </>
                ) : <p role="status">변경 내역을 불러오는 중이에요.</p>)}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function PipelineTab({ overview, client, activeJob, recentJobs, revision, busy, onRun, onUpdated, notify }: Props) {
  const [selected, setSelected] = useState(0);
  const stage = stages[selected];
  const { freshness, datasets, sheetSource } = overview;
  const exportStatus = datasets.find((item) => item.key === 'webExport');
  const freshnessByStage = [freshness.thanosSyncedAt, datasets.find((item) => item.key === 'runtime')?.modifiedAt, freshness.assetsSyncedAt, exportStatus?.modifiedAt];

  function stageJob(index: number) {
    const targets: StudioJobName[] = stages[index].targets.map(([target]) => target);
    if (activeJob && targets.includes((activeJob.currentStep ?? activeJob.name) as StudioJobName)) return activeJob;
    return recentJobs.find((job) => targets.includes(job.name) || (job.name === 'all' && job.status === 'succeeded'));
  }

  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <div className={styles.sectionHead}><div><h2>데이터 파이프라인</h2><p>원본 수집부터 앱 배포 준비까지</p></div></div>
        <div className={styles.pipeline} role="group" aria-label="파이프라인 단계">
          {stages.map(({ title, icon: Icon }, index) => {
            const job = stageJob(index);
            const available = index === 3 ? !!exportStatus?.exists : !!freshnessByStage[index];
            return (
              <div className={styles.stageItem} key={title}>
                <button type="button" className={styles.stage} aria-pressed={selected === index} onClick={() => setSelected(index)}>
                  <span className={styles.iconTile} data-tone={index === 0 ? 'teal' : 'blue'}><Icon size={20} /></span>
                  <strong>{title}</strong>
                  {job ? <JobStatus status={job.status} /> : <Badge tone={available ? 'success' : 'neutral'} dot>{available ? '준비됨' : '기록 없음'}</Badge>}
                </button>
                {index < stages.length - 1 && <span className={styles.stageArrow}><ArrowRight size={17} /><ArrowDown size={17} /></span>}
              </div>
            );
          })}
        </div>
        <div className={styles.stageDetail}>
          <div><h3>{stage.title}</h3><p>{stage.description}{freshnessByStage[selected] && ' · ' + formatTimestamp(freshnessByStage[selected])}</p>
            {selected === 3 && <p>{exportStatus?.summaryText ?? '로컬 Studio에서 마지막 빌드를 확인할 수 있어요.'}</p>}
          </div>
          <div className={styles.actions}>
            {stage.targets.map(([target, label]) => (
              <button type="button" key={target} className={styles.softButton} disabled={!client || busy} onClick={() => onRun(target)}><Play size={15} />{label}</button>
            ))}
            {selected === 3 && ['.\\mff.bat check --full', 'npm run build'].map((command) => (
              <button type="button" key={command} className={styles.command} onClick={() => void copyText(command, '빌드 명령어를 복사했어요.', notify)}><code>{command}</code><Copy size={15} /></button>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.sectionHead}><h2>데이터 파일</h2></div>
        <DatasetTable rows={datasets.filter((row) => row.kind === 'json' && row.key !== 'webExport')} label="JSON 스냅샷" />
      </section>
      <section className={styles.card}>
        <div className={styles.sectionHead}><div><h2>CSV 데이터</h2><p>Supabase 가져오기 및 시트 인덱스</p></div></div>
        <DatasetTable rows={datasets.filter((row) => row.kind === 'csv')} label="CSV 파일" />
      </section>
      <section className={styles.card}>
        <div className={styles.sectionHead}><h2>Google Sheets 원본 설정</h2></div>
        <SheetConfig key={JSON.stringify(sheetSource)} source={sheetSource} client={client} busy={busy} onUpdated={onUpdated} notify={notify} />
      </section>
      <ReviewExplorer client={client} initial={overview.recentReviews} revision={revision} />
    </div>
  );
}
