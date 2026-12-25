'use client';

import { useId, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Download, ImageDown, LoaderCircle, X } from 'lucide-react';
import { getAccountScope, isCurrentAccountScope } from '@/lib/accountStorage';
import type { AllianceBattleCalendarDay } from '@/lib/allianceBattle';
import { usageTeamKinds, usageTeamLabels, type ScheduleContent, type SheetCustomizations, type TeamKind } from '@/lib/allianceBattleSheet';
import { readAllianceUsageSource } from '@/lib/allianceUsage';
import { downloadBlob } from '@/lib/analysisDownload';
import { allianceEntitiesToView } from '@/lib/collabAlliance';
import { contentError } from '@/lib/collaboration';
import type { ContentMode } from '@/lib/collaborationTypes';
import { useModalDialog } from '@/lib/useModalDialog';
import { AllianceBattleBoard } from './AllianceBattleBoard';
import styles from './AllianceBattleSchedule.module.css';

const choices = [
  { label: 'ABL', contents: ['ABL'] },
  { label: 'ABX', contents: ['ABX'] },
  { label: 'ABL + ABX', contents: ['ABL', 'ABX'] },
] as const satisfies ReadonlyArray<{ label: string; contents: readonly ScheduleContent[] }>;
const playChoices = [
  { value: 'tagPlay', label: usageTeamLabels.tagPlay, file: 'tag' },
  { value: 'soloDeal', label: usageTeamLabels.soloDeal, file: 'solo' },
  { value: 'both', label: `${usageTeamLabels.tagPlay} + ${usageTeamLabels.soloDeal}`, file: 'tag-solo' },
] as const satisfies ReadonlyArray<{ value: TeamKind | 'both'; label: string; file: string }>;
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

/** One exported board in miniature: play-colored title, two 14-round columns, and ABX rest rounds as bare lines. */
function MiniBoard({ content, kind }: { content: ScheduleContent; kind: TeamKind }) {
  return <svg className={styles.miniBoard} viewBox="0 0 96 72" data-play={kind}>
    <rect className={styles.miniPaper} x=".5" y=".5" width="95" height="71" rx="5" />
    <path className={styles.miniHead} d="M1 13V5.5A4.5 4.5 0 0 1 5.5 1h85A4.5 4.5 0 0 1 95 5.5V13Z" />
    <circle className={styles.miniPlay} cx="38" cy="7" r="2" />
    <rect className={styles.miniTitle} x="43" y="5.5" width="16" height="3" rx="1.5" />
    {[6, 51].map((x) => [0, 1, 2, 3, 4, 5].map((row) => {
      const y = 17 + row * 9;
      if (content === 'ABX' && row === 2) return <rect key={`${x}-${row}`} className={styles.miniRest} x={x} y={y + 2.5} width="39" height="1.5" rx=".75" />;
      return <g key={`${x}-${row}`}>
        <rect className={styles.miniRound} x={x} y={y + 1.75} width="7" height="3" rx="1.5" />
        {[13, 22, 31].map((offset) => <rect key={offset} className={styles.miniMember} x={x + offset} y={y} width="6.5" height="6.5" rx="1.75" />)}
      </g>;
    }))}
  </svg>;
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
      <span className={styles.exportIcon}><ImageDown size={20} aria-hidden="true" /></span>
      <h2 id={titleId}>이미지 추출</h2>
      <button type="button" className={styles.exportClose} aria-label="닫기" disabled={Boolean(pending)} onClick={onClose}><X size={19} aria-hidden="true" /></button>
    </header>
    <fieldset className={styles.exportPlays} disabled={Boolean(pending)}>
      <legend className="sr-only">조합 방식</legend>
      <div>{playChoices.map((choice) => <label key={choice.value}>
        <input type="radio" name={`${titleId}-play`} checked={play.value === choice.value} onChange={() => setPlay(choice)} /><span>{choice.label}</span>
      </label>)}</div>
    </fieldset>
    <div className={styles.exportChoices}>{choices.map((choice) => {
      const running = pending === choice.label;
      return <button key={choice.label} type="button" aria-label={`${choice.label} PNG 저장`} disabled={Boolean(pending)} data-running={running || undefined} onClick={() => void save(choice)}>
        <span className={styles.exportPreview} data-single={choice.contents.length * teamKinds.length === 1 || undefined} data-columns={teamKinds.length} aria-hidden="true">
          {choice.contents.flatMap((content) => teamKinds.map((kind) => <MiniBoard key={`${content}-${kind}`} content={content} kind={kind} />))}
        </span>
        <span className={styles.exportLabel}>
          <strong>{choice.label}</strong>
          {running ? <LoaderCircle className={styles.exportSpinner} size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
        </span>
      </button>;
    })}</div>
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
