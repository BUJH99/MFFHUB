'use client';

import { useState } from 'react';
import { Calculator, ChartNoAxesCombined, Check, RotateCcw, Scale, Sparkles, Swords, Users } from 'lucide-react';
import { account } from '@/lib/data';
import { calcDamage } from '@mff-data-hub/core';
import type { DamageCalculatorInput } from '@mff-data-hub/types';
import workspace from './ui/Workspace.module.css';
import styles from './DamageCalculator.module.css';

const initial: DamageCalculatorInput = {
  baseAttack: 42000,
  cardAttack: account.accountAttack ?? account.cardAttack,
  pierce: account.pierce,
  leadershipAttack: 35,
  supportDamageVillain: 65,
  supportDamageHero: 0,
  bossDamage: 50,
  chainHit: 10,
  elementalDamage: 45,
  procMultiplier: 200,
  critDamage: 200,
};

type InputKey = keyof DamageCalculatorInput;
type InputDraft = Record<InputKey, string>;
type DamageResult = ReturnType<typeof calcDamage>;
const inputGroups: { title: string; description: string; icon: typeof Swords; fields: { key: InputKey; label: string; hint: string }[] }[] = [
  {
    title: '공격 정보', description: '기본 공격력에 계정과 리더 효과를 더합니다.', icon: Swords,
    fields: [
      { key: 'baseAttack', label: '기본 공격력', hint: '캐릭터의 기본 공격 수치' },
      { key: 'cardAttack', label: '계정 공격 보정', hint: '카드 · X-소드 등 공격력 증가' },
      { key: 'leadershipAttack', label: '리더 공격력', hint: '리더 스킬의 공격력 증가' },
    ],
  },
  {
    title: '지원 효과', description: '비교할 대상에게 적용되는 효과만 입력하세요.', icon: Users,
    fields: [
      { key: 'supportDamageVillain', label: '빌런 대상 피해', hint: '빌런 대상 피해량 증가' },
      { key: 'supportDamageHero', label: '영웅 대상 피해', hint: '영웅 대상 피해량 증가' },
      { key: 'bossDamage', label: '보스 타입 피해', hint: '보스 대상 피해량 증가' },
    ],
  },
  {
    title: '데미지 배율', description: '장비와 스킬 효과를 바꾸며 차이를 확인하세요.', icon: Sparkles,
    fields: [
      { key: 'pierce', label: '피어스', hint: '추가 관통 피해' },
      { key: 'chainHit', label: '체인 히트', hint: '연속 공격 피해량 증가' },
      { key: 'elementalDamage', label: '속성 피해', hint: '해당 속성 피해량 증가' },
      { key: 'procMultiplier', label: 'Proc / Rage 배율', hint: '100% 이하 입력은 ×1.00 적용' },
      { key: 'critDamage', label: '치명타 피해', hint: '100% 초과분의 절반을 가산' },
    ],
  },
];
const fields = inputGroups.flatMap((group) => group.fields);
const formatNumber = new Intl.NumberFormat('ko-KR');
const initialDraft = () => Object.fromEntries(fields.map(({ key }) => [key, String(initial[key])])) as InputDraft;

function isValidValue(value: string) {
  return value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
}

