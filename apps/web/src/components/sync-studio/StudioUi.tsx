import { Check, EqualNot, Link2Off, Pencil, Plus } from 'lucide-react';
import type { StudioJob, StudioJobName } from '@mff-data-hub/data/studio';
import { assetStates, type AssetState } from '@/lib/studioAssets';
import { initialsAvatarFallback, initialsAvatarUrl } from '@/lib/imageFallback';
import type { StudioJobOptions } from '@/lib/syncStudioClient';
import styles from './StudioUi.module.css';

/** `undo` puts a 되돌리기 button on the message. */
export type Notify = (message: string, tone?: 'success' | 'danger', undo?: () => void) => void;
export type RunJob = (target: StudioJobName, options?: StudioJobOptions) => void;
export const STUDIO_COMMAND = '.\\mff.bat studio';

export const JOB_LABELS: Record<StudioJobName, string> = {
  all: '전체 동기화', thanosvibs: 'THANO$VIB$', worldboss: '월드보스',
  sheets: 'Google 시트', runtime: '앱 데이터 생성', assets: '웹 이미지 생성',
};
export const JOB_STATUS: Record<StudioJob['status'], string> = { running: '실행 중', succeeded: '완료', failed: '실패', cancelled: '중단됨' };

const markIcons = { new: Plus, diff: EqualNot, applied: Check, edit: Pencil, loose: Link2Off };

export function StateMark({ state }: { state: AssetState }) {
  const Icon = markIcons[state];
  return <i className={styles.mark} style={{ background: assetStates[state].tone }} aria-hidden="true"><Icon size={10} strokeWidth={3} /></i>;
}

export function Thumb({ src, fallback, label, cover, eager }: { src?: string; fallback?: string; label: string; cover?: boolean; eager?: boolean }) {
  return <span className={styles.thumb} data-cover={cover || undefined}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img key={src} src={src || fallback || initialsAvatarUrl(label)} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
      onError={(event) => {
        const image = event.currentTarget, current = image.getAttribute('src');
        if (fallback && current !== fallback && !current?.startsWith('data:')) image.src = fallback;
        else initialsAvatarFallback(event, label);
      }} />
  </span>;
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
    notify('클립보드에 복사 불가', 'danger');
  }
}
