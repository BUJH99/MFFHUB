import { existsSync, readFileSync } from 'node:fs';
import { flag, parseArgs, stringOption, type ParsedArgs } from './args';
import { databaseUrl, runOps, runRaw } from './bridge';
import {
  catalogEntries, characterRef, findCharacters, personalKeys, resolveCharacter, resolveCtp, resolveDoc, resolveGrade,
  resolvePersonalKey, resolveTier,
} from './names';
import {
  renderAllianceBoard, renderBoard, renderDiff, renderDocs, renderEntities, renderHistory, renderMe, renderRequests,
  renderStatus, renderTierBoard, renderUsers, renderWrite,
} from './render';
import { bool, call, int, jsonLit, jsonPath, lit, parseValue, textArray, uuid } from './sql';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Render = (value: any) => string;

const valueOptions = ['--to', '--at', '--message', '--publish', '--ctp', '--note', '--combat', '--tier', '--limit',
  '--type', '--grade', '--role', '--before', '--after'];

export const opsHelp = `운영 (DATABASE_URL 있으면 바로 실행, 없으면 SQL 출력 → SQL Editor·커넥터)
  공통 옵션: --sql (SQL만 출력) · --dry-run (실행 후 롤백) · --json · -m "요약"
  tier show <pve|pvp|support> [--tier S] [--published] [--ids] [--ctp]
  tier move <문서> <캐릭터...> --to <티어> [--top | --before <캐릭터> | --after <캐릭터>] [--publish "요약"]
  tier add <문서> <캐릭터[:유니폼]> --to <티어> [--ctp 탐욕] [--note 메모] [--publish "요약"]
  tier remove <문서> <캐릭터...> · tier set <문서> <캐릭터> [--ctp] [--note] [--combat Blast]
  alliance show <abx|abl> [라운드] [--published]
  alliance set <abx|abl> <라운드> <solo|tag> <1-3> <캐릭터[:유니폼]> [--ctp 극복] [--grade 찬란] [--role 딜|버프]
  content list | entities <문서> [--type] | get <문서> <id> | diff <문서> | history <문서> [-n 10]
  content set <문서> <id> <경로> <값> · put <문서> <id> <파일.json> · delete <문서> <id...>
  content publish <문서> -m "요약" · restore <문서> <버전|id> · command <문서> <operation> <json>
  content requests [문서] · review <요청id> accept|reject [-m 메시지]
  me list | get <키> [경로] [--raw] | set <키> <파일|json> | patch <키> <경로> <값|--delete>
  board list [-n 20] | pin <id> | unpin <id> | delete <id> --confirm
  ops status | users | help | sql "<query>"
  catalog find <이름|id>
  deploy [--skip-checks] [--no-push] [--dry-run]`;

async function execute(parsed: ParsedArgs, statements: string[], render: Render = renderWrite) {
  const outcome = await runOps(statements, { print: flag(parsed, '--sql'), dryRun: flag(parsed, '--dry-run') });
  if (outcome.printed) return 0;
  if (flag(parsed, '--json')) console.log(JSON.stringify(outcome.values.length > 1 ? outcome.values : outcome.values[0], null, 2));
  else for (const value of outcome.values) console.log(render(value));
  if (outcome.dryRun) console.log('↺ dry-run · 롤백됨');
  return 0;
}

const need = (value: string | undefined, what: string) => {
  if (!value) throw new Error(`${what} 필요 · npm run hub -- help ops`);
  return value;
};
const message = (parsed: ParsedArgs) => stringOption(parsed, '--message');
const publishStep = (parsed: ParsedArgs, doc: string) => {
  const summary = stringOption(parsed, '--publish');
  return summary ? [call('publish', [lit(doc), lit(summary)])] : [];
};

function placement(parsed: ParsedArgs) {
  const before = stringOption(parsed, '--before');
  const after = stringOption(parsed, '--after');
  const at = stringOption(parsed, '--at');
  if (before) return `before:${characterRef(before)}`;
  if (after) return `after:${characterRef(after)}`;
  if (flag(parsed, '--top')) return 'top';
  if (at?.includes(':')) {
    const [where, who] = at.split(/:(.*)/s, 2);
    return `${where}:${characterRef(who)}`;
  }
  return at ?? 'end';
}

