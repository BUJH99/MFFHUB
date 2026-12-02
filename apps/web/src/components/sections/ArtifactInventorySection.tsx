'use client';

import Image from '@/components/ui/MffImage';
import { ChevronLeft, ChevronRight, Gem, Plus, Search, SquarePen, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CardSelect, type CardSelectOption } from '@/components/ui/CardSelect';
import { accountStorage, getAccountScope, isCurrentAccountScope, subscribeAccountData, subscribeAccountScope } from '@/lib/accountStorage';
import { artifactCatalog, artifactCategories, artifactStatuses, getArtifactRecord, normalizeArtifactSearch, updateArtifactRecord, type ArtifactCatalogEntry, type ArtifactCategory, type ArtifactRecord, type ArtifactStatus } from '@/lib/artifactInventory';
import { catalogArtifactEffects, catalogArtifactStars, type CatalogArtifactStar } from '@/lib/characterCatalog';
import { myCharacterStorageKey, readStoredMyBuilds } from '@/lib/myCharacterBuild';
import { useModalDialog } from '@/lib/useModalDialog';
import styles from './ArtifactInventorySection.module.css';

const pageSize = 12;
const selectorImage = '/mff-assets/items/artifact-selector.png';
const gradeOptions = catalogArtifactStars.map((grade) => ({ value: String(grade), label: grade + '성' }));
const gradeFilterOptions = [{ value: 'all', label: '전체 등급' }, ...gradeOptions];
const unrecordedGrade = { value: '0', label: '등급 없음', disabled: true };
const recordStatusOptions: CardSelectOption[] = artifactStatuses.map((option) => ({ ...option }));
const categoryOptions = [{ value: 'all', label: '전체 분류' }, ...artifactCategories];
const statusOptions = [{ value: 'all', label: '전체 상태' }, ...artifactStatuses];
const categoryLabels = new Map(artifactCategories.map(({ value, label }) => [value, label]));
const statusLabels = new Map(artifactStatuses.map(({ value, label }) => [value, label]));
const characterOptions: CardSelectOption[] = artifactCatalog.map(({ character }) => ({ value: character.id, label: character.name, iconSrc: character.imageUrl }));
const artifactsByCharacter = new Map(artifactCatalog.map((entry) => [entry.character.id, entry]));

type ArtifactEditorRequest = { initialId: string; requestedStatus?: ArtifactStatus };

