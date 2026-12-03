'use client';

import Image from '@/components/ui/MffImage';
import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, Search, X } from 'lucide-react';
import { catalogCharacters } from '@mff-data-hub/data';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import { portraitFallback } from '@/lib/imageFallback';
import { combatTypeLabels, formatNumber, normalizeAnalysisRow, sideLabels, uniformRankLabels, type AnalysisRow } from '@/lib/characterAnalysis';
import { ctpGradeLabels } from '@/lib/ctpInventory';
import { iso8SetOptions } from '@/lib/myCharacterBuild';
import type { InspectFocus, InspectSelection } from './AnalysisCharts';
import styles from './Analysis.module.css';

function focusedBadge(row: AnalysisRow, focus: InspectFocus = 'general'): { label: string; value: string; tone: 'accent' | 'neutral' } {
  if (focus === 'unowned') return { label: '보유 상태', value: '미보유', tone: 'neutral' };
  if (focus === 'gear') {
    const value =
      row.gear.kind === 'ctp'
        ? `${ctpGradeLabels[row.gear.grade]} ${row.gear.label}`
        : row.gear.kind === 'unrecognized'
          ? `${row.gear.label} · ${row.gear.raw}`
          : row.gear.label;
    return { label: '특수장비', value, tone: row.gear.kind === 'ctp' ? 'accent' : 'neutral' };
  }
  if (focus === 'artifact') {
    const value =
      row.build.artifactStars === null ? '미입력' : row.build.artifactStars === 0 ? '미장착' : `${row.build.artifactStars}성 아티팩트`;
    return { label: '아티팩트', value, tone: (row.build.artifactStars ?? 0) >= 4 ? 'accent' : 'neutral' };
  }
  if (focus === 'uniform') {
    const owned = row.uniforms.filter((item) => item.owned).length;
    const mythic = row.uniforms.filter((item) => item.owned && item.rank === 'mythic').length;
    const selectedRank = row.appearance.base
      ? '기본 외형'
      : row.appearance.rank
        ? uniformRankLabels[row.appearance.rank]
        : '등급 미입력';
    return { label: '유니폼', value: `보유 ${owned}개 · 신화 ${mythic}개 (${selectedRank})`, tone: owned > 0 ? 'accent' : 'neutral' };
  }
  if (focus === 'uru') {
    const value =
      row.uru.source === 'slots'
        ? `우루 ${row.uru.equipped}/${row.uru.knownSlots}칸 · 오딘 ${row.uru.odin}개`
        : row.uru.source === 'missing'
          ? '우루 미입력'
          : `오딘 ${row.uru.odin}개 (이전 형식)`;
    return { label: '우루', value, tone: row.uru.equipped > 0 || row.uru.odin > 0 ? 'accent' : 'neutral' };
  }
  if (focus === 'iso8') {
    const label = iso8SetOptions.find((item) => item.value === row.build.iso8Set)?.label ?? '미입력';
    return { label: 'ISO-8', value: label, tone: row.build.iso8Set ? 'accent' : 'neutral' };
  }
  if (focus === 'elite') {
    const value =
      row.build.eliteGearUnlocked === null
        ? '미입력'
        : row.build.eliteGearUnlocked
          ? `엘리트 개방 · Lv.${formatNumber(row.build.eliteGearLevel)}`
          : '미개방';
    return { label: '엘리트장비', value, tone: row.build.eliteGearUnlocked ? 'accent' : 'neutral' };
  }
  if (focus === 'level') {
    return { label: '레벨', value: row.build.level !== null ? `Lv.${row.build.level}` : '레벨 미입력', tone: (row.build.level ?? 0) >= 80 ? 'accent' : 'neutral' };
  }
  if (focus === 'enhancement') {
    return {
      label: '타입강화',
      value: row.build.typeEnhancement !== null ? `타입강화 ${row.build.typeEnhancement}단계` : '미입력',
      tone: row.build.typeEnhancement === 6 ? 'accent' : 'neutral',
    };
  }
  return {
    label: '티어',
    value: row.build.tier ? `${row.build.tier} · Lv.${formatNumber(row.build.level)}` : '티어 미입력',
    tone: row.build.tier === 'T4' ? 'accent' : 'neutral',
  };
}

