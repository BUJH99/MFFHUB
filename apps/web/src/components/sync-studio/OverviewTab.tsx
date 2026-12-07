import { Activity, ArrowDownToLine, ArrowRight, ArrowUpRight, Copy, Database, FileSpreadsheet, Images, Radio, RefreshCw, ShieldCheck } from 'lucide-react';
import { isSheetExcludedCategory } from '@mff-data-hub/data/asset-identity';
import type { StudioOverviewResponse, UnifiedAssetCategory } from '@mff-data-hub/data/studio';
import {
  CATEGORY_LABELS, formatRelativeTime, formatTimestamp, resolveStudioMediaUrl, sheetLink, studioPublicPreview,
} from '@/lib/syncStudioClient';
import AssetThumbnail from './AssetThumbnail';
import { Badge, copyText, number, STUDIO_COMMAND, type Notify, type RunJob } from './StudioUi';
import styles from './SyncStudio.module.css';

type Props = {
  overview: StudioOverviewResponse;
  baseUrl?: string;
  disabled: boolean;
  onRun: RunJob;
  onAssets: (category?: UnifiedAssetCategory, applied?: boolean) => void;
  onPipeline: () => void;
  onDiagnostics: () => void;
  onRevert: (sourceKey: string) => Promise<void>;
  notify: Notify;
};

