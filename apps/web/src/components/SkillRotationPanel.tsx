'use client';

import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors,
  type Announcements, type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { ArrowRight, ChevronRight, Clock3, Pencil, RotateCcw, Route, Save, X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
import { useCharacterRotations } from '@/lib/useCharacterRotations';
import { rotationTextLimits } from '@/lib/characterRotations';
import {
  applyRotationDrop, changedRotationSteps, insertRotationStep, moveRotationStep, nextRotationLink, parseRotation,
  removeRotationStep, rotationLinkNames, rotationNoteSegments, rotationSkills, rotationStats, rotationStepLimit,
  serializeRotation, setRotationLink,
  type RotationDragItem, type RotationDropTarget, type RotationLink, type RotationSkill, type RotationStep,
} from '@/lib/rotationSequence';
import styles from './SkillRotationPanel.module.css';

type LaneField = 'normalRotation' | 'enhancedRotation';
const lanes: ReadonlyArray<{ field: LaneField; label: string; short: string; empty: string }> = [
  { field: 'normalRotation', label: '일반 로테이션', short: '일반', empty: '일반 로테이션 미작성' },
  { field: 'enhancedRotation', label: '강화 로테이션', short: '강화', empty: '강화 로테이션 없음 · 편집에서 추가' },
];
const linkPills: Record<RotationLink, string> = { '': '', c: '캔슬', dc: '딜레이' };
const paletteLinks: RotationLink[] = ['c', 'dc', ''];
const skillName = (skill: RotationSkill) => (skill === 'T3' ? 'T3(6번)' : skill === 'T4' ? 'T4(7번)' : `${skill}번`);
const order = (index: number) => String(index + 1).padStart(2, '0');
const skillKind = (skill: RotationSkill) => (skill.startsWith('T') ? skill : 'base');

function Keycap({ skill, size, changed, grip }: { skill: RotationSkill; size?: 'sm' | 'chip'; changed?: boolean; grip?: boolean }) {
  return <span className={styles.keycap} data-size={size} data-kind={skillKind(skill)} data-changed={changed || undefined} data-grip={grip || undefined}>{skill}</span>;
}

function Connector({ link, last }: { link: RotationLink; last: boolean }) {
  if (!link && last) return <span className={styles.connector} aria-hidden="true"><RotateCcw className={styles.loop} size={17} /></span>;
  return <span className={styles.connector} data-link={link || undefined} aria-hidden="true">
    <i />{link ? <><b>{linkPills[link]}</b><i /></> : <ChevronRight size={13} strokeWidth={3} />}
    {last ? <RotateCcw className={styles.loop} size={17} /> : null}
  </span>;
}

export function RotationTrack({ steps, base, label }: { steps: RotationStep[]; base?: RotationStep[]; label: string }) {
  const changed = base ? changedRotationSteps(steps, base) : [];
  return <ol className={styles.track} aria-label={`${label} 순서`}>
    {steps.map((step, index) => <li key={index} className={styles.trackItem}>
      <span className={styles.stepColumn}>
        <span className={styles.order} data-changed={changed[index] || undefined} aria-hidden="true">{changed[index] ? '변경' : order(index)}</span>
        <span role="img" aria-label={`${index + 1}번째 ${skillName(step.skill)} · 다음 연결 ${rotationLinkNames[step.link]}${changed[index] ? ' · 일반 대비 변경' : ''}`}>
          <Keycap skill={step.skill} changed={changed[index]} />
        </span>
      </span>
      <Connector link={step.link} last={index === steps.length - 1} />
    </li>)}
  </ol>;
}

function StatChips({ steps, base }: { steps: RotationStep[]; base?: RotationStep[] }) {
  const stats = rotationStats(steps);
  const diff = base ? changedRotationSteps(steps, base).filter(Boolean).length : null;
  return <>
    <span className={styles.stat}><i />{stats.steps}스텝</span>
    {stats.cancel ? <span className={styles.stat}><i data-tone="c" />캔슬 {stats.cancel}</span> : null}
    {stats.delay ? <span className={styles.stat}><i data-tone="dc" />딜레이 캔슬 {stats.delay}</span> : null}
    {diff === null ? null : <span className={styles.stat}><i data-tone="changed" />{diff ? `일반 대비 ${diff}칸 변경` : '일반과 동일'}</span>}
  </>;
}

function ReadLane({ label, empty, value, base }: { label: string; empty: string; value: string; base?: RotationStep[] }) {
  const steps = parseRotation(value);
  return <section className={styles.lane} aria-label={label}>
    <div className={styles.laneHead}><span className={styles.laneTag}>{label}</span>{steps?.length ? <StatChips steps={steps} base={base} /> : null}</div>
    {steps === null ? <p className={styles.freeform}>{value}</p>
      : steps.length ? <RotationTrack steps={steps} base={base} label={label} />
        : <p className={styles.laneEmpty}>{empty}</p>}
  </section>;
}

function Legend() {
  return <div className={styles.legend}>
    <span><Keycap skill="1" size="sm" />기본 1–5</span>
    <span><Keycap skill="T3" size="sm" />6번 = T3</span>
    <span><Keycap skill="T4" size="sm" />7번 = T4</span>
    <i className={styles.legendRule} aria-hidden="true" />
    <span><i className={styles.legendRail} aria-hidden="true" />이어서</span>
    <span><b className={styles.pill} data-link="c">캔슬</b>c</span>
    <span><b className={styles.pill} data-link="dc">딜레이</b>딜레이 캔슬 dc</span>
    <span><RotateCcw size={15} aria-hidden="true" />처음부터 반복</span>
  </div>;
}

function TimingNotes({ text }: { text: string }) {
  return <section className={styles.memo} aria-labelledby="rotation-notes-title">
    <span className={styles.memoIcon} aria-hidden="true"><Clock3 size={17} /></span>
    <div>
      <h5 id="rotation-notes-title">타이밍 메모</h5>
      <p className={styles.savedNotes}>{rotationNoteSegments(text).map((segment, index) => (segment.skill
        ? <Keycap key={index} skill={segment.skill} size="chip" /> : <span key={index}>{segment.text}</span>))}</p>
    </div>
  </section>;
}

/** Link drags only land on gaps; skill drags land on skills (insert before), gaps (insert after) and the end slot. */
const rotationCollision: CollisionDetection = (args) => {
  if ((args.active.data.current as RotationDragItem | undefined)?.kind !== 'link') return pointerWithin(args);
  return pointerWithin({ ...args, droppableContainers: args.droppableContainers.filter((container) => (container.data.current as RotationDropTarget | undefined)?.zone === 'gap') });
};
const dragAnnouncements: Announcements = {
  onDragStart: () => '집음',
  onDragOver: ({ over }) => (over ? '놓을 위치 위' : '놓을 위치 없음'),
  onDragEnd: ({ over }) => (over ? '배치함' : '배치 안 함'),
  onDragCancel: () => '배치 취소',
};
const dragAccessibility = { announcements: dragAnnouncements, screenReaderInstructions: { draggable: '끌어서 배치 · 배치한 스킬은 ← → 이동 · Delete 삭제' } };

function BuilderStep({ step, index, onRemove, onCycle, onKeyDown }: {
  step: RotationStep; index: number; onRemove: () => void; onCycle: () => void; onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}) {
  const drag = useDraggable({ id: `step-${index}`, data: { kind: 'step', index } satisfies RotationDragItem });
  const tile = useDroppable({ id: `tile-${index}`, data: { zone: 'tile', index } satisfies RotationDropTarget });
  const gap = useDroppable({ id: `gap-${index}`, data: { zone: 'gap', index } satisfies RotationDropTarget });
  return <li className={styles.trackItem}>
    <span className={styles.stepColumn}>
      <span className={styles.order} aria-hidden="true">{order(index)}</span>
      <span className={styles.tileWrap} data-drop-before={(tile.isOver && !drag.isDragging) || undefined}>
        <span ref={(node) => { drag.setNodeRef(node); tile.setNodeRef(node); }} {...drag.attributes} {...drag.listeners}
          className={styles.dragTile} data-dragging={drag.isDragging || undefined} data-step-index={index} role="button"
          aria-roledescription="이동 가능한 스킬" aria-label={`${index + 1}번째 ${skillName(step.skill)} · 끌어서 순서 변경`} onKeyDown={onKeyDown}>
          <Keycap skill={step.skill} grip />
        </span>
        <button type="button" className={styles.removeStep} aria-label={`${index + 1}번째 ${skillName(step.skill)} 삭제`} onClick={onRemove}><X size={11} strokeWidth={3.2} aria-hidden="true" /></button>
      </span>
    </span>
    <button ref={gap.setNodeRef} type="button" className={styles.gap} data-link={step.link || undefined} data-over={gap.isOver || undefined}
      aria-label={`${index + 1}번째 뒤 연결 ${rotationLinkNames[step.link]} · 눌러서 변경`} onClick={onCycle}>
      <i />{step.link ? <b>{linkPills[step.link]}</b> : <span className={styles.gapPlus} aria-hidden="true">+</span>}<i />
    </button>
  </li>;
}

function EndSlot({ count }: { count: number }) {
  const drop = useDroppable({ id: 'end', data: { zone: 'end', index: count } satisfies RotationDropTarget });
  return <li className={styles.endItem} aria-hidden="true"><span ref={drop.setNodeRef} className={styles.endSlot} data-over={drop.isOver || undefined}>{count ? '다음' : '첫 스킬'}</span></li>;
}

function SkillPad({ skill, disabled, onTap }: { skill: RotationSkill; disabled: boolean; onTap: () => void }) {
  const drag = useDraggable({ id: `skill-${skill}`, data: { kind: 'skill', skill } satisfies RotationDragItem, disabled });
  return <button ref={drag.setNodeRef} {...drag.listeners} type="button" className={`${styles.keycap} ${styles.pad}`} data-kind={skillKind(skill)}
    disabled={disabled} aria-label={`${skillName(skill)} 추가 · 끌어서 원하는 칸에 배치`} onClick={onTap}>{skill}</button>;
}

function LinkPad({ link, disabled, onTap }: { link: RotationLink; disabled: boolean; onTap: () => void }) {
  const drag = useDraggable({ id: `link-${link || 'plain'}`, data: { kind: 'link', link } satisfies RotationDragItem, disabled });
  return <button ref={drag.setNodeRef} {...drag.listeners} type="button" className={styles.linkPad} data-link={link || undefined}
    disabled={disabled} aria-label={`${rotationLinkNames[link]} · 마지막 스킬 뒤에 적용 · 끌어서 원하는 사이 칸에 배치`} onClick={onTap}>{rotationLinkNames[link]}</button>;
}

function DragPreview({ item, steps }: { item: RotationDragItem; steps: RotationStep[] }) {
  if (item.kind === 'link') return <span className={styles.linkPad} data-link={item.link || undefined} data-overlay>{rotationLinkNames[item.link]}</span>;
  const skill = item.kind === 'skill' ? item.skill : steps[item.index]?.skill;
  return skill ? <span className={styles.overlayKey}><Keycap skill={skill} /></span> : null;
}

/** Builds one lane from buttons and drag-and-drop; the saved value stays the plain `3c 5dc T3` text. */
export function RotationBuilder({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [dragging, setDragging] = useState<RotationDragItem | null>(null);
  const trackRef = useRef<HTMLOListElement>(null);
  // A drag released over its own pad must not also count as a tap.
  const suppressTap = useRef(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
  );
  const steps = parseRotation(value);
  if (steps === null) {
    return <div className={styles.legacy} role="group" aria-label={`${label} 기존 입력`}>
      <p><strong>직접 입력한 기존 형식</strong> · 버튼 배치 불가 → 지우고 새로 배치</p>
      <p className={styles.freeform}>{value}</p>
      <button type="button" className={styles.smallButton} onClick={() => onChange('')}>지우고 새로 배치</button>
    </div>;
  }
  const commit = (next: RotationStep[]) => onChange(serializeRotation(next));
  const tap = (action: () => void) => () => { if (!suppressTap.current) action(); };
  const stats = rotationStats(steps);
  const full = steps.length >= rotationStepLimit;
  const focusStep = (index: number) => requestAnimationFrame(() => trackRef.current?.querySelector<HTMLElement>(`[data-step-index="${index}"]`)?.focus());
  const stepKey = (index: number) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowLeft' && index > 0) { event.preventDefault(); commit(moveRotationStep(steps, index, index - 1)); focusStep(index - 1); }
    else if (event.key === 'ArrowRight' && index < steps.length - 1) { event.preventDefault(); commit(moveRotationStep(steps, index, index + 2)); focusStep(index + 1); }
    else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); commit(removeRotationStep(steps, index)); if (steps.length > 1) focusStep(Math.min(index, steps.length - 2)); }
  };
  const settle = () => { setDragging(null); setTimeout(() => { suppressTap.current = false; }, 0); };
  const onDragStart = ({ active }: DragStartEvent) => { suppressTap.current = true; setDragging((active.data.current as RotationDragItem | undefined) ?? null); };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    settle();
    const item = active.data.current as RotationDragItem | undefined;
    const target = over?.data.current as RotationDropTarget | undefined;
    if (item && target) commit(applyRotationDrop(steps, item, target));
  };
  return <DndContext sensors={sensors} collisionDetection={rotationCollision} accessibility={dragAccessibility} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={settle}>
    <div className={styles.builderTrack}>
      <div className={styles.builderHead}>
        <span>{label} 배치</span>
        <div><span>{steps.length ? `${stats.steps}스텝 · 캔슬 ${stats.cancel} · 딜레이 ${stats.delay}` : '비어 있음'}</span>
          <button type="button" className={styles.smallButton} disabled={!steps.length} onClick={() => commit([])}>비우기</button></div>
      </div>
      <ol ref={trackRef} className={`${styles.track} ${styles.buildTrack}`} aria-label={`${label} 배치 순서`}>
        {steps.map((step, index) => <BuilderStep key={index} step={step} index={index} onKeyDown={stepKey(index)}
          onRemove={() => commit(removeRotationStep(steps, index))} onCycle={() => commit(setRotationLink(steps, index, nextRotationLink(step.link)))} />)}
        <EndSlot count={steps.length} />
      </ol>
    </div>
    <div className={styles.palette}>
      <div className={styles.paletteRow}>
        <span className={styles.paletteLabel}>스킬</span>
        <div className={styles.paletteGroups} role="group" aria-label="스킬 배치">
          {[rotationSkills.slice(0, 5), rotationSkills.slice(5)].map((group) => <div key={group[0]}>
            {group.map((skill) => <SkillPad key={skill} skill={skill} disabled={full} onTap={tap(() => commit(insertRotationStep(steps, steps.length, skill)))} />)}
          </div>)}
        </div>
      </div>
      <div className={styles.paletteRow}>
        <span className={styles.paletteLabel}>연결</span>
        <div className={styles.paletteLinks} role="group" aria-label="연결 배치">
          {paletteLinks.map((link) => <LinkPad key={link || 'plain'} link={link} disabled={!steps.length} onTap={tap(() => commit(setRotationLink(steps, steps.length - 1, link)))} />)}
        </div>
      </div>
    </div>
    <DragOverlay dropAnimation={null}>{dragging ? <DragPreview item={dragging} steps={steps} /> : null}</DragOverlay>
  </DndContext>;
}

