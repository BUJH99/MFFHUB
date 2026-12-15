import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROOT } from '../runtime';
import { parseArgs, stringOption } from './args';
import { commandAlliance, commandBoard, commandContent, commandMe, commandTier } from './commands';
import { localMigrationNames } from './deploy';
import { personalKeys, resolveCharacter, resolveCtp, resolveDoc, resolveGrade, resolvePersonalKey, resolveTier } from './names';
import { renderAllianceBoard, renderDiff, renderTierBoard } from './render';
import { dryRun, jsonLit, jsonPath, lit, parseValue, textArray } from './sql';

afterEach(() => vi.restoreAllMocks());

async function printedSql(run: () => Promise<number> | number) {
  const lines: string[] = [];
  vi.spyOn(console, 'log').mockImplementation((value: unknown) => { lines.push(String(value)); });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(await run()).toBe(0);
  return lines.join('\n');
}

describe('ops SQL text', () => {
  it('inlines values as safe literals', () => {
    expect(lit("O'Brien")).toBe("'O''Brien'");
    expect(lit(null)).toBe('null');
    expect(textArray(['a', "b'c"])).toBe("array['a', 'b''c']::text[]");
    expect(jsonLit({ note: "it's" })).toBe(`'{"note":"it''s"}'::jsonb`);
    expect(jsonPath('members.0.ctpId')).toEqual(['members', '0', 'ctpId']);
    expect(() => jsonPath('a..b')).toThrow();
    expect(parseValue('3')).toBe(3);
    expect(parseValue('스피드 + 영웅')).toBe('스피드 + 영웅');
  });

  it('picks a dollar-quote tag the statement does not contain', () => {
    expect(dryRun('select ops.status()')).toBe('select ops.dry_run($ops$select ops.status()$ops$)');
    expect(dryRun("select ops.set('a', 'b', array['x']::text[], '\"$ops$\"'::jsonb)")).toContain('$ops1$select');
  });

  it('parses value options, aliases and negative numbers', () => {
    const parsed = parseArgs(['move', 'pvp', 'x', '--to', 'S', '-m', '요약', '--top', '--at=end', '-1'], ['--to', '--message']);
    expect(parsed.positionals).toEqual(['move', 'pvp', 'x', '-1']);
    expect(stringOption(parsed, '--to')).toBe('S');
    expect(stringOption(parsed, '--message')).toBe('요약');
    expect(stringOption(parsed, '--at')).toBe('end');
    expect(parsed.options.get('--top')).toBe(true);
  });
});

describe('ops names', () => {
  it('resolves Korean, English, ids and uniform shortcuts', () => {
    expect(resolveCharacter('진 그레이')).toEqual({ characterId: 'jeangrey', label: '진 그레이' });
    expect(resolveCharacter('jeangrey3')).toMatchObject({ characterId: 'jeangrey', appearanceId: 'jeangrey3' });
    expect(resolveCharacter('진그레이:3').appearanceId).toBe('jeangrey3');
    expect(resolveCharacter('Jean Grey:dark phoenix').appearanceId).toBe('jeangrey3');
    expect(resolveCharacter('kangtheconqueror:1').appearanceId).toBe('kang1');
    expect(() => resolveCharacter('스파이더')).toThrow(/여러 명/);
    expect(() => resolveCharacter('없는캐릭터')).toThrow(/없음/);
  });

  it('maps Korean option values to ids', () => {
    expect(resolveCtp('탐욕')).toBe('greed');
    expect(resolveCtp('ultimate-obelisk')).toBe('ultimate-obelisk');
    expect(resolveCtp('오벨리스크')).toBe('ultimate-obelisk');
    expect(() => resolveCtp('미장착')).toThrow();
    expect(resolveCtp('미장착', true)).toBe('none');
    expect(resolveGrade('찬란')).toBe('brilliant');
    expect(resolveTier('똥')).toBe('pooptier');
    expect(resolveTier('S')).toBe('S');
    expect(resolveDoc('서포트')).toBe('support');
    expect(resolvePersonalKey('builds')).toBe('my_characters.builds');
    expect(resolvePersonalKey('나의 캐릭터')).toBe('my_characters.builds');
  });

  it('keeps the personal key list in step with the app', () => {
    const source = readFileSync(path.join(ROOT, 'apps/web/src/lib/personalization.ts'), 'utf8');
    const appKeys = Object.fromEntries([...source.matchAll(/contentKey: '([^']+)', label: '([^']+)'/g)].map((match) => [match[1], match[2]]));
    expect(personalKeys).toEqual(appKeys);
  });
});