export function DamageCalculator() {
  const [draft, setDraft] = useState<InputDraft>(initialDraft);
  const [baseline, setBaseline] = useState<DamageResult | null>(null);
  const input = Object.fromEntries(fields.map(({ key }) => [key, Number(draft[key])])) as unknown as DamageCalculatorInput;
  const inputsValid = fields.every(({ key }) => isValidValue(draft[key]));
  const calculation = inputsValid ? calcDamage(input) : null;
  const result = calculation && Number.isSafeInteger(calculation.expected) && Object.values(calculation).every(Number.isFinite) ? calculation : null;
  const difference = result && baseline ? result.expected - baseline.expected : null;
  const percentage = result && baseline ? (baseline.expected > 0 ? (result.expected / baseline.expected - 1) * 100 : result.expected === 0 ? 0 : null) : null;
  const comparisonText = percentage === null ? '—' : `${percentage > 0 ? '+' : ''}${percentage.toFixed(1)}%`;
  const factors = [
    { name: '공격력 배율', value: result?.attackMultiplier, detail: '계정 공격 + 리더 공격', color: '#08745b' },
    { name: '피해량 배율', value: result?.damageMultiplier, detail: '대상 피해 + 체인 히트 + 속성', color: '#487fbd' },
    { name: '피어스 배율', value: result?.pierceMultiplier, detail: '1 + 피어스 ÷ 100', color: '#8b65bf' },
    { name: '치명타 배율', value: result?.critMultiplier, detail: '100% 초과분의 절반 가산', color: '#b17a3e' },
    { name: 'Proc / Rage 배율', value: result?.procMultiplier, detail: '입력 배율 적용 · 최소 ×1.00', color: '#7e8a98' },
  ];

  return (
    <section className={workspace.page} aria-labelledby="damage-calculator-heading">
      <header className={workspace.heading}>
        <div className={workspace.titleGroup}>
          <span className={workspace.icon}><Calculator size={24} aria-hidden="true" /></span>
          <div>
            <h2 id="damage-calculator-heading">데미지 계산기</h2>
          </div>
        </div>
        <button type="button" className={workspace.secondaryButton} title="입력값을 기본값으로 되돌리고 비교 기준을 지웁니다." onClick={() => { setDraft(initialDraft()); setBaseline(null); }}>
          <RotateCcw size={16} aria-hidden="true" /> 전체 초기화
        </button>
      </header>

      <div className={styles.workbench}>
        <div className={styles.inputPanel}>
          {inputGroups.map((group, index) => (
            <fieldset key={group.title} className={styles.inputGroup}>
              <legend className={styles.groupLegend}><group.icon size={19} aria-hidden="true" /><span>{index + 1}. {group.title}</span></legend>
              <p className={styles.groupDescription}>{group.description}</p>
              <div className={styles.fields}>
                {group.fields.map(({ key, label, hint }) => {
                  const valid = isValidValue(draft[key]);
                  return (
                    <label key={key} className={styles.field} htmlFor={`damage-${key}`}>
                      <span>{label}</span>
                      <span className={styles.inputWrap} data-invalid={!valid || undefined}>
                        <input id={`damage-${key}`} type="number" inputMode="decimal" min="0" step="any" value={draft[key]} aria-invalid={!valid} aria-describedby={`damage-${key}-hint${!valid ? ' damage-input-error' : ''}`} onChange={(event) => setDraft((previous) => ({ ...previous, [key]: event.target.value }))} />
                        {key === 'baseAttack' ? null : <span className={styles.unit}>%</span>}
                      </span>
                      <small id={`damage-${key}-hint`}>{hint}</small>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {!result ? <p id="damage-input-error" className={styles.error} role="alert">{inputsValid ? '계산 가능한 범위를 초과했습니다. 입력 수치를 줄여 주세요.' : '모든 항목에 0 이상의 유효한 숫자를 입력해 주세요.'}</p> : null}
        </div>

        <aside className={styles.results} aria-label="데미지 계산 결과">
          <section className={styles.resultPanel}>
            <div className={styles.resultHeading}><ChartNoAxesCombined size={25} aria-hidden="true" /><div><h3>계산 결과</h3></div><span className={styles.liveBadge}>실시간</span></div>
            <div className={styles.resultMetrics} aria-live="polite" aria-atomic="true">
              <div className={styles.primaryMetric}><span>예상 데미지 · 근사값</span><strong data-testid="damage-expected">{result ? formatNumber.format(result.expected) : '—'}</strong><small>총 배율 <b>{result ? `×${result.totalMultiplier.toFixed(2)}` : '—'}</b></small></div>
              <div className={styles.relativeMetric}><span>기준 대비</span><strong>{comparisonText}</strong><small>{baseline ? (baseline.expected === 0 && result && result.expected > 0 ? '기준이 0이면 비율 비교 불가' : '설정한 기준과 비교') : '아래에서 기준을 설정하세요'}</small></div>
            </div>

            <div className={styles.breakdown}>
              <h4>데미지 배율 상세</h4>
              <dl>{factors.map((factor) => <div className={styles.factor} key={factor.name}><dt><i style={{ background: factor.color }} aria-hidden="true" />{factor.name}</dt><dd className={styles.factorValue}>{factor.value === undefined ? '—' : `×${factor.value.toFixed(3)}`}</dd><dd className={styles.factorDetail}>{factor.detail}</dd></div>)}</dl>
              <p className={styles.formula}>기본 공격력 × 공격력 × 피해량 × 피어스 × 치명타 × Proc</p>
            </div>
          </section>

          <section className={styles.comparison} aria-labelledby="damage-comparison-heading">
            <div className={styles.comparisonHeading}><div><h3 id="damage-comparison-heading"><Scale size={20} aria-hidden="true" /> 비교 기준</h3></div></div>
            <button type="button" className={`${workspace.button} ${styles.baselineButton}`} disabled={!result} onClick={() => { if (result) setBaseline({ ...result }); }}><Check size={16} aria-hidden="true" />{baseline ? '현재 값으로 기준 갱신' : '현재 값을 비교 기준으로 설정'}</button>
            {baseline ? <div className={styles.comparisonMetrics} aria-live="polite"><div><span>기준 데미지</span><strong data-testid="damage-baseline">{formatNumber.format(baseline.expected)}</strong></div><div><span>데미지 차이</span><strong className={difference !== null && difference < 0 ? styles.decrease : styles.increase} data-testid="damage-difference">{difference === null ? '—' : `${difference > 0 ? '+' : ''}${formatNumber.format(difference)}`}</strong><small>{!result ? '입력값 확인 필요' : percentage !== null ? comparisonText : '기준이 0이면 비율 비교 불가'}</small></div></div> : <div className={styles.baselineEmpty}><span className={styles.baselineDash}>—</span><p>비교 기준을 설정하면<br />변경 전후의 데미지 차이가 표시됩니다.</p></div>}
          </section>

        </aside>
      </div>
    </section>
  );
}