function laneSummary(value: string, field: LaneField) {
  const steps = parseRotation(value);
  if (steps === null) return '기존 입력';
  if (steps.length) return `${steps.length}스텝`;
  return field === 'normalRotation' ? '비어 있음' : '선택 · 비어 있음';
}

export function SkillRotationPanel({ character, uniform, active }: { character: CatalogCharacter; uniform: CatalogUniform; active: boolean }) {
  const editor = useCharacterRotations(character.id, uniform);
  const panelRef = useRef<HTMLElement>(null);
  const [lane, setLane] = useState<LaneField>('normalRotation');
  const appearanceName = uniform.baseCharacter ? `${uniform.name} · 기본` : uniform.name;
  const { draft } = editor;
  const hasContent = Boolean(editor.entry && [editor.entry.normalRotation, editor.entry.enhancedRotation, editor.entry.timingNotes].some((value) => value.trim()));
  const startEditing = () => {
    setLane('normalRotation');
    editor.startEditing();
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLButtonElement>('[data-lane-tab][aria-pressed="true"]')?.focus({ preventScroll: true }));
  };
  const returnToReading = () => requestAnimationFrame(() => panelRef.current?.querySelector<HTMLButtonElement>('[data-edit-action]')?.focus({ preventScroll: true }));
  const savedAt = editor.entry?.updatedAt && Number.isFinite(Date.parse(editor.entry.updatedAt))
    ? new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date(editor.entry.updatedAt)) : '';
  const stateTone = editor.dirty ? 'dirty' : !editor.editing && editor.entry ? 'saved' : 'idle';
  const stateText = editor.dirty ? '저장하지 않은 변경사항' : editor.editing ? '편집 중'
    : editor.entry ? `${editor.status === '저장 완료' ? '저장 완료' : '저장됨'}${savedAt ? ` · ${savedAt}` : ''}` : '아직 저장한 로테이션 없음';
  const normalSteps = parseRotation(draft.normalRotation);
  const hasTrack = lanes.some((item) => parseRotation(draft[item.field])?.length);
  const activeLane = lanes.find((item) => item.field === lane) ?? lanes[0];
  const updateLane = (value: string) => editor.updateDraft(lane === 'normalRotation' ? { normalRotation: value } : { enhancedRotation: value });
  const errorAlert = editor.error ? <p className={styles.error} role="alert">{editor.error}</p> : null;

  return <section ref={panelRef} className={styles.panel} hidden={!active} aria-labelledby="rotation-heading" data-testid="skill-rotation-panel">
    <header className={styles.header}>
      <div className={styles.title}>
        <span className={styles.titleIcon} aria-hidden="true"><Route size={20} /></span>
        <div>
          <h4 id="rotation-heading">나의 스킬 로테이션</h4>
          <div className={styles.meta}>
            <span className={styles.uniform}>{appearanceName}</span>
            {editor.ready ? <span className={styles.state} data-tone={stateTone} role="status"><i />{stateText}</span> : null}
          </div>
        </div>
      </div>
      {editor.ready && !editor.editing && hasContent ? <button type="button" data-edit-action onClick={startEditing} className={styles.editButton}><Pencil size={15} aria-hidden="true" />편집</button> : null}
    </header>

    {!editor.ready ? <p className={styles.loading} role="status">저장한 로테이션 불러오는 중</p>
      : editor.editing ? <form className={styles.editForm} onSubmit={(event) => { event.preventDefault(); if (editor.save()) returnToReading(); }}>
        <div className={styles.laneTabs} role="group" aria-label="편집할 로테이션">
          {lanes.map((item) => <button key={item.field} type="button" data-lane-tab aria-pressed={lane === item.field} onClick={() => setLane(item.field)}>
            <span>{item.label}</span><small>{laneSummary(draft[item.field], item.field)}</small>
          </button>)}
        </div>
        <RotationBuilder key={lane} label={activeLane.label} value={draft[lane]} onChange={updateLane} />
        <div className={styles.notes}>
          <label htmlFor="rotation-notes">타이밍 메모<span>선택</span></label>
          <textarea id="rotation-notes" value={draft.timingNotes} onChange={(event) => editor.updateDraft({ timingNotes: event.currentTarget.value })}
            maxLength={rotationTextLimits.timingNotes} placeholder="예: 5번 스킬의 연출을 확인한 뒤 다음 스킬 사용" rows={3} />
          <span className={styles.noteCount}>{draft.timingNotes.length} / {rotationTextLimits.timingNotes}</span>
        </div>
        {errorAlert}
        <footer className={styles.footer}>
          <button type="button" className={styles.cancel} onClick={() => { editor.cancel(); returnToReading(); }}>취소</button>
          <button type="submit" className={styles.save}><Save size={16} aria-hidden="true" />로테이션 저장</button>
        </footer>
      </form>
        : hasContent ? <div className={styles.read}>
          {lanes.map((item) => <ReadLane key={item.field} label={item.short} empty={item.empty} value={draft[item.field]}
            base={item.field === 'enhancedRotation' && normalSteps?.length ? normalSteps : undefined} />)}
          {hasTrack ? <Legend /> : null}
          {draft.timingNotes.trim() ? <TimingNotes text={draft.timingNotes} /> : null}
          {errorAlert}
        </div>
          : <div className={styles.empty}>
            <div className={styles.emptyArt} aria-hidden="true">
              <Keycap skill="3" /><span className={styles.connector} data-link="c"><i /><b>캔슬</b><i /></span>
              <span className={styles.ghost}>?</span><span className={styles.ghostRail} /><span className={styles.ghost}>?</span>
            </div>
            <h5>등록된 로테이션 없음</h5>
            <p>스킬 버튼·드래그로 순서 배치 · 사이에 캔슬·딜레이 캔슬 · 강화 로테이션 비교</p>
            <button type="button" data-edit-action className={styles.save} onClick={startEditing}>로테이션 작성<ArrowRight size={15} aria-hidden="true" /></button>
            {errorAlert}
          </div>}
  </section>;
}