const combatAliases: Record<string, string> = { 컴뱃: 'Combat', 블래스트: 'Blast', 스피드: 'Speed', 유니버셜: 'Universal' };
const combat = (value?: string) => {
  if (!value) return undefined;
  const resolved = combatAliases[value] ?? ['Combat', 'Blast', 'Speed', 'Universal'].find((type) => type.toLowerCase() === value.toLowerCase());
  if (!resolved) throw new Error(`타입 없음: ${value} · Combat Blast Speed Universal`);
  return resolved;
};
const kindAliases: Record<string, string> = { solo: 'soloDeal', 솔로: 'soloDeal', solodeal: 'soloDeal', tag: 'tagPlay', 태그: 'tagPlay', tagplay: 'tagPlay' };
const roleAliases: Record<string, string> = { 딜: 'dealer', 딜러: 'dealer', dealer: 'dealer', 버프: 'buffer', 버퍼: 'buffer', 서폿: 'buffer', buffer: 'buffer' };

function readInput(value: string) {
  if (value === '-') return readFileSync(0, 'utf8');
  if (existsSync(value)) return readFileSync(value, 'utf8');
  return value;
}

export async function commandTier(args: string[]) {
  const parsed = parseArgs(args, valueOptions);
  const [sub, docArg, ...rest] = parsed.positionals;
  if (!sub || sub === 'help') {
    console.log(opsHelp);
    return 0;
  }
  const doc = resolveDoc(docArg);
  if (sub === 'show') {
    const tier = stringOption(parsed, '--tier') ?? rest[0];
    return execute(parsed, [call('tier_board', [lit(doc), bool(flag(parsed, '--published'))])], (value) =>
      renderTierBoard(value, { tier: tier && resolveTier(tier), ids: flag(parsed, '--ids'), ctp: flag(parsed, '--ctp') }));
  }
  if (sub === 'move') {
    const refs = rest.map(characterRef);
    if (!refs.length) throw new Error('옮길 캐릭터 필요');
    const to = resolveTier(need(stringOption(parsed, '--to'), '--to <티어>'));
    return execute(parsed, [call('tier_move', [lit(doc), textArray(refs), lit(to), lit(placement(parsed)), lit(message(parsed))]), ...publishStep(parsed, doc)]);
  }
  if (sub === 'add') {
    const resolved = resolveCharacter(need(rest[0], '추가할 캐릭터'));
    const ctp = stringOption(parsed, '--ctp');
    const name = catalogEntries.find((entry) => entry.id === resolved.characterId)?.name ?? null;
    return execute(parsed, [call('tier_add', [lit(doc), lit(resolved.appearanceId ?? resolved.characterId),
      lit(resolveTier(need(stringOption(parsed, '--to'), '--to <티어>'))), lit(ctp ? resolveCtp(ctp) : null),
      lit(stringOption(parsed, '--note') ?? ''), lit(placement(parsed)), lit(name), lit(message(parsed))]), ...publishStep(parsed, doc)]);
  }
  if (sub === 'remove') {
    const refs = rest.map(characterRef);
    if (!refs.length) throw new Error('삭제할 캐릭터 필요');
    return execute(parsed, [call('tier_remove', [lit(doc), textArray(refs), lit(message(parsed))]), ...publishStep(parsed, doc)]);
  }
  if (sub === 'set') {
    const ctp = stringOption(parsed, '--ctp');
    const note = stringOption(parsed, '--note');
    const type = combat(stringOption(parsed, '--combat'));
    if (!ctp && note === undefined && !type) throw new Error('--ctp · --note · --combat 중 하나 필요');
    return execute(parsed, [call('tier_set', [lit(doc), lit(characterRef(need(rest[0], '캐릭터'))), lit(ctp ? resolveCtp(ctp) : null),
      lit(note ?? null), lit(type ?? null), lit(message(parsed))]), ...publishStep(parsed, doc)]);
  }
  throw new Error(`tier ${sub}? · show move add remove set`);
}

export async function commandAlliance(args: string[]) {
  const parsed = parseArgs(args, valueOptions);
  const [sub, docArg, ...rest] = parsed.positionals;
  if (!sub || sub === 'help') {
    console.log(opsHelp);
    return 0;
  }
  const doc = resolveDoc(docArg);
  if (sub === 'show') {
    return execute(parsed, [call('alliance_board', [lit(doc), rest[0] ? int(rest[0]) : 'null', bool(flag(parsed, '--published'))])], renderAllianceBoard);
  }
  if (sub === 'set') {
    const [round, kind, slot, who] = rest;
    const resolved = resolveCharacter(need(who, '<라운드> <solo|tag> <1-3> <캐릭터>'));
    const ctp = stringOption(parsed, '--ctp');
    const grade = stringOption(parsed, '--grade');
    const role = stringOption(parsed, '--role');
    if (role && !roleAliases[role]) throw new Error(`역할 없음: ${role} · 딜 버프`);
    const team = kindAliases[(kind ?? '').toLowerCase()];
    if (!team) throw new Error(`팀 종류 없음: ${kind} · solo tag`);
    return execute(parsed, [call('alliance_member', [lit(doc), int(round), lit(team), int(slot), lit(resolved.appearanceId ?? resolved.characterId),
      lit(ctp ? resolveCtp(ctp, true) : null), lit(grade ? resolveGrade(grade) : null), lit(role ? roleAliases[role] : null),
      lit(message(parsed))]), ...publishStep(parsed, doc)]);
  }
  throw new Error(`alliance ${sub}? · show set`);
}

