'use client';

import Image from '@/components/ui/MffImage';
import { ChevronLeft, ChevronRight, Gem, NotebookPen, Pencil, Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CardSelect, type CardSelectOption } from '@/components/ui/CardSelect';
import { accountStorage, getAccountScope, isCurrentAccountScope, subscribeScopedAccountData } from '@/lib/accountStorage';
import { artifactCatalog, artifactCategories, artifactMemoMaxLength, artifactStatuses, getArtifactMemo, getArtifactRecord, normalizeArtifactSearch, updateArtifactMemo, updateArtifactRecord, type ArtifactCatalogEntry, type ArtifactCategory, type ArtifactRecord, type ArtifactStatus } from '@/lib/artifactInventory';
import { catalogArtifactEffects, catalogArtifactSkillLine, catalogArtifactStars, type CatalogArtifactStar } from '@/lib/characterCatalog';
import { SkillCondition, SkillEffects, parseSkillLine } from '@/components/ui/EffectIcons';
import { myCharacterStorageKey, readStoredMyBuilds } from '@/lib/myCharacterBuild';
import { artifactRunnerOptions, loadArtifactRunners, readArtifactRunners, type ArtifactRunnerFilter, type ArtifactRunners } from '@/lib/artifactRunners';
import { sheetCustomizationStorageKey } from '@/lib/allianceBattleSheet';
import { pvpDeckStorageKey } from '@/lib/pvpDeckState';
import { useModalDialog } from '@/lib/useModalDialog';
import { AccountSectionHeader } from '@/components/AccountSectionHeader';
import accountPage from '@/components/AccountPage.module.css';
import styles from './ArtifactInventorySection.module.css';

const pageSize = 12;
const gradeOptions = catalogArtifactStars.map((grade) => ({ value: String(grade), label: grade + '성' }));
const gradeFilterOptions = [{ value: 'all', label: '전체 등급' }, ...gradeOptions];
const unrecordedGrade = { value: '0', label: '등급 미입력' };
const categoryOptions = [{ value: 'all', label: '전체 분류' }, ...artifactCategories];
const statusOptions = [{ value: 'all', label: '전체 보유' }, ...artifactStatuses];
const runnerOptions = [{ value: 'all', label: '전체 컨텐츠' }, ...artifactRunnerOptions];
const categoryLabels = new Map(artifactCategories.map(({ value, label }) => [value, label]));
const statusLabels = new Map(artifactStatuses.map(({ value, label }) => [value, label]));
const characterOptions: CardSelectOption[] = artifactCatalog.map(({ character }) => ({ value: character.id, label: character.name, iconSrc: character.imageUrl }));
const artifactsByCharacter = new Map(artifactCatalog.map((entry) => [entry.character.id, entry]));

function ArtifactGrade({ grade }: { grade: number }) {
  if (!grade) return <span className={styles.emptyGrade} aria-label="등급 없음">-</span>;
  return <span className={styles.stars} role="img" aria-label={grade + '성'}>{'★'.repeat(grade)}</span>;
}

function renderGradeLabel({ value, label }: CardSelectOption) {
  return value === 'all' ? label : <ArtifactGrade grade={Number(value)} />;
}

function ArtifactCategoryBadge({ category }: { category: ArtifactCategory }) {
  return <span className={styles.category} data-category={category}>{categoryLabels.get(category)}</span>;
}

function ArtifactStatusBadge({ status }: { status: ArtifactStatus }) {
  return <span className={styles.status} data-status={status}>{statusLabels.get(status)}</span>;
}

function gradeOptionsFor(grade: number) {
  const legacyGrade = grade > 0 && grade < 3 ? [{ value: String(grade), label: grade + '성', disabled: true }] : [];
  return [unrecordedGrade, ...legacyGrade, ...gradeOptions];
}

function ArtifactGradeSelect({ name, grade, onChange }: { name: string; grade: number; onChange: (grade: number) => void }) {
  return <div className={styles.rowGrade}>
    <CardSelect label={name + ' 등급'} value={String(grade)} options={gradeOptionsFor(grade)} variant="quality" menuClassName={styles.gradeMenu}
      onChange={(value) => onChange(Number(value))} renderOptionLabel={renderGradeLabel} />
  </div>;
}

