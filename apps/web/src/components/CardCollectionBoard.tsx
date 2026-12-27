'use client';

import React, { useState } from 'react';
import { formatStatValue, getCardStatLabel } from '@/lib/accountStatDisplay';
import type { CardCollectionSummary } from '@/lib/cardCollection';
import Image from '@/components/ui/MffImage';
import { Segment } from '@/components/ui/Controls';
import styles from './CardCollectionBoard.module.css';

type Filter = 'all' | 'open' | 'done';

export function CardCollectionBoard({ summary, picked, onOwned }: { summary: CardCollectionSummary; picked: string | null; onOwned: (cardIds: readonly string[], owned: boolean) => void }) {
  // The filter keeps the sets it matched when pressed, so finishing one never pulls it from under the pointer.
  const [filter, setFilter] = useState<{ key: Filter; ids: ReadonlySet<string> | null }>({ key: 'all', ids: null });
  const choose = (key: Filter) => setFilter({ key, ids: key === 'all' ? null : new Set(summary.rows.filter((row) => row.complete === (key === 'done')).map((row) => row.id)) });
  const total = summary.rows.length;
  const rows = summary.rows.filter((row) => !filter.ids || filter.ids.has(row.id));

  return <section className={styles.board} aria-label="카드 컬렉션">
    <div className={styles.bar}>
      <Segment label="컬렉션 보기" value={filter.key} onChange={choose} options={[['all', `전체 ${total}`], ['open', `미완성 ${total - summary.completed}`], ['done', `완성 ${summary.completed}`]]} />
      <p><b>신화 등급</b> 획득 카드만 등록 · 표지 클릭 → 보유 전환</p>
    </div>
    {rows.length ? <ul className={styles.grid}>{rows.map((row) => <li key={row.id} className={styles.set} data-complete={row.complete || undefined}
      data-dim={(picked && picked !== row.stat) || undefined} data-testid={`card-collection-${row.id}`}>
      <header>
        <h2>{row.name}</h2><span aria-label={`보유 ${row.count}장, 전체 ${row.cards.length}장`}>{row.count}<small>/{row.cards.length}</small></span>
        <p>{getCardStatLabel(row.stat)} <b>{formatStatValue(row.stat, row.value)}</b></p>
        <button type="button" aria-label={`${row.name} ${row.complete ? '모두 해제' : '모두 등록'}`} onClick={() => onOwned(row.cards.map((card) => card.id), !row.complete)}>{row.complete ? '모두 해제' : '모두 등록'}</button>
      </header>
      <div className={styles.covers}>{row.cards.map((card) => <button key={card.id} type="button" aria-pressed={card.owned} aria-label={`${card.name} 신화 등급 보유`} title={card.name} onClick={() => onOwned([card.id], !card.owned)}>
        {card.image ? <Image src={card.image} alt="" width={337} height={512} loading="lazy" unoptimized /> : null}
      </button>)}</div>
    </li>)}</ul> : <p className={styles.empty}>{filter.key === 'done' ? '완성 컬렉션 없음' : '미완성 컬렉션 없음'}</p>}
  </section>;
}
