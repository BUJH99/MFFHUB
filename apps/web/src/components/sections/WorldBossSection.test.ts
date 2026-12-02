
import { elementTree, textContent } from "../../test/reactTree";
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import type { WorldBoss } from '@mff-data-hub/data';
import * as React from 'react';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

const sourcePath = fileURLToPath(new URL('./WorldBossSection.tsx', import.meta.url));
const source = readFileSync(sourcePath, 'utf8');
const styles = readFileSync(fileURLToPath(new URL('./WorldBossSection.module.css', import.meta.url)), 'utf8');
const pickerSource = readFileSync(new URL('../WorldBossTeamPicker.tsx', import.meta.url), 'utf8');
const pickerStyles = readFileSync(new URL('../WorldBossTeamPicker.module.css', import.meta.url), 'utf8');
// Execute the real presentational button without loading the workbench's storage hooks or catalog.
const bossButtonNode = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX)
  .statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === 'BossButton');
if (!bossButtonNode) throw new Error('WorldBossSection must define BossButton.');
const bossButtonSource = bossButtonNode.getText();
const bossButtonExports: Record<string, unknown> = {};
runInNewContext(ts.transpileModule(`export ${bossButtonSource}`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, {
  exports: bossButtonExports,
  require: createRequire(import.meta.url),
  Image: () => null,
  styles: Object.fromEntries([...bossButtonSource.matchAll(/styles\.(\w+)/g)].map((match) => [match[1], match[1]])),
});
type BossButtonProgress = { currentStage: string; conquestLevel: string };
type Element = React.ReactElement<Record<string, unknown>>;
const renderBossButton = bossButtonExports.BossButton as (props: {
  boss: WorldBoss;
  active: boolean;
  progress: BossButtonProgress;
  onClick: () => void;
}) => Element;
const sampleBoss: WorldBoss = {
  id: 'test-boss', name: '테스트 보스', mode: 'Legend', portraitUrl: '/test-boss.webp', bannerUrl: '', unlocks: [], stages: [],
};

describe('WorldBossSection workbench and preserved team behavior', () => {
  it('locks page scrolling while the hero picker is open through the shared modal lifecycle', () => {
    // useModalDialog locks body scrolling by default; the section must not add a second lock or Escape handler.
    expect(pickerSource).toContain("useModalDialog({ initialFocus: '[data-initial-focus]' })");
    expect(pickerSource).not.toContain('lockScroll: false');
    expect(source).not.toContain('document.body.style.overflow');
  });

  it('keeps wheel and touch scrolling inside the picker panes', () => {
    expect(pickerStyles.match(/overscroll-behavior:\s*contain/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(pickerStyles).toMatch(/\.characterScroll\s*\{[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto/);
    expect(pickerStyles).toMatch(/\.uniformScroll\s*\{[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto/);
    expect(pickerStyles).toContain('100dvh');
    expect(pickerSource).toContain('data-testid="world-boss-picker"');
    expect(pickerSource).toContain('data-testid="world-boss-character-scroll"');
    expect(pickerSource).toContain('data-testid="world-boss-uniform-scroll"');
  });

  it('uses catalog names directly because the data catalog stores Korean names', () => {
    expect(source).not.toContain('getKoreanCharacterName');
    expect(pickerSource).not.toContain('getKoreanCharacterName');
    expect(pickerSource).toContain('characterName: character.name');
  });

  it('adds a complete three-character set instead of appending one hero immediately', () => {
    expect(source).toContain('aria-label={`${selectedBoss.name} ${selectedStage.range}층 캐릭터 Team 추가`}');
    expect(source).toContain('title="Team 추가"');
    expect(pickerSource).toContain('Team 저장');
    expect(pickerSource).toContain('draftMembers.length !== WORLD_BOSS_TEAM_SIZE');
    expect(pickerSource).toContain('onSubmit(draftMembers)');
    expect(pickerSource).toContain('current.some((member, index) => index !== activeSlot && member?.characterId === selectedPick.characterId)');
    expect(pickerSource).toContain('disabled={added || (activeSlot === null && full)}');
    expect(pickerSource).toContain('disabled={!canApply}');
    expect(pickerSource).toContain('data-testid="world-boss-picker-add-member"');
    expect(source).not.toContain('DB {stageOptionCounts.get(stageKey) ?? 0}명');
    expect(source).not.toContain('onSelect={addPick}');
    expect(source).not.toContain('추가된 월드보스 조건 영웅 없음');
  });

  it('shows only the selected range teams in readable three-member groups', () => {
    expect(source).toContain('const selectedStageKey = makeStageKey(selectedBoss.id, selectedStage.range)');
    expect(source).toContain('const selectedTeams = stageTeams[selectedStageKey] ?? []');
    expect(source).toContain('selectedTeams.map((team, index)');
    expect(source).toContain('data-testid="world-boss-set-list"');
    expect(source).toContain('data-stage-key={selectedStageKey}');
    expect(source).toContain('data-testid="world-boss-character-set"');
    expect(source).toContain('role="group"');
    expect(source).toContain('Team {teamNumber}');
    expect(source).toContain('length: WORLD_BOSS_TEAM_SIZE');
    expect(source).toContain('pick={team.members[index]} slot={index + 1}');
    expect(source).toContain('이 구간에 저장한 팀이 없습니다.');
    expect(source).toContain('className={styles.emptyTeamSlot}');
    expect(source).toContain('styles.incompleteTeam');
    expect(source).not.toContain('세트 {teamNumber}');
    expect(source).not.toContain('3인 완성');
    expect(source).not.toContain('이전 데이터 ·');
    expect(source).not.toContain('Team 1 · 예시');
    expect(source).toContain('<StageTeamCard');
    expect(source).toContain('<StageTeamMember');
    expect(source).not.toContain('<StagePickCard');
  });

  it('renders unlock characters as local portraits with names only in accessible descriptions', () => {
    const unlockSource = source.slice(source.indexOf('function StageUnlockIcons'), source.indexOf('function StageTeamMember'));
    expect(unlockSource).toContain('getWorldBossStageUnlocks(boss.unlocks, stage.range)');
    expect(unlockSource).toContain('data-testid="world-boss-unlock-portraits"');
    expect(unlockSource).toContain('src={getWorldBossUnlockPortrait(unlock.portraitUrl)}');
    expect(unlockSource).toContain('alt={unlock.character}');
    expect(unlockSource).toContain('title={`${stage.range}층 · ${unlock.character}`}');
    expect(unlockSource).toContain('aria-label="해금 캐릭터 없음"');
    expect(unlockSource).not.toMatch(/>\s*\{unlock\.character\}\s*</);
    expect(source).toContain('<StageUnlockIcons boss={boss} stage={stage} />');
    expect(source).toContain('<StageUnlockIcons boss={selectedBoss} stage={selectedStage} />');
  });

  it('opens the shared character picker from a saved portrait and limits it to valid candidates', () => {
    const memberSource = source.slice(source.indexOf('function StageTeamMember'), source.indexOf('function StageTeamCard'));
    const replacementSource = source.slice(source.indexOf('function StageMemberPicker'), source.indexOf('function StageRuleList'));
    expect(memberSource).toContain('aria-label={`${slot}번 ${pick.characterName} 캐릭터 교체`}');
    expect(memberSource).toContain('aria-haspopup="dialog"');
    expect(memberSource).toContain('onClick={onReplace}');
    expect(memberSource).not.toContain('<select');
    expect(replacementSource).toContain('<WorldBossTeamPicker');
    expect(replacementSource).toContain('getCharacterOptions(stage)');
    expect(pickerSource).toContain('assignedElsewhere.has(option.character.id)');
    expect(replacementSource).toContain('replacement={{ members: team.members, initialSlot: slot, onApply: onSubmit }}');
    expect(source).toContain('replaceWorldBossStageTeamMember(stored, stageKey, team.id, slot, current, member)');
  });

  it('uses a versioned team store and migrates legacy individual picks', () => {
    expect(source).toContain("stageTeamsStorageKey = 'mff-data-hub:world-boss-stage-teams:v3'");
    expect(source).toContain("legacyPicksStorageKey = 'mff-data-hub:world-boss-stage-picks:v2'");
    expect(source).toContain('normalizeWorldBossStageTeamStore(parsed)');
    expect(source).toContain('migrateLegacyWorldBossStagePicks(parsed)');
    expect(source).toContain('if (!teamsReady) return;');
    expect(source).toContain('if (!progressReady) return;');
  });

  it('exposes the team picker as a modal dialog with clear selection status', () => {
    expect(pickerSource).toContain('<dialog');
    expect(pickerSource).toContain("useModalDialog({ initialFocus: '[data-initial-focus]' })");
    expect(pickerSource).toContain('aria-labelledby="world-boss-set-picker-title"');
    expect(pickerSource).toContain('data-testid="world-boss-set-selection-count"');
    expect(pickerSource).toContain('role="status"');
    expect(pickerSource).toContain('data-testid="world-boss-set-confirm"');
    expect(pickerSource).toContain('>Clear</button>');
    expect(pickerSource).toContain('Team 저장');
    expect(pickerSource).toContain('Slot {index + 1}');
    expect(pickerSource).toContain('<footer className={styles.teamDock}');
    expect(pickerStyles).toMatch(/\.teamDock\s*\{[^}]*flex:\s*0 0 auto/);
    expect(pickerStyles).toMatch(/\.slotStrip\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
    // Escape is the native dialog cancel event, delegated to the parent's close handler.
    expect(pickerSource).toContain('onCancel={(event) => { event.preventDefault(); onClose(); }}');
  });

  it('opens a fresh keyed picker with the existing filtered options, restrictions and unlock portraits', () => {
    const panelSource = source.slice(source.indexOf('function StagePickerPanel'), source.indexOf('function StageRuleList'));
    expect(panelSource).toContain('getCharacterOptions(picker.stage)');
    expect(panelSource).toContain('<WorldBossTeamPicker');
    expect(panelSource).toContain('key={picker.stageKey}');
    expect(panelSource).toContain('options={options}');
    expect(panelSource).toContain('restrictions={<RestrictionIcons stage={picker.stage} />}');
    expect(panelSource).toContain('unlocks={<StageUnlockIcons boss={boss} stage={picker.stage} />}');
    expect(panelSource).toContain('onSubmit={onSubmit}');
    expect(panelSource).toContain('return null');
    expect(pickerSource).not.toContain('localStorage');
  });

  it('stores current stage and conquest level separately for each world boss', () => {
    expect(source).toContain("worldBossProgressStorageKey = 'mff-data-hub:world-boss-progress:v1'");
    expect(source).toContain('type BossProgress');
    expect(source).toContain('readStoredProgress');
    expect(source).toContain('updateBossProgress');
    expect(source).toContain('bossProgress[boss.id] ?? createEmptyBossProgress()');
  });

  it('shows a compact trailing floor value while retaining descriptive challenge text for accessibility', () => {
    expect(bossButtonSource).not.toContain('styles.bossMetadata');
    expect(bossButtonSource).toContain('className={styles.bossCurrentStage}');
    expect(bossButtonSource).toContain('className={styles.bossStageNumber}');
    expect(bossButtonSource).toContain('className={styles.bossStageUnit}');
    expect(bossButtonSource).toContain('data-testid={`world-boss-current-stage-${boss.id}`}');
    expect(bossButtonSource).toContain('aria-label={currentStageLabel}');
    expect(bossButtonSource).not.toMatch(/>\s*\{currentStageLabel\}\s*<\/span>/);
    expect(bossButtonSource).toContain("'도전 미입력'");
    expect(bossButtonSource).not.toContain('localStorage');
    expect(bossButtonSource).not.toContain('updateBossProgress');
  });

  it('aligns the floor value at the right edge without wrapping it into the name and mode text', () => {
    const stageStyles = styles.match(/\.bossCurrentStage\s*\{([^}]+)\}/)?.[1] ?? '';
    expect(stageStyles).toMatch(/margin-(?:left|inline-start):\s*auto/);
    expect(stageStyles).toMatch(/white-space:\s*nowrap/);
    expect(styles).toContain('.bossStageNumber');
    expect(styles).toContain('.bossStageUnit');
    expect(styles).not.toContain('.bossMetadata');
  });

  it.each([
    { currentStage: '27', visible: '27층', label: '도전 27층', mode: 'Legend', modeClass: '', active: true },
    { currentStage: '0', visible: '0층', label: '도전 0층', mode: 'Legend+', modeClass: 'legendPlus', active: false },
    { currentStage: '', visible: '—', label: '도전 미입력', mode: 'Mythic', modeClass: 'mythic', active: false },
  ] as const)('renders only $visible as the trailing direct child while retaining $mode mode and selection state', ({ currentStage, visible, label, mode, modeClass, active }) => {
    const progress = Object.freeze({ currentStage, conquestLevel: '42' });
    const button = renderBossButton({ boss: { ...sampleBoss, mode }, active, progress, onClick: vi.fn() });
    const children = React.Children.toArray(button.props.children as React.ReactNode).filter((child): child is Element => React.isValidElement<Record<string, unknown>>(child));
    const buttonText = children.find((element) => element.props.className === 'bossButtonText');
    const stage = children.find((element) => element.props['data-testid'] === 'world-boss-current-stage-test-boss');
    const modeBadge = elementTree(buttonText).find((element) => String(element.props.className).split(' ').includes('modeBadge'));
    const number = elementTree(stage).find((element) => element.props.className === 'bossStageNumber');
    const unit = elementTree(stage).find((element) => element.props.className === 'bossStageUnit');
    expect(button.type).toBe('button');
    expect(button.props['aria-pressed']).toBe(active);
    expect(button.props.title).toBe(`테스트 보스 · ${label} · 정복 Lv.42`);
    expect(children.at(-1)).toBe(stage);
    expect(stage?.props.className).toBe('bossCurrentStage');
    expect(stage?.props['data-empty']).toBe(currentStage === '');
    expect(stage?.props['aria-label']).toBe(label);
    expect(textContent(stage)).toBe(visible);
    expect(textContent(button)).not.toContain('도전');
    expect(textContent(button)).not.toContain('미입력');
    if (currentStage) {
      expect(number?.type).toBe('strong');
      expect(textContent(number)).toBe(currentStage);
      expect(unit?.type).toBe('span');
      expect(textContent(unit)).toBe('층');
    } else {
      expect(unit).toBeUndefined();
    }
    expect(textContent(modeBadge)).toBe(mode);
    if (modeClass) expect(String(modeBadge?.props.className).split(' ')).toContain(modeClass);
    expect(progress).toEqual({ currentStage, conquestLevel: '42' });
  });

  it('keeps each boss current stage independent, reflects updated props, and preserves the original selection callbacks', () => {
    const firstProgress = Object.freeze({ currentStage: '18', conquestLevel: '7' });
    const secondProgress = Object.freeze({ currentStage: '99', conquestLevel: '' });
    const firstClick = vi.fn();
    const secondClick = vi.fn();
    const first = renderBossButton({ boss: { ...sampleBoss, id: 'first', name: '첫 보스' }, active: true, progress: firstProgress, onClick: firstClick });
    const second = renderBossButton({ boss: { ...sampleBoss, id: 'second', name: '둘째 보스' }, active: false, progress: secondProgress, onClick: secondClick });
    const visibleStage = (button: Element, id: string) => textContent(elementTree(button).find((element) => element.props['data-testid'] === `world-boss-current-stage-${id}`));
    expect(visibleStage(first, 'first')).toBe('18층');
    expect(visibleStage(second, 'second')).toBe('99층');
    expect(second.props.title).toBe('둘째 보스 · 도전 99층 · 정복 -');
    expect(first.props.onClick).toBe(firstClick);
    expect(second.props.onClick).toBe(secondClick);
    (second.props.onClick as () => void)();
    expect(firstClick).not.toHaveBeenCalled();
    expect(secondClick).toHaveBeenCalledOnce();
    const updated = renderBossButton({ boss: { ...sampleBoss, id: 'first', name: '첫 보스' }, active: true, progress: { ...firstProgress, currentStage: '52' }, onClick: firstClick });
    expect(visibleStage(updated, 'first')).toBe('52층');
    expect(visibleStage(second, 'second')).toBe('99층');
    expect(firstProgress).toEqual({ currentStage: '18', conquestLevel: '7' });
    expect(secondProgress).toEqual({ currentStage: '99', conquestLevel: '' });
  });

  it('places editable challenge and conquest controls in the compact selected boss summary', () => {
    expect(source).toContain('function BossHero');
    expect(source).toContain('function BossProgressControl');
    expect(source).toContain('adjustProgressValue');
    expect(source).toContain('label="현재 난이도"');
    expect(source).toContain('정복 Lv');
    expect(source).toContain('aria-label={`${label} 감소`}');
    expect(source).toContain('aria-label={`${label} 증가`}');
    expect(source).toContain('className={styles.bossSummary}');
    expect(source).toContain('className={styles.progressControls}');
    expect(source).toContain('value={progress.currentStage}');
    expect(source).toContain('value={progress.conquestLevel}');
    expect(source).toContain('placeholder="—"');
    expect(source).toContain('<BossHero boss={selectedBoss} progress={selectedBossProgress} onProgressChange={updateBossProgress} />');
    expect(source).not.toContain('boss.bannerUrl');
    expect(source).not.toContain('min-h-[388px]');
  });

  it('organizes the workbench into boss selection, floor list and selected detail columns', () => {
    expect(source).toContain('data-testid="world-boss-workbench"');
    expect(source).toContain('className={styles.workspace}');
    expect(source).toContain('className={styles.bossColumn}');
    expect(source).toContain('className={styles.stageColumn}');
    expect(source).toContain('className={styles.detailColumn}');
    expect(source).toContain('보스 선택 <span>({worldBosses.length})');
    expect(source).toContain('<span>난이도</span><span>입장 조건</span><span>해금 캐릭터</span>');
    expect(source).toContain('id="world-boss-stage-heading" className={styles.columnHeading}>난이도</h2>');
    expect(source).not.toContain('선택한 층 구간');
    expect(source).toContain('조합 <span>({selectedTeams.length})');
    expect(source).toContain('getWorldBossRestrictionLabel(label)');
    expect(source).toContain('styles.modeBadge');
    expect(source).toContain("boss.mode === 'Legend+' ? styles.legendPlus");
    expect(source).toContain("boss.mode === 'Mythic' ? styles.mythic");
    expect(styles).toContain('.mythic');
    expect(source).toContain('title={`${boss.name} · ${currentStageLabel} · ${conquestLevelLabel}`}');
    const desktopColumns = styles.match(/\.workspace\s*\{[^}]*grid-template-columns:([^;]+);/)?.[1];
    expect(desktopColumns?.match(/minmax\(/g)).toHaveLength(3);
  });

  it('keeps browsed floor selection independent from saved progress and marks the challenge range separately', () => {
    const stageListSource = source.slice(source.indexOf('function StageRuleList'), source.indexOf('function BossHero'));
    expect(source).toContain('const [selectedRangeByBoss, setSelectedRangeByBoss] = useState<Record<string, string>>({})');
    expect(source).toContain('findWorldBossStage(selectedBoss.stages, selectedCurrentStage)');
    expect(source).toContain('stage.range === selectedRangeByBoss[selectedBoss.id]');
    expect(stageListSource).toContain('const active = stage.range === selectedStage.range');
    expect(stageListSource).toContain('onClick={() => onSelect(stage.range)}');
    expect(stageListSource).toContain('aria-pressed={active}');
    expect(stageListSource).toContain('aria-controls="world-boss-stage-detail"');
    expect(stageListSource).toContain('const unlockNames = getWorldBossStageUnlocks(boss.unlocks, stage.range).map((unlock) => unlock.character)');
    expect(stageListSource).toContain("aria-label={`${boss.name} ${stage.range}층 · ${restrictionText} · 해금 ${unlockNames || '없음'}${challengeRange === stage.range ? ' · 현재 도전 구간' : ''}`}");
    expect(stageListSource).toContain('challengeRange === stage.range');
    expect(stageListSource).toContain('aria-label="현재 도전 구간"');
    expect(stageListSource).not.toContain('setBossProgress');
    expect(stageListSource).not.toContain('updateBossProgress');
    expect(source).toContain("if (field === 'currentStage')");
    expect(source).toContain('findWorldBossStage(boss.stages, numericProgressValue(nextValue))');
    expect(styles).toContain('.stageRow.stageActive');
    const selectedRowStyles = styles.match(/\.stageRow\.stageActive\s*\{([^}]+)\}/)?.[1] ?? '';
    expect(selectedRowStyles).not.toContain('inset 2px 0 var(--mff-accent)');
    expect(selectedRowStyles).toContain('background: var(--mff-accent-soft)');
    expect(selectedRowStyles).toContain('box-shadow: inset 0 0 0 1px #d6e7de');
    expect(styles).toContain('.challengeMarker');
    expect(styles).toContain('var(--mff-accent-soft)');
  });

  it('adapts to the available content width with mobile boss and floor selectors', () => {
    expect(styles).toContain('container: world-boss / inline-size');
    expect(styles.match(/@container world-boss/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(styles).toMatch(/\.bossList\s*\{\s*display:\s*none/);
    expect(styles).toMatch(/\.mobileBossSelect\s*\{\s*display:\s*block/);
    expect(source).toContain('<CardSelect label="보스 선택" value={selectedBoss.id} options={bossOptions} onChange={setSelectedId} variant="portrait"');
    expect(styles).toMatch(/\.workspace\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column/);
    expect(styles).toMatch(/\.stageTable\s*\{\s*display:\s*none/);
    expect(styles).toMatch(/\.mobileStageSelect\s*\{[^}]*display:\s*block/);
    expect(source).toContain('<CardSelect label="난이도 선택" value={selectedStage.range} options={stageOptions} onChange={onSelect} variant="portrait"');
    expect(source).toContain('trailingIcons: stageRestrictions(stage).map');
    expect(styles).toContain(':focus-visible');
    expect(styles).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