function ArtifactThumbnail({ src, size }: { src?: string; size: number }) {
  return src
    ? <Image className={styles.thumbnail} src={src} alt="" width={size} height={size} unoptimized />
    : <span className={styles.thumbnail} style={{ width: size, height: size }}><Gem size={Math.round(size * 0.44)} aria-hidden="true" /></span>;
}

function ArtifactRegistration({ builds, onClose, onSave }: {
  builds: ReturnType<typeof readStoredMyBuilds>;
  onClose: () => void;
  onSave: (entry: ArtifactCatalogEntry, grade: number) => boolean;
}) {
  const dialogRef = useModalDialog({ initialFocus: '[data-artifact-character] button', restoreFocusPreventScroll: true });
  const [id, setId] = useState('');
  const [grade, setGrade] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const entry = artifactsByCharacter.get(id);

  function selectCharacter(nextId: string) {
    const next = artifactsByCharacter.get(nextId);
    if (!next) return;
    const record = getArtifactRecord(next, builds[nextId]);
    setId(nextId);
    setGrade(record.grade);
    setSaveError(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry) return;
    if (onSave(entry, grade)) onClose();
    else setSaveError(true);
  }

  return <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="artifact-editor-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className={styles.editor} onSubmit={submit}>
      <div className={styles.editorTitle}><h3 id="artifact-editor-title">아티팩트 등록</h3>
        <button type="button" className={styles.iconButton} aria-label="닫기" onClick={onClose}><X size={19} aria-hidden="true" /></button>
      </div>
      <div className={styles.editorField} data-artifact-character>
        <span>캐릭터</span>
        <CardSelect label="아티팩트 캐릭터" value={id} options={characterOptions} searchable variant="portrait" portalContainer={dialogRef} onChange={selectCharacter} />
      </div>
      {entry ? <div className={styles.editorArtifact}>
        <ArtifactThumbnail src={entry.artifact.imageUrl} size={38} />
        <strong>{entry.artifact.name}</strong><ArtifactCategoryBadge category={entry.category} />
      </div> : null}
      {entry ? <div className={styles.editorField}>
        <span>등급</span>
        <CardSelect label="등록 등급" value={String(grade)} options={gradeOptionsFor(grade)} variant="quality" portalContainer={dialogRef} renderOptionLabel={renderGradeLabel}
          onChange={(value) => setGrade(Number(value))} />
      </div> : null}
      {saveError ? <p className={styles.error} role="alert">기록 저장 실패 · 다시 시도</p> : null}
      <div className={styles.editorActions}>
        <button className={styles.secondaryButton} type="button" onClick={onClose}>취소</button>
        <button className={styles.primaryButton} type="submit" disabled={!entry}>저장</button>
      </div>
    </form>
  </dialog>;
}

