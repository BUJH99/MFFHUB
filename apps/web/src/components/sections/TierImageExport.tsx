'use client';

import { useRef, useState, type CSSProperties } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { ImageDown, LoaderCircle } from 'lucide-react';
import { downloadBlob } from '@/lib/analysisDownload';
import styles from './TierImageExport.module.css';

export type TierImageEntry = { key: string; name: string; imageUrl: string };
export type TierImageRow = { id: string; title: string; tone: string; cells: TierImageEntry[][] };

/** Renders every tier row (no virtualization) into an offscreen sheet and saves it as PNG. */
export function TierImageExport({ title, meta, columns, rows, fileName, disabled }: {
  title: string; meta: string; columns: string[]; rows: TierImageRow[]; fileName: string; disabled?: boolean;
}) {
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState('');
  const sheet = useRef<HTMLDivElement>(null);
  const run = async () => {
    if (rendering) return;
    setError('');
    flushSync(() => setRendering(true));
    try {
      const { renderAllianceBattleImage } = await import('@/lib/allianceBattleImage');
      if (!sheet.current) throw new Error('티어표 준비 실패');
      downloadBlob(`${fileName}.png`, await renderAllianceBattleImage(sheet.current));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '이미지 추출 실패');
    } finally { setRendering(false); }
  };
  return <>
    <button type="button" className={styles.button} aria-label="티어표 이미지 추출" title={error || '이미지 추출'} data-error={error ? '' : undefined} disabled={disabled || rendering} onClick={() => void run()}>
      {rendering ? <LoaderCircle size={17} className={styles.spin} aria-hidden="true" /> : <ImageDown size={17} aria-hidden="true" />}
    </button>
    <span className="sr-only" role="status">{rendering ? '티어표 이미지 생성 중' : error}</span>
    {rendering ? createPortal(<div className={styles.stage} aria-hidden="true" inert>
      <div ref={sheet} className={styles.sheet} style={{ '--cols': columns.length } as CSSProperties}>
        <header className={styles.head}><strong>{title}</strong><span>{meta}</span><small>MFF DATA HUB</small></header>
        <div className={styles.grid}>
          <span className={styles.colHead}>티어</span>
          {columns.map((column) => <span key={column} className={styles.colHead}>{column}</span>)}
          {rows.map((row) => <div key={row.id} className={styles.row} data-tone={row.tone}>
            <span className={styles.badge}><b data-long={row.title.length > 2 || undefined}>{row.title}</b></span>
            {row.cells.map((entries, index) => <div key={index} className={styles.cell} style={row.cells.length === 1 && columns.length > 1 ? { gridColumn: `2 / span ${columns.length}` } : undefined}>
              {entries.map((entry) => <figure key={entry.key}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={entry.imageUrl} alt="" width={52} height={52} />
                <figcaption>{entry.name}</figcaption>
              </figure>)}
            </div>)}
          </div>)}
        </div>
      </div>
    </div>, document.body) : null}
  </>;
}
