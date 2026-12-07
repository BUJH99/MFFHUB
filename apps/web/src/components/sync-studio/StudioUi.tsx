import type { ReactNode } from 'react';
import type { StudioJob, StudioJobName, UnifiedAsset } from '@mff-data-hub/data/studio';
import { ORIGIN_LABELS, type StudioJobOptions } from '@/lib/syncStudioClient';
import styles from './SyncStudio.module.css';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'teal' | 'indigo' | 'blue';
export type Notify = (message: string, tone?: 'success' | 'danger') => void;
export type RunJob = (target: StudioJobName, options?: StudioJobOptions) => void;
export const STUDIO_COMMAND = '.\\mff.bat studio';

export const JOB_LABELS: Record<StudioJobName, string> = {
  all: '전체 동기화', thanosvibs: 'THANO$VIB$', worldboss: 'World Boss',
  sheets: 'Google Sheets', runtime: '런타임 카탈로그', assets: '웹 캐시',
};

const jobStatuses = {
  running: { text: '실행 중', tone: 'blue' },
  succeeded: { text: '완료', tone: 'success' },
  failed: { text: '실패', tone: 'danger' },
  cancelled: { text: '중단됨', tone: 'warning' },
} as const;

export function Badge({ children, tone = 'neutral', dot = false }: { children: ReactNode; tone?: Tone; dot?: boolean }) {
  return <span className={styles.badge} data-tone={tone}>{dot && <i aria-hidden="true" />}{children}</span>;
}

export function JobStatus({ status }: { status: StudioJob['status'] }) {
  return <Badge tone={jobStatuses[status].tone} dot>{jobStatuses[status].text}</Badge>;
}

export function AssetOriginBadge({ asset }: {
  asset: Pick<UnifiedAsset, 'origin' | 'catalogSources' | 'appliedOverride' | 'promotedRecord'>;
}) {
  if (asset.appliedOverride || asset.promotedRecord) return <Badge tone="success">적용됨</Badge>;
  if (asset.catalogSources?.length === 2) return <Badge tone="blue">Thanos + 로컬</Badge>;
  if (asset.catalogSources?.length === 0) return <Badge tone="warning">이미지 없음</Badge>;
  return <Badge tone={asset.origin === 'both' ? 'indigo' : asset.origin === 'sheets' ? 'teal' : 'neutral'}>{ORIGIN_LABELS[asset.origin]}</Badge>;
}

const unlinkedLabels = { banner: '배너', unlinked: '카탈로그 미연결', ambiguous: '연결 확인 필요' };

export function UnlinkedAssetBadge({ reason }: { reason?: UnifiedAsset['catalogUnlinked'] }) {
  return reason ? <Badge>{unlinkedLabels[reason]}</Badge> : null;
}

export function number(value: number) {
  return value.toLocaleString('ko-KR');
}

export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export async function copyText(value: string, message: string, notify: Notify) {
  try {
    await navigator.clipboard.writeText(value);
    notify(message);
  } catch {
    notify('클립보드에 복사할 수 없어요.', 'danger');
  }
}
