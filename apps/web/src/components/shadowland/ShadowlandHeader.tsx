import { Pencil } from 'lucide-react';
import { useState } from 'react';
import Image from '@/components/ui/MffImage';
import { ShadowlandIcon } from '@/components/ui/ShadowlandIcon';
import styles from './Shadowland.module.css';

const Floor = ({ value }: { value: number }) => value ? <>{value}<small>층</small></> : <span className={styles.blank}>—</span>;

export function ShadowlandHeader({ reached, best, current, remaining, onBest }: { reached: number; best: number; current: number; remaining: string; onBest: (floor: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const floor = Math.floor(Number(draft));
    if (draft?.trim() && floor >= 0 && floor <= 9999 && floor !== best) onBest(floor);
    setDraft(null);
  };
  return <header className={styles.hero} aria-labelledby="shadowland-title">
    <div className={styles.identity}><span aria-hidden="true"><ShadowlandIcon /></span><h1 id="shadowland-title">섀도우랜드</h1></div>
    <dl className={styles.metrics}>
      <div><dt>이번 시즌</dt><dd data-emphasis><Floor value={reached} /></dd></div>
      <div><dt>최고 기록</dt><dd>{draft === null
        ? <button type="button" aria-label={`최고 기록 ${best ? `${best}층` : '없음'} · 수정`} title="최고 기록 수정" onClick={() => setDraft(best ? String(best) : '')}><Floor value={best} /><Pencil aria-hidden="true" /></button>
        : <input type="number" inputMode="numeric" min={0} max={9999} autoFocus aria-label="최고 기록 층" value={draft} onFocus={(event) => event.target.select()} onChange={(event) => setDraft(event.target.value)} onBlur={commit}
          onKeyDown={(event) => { if (event.key === 'Enter') commit(); if (event.key === 'Escape') setDraft(null); }} />}</dd></div>
      <div><dt>초기화까지</dt><dd>{remaining}</dd></div>
    </dl>
    <div className={styles.art} aria-hidden="true"><div><Image src="/brand/shadowland/key-art.webp" alt="" width={490} height={250} unoptimized priority /><b>{current}</b></div></div>
  </header>;
}