export async function commandContent(args: string[]) {
  const parsed = parseArgs(args, valueOptions);
  const [sub, docArg, ...rest] = parsed.positionals;
  if (!sub || sub === 'help') {
    console.log(opsHelp);
    return 0;
  }
  if (sub === 'list') return execute(parsed, [call('status')], (status) => renderDocs(status.docs ?? []));
  if (sub === 'requests') return execute(parsed, [call('requests', [docArg ? lit(resolveDoc(docArg)) : 'null'])], renderRequests);
  if (sub === 'review') {
    const decision = need(rest[0], 'accept|reject');
    if (!['accept', 'reject', '반영', '반려'].includes(decision)) throw new Error('accept 또는 reject');
    return execute(parsed, [call('review', [uuid(need(docArg, '요청 id')), bool(decision === 'accept' || decision === '반영'), lit(message(parsed))])]);
  }
  const doc = resolveDoc(docArg);
  switch (sub) {
    case 'entities':
      return execute(parsed, [call('entities', [lit(doc), lit(stringOption(parsed, '--type'))])], renderEntities);
    case 'get':
      return execute(parsed, [call('entity', [lit(doc), lit(need(rest[0], 'id'))])], (value) => JSON.stringify(value, null, 2));
    case 'diff':
      return execute(parsed, [call('diff', [lit(doc)])], renderDiff);
    case 'history':
      return execute(parsed, [call('history', [lit(doc), int(stringOption(parsed, '--limit') ?? '10')])], renderHistory);
    case 'publish':
      return execute(parsed, [call('publish', [lit(doc), lit(need(message(parsed) ?? rest[0], '게시 요약 (-m "요약")'))])]);
    case 'restore':
      return execute(parsed, [call('restore', [lit(doc), lit(need(rest[0], '버전 또는 release id')), lit(message(parsed) ?? 'CLI 복원')])]);
    case 'set': {
      const [id, path, value] = rest;
      return execute(parsed, [call('set', [lit(doc), lit(need(id, 'id')), textArray(jsonPath(need(path, '경로'))),
        jsonLit(parseValue(need(value, '값'))), lit(message(parsed) ?? 'CLI 수정')]), ...publishStep(parsed, doc)]);
    }
    case 'put': {
      const [id, source] = rest;
      const payload = JSON.parse(readInput(need(source, 'JSON 파일')));
      return execute(parsed, [call('save', [lit(doc), jsonLit([{ id: need(id, 'id'), payload }]), lit(message(parsed) ?? 'CLI 수정')]), ...publishStep(parsed, doc)]);
    }
    case 'delete': {
      if (!rest.length) throw new Error('삭제할 id 필요');
      return execute(parsed, [call('save', [lit(doc), jsonLit(rest.map((id) => ({ id, payload: null }))), lit(message(parsed) ?? 'CLI 삭제')]), ...publishStep(parsed, doc)]);
    }
    case 'command': {
      const [operation, payload] = rest;
      return execute(parsed, [call('command', [lit(doc), lit(need(operation, 'operation')), jsonLit(parseValue(need(payload, 'payload JSON')))])],
        (value) => JSON.stringify(value));
    }
    default:
      throw new Error(`content ${sub}? · list entities get diff history publish restore set put delete requests review command`);
  }
}

function setPath(target: any, path: string[], value: unknown, remove: boolean) {
  let node = target;
  for (const [index, key] of path.entries()) {
    const last = index === path.length - 1;
    if (last) {
      if (remove) Array.isArray(node) ? node.splice(Number(key), 1) : delete node[key];
      else node[key] = value;
      return;
    }
    if (node[key] === undefined || node[key] === null) node[key] = /^\d+$/.test(path[index + 1]) ? [] : {};
    node = node[key];
  }
}

