import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { StudioReviewItem } from '@mff-data-hub/data/studio';
import { displayAssetUrl, fallbackAssetUrl } from '@/lib/studioAssets';
import { reviewEntries, type ReviewEntry } from '@/lib/studioReview';
import { formatRelativeTime, formatTimestamp, type StudioClient } from '@/lib/syncStudioClient';
import { messageOf, number, Thumb } from './StudioUi';
import type { useStudioAssets } from './useStudioAssets';
import styles from './SyncTab.module.css';

const FIRST = 5, FACES = 9, ENTRIES = 24;

function Row({ review, entries, open, baseUrl, onToggle, onAsset }: {
  review: StudioReviewItem; entries?: ReviewEntry[]; open: boolean; baseUrl?: string; onToggle: () => void; onAsset: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  const total = review.totalChangedEntities, list = entries ?? [], shown = all ? list : list.slice(0, ENTRIES);
  const face = (entry: ReviewEntry) => <Thumb key={entry.key} cover label={entry.name} src={entry.asset && displayAssetUrl(entry.asset, baseUrl)} fallback={entry.asset && fallbackAssetUrl(entry.asset, baseUrl)} />;
  return <li className={styles.review} data-open={open || undefined}>
    <button type="button" aria-expanded={open} disabled={!list.length} onClick={onToggle}>
      <time dateTime={review.completedAt} title={formatTimestamp(review.completedAt)}>{formatRelativeTime(review.completedAt)}</time><b>{review.source === 'worldboss' ? '월드보스' : 'THANO$VIB$'}</b>
      {review.status === 'failed' ? <em data-bad="">실패</em> : !total ? <em>변경 없음</em> : !entries ? <em>{number(total)}건</em>
        : <span className={styles.faces}>{list.slice(0, FACES).map(face)}{list.length > FACES ? <small>+{number(list.length - FACES)}</small> : list.length < 4 ? <small>{list.map((entry) => entry.name).join(' · ')}</small> : null}</span>}
      {list.length ? <ChevronDown size={16} aria-hidden="true" /> : null}
    </button>
    {open ? <div className={styles.changes}><ul>{shown.map((entry) => <li key={entry.key}><button type="button" disabled={!entry.asset} onClick={() => entry.asset && onAsset(entry.asset.id)}>{face(entry)}
      <span><strong>{entry.name}{entry.added ? <em>추가</em> : null}</strong><small>{entry.note}</small></span></button></li>)}</ul>
      {list.length > shown.length ? <button type="button" className={styles.more} onClick={() => setAll(true)}>나머지 {number(list.length - shown.length)}명</button> : null}</div> : null}
  </li>;
}

/** What each collection changed, newest first. Only the rows on screen load their details. */
export function SyncReviews({ client, initial, revision, library, onAsset }: {
  client: StudioClient | null; initial: StudioReviewItem[]; revision: number; library: ReturnType<typeof useStudioAssets>; onAsset: (id: string) => void;
}) {
  const [reviews, setReviews] = useState<StudioReviewItem[]>();
  const [details, setDetails] = useState<Record<string, NonNullable<StudioReviewItem['changes']>>>({});
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    void client.reviews(controller.signal).then((value) => {
      if (!controller.signal.aborted) { setReviews(value); setError(''); }
    }).catch((problem: unknown) => {
      if (!controller.signal.aborted) setError(messageOf(problem));
    });
    return () => controller.abort();
  }, [client, revision]);

  const items = client ? reviews ?? initial : initial;
  const shown = all ? items : items.slice(0, FIRST);
  const missing = client ? shown.filter((item) => item.totalChangedEntities && !details[item.folder]).map((item) => item.folder).join('|') : '';
  useEffect(() => {
    if (!client || !missing) return;
    const controller = new AbortController();
    for (const folder of missing.split('|')) {
      void client.review(folder, controller.signal).then((value) => {
        if (!controller.signal.aborted) setDetails((current) => ({ ...current, [folder]: value.changes ?? [] }));
      }).catch((problem: unknown) => {
        if (!controller.signal.aborted) setError(messageOf(problem));
      });
    }
    return () => controller.abort();
  }, [client, missing]);

  const entries = useMemo(() => {
    const bosses = library.assets.filter((asset) => asset.category === 'world-boss');
    return Object.fromEntries(Object.entries(details).map(([folder, changes]) => [folder, reviewEntries(changes, { byId: library.byId, bosses })]));
  }, [details, library.assets, library.byId]);

  if (!items.length && !error) return null;
  return <section className={`${styles.card} ${styles.history}`}><h2>바뀐 데이터</h2>
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    <ul className={styles.reviews}>{shown.map((item) => <Row key={item.folder} review={item} entries={entries[item.folder]} open={open === item.folder} baseUrl={client?.baseUrl}
      onToggle={() => setOpen(open === item.folder ? null : item.folder)} onAsset={onAsset} />)}</ul>
    {items.length > shown.length ? <button type="button" className={styles.more} onClick={() => setAll(true)}>이전 기록</button> : null}
  </section>;
}
