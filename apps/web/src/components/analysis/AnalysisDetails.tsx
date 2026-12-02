'use client';

import Image from '@/components/ui/MffImage';
import { useMemo, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { useModalDialog } from '@/lib/useModalDialog';
import { portraitFallback } from '@/lib/imageFallback';
import { combatTypeLabels, formatNumber, sideLabels, uniformRankLabels, type AnalysisRow } from '@/lib/characterAnalysis';
import { ctpGradeLabels } from '@/lib/ctpInventory';
import { iso8SetOptions } from '@/lib/myCharacterBuild';
import type { InspectSelection } from './AnalysisCharts';
import styles from './Analysis.module.css';

export function AnalysisDetails({ selection, rows, onClose, onOpenCharacter }: { selection: InspectSelection; rows: readonly AnalysisRow[]; onClose: () => void; onOpenCharacter?: (id: string) => void }) {
  const ref = useModalDialog({ initialFocus: '[data-analysis-close]', restoreFocusPreventScroll: true });
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    const ids = new Set(selection.ids);
    const q = query.trim().toLowerCase();
    return rows.filter(row => ids.has(row.id) && (!q || [row.character.name, row.id, row.appearance.name].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => a.character.name.localeCompare(b.character.name, 'ko'));
  }, [rows, selection.ids, query]);
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages - 1);

  return <dialog ref={ref} className={styles.detailDialog} aria-labelledby="analysis-detail-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className={styles.detailHeading}><div><p>집계에 포함된 캐릭터</p><h2 id="analysis-detail-title">{selection.title}</h2>{selection.detail ? <span>{selection.detail}</span> : null}</div><button type="button" data-analysis-close aria-label="캐릭터 상세 목록 닫기" onClick={onClose}><X size={20} /></button></header>
    <div className={styles.detailToolbar}><label><Search size={16} /><input aria-label="집계 캐릭터 검색" placeholder="캐릭터·유니폼 검색" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} /></label><strong>{filtered.length}명</strong></div>
    <div className={styles.detailRows}>
      {filtered.slice(currentPage * 20, currentPage * 20 + 20).map(row => <article key={row.id} className={styles.characterDetail}>
        <header><Image src={row.imageUrl} alt="" width={52} height={52} unoptimized data-fallback={row.character.imageUrl} onError={portraitFallback} /><div><h3>{row.character.name}</h3><p>{combatTypeLabels[row.type]} · {sideLabels[row.side]} · {row.build.tier ?? '티어 미입력'}</p><small>{row.appearance.name}</small></div>{onOpenCharacter ? <button type="button" aria-label={row.character.name + ' 나의 캐릭터에서 편집'} onClick={() => onOpenCharacter(row.id)}>편집<ArrowUpRight size={14} /></button> : null}</header>
        <dl>
          <div><dt>레벨 / 타입강화</dt><dd>{formatNumber(row.build.level)} / {formatNumber(row.build.typeEnhancement)}</dd></div>
          <div><dt>특수장비</dt><dd>{row.gear.kind === 'ctp' ? ctpGradeLabels[row.gear.grade] + ' ' + row.gear.label : row.gear.label}{row.gear.kind === 'unrecognized' ? ' · ' + row.gear.raw : ''}</dd></div>
          <div><dt>아티팩트</dt><dd>{row.build.artifactStars === null ? '미입력' : row.build.artifactStars === 0 ? '미장착' : row.build.artifactStars + '성'}</dd></div>
          <div><dt>엘리트장비</dt><dd>{row.build.eliteGearUnlocked === null ? '미입력' : row.build.eliteGearUnlocked ? '개방 · Lv.' + formatNumber(row.build.eliteGearLevel) : '미개방'}</dd></div>
          <div><dt>유니폼 보유 표시</dt><dd>{row.uniforms.filter(item => item.owned).length}벌 · 신화 {row.uniforms.filter(item => item.owned && item.rank === 'mythic').length}벌</dd></div>
          <div><dt>선택 유니폼 등급</dt><dd>{row.appearance.base ? '기본 외형' : row.appearance.rank ? uniformRankLabels[row.appearance.rank] : '미입력 / 미보유'}</dd></div>
          <div><dt>우루 / 오딘</dt><dd>{row.uru.source === 'slots' ? row.uru.equipped + '개 · 확인 ' + row.uru.knownSlots + '/20칸' : '슬롯 정보 없음'} / {row.uru.source === 'missing' ? '미입력' : row.uru.odin + '개'}</dd></div>
          <div><dt>ISO-8</dt><dd>{iso8SetOptions.find(item => item.value === row.build.iso8Set)?.label ?? '미입력'}</dd></div>
        </dl>
      </article>)}
      {!filtered.length ? <p className={styles.emptyChart}>조건에 맞는 캐릭터가 없습니다.</p> : null}
    </div>
    <footer className={styles.detailFooter}><button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>이전</button><span>{currentPage + 1} / {pages}</span><button type="button" disabled={currentPage + 1 === pages} onClick={() => setPage(currentPage + 1)}>다음</button><button type="button" onClick={onClose}>닫기</button></footer>
  </dialog>;
}
