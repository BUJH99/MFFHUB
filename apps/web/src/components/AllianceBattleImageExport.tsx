'use client';

import { useId, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Download, Grid2X2, ImageDown, LoaderCircle, Table2, X } from 'lucide-react';
import { getAccountScope, isCurrentAccountScope } from '@/lib/accountStorage';
import type { AllianceBattleCalendarDay } from '@/lib/allianceBattle';
import { usageTeamKinds, type ScheduleContent, type SheetCustomizations, type TeamKind } from '@/lib/allianceBattleSheet';
import { readAllianceUsageSource } from '@/lib/allianceUsage';
import { downloadBlob } from '@/lib/analysisDownload';
import { allianceEntitiesToView } from '@/lib/collabAlliance';
import { contentError } from '@/lib/collaboration';
import type { ContentMode } from '@/lib/collaborationTypes';
import { useModalDialog } from '@/lib/useModalDialog';
import { AllianceBattleBoard } from './AllianceBattleBoard';
import styles from './AllianceBattleSchedule.module.css';

const choices = [
  { label: 'ABL', contents: ['ABL'], icon: Table2 },
  { label: 'ABX', contents: ['ABX'], icon: Table2 },
  { label: 'ABL + ABX', contents: ['ABL', 'ABX'], icon: Grid2X2 },
] as const satisfies ReadonlyArray<{ label: string; contents: readonly ScheduleContent[]; icon: typeof Table2 }>;
const playChoices = [
  { value: 'tagPlay', label: 'Tag', file: 'tag' },
  { value: 'soloDeal', label: 'Solo', file: 'solo' },
  { value: 'both', label: 'Both', file: 'tag-solo' },
] as const;
type PlayChoice = typeof playChoices[number];
type ImageBoardSource = { content: ScheduleContent; view: ReturnType<typeof allianceEntitiesToView> };

type ImageExportProps = {
  current: ImageBoardSource;
  baseCalendar: AllianceBattleCalendarDay[];
  today: string;
  mode: ContentMode;
  stored: SheetCustomizations;
  teamKind: TeamKind;
  offline: boolean;
  disabled?: boolean;
};

export function AllianceBattleImageExport(props: ImageExportProps) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={styles.exportButton} aria-label="이미지 추출" title="조합표 이미지 추출" aria-haspopup="dialog" disabled={props.disabled} onClick={() => setOpen(true)}>
      <ImageDown size={17} aria-hidden="true" />
    </button>
    {open ? <ImageExportDialog {...props} onClose={() => setOpen(false)} /> : null}
  </>;
}

function ImageExportDialog({ current, baseCalendar, today, mode, stored, teamKind, offline, onClose }: ImageExportProps & { onClose: () => void }) {
  const titleId = useId();
  const dialogRef = useModalDialog({ initialFocus: 'input:checked', restoreFocusPreventScroll: true });
  const [play, setPlay] = useState<PlayChoice>(() => teamKind === 'tagPlay' ? playChoices[0] : playChoices[1]);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [captureSources, setCaptureSources] = useState<ImageBoardSource[]>([]);
  const captureRef = useRef<HTMLDivElement>(null);
  const teamKinds = play.value === 'both' ? usageTeamKinds : [play.value];

  const save = async ({ label, contents }: typeof choices[number]) => {
    if (pending) return;
    const owner = getAccountScope();
    setPending(label);
    setError('');
    try {
      const [sources, { renderAllianceBattleImage }] = await Promise.all([
        Promise.all(contents.map(async (content) => {
          if (content === current.content) return current;
          const { entities } = await readAllianceUsageSource(content, mode, stored, offline);
          return { content, view: allianceEntitiesToView(content, entities, baseCalendar) };
        })),
        import('@/lib/allianceBattleImage'),
      ]);
      if (!isCurrentAccountScope(owner)) throw new Error('계정 변경됨 · 다시 시도');
      flushSync(() => setCaptureSources(sources));
      if (!captureRef.current) throw new Error('추출할 조합표 준비 실패');
      const image = await renderAllianceBattleImage(captureRef.current);
      if (!isCurrentAccountScope(owner)) throw new Error('계정 변경됨 · 다시 시도');
      downloadBlob(`MFF-${contents.join('-')}-${play.file}-${today}.png`, image);
      onClose();
    } catch (cause) {
      setError(contentError(cause));
    } finally {
      setCaptureSources([]);
      setPending('');
    }
  };

  return <><dialog ref={dialogRef} className={styles.exportDialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}>
    <header className={styles.exportHeader}>
      <span className={styles.exportIcon}><ImageDown size={21} aria-hidden="true" /></span>
      <h2 id={titleId}>Image</h2>
      <button type="button" className={styles.exportClose} aria-label="닫기" disabled={Boolean(pending)} onClick={onClose}><X size={19} aria-hidden="true" /></button>
    </header>
    <fieldset className={styles.exportPlays} disabled={Boolean(pending)}>
      <legend className="sr-only">Play</legend>
      <div>{playChoices.map((choice) => <label key={choice.value}>
        <input type="radio" name={`${titleId}-play`} checked={play.value === choice.value} onChange={() => setPlay(choice)} /><span>{choice.label}</span>
      </label>)}</div>
    </fieldset>
    <div className={styles.exportChoices}>{choices.map((choice) => <button key={choice.label} type="button" aria-label={choice.label} disabled={Boolean(pending)} data-running={pending === choice.label || undefined} onClick={() => void save(choice)}>
      <choice.icon size={19} aria-hidden="true" />
      <strong>{choice.label}</strong>
      {pending === choice.label ? <LoaderCircle className={styles.exportSpinner} size={17} aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}
    </button>)}</div>
    <span className="sr-only" role="status">{pending ? `${pending} 이미지 생성 중` : ''}</span>
    {error ? <p role="alert" className={styles.exportError}>{error}</p> : null}
  </dialog>
  {captureSources.length ? createPortal(<div className={styles.exportStage} aria-hidden="true" inert>
    <div ref={captureRef} className={styles.exportSheet} data-both={teamKinds.length === 2 || undefined}>
      <AllianceBattleImageBoards sources={captureSources} teamKinds={teamKinds} today={today} />
    </div>
  </div>, document.body) : null}</>;
}

export function AllianceBattleImageBoards({ sources, teamKinds, today }: {
  sources: ImageBoardSource[]; teamKinds: readonly TeamKind[]; today: string;
}) {
  return sources.map(({ content, view }) => <div key={content} className={styles.exportBoards}>
    {teamKinds.map((kind) => <AllianceBattleBoard key={kind} calendar={view.calendar} content={content} teamKind={kind}
      roleOverrides={view.roleOverrides} teamsByKey={view.teamsByKey} slotIssues={view.slotIssues} readOnly
      exportDate={today} />)}
  </div>);
}