export function ArtifactInventorySection() {
  const [builds, setBuilds] = useState<ReturnType<typeof readStoredMyBuilds>>({});
  const [ready, setReady] = useState(false);
  const accountScopeRef = useRef(getAccountScope());
  const detailsRef = useRef<HTMLElement>(null);
  const memoInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState('all');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [runner, setRunner] = useState('all');
  const [runners, setRunners] = useState<ArtifactRunners | null>(null);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const [starPick, setStarPick] = useState<{ id: string; star: CatalogArtifactStar } | null>(null);
  const [registering, setRegistering] = useState(false);
  const [inlineSaveError, setInlineSaveError] = useState(false);
  const [memoDraft, setMemoDraft] = useState<{ id: string; value: string } | null>(null);

  useEffect(() => {
    const refresh = () => { setBuilds(readStoredMyBuilds()); setRunners(readArtifactRunners()); setReady(true); };
    return subscribeScopedAccountData([myCharacterStorageKey, pvpDeckStorageKey, sheetCustomizationStorageKey], () => {
      accountScopeRef.current = getAccountScope();
      setRegistering(false);
      setInlineSaveError(false);
      setMemoDraft(null);
      refresh();
    }, refresh);
  }, []);

  // Official ABX/ABL boards may have a newer release than the local cache.
  useEffect(() => {
    let active = true;
    const owner = getAccountScope();
    loadArtifactRunners()
      .then((next) => { if (active && isCurrentAccountScope(owner)) setRunners(next); })
      .catch(() => { /* Keep the cached release when the server cannot be read. */ });
    return () => { active = false; };
  }, []);

  const entries = useMemo(() => artifactCatalog.map((entry) => ({
    ...entry,
    ...getArtifactRecord(entry, builds[entry.character.id]),
    memo: getArtifactMemo(builds[entry.character.id]),
  })), [builds]);
  const owned = entries.filter((entry) => entry.status === 'owned').length;
  const search = normalizeArtifactSearch(query);
  const matchesFilters = (entry: ArtifactCatalogEntry, record: ArtifactRecord) => (!search || entry.searchText.includes(search))
    && (grade === 'all' || Number(grade) === record.grade)
    && (category === 'all' || category === entry.category)
    && (status === 'all' || status === record.status)
    && (runner === 'all' || Boolean(runners?.[runner as ArtifactRunnerFilter]?.has(entry.character.id)));
  const filtered = entries.filter((entry) => matchesFilters(entry, entry));
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const selected = visible.find((entry) => entry.character.id === selectedId) ?? visible[0];
  const recordedGrade = catalogArtifactStars.find((star) => star === selected?.grade);
  const previewGrade = selected && starPick?.id === selected.character.id ? starPick.star : recordedGrade ?? 3;
  const effects = selected ? catalogArtifactEffects(selected.artifact.effects, previewGrade) : [];
  const effectSkill = selected && effects.length ? parseSkillLine(catalogArtifactSkillLine(selected.artifact, previewGrade)) : null;
  const selectedMemo = selected ? (memoDraft?.id === selected.character.id ? memoDraft.value : selected.memo) : '';

  function writeBuild(id: string, change: (current: ReturnType<typeof readStoredMyBuilds>) => ReturnType<typeof readStoredMyBuilds>[string]) {
    const current = readStoredMyBuilds();
    const next = { ...current, [id]: change(current) };
    accountStorage.setItem(myCharacterStorageKey, JSON.stringify(next));
    setBuilds(next);
    return next;
  }

  function persistArtifact(entry: ArtifactCatalogEntry, change: (record: ArtifactRecord) => ArtifactRecord) {
    if (!ready || !isCurrentAccountScope(accountScopeRef.current)) return null;
    try {
      const id = entry.character.id;
      const previous = getArtifactRecord(entry, readStoredMyBuilds()[id]);
      const record = change(previous);
      if (record.grade === previous.grade && record.status === previous.status) return previous;
      const next = writeBuild(id, (current) => updateArtifactRecord(current[id], record));
      return getArtifactRecord(entry, next[id]);
    } catch {
      return null;
    }
  }

  function persistMemo(id: string, memo: string) {
    if (!ready || !isCurrentAccountScope(accountScopeRef.current)) return false;
    try {
      if (getArtifactMemo(readStoredMyBuilds()[id]) === (updateArtifactMemo(undefined, memo).artifactMemo ?? '')) return true;
      writeBuild(id, (current) => updateArtifactMemo(current[id], memo));
      return true;
    } catch {
      return false;
    }
  }

  useEffect(() => {
    if (!memoDraft) return undefined;
    const timer = window.setTimeout(() => setInlineSaveError(!persistMemo(memoDraft.id, memoDraft.value)), 600);
    return () => window.clearTimeout(timer);
    // persistMemo reads the latest storage itself; only a new draft should restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memoDraft]);

  function flushMemo() {
    if (memoDraft) setInlineSaveError(!persistMemo(memoDraft.id, memoDraft.value));
  }

  function registerArtifact(entry: ArtifactCatalogEntry, grade: number) {
    const saved = persistArtifact(entry, () => ({ grade, status: 'owned' }));
    if (!saved) return false;
    setInlineSaveError(false);
    setSelectedId(entry.character.id);
    setQuery(entry.character.name);
    setGrade('all');
    setCategory('all');
    setStatus('all');
    setPage(0);
    return true;
  }

  function changeEntryGrade(entry: ArtifactCatalogEntry, grade: number) {
    setInlineSaveError(!persistArtifact(entry, (current) => current.status === 'owned' ? { ...current, grade } : current));
  }

  function toggleEntryStatus(entry: ArtifactCatalogEntry, status: ArtifactStatus) {
    setInlineSaveError(!persistArtifact(entry, (current) => ({ ...current, status: status === 'owned' ? 'missing' : 'owned' })));
  }

  function selectEntry(id: string) {
    flushMemo();
    setSelectedId(id);
    if (window.matchMedia('(max-width: 720px)').matches) detailsRef.current?.scrollIntoView({ block: 'start' });
  }

  function editMemo(id: string) {
    selectEntry(id);
    window.requestAnimationFrame(() => memoInputRef.current?.focus());
  }

  return <section className={`${accountPage.surface} ${styles.root}`} aria-labelledby="artifact-inventory-title">
    <AccountSectionHeader
      headingId="artifact-inventory-title"
      headingLevel={1}
      icon="artifact"
      title="Artifact"
      primary={{ label: '보유', value: ready ? owned : '—', suffix: `/ ${entries.length}`, testId: 'artifact-owned-count' }}
      secondary={[{ label: '미보유', value: ready ? entries.length - owned : '—', testId: 'artifact-missing-count' }]}
    />
    <div className={`${accountPage.panel} ${styles.toolbar}`} role="search" aria-label="아티팩트 검색과 필터">
      <div className={styles.search}>
        <Search size={16} aria-hidden="true" />
        <input type="search" aria-label="캐릭터·아티팩트 검색" placeholder="캐릭터·아티팩트 검색" value={query}
          onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
        {query ? <button type="button" className={styles.iconButton} aria-label="검색어 지우기" onClick={() => { setQuery(''); setPage(0); }}><X size={15} aria-hidden="true" /></button> : null}
      </div>
      <div className={styles.filters}>
        <CardSelect label="아티팩트 등급 필터" value={grade} options={gradeFilterOptions} variant="quality" renderOptionLabel={renderGradeLabel} onChange={(value) => { setGrade(value); setPage(0); }} />
        <CardSelect label="아티팩트 분류 필터" value={category} options={categoryOptions} variant="quality" onChange={(value) => { setCategory(value); setPage(0); }} />
        <CardSelect label="아티팩트 보유 필터" value={status} options={statusOptions} variant="quality" onChange={(value) => { setStatus(value); setPage(0); }} />
        <CardSelect label="컨텐츠 주자 필터" value={runner} options={runnerOptions} variant="quality" onChange={(value) => { setRunner(value); setPage(0); }} />
      </div>
      <button type="button" className={styles.primaryButton} disabled={!ready} onClick={() => setRegistering(true)}><Plus size={16} aria-hidden="true" />등록</button>
    </div>
    {inlineSaveError ? <p className={styles.error} role="alert">변경 내용 저장 실패 · 다시 시도</p> : null}
    <div className={styles.workspace}>
      <section className={`${accountPage.panel} ${styles.results}`} aria-labelledby="artifact-list-title">
        <div className={accountPage.panelHeading}>
          <h2 id="artifact-list-title">아티팩트 목록</h2>
          <span className={accountPage.badge}>{filtered.length}</span>
        </div>
        <table className={styles.table} aria-label="아티팩트 검색 결과">
          <thead><tr>
            <th scope="col" className={styles.colCharacter}>캐릭터</th>
            <th scope="col" className={styles.colArtifact}>아티팩트</th>
            <th scope="col" className={styles.colGrade}>등급</th>
            <th scope="col" className={styles.colCategory}>분류</th>
            <th scope="col" className={styles.colOwned}>보유</th>
            <th scope="col" className={styles.colMemo}>메모</th>
          </tr></thead>
          <tbody>
            {visible.map((entry) => {
              const isSelected = entry.character.id === selected?.character.id;
              const isOwned = entry.status === 'owned';
              const memo = memoDraft?.id === entry.character.id ? memoDraft.value.trim() : entry.memo;
              return <tr key={entry.character.id} data-selected={isSelected}>
                <td><button type="button" className={styles.character} aria-pressed={isSelected}
                  aria-label={entry.character.name + ' 아티팩트 상세'} onClick={() => selectEntry(entry.character.id)}>
                  <ArtifactThumbnail src={entry.character.imageUrl} size={36} /><span>{entry.character.name}</span>
                </button></td>
                <td><div className={styles.artifact}><ArtifactThumbnail src={entry.artifact.imageUrl} size={36} /><span>{entry.artifact.name}</span></div></td>
                <td>{ready && isOwned ? <ArtifactGradeSelect name={entry.character.name} grade={entry.grade}
                  onChange={(grade) => changeEntryGrade(entry, grade)} /> : <ArtifactGrade grade={entry.grade} />}</td>
                <td><ArtifactCategoryBadge category={entry.category} /></td>
                <td className={styles.ownedCell}>
                  <button type="button" className={styles.ownedToggle} data-owned={isOwned} aria-pressed={isOwned} disabled={!ready}
                    aria-label={`${entry.character.name} ${entry.artifact.name} 보유 여부: ${isOwned ? '보유' : '미보유'}`}
                    onClick={() => toggleEntryStatus(entry, entry.status)}>{isOwned ? 'O' : 'X'}</button>
                </td>
                <td>
                  {memo ? <button type="button" className={styles.memoText} title={memo} aria-label={`${entry.artifact.name} 메모: ${memo}`} onClick={() => editMemo(entry.character.id)}>{memo}</button>
                    : <button type="button" className={styles.memoAdd} aria-label={`${entry.artifact.name} 메모 추가`} title="메모 추가" disabled={!ready} onClick={() => editMemo(entry.character.id)}><Pencil size={14} aria-hidden="true" /></button>}
                </td>
              </tr>;
            })}
          </tbody>
        </table>
        {!visible.length ? <p className={styles.empty}>검색 결과 없음</p> : null}
        <nav className={styles.pagination} aria-label="아티팩트 결과 페이지">
          <button type="button" className={styles.iconButton} aria-label="이전 페이지" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} aria-hidden="true" /></button>
          <span aria-live="polite">{currentPage + 1} / {pageCount}</span>
          <button type="button" className={styles.iconButton} aria-label="다음 페이지" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={16} aria-hidden="true" /></button>
        </nav>
      </section>
      {selected ? <aside ref={detailsRef} className={`${accountPage.panel} ${styles.detail}`} aria-labelledby="artifact-detail-title">
        <div className={styles.preview}>
          {selected.artifact.imageUrl ? <Image src={selected.artifact.imageUrl} alt="" width={140} height={140} unoptimized /> : <Gem size={52} aria-hidden="true" />}
        </div>
        <div className={styles.detailHead}><h2 id="artifact-detail-title">{selected.artifact.name}</h2><p>{selected.character.name}</p></div>
        <div className={styles.detailTags}><ArtifactCategoryBadge category={selected.category} /><ArtifactStatusBadge status={selected.status} /></div>
        <label className={styles.memoField}>
          <NotebookPen size={15} aria-hidden="true" />
          <span className={accountPage.srOnly}>{selected.artifact.name} 메모</span>
          <input ref={memoInputRef} type="text" placeholder="메모" maxLength={artifactMemoMaxLength} value={selectedMemo} disabled={!ready}
            onChange={(event) => setMemoDraft({ id: selected.character.id, value: event.target.value })}
            onBlur={flushMemo}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); flushMemo(); } }} />
        </label>
        <section className={styles.effects} aria-labelledby="artifact-effects-title">
          <div className={styles.effectHead}>
            <h3 id="artifact-effects-title">{selected.artifact.skill}</h3>
            <div className={styles.starToggle} role="group" aria-label={`${selected.artifact.name} 효과 성급`}>
              {catalogArtifactStars.map((value) => <button type="button" key={value} aria-pressed={previewGrade === value} data-owned={recordedGrade === value || undefined}
                aria-label={`${value}성 효과${recordedGrade === value ? ' · 보유 등급' : ''}`} onClick={() => setStarPick({ id: selected.character.id, star: value })}>{value}★</button>)}
            </div>
          </div>
          {effectSkill ? <>
            <div className={styles.effectIcons} data-testid="artifact-effect-icons"><SkillCondition skill={effectSkill} /><SkillEffects skill={effectSkill} size="sm" /></div>
            <details className={styles.effectRaw}><summary>원문</summary><ul>{effects.map((effect, index) => <li key={index}>{effect.replace(/^•\s*/, '')}</li>)}</ul></details>
          </> : <p>이 등급의 효과 정보 없음</p>}
        </section>
      </aside> : null}
    </div>
    {registering ? <ArtifactRegistration builds={builds} onSave={registerArtifact} onClose={() => setRegistering(false)} /> : null}
  </section>;
}