export function AnalysisDetails({
  selection,
  rows,
  onClose,
  onOpenCharacter,
}: {
  selection: InspectSelection;
  rows: readonly AnalysisRow[];
  onClose: () => void;
  onOpenCharacter?: (id: string) => void;
}) {
  const ref = useModalDialog({ initialFocus: '[data-analysis-close]', restoreFocusPreventScroll: true });
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);

  const selectedRows = useMemo(() => {
    const ids = new Set(selection.ids);
    if (selection.focus === 'unowned') {
      return catalogCharacters.filter((character) => ids.has(character.id)).map((character) => normalizeAnalysisRow(character, {}));
    }
    return rows.filter((row) => ids.has(row.id));
  }, [rows, selection.focus, selection.ids]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return selectedRows
      .filter((row) => !q || [row.character.name, row.id, row.appearance.name, row.gear.raw].join(' ').toLowerCase().includes(q))
      .sort((a, b) => a.character.name.localeCompare(b.character.name, 'ko'));
  }, [selectedRows, query]);

  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages - 1);
  const countLine =
    selection.unitCount !== undefined && selection.unitLabel
      ? `${formatNumber(selection.unitCount)}${selection.unitLabel} · 캐릭터 ${formatNumber(selection.ids.length)}명`
      : `캐릭터 ${formatNumber(selection.ids.length)}명`;

  return (
    <dialog
      ref={ref}
      className={styles.detailDialog}
      aria-labelledby="analysis-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (isDialogBackdropClick(event)) onClose();
      }}
    >
      <header className={styles.detailHeading}>
        <div>
          <p>{countLine}</p>
          <h2 id="analysis-detail-title">{selection.title}</h2>
          {selection.detail ? <span>{selection.detail}</span> : null}
        </div>
        <button type="button" data-analysis-close aria-label="캐릭터 상세 목록 닫기" onClick={onClose}>
          <X size={20} />
        </button>
      </header>

      <div className={styles.detailToolbar}>
        <label>
          <Search size={15} aria-hidden="true" />
          <input
            aria-label="집계 캐릭터 검색"
            placeholder="캐릭터·유니폼·장비 검색"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
          {query ? (
            <button
              type="button"
              className={styles.clearInlineInput}
              aria-label="상세 검색어 지우기"
              onClick={() => {
                setQuery('');
                setPage(0);
              }}
            >
              <X size={14} />
            </button>
          ) : null}
        </label>
        <strong>{filtered.length}명</strong>
      </div>

      <div className={styles.detailRows}>
        {filtered.slice(currentPage * 20, currentPage * 20 + 20).map((row) => {
          const highlight = focusedBadge(row, selection.focus);
          return (
            <article key={row.id} className={styles.characterDetail}>
              <header>
                <Image
                  src={row.imageUrl}
                  alt=""
                  width={52}
                  height={52}
                  unoptimized
                  data-fallback={row.character.imageUrl}
                  onError={portraitFallback}
                />
                <div className={styles.characterMeta}>
                  <div className={styles.characterNameRow}>
                    <h3>{row.character.name}</h3>
                    <span className={styles.characterSubMeta}>
                      {combatTypeLabels[row.type]} · {sideLabels[row.side]}
                      {selection.focus === 'unowned' ? '' : ` · ${row.build.tier ?? '티어 미입력'}`}
                    </span>
                  </div>
                  <small>{row.appearance.name}</small>
                  <div className={styles.characterHighlightRow}>
                    <span className={styles.focusBadge} data-tone={highlight.tone}>
                      {highlight.value}
                    </span>
                  </div>
                </div>
                {onOpenCharacter ? (
                  <button
                    type="button"
                    className={styles.editCharacterButton}
                    aria-label={`${row.character.name} 나의 캐릭터에서 편집`}
                    onClick={() => onOpenCharacter(row.id)}
                  >
                    나의 캐릭터에서 편집
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                ) : null}
              </header>

              <details className={styles.characterMore}>
                <summary>
                  <span>세부 세팅</span>
                  <ChevronDown size={14} aria-hidden="true" />
                </summary>
                <dl>
                  <div>
                    <dt>레벨 / 타입강화</dt>
                    <dd>
                      {formatNumber(row.build.level)} / {formatNumber(row.build.typeEnhancement)}
                    </dd>
                  </div>
                  <div>
                    <dt>특수장비</dt>
                    <dd>
                      {row.gear.kind === 'ctp' ? `${ctpGradeLabels[row.gear.grade]} ${row.gear.label}` : row.gear.label}
                      {row.gear.kind === 'unrecognized' ? ` · ${row.gear.raw}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>아티팩트</dt>
                    <dd>
                      {row.build.artifactStars === null
                        ? '미입력'
                        : row.build.artifactStars === 0
                          ? '미장착'
                          : `${row.build.artifactStars}성`}
                    </dd>
                  </div>
                  <div>
                    <dt>엘리트장비</dt>
                    <dd>
                      {row.build.eliteGearUnlocked === null
                        ? '미입력'
                        : row.build.eliteGearUnlocked
                          ? `개방 · Lv.${formatNumber(row.build.eliteGearLevel)}`
                          : '미개방'}
                    </dd>
                  </div>
                  <div>
                    <dt>유니폼 보유 표시</dt>
                    <dd>
                      {row.uniforms.filter((item) => item.owned).length}개 · 신화{' '}
                      {row.uniforms.filter((item) => item.owned && item.rank === 'mythic').length}개
                    </dd>
                  </div>
                  <div>
                    <dt>선택 유니폼 등급</dt>
                    <dd>
                      {row.appearance.base
                        ? '기본 외형'
                        : row.appearance.rank
                          ? uniformRankLabels[row.appearance.rank]
                          : '미입력 / 미보유'}
                    </dd>
                  </div>
                  <div>
                    <dt>우루 / 오딘</dt>
                    <dd>
                      {row.uru.source === 'slots'
                        ? `${row.uru.equipped}개 · 확인 ${row.uru.knownSlots}/20칸`
                        : '슬롯 정보 없음'}{' '}
                      / {row.uru.source === 'missing' ? '미입력' : `${row.uru.odin}개`}
                    </dd>
                  </div>
                  <div>
                    <dt>ISO-8</dt>
                    <dd>{iso8SetOptions.find((item) => item.value === row.build.iso8Set)?.label ?? '미입력'}</dd>
                  </div>
                </dl>
              </details>
            </article>
          );
        })}

        {!filtered.length ? (
          <div className={styles.emptyChart}>
            <p>조건에 맞는 캐릭터 없음</p>
            {query ? (
              <button
                type="button"
                className={styles.resetChipButton}
                onClick={() => {
                  setQuery('');
                  setPage(0);
                }}
              >
                검색어 지우기
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <footer className={styles.detailFooter}>
        <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
          이전
        </button>
        <span>
          {currentPage + 1} / {pages}
        </span>
        <button type="button" disabled={currentPage + 1 === pages} onClick={() => setPage(currentPage + 1)}>
          다음
        </button>
        <button type="button" onClick={onClose}>
          닫기
        </button>
      </footer>
    </dialog>
  );
}
