'use client';

import { ArrowRight, Check, ChevronRight, FilePenLine, Pencil, Route, Save } from 'lucide-react';
import { useRef } from 'react';
import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
import { useCharacterRotations } from '@/lib/useCharacterRotations';
import { rotationTextLimits } from '@/lib/characterRotations';
import { rotationPreview } from '@/lib/rotationPreview';
import styles from './SkillRotationPanel.module.css';

export function RotationFlow({ value }: { value: string }) {
  const steps = rotationPreview(value);
  if (!value.trim()) return <div className={styles.previewEmpty}><Route size={21} /><span>스킬 순서 미입력</span></div>;
  if (!steps) return <p className={styles.freeform}>{value}</p>;
  return <ol className={styles.flow} aria-label={`스킬 순서: ${value}`}>
    {steps.map((step, index) => <li key={index}>
      {index ? <ChevronRight className={styles.connector} size={17} aria-hidden="true" /> : null}
      <span className={styles.step} aria-label={`${index + 1}번째: ${step.skill}${step.suffix}`}>
        <span className={styles.stepOrder} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <strong>{step.skill}</strong><small>{step.suffix || <span aria-hidden="true">—</span>}</small>
      </span>
    </li>)}
  </ol>;
}

function RotationField({ label, id, value, example, editing, optional, onChange }: {
  label: string; id: string; value: string; example: string; editing: boolean; optional?: boolean;
  onChange: (value: string) => void;
}) {
  return <div className={styles.rotationBlock}>
    <div className={styles.fieldHeading}><label htmlFor={editing ? id : undefined}>{label}{optional ? <span>선택</span> : null}</label></div>
    {editing ? <>
      <input id={id} type="text" value={value} onChange={(event) => onChange(event.currentTarget.value)} maxLength={rotationTextLimits.normalRotation}
        placeholder={`예: ${example}`} spellCheck={false} autoComplete="off" className={styles.sequenceInput} />
      <div className={styles.inputMeta}><span>{value.length} / {rotationTextLimits.normalRotation}</span></div>
    </> : value ? <p className={styles.savedSequence}>{value}</p> : null}
    {editing || value.trim() ? <div className={styles.preview}><span className={styles.previewLabel}>스킬 순서 미리보기</span><RotationFlow value={value} /></div> : <p className={styles.notSet}>아직 작성하지 않았습니다.</p>}
  </div>;
}

export function SkillRotationPanel({ character, uniform, active }: { character: CatalogCharacter; uniform: CatalogUniform; active: boolean }) {
  const editor = useCharacterRotations(character.id, uniform);
  const panelRef = useRef<HTMLElement>(null);
  const appearanceName = uniform.baseCharacter ? '기본 외형' : uniform.name;
  const hasContent = Boolean(editor.entry && [editor.entry.normalRotation, editor.entry.enhancedRotation, editor.entry.timingNotes].some((value) => value.trim()));
  const startEditing = () => {
    editor.startEditing();
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLInputElement>('#rotation-normal')?.focus({ preventScroll: true }));
  };
  const returnToReading = () => requestAnimationFrame(() => panelRef.current?.querySelector<HTMLButtonElement>('[data-edit-action]')?.focus({ preventScroll: true }));
  const savedAt = editor.entry?.updatedAt && Number.isFinite(Date.parse(editor.entry.updatedAt))
    ? new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date(editor.entry.updatedAt)) : '';
  return <section ref={panelRef} className={styles.panel} hidden={!active} aria-labelledby="rotation-heading" data-testid="skill-rotation-panel">
    <header className={styles.header}>
      <div className={styles.title}><FilePenLine size={24} aria-hidden="true" /><div><h4 id="rotation-heading">나의 스킬 로테이션</h4></div></div>
      <div className={styles.context}><span className={styles.uniform}>{appearanceName}</span></div>
    </header>
    {!editor.ready ? <p className={styles.loading} role="status">저장한 로테이션을 불러오는 중입니다.</p> : <>
      <div className={styles.stateRow}>
        <span className={styles.state} data-dirty={editor.dirty} role="status">{editor.dirty ? <><i />저장하지 않은 변경사항</> : editor.editing ? <><Pencil size={13} />편집 중</> : editor.entry ? <><Check size={14} />저장됨{savedAt ? ` · ${savedAt}` : ''}</> : '아직 저장한 로테이션이 없습니다.'}</span>
        {!editor.editing && hasContent ? <button type="button" data-edit-action onClick={startEditing} className={styles.editButton}><Pencil size={15} />편집</button> : null}
      </div>
      {editor.editing || hasContent ? <form onSubmit={(event) => { event.preventDefault(); if (editor.save()) returnToReading(); }}>
        <RotationField id="rotation-normal" label="일반 로테이션" value={editor.draft.normalRotation} example="3c 5dc 4" editing={editor.editing} onChange={(normalRotation) => editor.updateDraft({ normalRotation })} />
        <RotationField id="rotation-enhanced" label="강화 로테이션" value={editor.draft.enhancedRotation} example="3c 5dc 6" editing={editor.editing} optional onChange={(enhancedRotation) => editor.updateDraft({ enhancedRotation })} />
        <div className={styles.notes}>
          <label htmlFor={editor.editing ? 'rotation-notes' : undefined}>타이밍 메모<span>선택</span></label>
          {editor.editing ? <><textarea id="rotation-notes" value={editor.draft.timingNotes} onChange={(event) => editor.updateDraft({ timingNotes: event.currentTarget.value })} maxLength={rotationTextLimits.timingNotes} placeholder="예: 5번 스킬의 연출을 확인한 뒤 다음 스킬 사용" rows={3} /><div className={styles.noteCount}>{editor.draft.timingNotes.length} / {rotationTextLimits.timingNotes}</div></> : <p className={styles.savedNotes}>{editor.draft.timingNotes || '작성한 타이밍 메모가 없습니다.'}</p>}
        </div>
        {editor.error ? <p className={styles.error} role="alert">{editor.error}</p> : null}
        <footer className={styles.footer}>{editor.editing ? <div className={styles.actions}><button type="button" className={styles.cancel} onClick={() => { editor.cancel(); returnToReading(); }}>취소</button><button type="submit" className={styles.save}><Save size={16} />로테이션 저장</button></div> : <span className={styles.status} role="status">{editor.status}</span>}</footer>
      </form> : <div className={styles.empty}>
        <span className={styles.emptyIcon}><Route size={28} /></span><h5>등록된 로테이션 없음</h5>
        <button type="button" data-edit-action className={styles.save} onClick={startEditing}><Pencil size={16} />로테이션 작성<ArrowRight size={15} /></button>
        {editor.error ? <p className={styles.error} role="alert">{editor.error}</p> : null}
      </div>}
    </>}
  </section>;
}
