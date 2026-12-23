import React, { type CSSProperties, type ReactNode } from 'react';
import { Gem, X } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import styles from './InventoryGallery.module.css';

export type Ownership = 'all' | 'owned' | 'missing';
export const ownershipOptions = [['all', '전체'], ['owned', '보유'], ['missing', '미보유']] as const satisfies readonly (readonly [Ownership, string])[];
export const matchesOwnership = (ownership: Ownership, owned: boolean) => ownership === 'all' || owned === (ownership === 'owned');

/** Tiles on the left, the picked one on the right; on a phone the detail opens as a sheet over the tiles. */
export function InventoryGallery({ label, tools, detail, detailTitleId, open, empty, onClose, children }: {
  label: string; tools: ReactNode; detail: ReactNode; detailTitleId: string; open: boolean; empty: boolean; onClose: () => void; children: ReactNode;
}) {
  return <div className={styles.gallery} data-open={open || undefined} onKeyDown={(event) => { if (open && event.key === 'Escape' && !event.defaultPrevented) onClose(); }}>
    <section className={styles.list} aria-label={label}><div className={styles.tools} role="search" aria-label={`${label} 검색과 필터`}>{tools}</div>{children}{empty ? <p className={styles.empty} role="status">검색 결과 없음</p> : null}</section>
    <aside className={styles.detail} aria-labelledby={detailTitleId}><button type="button" className={styles.close} aria-label="상세 닫기" onClick={onClose}><X size={18} aria-hidden="true" /></button>{detail}</aside>
  </div>;
}

export function InventoryTiles({ label, children }: { label: string; children: ReactNode }) {
  return <ul className={styles.tiles} aria-label={label}>{children}</ul>;
}

export function InventoryTile({ id, name, title, art, stars, note, owned, picked, dimmed, tone, onSelect, children }: {
  id: string; name: string; title: string; art: ReactNode; stars: number; note?: string; owned: boolean; picked: boolean; dimmed?: boolean; tone?: string; onSelect: () => void; children?: ReactNode;
}) {
  return <li data-id={id} data-none={!owned || undefined} data-picked={picked || undefined} data-dim={dimmed || undefined} style={tone ? { '--tone': tone } as CSSProperties : undefined}>
    <button type="button" className={styles.tile} title={title} aria-pressed={picked} aria-label={`${title} · ${owned ? stars ? `${stars}성` : '보유' : '미보유'}`} onClick={onSelect}>
      {art}<b>{name}</b><span className={styles.under} aria-hidden="true">{stars ? <span className={styles.stars}>{'★'.repeat(stars)}</span> : note ? <small>{note}</small> : null}</span></button>
    {children}
  </li>;
}

/** Star buttons that show over a tile while the mouse is on it. */
export function QuickStars({ name, stars, value, onPick }: { name: string; stars: readonly number[]; value: number; onPick: (star: number) => void }) {
  return <span className={styles.quick}>{stars.map((star) => <button key={star} type="button" aria-label={`${name} ${star}성`} aria-pressed={value === star} onClick={() => onPick(star)}>{star}</button>)}</span>;
}

export function InventoryHero({ src, owned, round, className, children, ...data }: { src?: string; owned: boolean; round?: boolean; className?: string; children?: ReactNode; 'data-category'?: string }) {
  return <div {...data} className={`${styles.hero} ${className ?? ''}`} data-round={round || undefined} data-none={!owned || undefined}>{src ? <Image src={src} alt="" width={162} height={162} unoptimized /> : <Gem size={52} aria-hidden="true" />}{children}</div>;
}

export function InventoryTitle({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  return <div className={styles.title}><h2 id={id}>{name}</h2><p>{children}</p></div>;
}