export async function commandMe(args: string[]) {
  const parsed = parseArgs(args, valueOptions);
  const [sub, keyArg, ...rest] = parsed.positionals;
  if (!sub || sub === 'help') {
    console.log(opsHelp);
    return 0;
  }
  if (sub === 'list') return execute(parsed, [call('me')], renderMe);
  if (sub === 'keys') {
    console.log(Object.entries(personalKeys).map(([key, label]) => `${key} · ${label}`).join('\n'));
    return 0;
  }
  const key = resolvePersonalKey(need(keyArg, '개인 데이터 키 (me keys)'));
  if (sub === 'get') {
    return execute(parsed, [call('me_get', [lit(key)])], (value) => {
      if (flag(parsed, '--raw')) return String(value.raw);
      let node = value.value;
      for (const part of rest[0] ? jsonPath(rest[0]) : []) node = node?.[part];
      return `${key} v${value.version}\n${JSON.stringify(node, null, 2)}`;
    });
  }
  if (sub === 'set') {
    const raw = readInput(need(rest[0], '파일 또는 JSON'));
    JSON.parse(raw);
    return execute(parsed, [call('me_set', [lit(key), lit(raw.trim()), 'null'])]);
  }
  if (sub === 'patch') {
    const path = jsonPath(need(rest[0], '경로'));
    const remove = flag(parsed, '--delete');
    const value = remove ? undefined : parseValue(need(rest[1], '값'));
    if (flag(parsed, '--sql') || !databaseUrl()) {
      // SQL-only path: jsonb edit on the server (object keys get re-sorted).
      return execute(parsed, [call('me_patch', [lit(key), textArray(path), remove ? 'null' : jsonLit(value)])]);
    }
    // Direct path: edit the stored string here so key order and formatting stay as the app wrote them.
    const current = await runOps([call('me_get', [lit(key)])], { print: false, dryRun: false });
    if (current.printed) return 0;
    const stored = current.values[0] as { raw: string; version: number };
    const data = JSON.parse(stored.raw);
    setPath(data, path, value, remove);
    return execute(parsed, [call('me_set', [lit(key), lit(JSON.stringify(data)), int(stored.version)])]);
  }
  throw new Error(`me ${sub}? · list keys get set patch`);
}

export async function commandBoard(args: string[]) {
  const parsed = parseArgs(args, valueOptions);
  const [sub = 'list', id] = parsed.positionals;
  if (sub === 'list') return execute(parsed, [call('board', [int(stringOption(parsed, '--limit') ?? '20')])], renderBoard);
  if (sub === 'pin' || sub === 'unpin') return execute(parsed, [call('board_pin', [uuid(need(id, '글 id')), bool(sub === 'pin')])]);
  if (sub === 'delete') {
    if (!flag(parsed, '--confirm') && !flag(parsed, '--dry-run') && !flag(parsed, '--sql')) {
      throw new Error('영구 삭제 · 글과 댓글 복구 불가 → --confirm 추가');
    }
    return execute(parsed, [call('board_delete', [uuid(need(id, '글 id'))])]);
  }
  throw new Error(`board ${sub}? · list pin unpin delete`);
}

export async function commandOps(args: string[]) {
  const parsed = parseArgs(args, valueOptions);
  const [sub = 'status', query] = parsed.positionals;
  if (sub === 'status') return execute(parsed, [call('status')], renderStatus);
  if (sub === 'users') return execute(parsed, [call('users')], renderUsers);
  if (sub === 'help') {
    console.log(opsHelp);
    return execute(parsed, [call('help')], (value) => `\nDB 함수\n${value}`);
  }
  if (sub === 'sql') {
    const rows = await runRaw(need(query, 'SQL'));
    if (rows) console.log(flag(parsed, '--json') ? JSON.stringify(rows, null, 2) : rows.map((row) => JSON.stringify(row)).join('\n'));
    return 0;
  }
  throw new Error(`ops ${sub}? · status users help sql`);
}

export function commandCatalog(args: string[]) {
  const parsed = parseArgs(args, valueOptions);
  const [sub, ...terms] = parsed.positionals;
  if (sub !== 'find' || !terms.length) throw new Error('catalog find <이름|id>');
  const matches = findCharacters(terms.join(' '));
  if (!matches.length) {
    console.log('일치 없음');
    return 0;
  }
  for (const entry of matches.slice(0, 20)) {
    console.log(`${entry.name}${entry.english ? ` (${entry.english})` : ''} · ${entry.id}`);
    console.log(`  ${entry.uniforms.map((uniform) => `${uniform.id}=${uniform.name}${uniform.type ? `/${uniform.type}` : ''}`).join(' · ')}`);
  }
  if (matches.length > 20) console.log(`… ${matches.length - 20}명 더`);
  return 0;
}