describe('ops commands print the SQL they would run', () => {
  it('moves tier entries with placement and publish', async () => {
    const sql = await printedSql(() => commandTier(['move', 'pvp', '진그레이:3', 'thanos6', '--to', '메타', '--after', 'sentry2', '--publish', 'S 조정', '--sql']));
    expect(sql).toBe([
      "select ops.tier_move('pvp', array['jeangrey3', 'thanos6']::text[], 'meta', 'after:sentry2', null);",
      "select ops.publish('pvp', 'S 조정');",
    ].join('\n'));
  });

  it('adds, edits and removes with Korean values', async () => {
    expect(await printedSql(() => commandTier(['add', '서포트', '어보미네이션', '--to', 'pve a', '--ctp', '통찰', '--sql'])))
      .toBe("select ops.tier_add('support', 'abomination', 'pve a', 'insight', '', 'end', '어보미네이션', null);");
    expect(await printedSql(() => commandTier(['set', 'pvp', 'sentry2', '--note', '메모', '--combat', '블래스트', '--sql'])))
      .toBe("select ops.tier_set('pvp', 'sentry2', null, '메모', 'Blast', null);");
    expect(await printedSql(() => commandTier(['remove', 'pve', 'thanos6', '--dry-run', '--sql'])))
      .toBe("select ops.dry_run($ops$select ops.tier_remove('pve', array['thanos6']::text[], null)$ops$);");
  });

  it('edits ABX/ABL slots, documents and personal data', async () => {
    expect(await printedSql(() => commandAlliance(['set', 'abl', '3', '태그', '2', 'jeangrey3', '--ctp', '극복', '--grade', '찬란', '--role', '딜', '--sql'])))
      .toBe("select ops.alliance_member('abl', 3, 'tagPlay', 2, 'jeangrey3', 'conquest', 'brilliant', 'dealer', null);");
    expect(await printedSql(() => commandContent(['set', 'abx', 'condition-1', 'condition.label', '스피드', '--sql'])))
      .toBe("select ops.set('abx', 'condition-1', array['condition', 'label']::text[], '\"스피드\"'::jsonb, 'CLI 수정');");
    expect(await printedSql(() => commandContent(['publish', 'pvp', '-m', '12월 조정', '--sql'])))
      .toBe("select ops.publish('pvp', '12월 조정');");
    expect(await printedSql(() => commandMe(['patch', 'builds', 'jeangrey.ctp', 'Brilliant Conquest', '--sql'])))
      .toBe("select ops.me_patch('my_characters.builds', array['jeangrey', 'ctp']::text[], '\"Brilliant Conquest\"'::jsonb);");
  });

  it('refuses permanent board deletes without --confirm', async () => {
    await expect(commandBoard(['delete', '7c9f3bc0-8106-491c-9ae2-ed77a92e67cb'])).rejects.toThrow(/--confirm/);
    expect(await printedSql(() => commandBoard(['delete', '7c9f3bc0-8106-491c-9ae2-ed77a92e67cb', '--confirm', '--sql'])))
      .toBe("select ops.board_delete('7c9f3bc0-8106-491c-9ae2-ed77a92e67cb'::uuid);");
  });
});

describe('ops rendering', () => {
  it('names entries and shows uniforms only for repeated characters', () => {
    const board = { doc: 'tier-pvp', revision: 3, groups: [
      { id: 'tier-meta', title: 'Meta', entries: [{ id: 'e1', c: 'jeangrey', a: 'jeangrey3', ctp: 'greed' }, { id: 'e2', c: 'thanos', a: 'thanos6', ctp: 'greed' }] },
      { id: 'tier-stier', title: 'S-Tier', entries: [{ id: 'e3', c: 'jeangrey', a: 'jeangrey4', ctp: 'greed', note: '메모' }] },
    ] };
    const text = renderTierBoard(board);
    expect(text).toContain('■ Meta (2)');
    expect(text).toContain('진 그레이·Dark Phoenix · 타노스');
    expect(renderTierBoard(board, { tier: 's' })).toContain('1. 진 그레이·Summer Flare Phoenix · jeangrey4 · 탐욕 · 메모');
  });

  it('summarizes draft changes and ABX/ABL rounds', () => {
    expect(renderDiff({ doc: 'tier-pvp', revision: 4, release: 2, changes: [
      { id: 'e1', op: 'changed', label: 'thanos6', fields: { tierId: ['tier-atier', 'tier-stier'], position: [1, 2] } },
      { id: 'e2', op: 'added', label: 'jeangrey3', tier: 'tier-meta' },
    ] })).toBe('tier-pvp · 초안 rev 4 vs 게시 v2 · 2건\n~ 타노스·Thanos Wins tierId tier-atier→tier-stier\n+ 진 그레이·Dark Phoenix → tier-meta');
    const alliance = renderAllianceBoard({ doc: 'alliance-abx', revision: 2, rounds: [{ round: 1, condition: { label: '스피드', mode: 'Extreme' },
      teams: { soloDeal: [{ c: 'jeangrey', a: 'jeangrey3', ctp: 'conquest', grade: 'brilliant', role: 'dealer' }] } }] });
    expect(alliance).toContain('R1 스피드 · Extreme');
    expect(alliance).toContain('솔로 1.진 그레이·Dark Phoenix[찬란 극복](딜)');
  });

  it('lists local migrations by name for the release check', () => {
    expect(localMigrationNames()).toContain('ops_terminal_functions');
  });
});