export default function OverviewTab({ overview, baseUrl, disabled, onRun, onAssets, onPipeline, onDiagnostics, onRevert, notify }: Props) {
  const { connected, health, counts, freshness, sheetSource, warnings, assetQualityFailures, recentOverrides, recentReviews } = overview;
  const healthTone = health === 'healthy' ? 'success' : health === 'warning' ? 'warning' : 'danger';
  const latest = [freshness.thanosSyncedAt, freshness.sheetsSyncedAt, freshness.assetsSyncedAt, freshness.worldbossSyncedAt]
    .filter((value): value is string => !!value).sort().at(-1);
  const flags = counts.warningsCount + assetQualityFailures.length;
  const kpis = [
    { title: 'THANO$VIB$ 카탈로그', value: number(counts.characters), unit: '캐릭터', detail: number(counts.uniforms) + ' 유니폼',
      icon: Database, tone: 'blue', action: () => onAssets('characters') },
    { title: 'Google Sheets 에셋', value: number(counts.sheetsImages), unit: '원본', detail: number(counts.sheetsCells) + ' 셀',
      icon: FileSpreadsheet, tone: 'teal', action: onPipeline },
    { title: '웹 캐시 · 적용됨', value: number(counts.cachedImages), unit: '캐시', detail: number(counts.overridesApplied) + '건 오버라이드',
      icon: Images, tone: 'indigo', action: () => onAssets(undefined, true) },
    { title: '데이터 건전성', value: number(flags + counts.doctorFailCount + counts.doctorWarnCount),
      unit: connected ? '건 확인 필요' : '건 원본 경고', detail: connected ? '실패 ' + number(counts.doctorFailCount) + ' · 경고 ' + number(counts.doctorWarnCount + flags) : '환경 점검은 로컬 Studio에서',
      icon: ShieldCheck, tone: health === 'error' ? 'danger' : 'warning', action: onDiagnostics },
  ];

  return (
    <div className={styles.stack}>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <Badge tone={connected ? healthTone : 'blue'} dot>
            {connected ? { healthy: '정상', warning: '확인 필요', error: '오류 있음' }[health] : '저장된 스냅샷'}
          </Badge>
          <h2>{!connected ? '에셋과 데이터 상태를 한눈에' : {
            healthy: '동기화 상태가 양호해요', warning: '확인할 항목이 있어요', error: '동기화 환경을 점검해 주세요',
          }[health]}</h2>
          <p>{latest ? <>최근 수집 {connected && <>{formatRelativeTime(latest)} · </>}{formatTimestamp(latest)}</> : '최근 수집 기록이 없어요.'}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={disabled} onClick={() => onRun('all')}><RefreshCw size={16} />전체 동기화</button>
            <button type="button" className={styles.secondary} disabled={disabled} onClick={() => onRun('sheets')}>시트 새로고침</button>
            <button type="button" className={styles.secondary} disabled={disabled} onClick={() => onRun('thanosvibs')}>Thanosvibs 동기화</button>
          </div>
        </div>
        <div className={styles.heroGlyph} aria-hidden="true"><Activity size={58} strokeWidth={1.55} /></div>
      </section>

      {!connected && (
        <aside className={styles.callout}>
          <span className={styles.iconTile} data-tone="blue"><Radio size={19} /></span>
          <div><strong>읽기 전용으로 보고 있어요</strong><p>프로젝트 폴더에서 Studio를 실행하면 원본 비교와 동기화를 할 수 있어요.</p></div>
          <button type="button" className={styles.command} onClick={() => void copyText(STUDIO_COMMAND, '실행 명령어를 복사했어요.', notify)}>
            <code>{STUDIO_COMMAND}</code><Copy size={15} aria-hidden="true" />
          </button>
        </aside>
      )}

      <div className={styles.kpiGrid}>
        {kpis.map(({ title, value, unit, detail, icon: Icon, tone, action }) => (
          <button type="button" key={title} className={styles.kpi} onClick={action}>
            <span className={styles.kpiTop}>
              <span className={styles.iconTile} data-tone={tone}><Icon size={19} /></span>
              <ArrowUpRight size={17} className={styles.muted} />
            </span>
            <span className={styles.kpiLabel}>{title}</span>
            <span className={styles.kpiValue}>{value} <small>{unit}</small></span>
            <span className={styles.muted}>{detail}</span>
          </button>
        ))}
      </div>

      <div className={styles.twoCol}>
        <section className={styles.card}>
          <div className={styles.sectionHead}>
            <span className={styles.iconTile} data-tone="blue"><Database size={20} /></span>
            <div><h2>THANO$VIB$ API 동기화</h2><p>최근 수집 {formatTimestamp(freshness.thanosSyncedAt)}</p></div>
            {warnings.length > 0 && <Badge tone="warning" dot>경고 {number(warnings.length)}건</Badge>}
          </div>
          <div className={styles.metrics}>
            <div><strong>{number(counts.characters)}</strong><span>캐릭터</span></div>
            <div><strong>{number(counts.uniforms)}</strong><span>유니폼</span></div>
            <div><strong>{number(counts.artifacts)}</strong><span>아티팩트</span></div>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.softButton} disabled={disabled} onClick={() => onRun('thanosvibs')}>데이터 동기화</button>
            <button type="button" className={styles.secondary} disabled={disabled} onClick={() => onRun('assets', { refresh: true })}>웹 캐시 갱신</button>
          </div>
        </section>
        <section className={styles.card}>
          <div className={styles.sectionHead}>
            <span className={styles.iconTile} data-tone="teal"><FileSpreadsheet size={20} /></span>
            <div><h2>Google Sheets 이미지 탭</h2><p title={sheetSource.spreadsheetId}>{sheetSource.spreadsheetId.slice(0, 10)}… · {sheetSource.tab}</p></div>
            <a className={styles.iconButton} href={sheetLink(sheetSource)} target="_blank" rel="noreferrer" aria-label="Google Sheets 열기"><ArrowUpRight size={19} /></a>
          </div>
          <div className={styles.metrics}>
            <div><strong>{number(counts.sheetsImages)}</strong><span>원본 이미지</span></div>
            <div><strong>{number(counts.sheetsCells)}</strong><span>시트 셀</span></div>
            <div><strong>{number(counts.sheetsByteMatches)}</strong><span>바이트 일치</span></div>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.softButton} disabled={disabled} onClick={() => onRun('sheets')}><ArrowDownToLine size={16} />시트 재추출</button>
            <button type="button" className={styles.secondary} disabled={disabled} onClick={() => onRun('sheets', { offline: true })}>오프라인 재정리</button>
          </div>
        </section>
      </div>

      <section className={styles.card}>
        <div className={styles.sectionHead}><div><h2>카테고리별 에셋</h2><p>카테고리를 선택하면 통합 에셋에서 열려요.</p></div></div>
        <div className={styles.coverage}>
          <div className={styles.coverageLegend}>
            <span>카테고리</span><span data-series="thanos">Thanosvibs</span><span data-series="sheets">시트</span><span data-series="applied">적용됨</span><i />
          </div>
          {overview.coverage.filter((row) => row.category !== 'other' || row.assetCount || row.sheetsCount || row.overrideCount).map((row) => {
            const maximum = Math.max(row.thanosCount, row.sheetsCount, row.overrideCount, 1);
            const series = [['thanos', row.thanosCount, 'Thanosvibs'], ['sheets', row.sheetsCount, '시트'], ['applied', row.overrideCount, '적용됨']] as const;
            return (
              <button type="button" className={styles.coverageRow} key={row.category} onClick={() => onAssets(row.category)}>
                <span>
                  <strong>{CATEGORY_LABELS[row.category]}</strong>
                  {isSheetExcludedCategory(row.category) && <small className={styles.coverageTotal}>
                    {number(row.assetCount)}개 · 로컬 {number(row.localCount)}
                  </small>}
                </span>
                {series.map(([key, count, label]) => key === 'sheets' && isSheetExcludedCategory(row.category) ? <span key={key} aria-hidden="true" /> : (
                  <span className={styles.coverageMetric} data-series={key} key={key}>
                    <span className={styles.track} aria-hidden="true"><span style={{ width: (100 * count / maximum) + '%' }} /></span>
                    <span aria-label={label + ' ' + number(count)}>{number(count)}</span>
                  </span>
                ))}
                <ArrowRight size={16} className={styles.muted} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </section>

      <div className={styles.twoCol}>
        <section className={styles.card}>
          <div className={styles.sectionHead}><h2>앱 적용 오버라이드</h2><button type="button" className={styles.textButton} onClick={() => onAssets(undefined, true)}>전체 보기 <ArrowRight size={15} /></button></div>
          {recentOverrides.length ? (
            <ul className={styles.activityList}>
              {recentOverrides.slice(0, 4).map(({ sourceKey, entry }) => (
                <li key={sourceKey} className={styles.activityRow}>
                  <div className={styles.smallThumbnail}>
                    <AssetThumbnail src={resolveStudioMediaUrl(baseUrl, baseUrl ? studioPublicPreview(entry.publicUrl) : entry.publicUrl)} label={entry.label} decorative />
                  </div>
                  <div className={styles.activityText}><strong>{entry.label}</strong><Badge>{entry.sheetCell} → {sourceKey.split('/').at(-1)}</Badge></div>
                  <button type="button" className={styles.secondary} disabled={disabled} onClick={() => void onRevert(sourceKey)}>복원</button>
                </li>
              ))}
            </ul>
          ) : <p className={styles.empty}>적용된 오버라이드가 없어요.</p>}
        </section>
        <section className={styles.card}>
          <div className={styles.sectionHead}><h2>최근 수집 검토 기록</h2><button type="button" className={styles.textButton} onClick={onPipeline}>파이프라인 <ArrowRight size={15} /></button></div>
          {recentReviews.length ? (
            <ul className={styles.activityList}>
              {recentReviews.slice(0, 4).map((review) => (
                <li key={review.folder} className={styles.activityRow}>
                  <div className={styles.activityText}><strong>{review.source === 'thanosvibs' ? 'THANO$VIB$' : 'World Boss'}</strong><p>{review.summary}</p><time dateTime={review.completedAt}>{formatTimestamp(review.completedAt)}</time></div>
                  <Badge tone={review.status === 'succeeded' ? 'success' : 'danger'}>{review.status === 'succeeded' ? '완료' : '실패'}</Badge>
                </li>
              ))}
            </ul>
          ) : <p className={styles.empty}>{connected ? '최근 수집 기록이 없어요.' : '로컬 Studio에서 최근 수집 기록을 볼 수 있어요.'}</p>}
        </section>
      </div>
    </div>
  );
}