function ArtifactGrade({ grade }: { grade: number }) {
  if (!grade) return <span className={styles.emptyGrade} aria-label="등급 없음">—</span>;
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

function ArtifactGradeSelect({ name, grade, onChange }: { name: string; grade: number; onChange: (grade: number) => void }) {
  const legacyGrade = grade > 0 && grade < 3 ? [{ value: String(grade), label: grade + '성', disabled: true }] : [];
  const options = [unrecordedGrade, ...legacyGrade, ...gradeOptions];
  return <div className={styles.rowGrade}>
    <CardSelect label={name + ' 등급'} value={String(grade)} options={options} variant="quality" menuClassName={styles.gradeMenu}
      onChange={(value) => onChange(Number(value))} renderOptionLabel={renderGradeLabel} />
  </div>;
}

function ArtifactThumbnail({ src, size }: { src?: string; size: number }) {
  return src
    ? <Image className={styles.thumbnail} src={src} alt="" width={size} height={size} unoptimized />
    : <span className={styles.thumbnail} style={{ width: size, height: size }}><Gem size={Math.round(size * 0.44)} aria-hidden="true" /></span>;
}

function ArtifactEditor({ initialId, requestedStatus, builds, onClose, onSave }: ArtifactEditorRequest & {
  builds: ReturnType<typeof readStoredMyBuilds>;
  onClose: () => void;
  onSave: (entry: ArtifactCatalogEntry, record: ArtifactRecord) => boolean;
}) {
  const dialogRef = useModalDialog({ initialFocus: requestedStatus ? '[data-artifact-grade] button' : '[data-artifact-character] button', restoreFocusPreventScroll: true });
  const [id, setId] = useState(initialId);
  const initialEntry = artifactsByCharacter.get(initialId);
  const initialRecord = initialEntry ? getArtifactRecord(initialEntry, builds[initialId]) : undefined;
  const [grade, setGrade] = useState<CatalogArtifactStar>(catalogArtifactStars.find((star) => star === initialRecord?.grade) ?? 3);
  const [status, setStatus] = useState<ArtifactStatus>(requestedStatus ?? initialRecord?.status ?? 'unequipped');
  const [saveError, setSaveError] = useState(false);
  const entry = artifactsByCharacter.get(id);

  function selectCharacter(nextId: string) {
    const next = artifactsByCharacter.get(nextId);
    if (!next) return;
    const record = getArtifactRecord(next, builds[nextId]);
    setId(nextId);
    setGrade(catalogArtifactStars.find((star) => star === record.grade) ?? 3);
    setStatus(record.status === 'missing' ? 'unequipped' : record.status);
    setSaveError(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry) return;
    if (onSave(entry, { grade, status })) onClose();
    else setSaveError(true);
  }

  return <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="artifact-editor-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className={styles.editor} onSubmit={submit}>
      <div className={styles.editorTitle}><h3 id="artifact-editor-title">{initialId ? '아티팩트 기록 수정' : '아티팩트 등록'}</h3>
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
      <div className={styles.editorFields}>
        <div className={styles.editorField} data-artifact-grade>
          <span>등급</span>
          <CardSelect label="등록 등급" value={String(grade)} options={gradeOptions.map((option) => ({ ...option, disabled: status === 'missing' }))} variant="quality" portalContainer={dialogRef} renderOptionLabel={renderGradeLabel}
            onChange={(value) => setGrade(Number(value) as CatalogArtifactStar)} />
        </div>
        <div className={styles.editorField}>
          <span>상태</span>
          <CardSelect label="등록 상태" value={status} options={recordStatusOptions} variant="quality" portalContainer={dialogRef}
            onChange={(value) => setStatus(value as ArtifactStatus)} />
        </div>
      </div>
      {saveError ? <p className={styles.error} role="alert">기록을 저장하지 못했습니다. 다시 시도해 주세요.</p> : null}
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
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState('all');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const [editor, setEditor] = useState<ArtifactEditorRequest | null>(null);
  const [inlineSaveError, setInlineSaveError] = useState(false);

  useEffect(() => {
    const refresh = () => { setBuilds(readStoredMyBuilds()); setReady(true); };
    let unsubscribe = () => {};
    const bindScope = () => {
      unsubscribe();
      accountScopeRef.current = getAccountScope();
      setEditor(null);
      setInlineSaveError(false);
      refresh();
      unsubscribe = subscribeAccountData([myCharacterStorageKey], refresh);
    };
    bindScope();
    const unsubscribeScope = subscribeAccountScope(bindScope);
    return () => { unsubscribe(); unsubscribeScope(); };
  }, []);

  const entries = useMemo(() => artifactCatalog.map((entry) => ({ ...entry, ...getArtifactRecord(entry, builds[entry.character.id]) })), [builds]);
  const equipped = entries.filter((entry) => entry.status === 'equipped').length;
  const unequipped = entries.filter((entry) => entry.status === 'unequipped').length;
  const search = normalizeArtifactSearch(query);
  const matchesFilters = (entry: ArtifactCatalogEntry, record: ArtifactRecord) => (!search || entry.searchText.includes(search))
    && (grade === 'all' || Number(grade) === record.grade)
    && (category === 'all' || category === entry.category)
    && (status === 'all' || status === record.status);
  const filtered = entries.filter((entry) => matchesFilters(entry, entry));
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const selected = visible.find((entry) => entry.character.id === selectedId) ?? visible[0];
  const previewGrade = catalogArtifactStars.find((star) => star === selected?.grade) ?? 3;
  const effects = selected ? catalogArtifactEffects(selected.artifact.effects, previewGrade) : [];

  function persistArtifact(entry: ArtifactCatalogEntry, change: (record: ArtifactRecord) => ArtifactRecord) {
    if (!ready || !isCurrentAccountScope(accountScopeRef.current)) return null;
    try {
      const current = readStoredMyBuilds();
      const id = entry.character.id;
      const record = change(getArtifactRecord(entry, current[id]));
      const next = { ...current, [id]: updateArtifactRecord(current[id], record) };
      accountStorage.setItem(myCharacterStorageKey, JSON.stringify(next));
      setBuilds(next);
      return getArtifactRecord(entry, next[id]);
    } catch {
      return null;
    }
  }

  function saveArtifact(entry: ArtifactCatalogEntry, record: ArtifactRecord) {
    const saved = persistArtifact(entry, () => record);
    if (!saved) return false;
    setInlineSaveError(false);
    setSelectedId(entry.character.id);
    if (!editor?.initialId || !matchesFilters(entry, saved)) {
      setQuery(entry.character.name);
      setGrade('all');
      setCategory('all');
      setStatus('all');
      setPage(0);
    }
    return true;
  }

  function changeEntryGrade(entry: ArtifactCatalogEntry, grade: number) {
    setInlineSaveError(!persistArtifact(entry, (current) => ({
      grade, status: current.status === 'missing' ? 'unequipped' : current.status,
    })));
  }

  function changeEntryStatus(entry: ArtifactCatalogEntry & ArtifactRecord, status: ArtifactStatus) {
    if (!entry.grade && status !== 'missing') {
      setEditor({ initialId: entry.character.id, requestedStatus: status });
      return;
    }
    setInlineSaveError(!persistArtifact(entry, (current) => ({ grade: current.grade || entry.grade, status })));
  }

  function selectEntry(id: string) {
    setSelectedId(id);
    if (window.matchMedia('(max-width: 720px)').matches) detailsRef.current?.scrollIntoView({ block: 'start' });
  }

  return <section className={styles.root} aria-labelledby="artifact-inventory-title">
    <header className={styles.header}>
      <div className={styles.title}>
        <Image className={styles.selector} src={selectorImage} alt="6성 아티팩트 선택권" width={60} height={60} unoptimized priority />
        <h2 id="artifact-inventory-title">Artifact</h2>
      </div>
      <dl className={styles.summary}>
        <div><dt>Total</dt><dd>{ready ? equipped + unequipped : '—'}</dd></div>
        <div><dt>장착</dt><dd>{ready ? equipped : '—'}</dd></div>
        <div><dt>미장착</dt><dd>{ready ? unequipped : '—'}</dd></div>
      </dl>
    </header>
    <div className={styles.body}>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <input type="search" aria-label="캐릭터·아티팩트 검색" placeholder="캐릭터·아티팩트 검색" value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
          {query ? <button type="button" className={styles.iconButton} aria-label="검색어 지우기" onClick={() => { setQuery(''); setPage(0); }}><X size={15} aria-hidden="true" /></button> : null}
        </div>
        <div className={styles.filters}>
          <CardSelect label="아티팩트 등급 필터" value={grade} options={gradeFilterOptions} variant="quality" renderOptionLabel={renderGradeLabel} onChange={(value) => { setGrade(value); setPage(0); }} />
          <CardSelect label="아티팩트 분류 필터" value={category} options={categoryOptions} variant="quality" onChange={(value) => { setCategory(value); setPage(0); }} />
          <CardSelect label="아티팩트 상태 필터" value={status} options={statusOptions} variant="quality" onChange={(value) => { setStatus(value); setPage(0); }} />
        </div>
        <button type="button" className={styles.primaryButton} disabled={!ready} onClick={() => setEditor({ initialId: '' })}><Plus size={17} aria-hidden="true" />등록</button>
      </div>
      {inlineSaveError ? <p className={styles.error} role="alert">변경 내용을 저장하지 못했습니다. 다시 시도해 주세요.</p> : null}
      <div className={styles.workspace}>
        <div className={styles.results}>
          <table className={styles.table} aria-label="아티팩트 검색 결과" role="table">
            <thead role="rowgroup"><tr role="row">
              <th scope="col" role="columnheader">캐릭터</th><th scope="col" role="columnheader">아티팩트</th><th scope="col" role="columnheader">등급</th><th scope="col" role="columnheader">분류</th><th scope="col" role="columnheader">상태</th>
            </tr></thead>
            <tbody role="rowgroup">
              {visible.map((entry) => <tr key={entry.character.id} role="row" data-selected={entry.character.id === selected?.character.id}>
                <td role="cell"><button type="button" className={styles.character} aria-pressed={entry.character.id === selected?.character.id}
                  aria-label={entry.character.name + ' 아티팩트 상세'} onClick={() => selectEntry(entry.character.id)}>
                  <ArtifactThumbnail src={entry.character.imageUrl} size={36} /><span>{entry.character.name}</span>
                </button></td>
                <td role="cell"><div className={styles.artifact}><ArtifactThumbnail src={entry.artifact.imageUrl} size={36} /><span>{entry.artifact.name}</span></div></td>
                <td role="cell">{ready ? <ArtifactGradeSelect name={entry.character.name} grade={entry.grade}
                  onChange={(grade) => changeEntryGrade(entry, grade)} /> : <ArtifactGrade grade={entry.grade} />}</td>
                <td role="cell"><ArtifactCategoryBadge category={entry.category} /></td>
                <td role="cell">{ready ? <div className={styles.rowStatus} data-status={entry.status}>
                  <CardSelect label={entry.character.name + ' 상태'} value={entry.status} options={recordStatusOptions} variant="quality"
                    onChange={(value) => changeEntryStatus(entry, value as ArtifactStatus)} />
                </div> : <ArtifactStatusBadge status={entry.status} />}</td>
              </tr>)}
            </tbody>
          </table>
          {!visible.length ? <p className={styles.empty}>검색 결과가 없습니다.</p> : null}
          <nav className={styles.pagination} aria-label="아티팩트 결과 페이지">
            <span aria-live="polite">{filtered.length}개</span>
            <div>
              <button type="button" className={styles.iconButton} aria-label="이전 페이지" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} aria-hidden="true" /></button>
              <span>{currentPage + 1} / {pageCount}</span>
              <button type="button" className={styles.iconButton} aria-label="다음 페이지" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} aria-hidden="true" /></button>
            </div>
          </nav>
        </div>
        {selected ? <aside ref={detailsRef} className={styles.detail} aria-labelledby="artifact-detail-title">
          <div className={styles.preview}>
            {selected.artifact.imageUrl ? <Image src={selected.artifact.imageUrl} alt="" width={116} height={116} unoptimized /> : <Gem size={52} aria-hidden="true" />}
          </div>
          <div className={styles.detailHead}>
            <div><h3 id="artifact-detail-title">{selected.artifact.name}</h3><p>{selected.character.name}</p></div>
            <button type="button" className={styles.iconButton} aria-label="아티팩트 기록 수정" title="기록 수정" disabled={!ready}
              onClick={() => setEditor({ initialId: selected.character.id })}><SquarePen size={17} aria-hidden="true" /></button>
          </div>
          <div className={styles.detailTags}><ArtifactCategoryBadge category={selected.category} /><ArtifactStatusBadge status={selected.status} /></div>
          <div className={styles.effects}>
            <div><h4>효과</h4><ArtifactGrade grade={previewGrade} /></div>
            <p>{selected.artifact.skill}</p>
            {effects.length ? <ul>{effects.map((effect, index) => <li key={index}>{effect.replace(/^•\s*/, '')}</li>)}</ul>
              : <p>이 등급의 효과 정보가 없습니다.</p>}
          </div>
        </aside> : null}
      </div>
    </div>
    {editor ? <ArtifactEditor {...editor} builds={builds} onSave={saveArtifact} onClose={() => setEditor(null)} /> : null}
  </section>;
}
