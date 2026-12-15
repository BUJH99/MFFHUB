import { appearanceLabel, ctpKorean, normalizeName, personalKeys } from './names';

// Terminal text for ops results. Kept terse: one fact per line, ids where they are needed next.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

export const kst = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) : '-';

const gradeLabel: Record<string, string> = { mighty: '강력 ', brilliant: '찬란 ' };
const roleLabel: Record<string, string> = { dealer: '딜', buffer: '버프' };
const ctpLabel = (id?: string, grade?: string) => (id ? `${gradeLabel[grade ?? ''] ?? ''}${ctpKorean[id] ?? id}` : '');
const kb = (bytes?: number) => (bytes === undefined || bytes === null ? '-' : bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`);

export function matchesTier(group: { id: string; title: string }, query: string) {
  const q = normalizeName(query);
  const title = normalizeName(group.title);
  return group.id === query || group.id === `tier-${q}` || group.id === `tier-${q}tier` || title === q || title === `${q}tier`;
}

export function renderTierBoard(board: Json, options: { tier?: string; ids?: boolean; ctp?: boolean } = {}): string {
  const groups: Json[] = board?.groups ?? [];
  if (!groups.length) return `${board?.doc ?? ''} · 항목 없음${board?.published ? ' (게시본 없음)' : ''}`;
  const counts = new Map<string, number>();
  for (const group of groups) for (const entry of group.entries) counts.set(entry.c, (counts.get(entry.c) ?? 0) + 1);
  const label = (entry: Json) => {
    const name = appearanceLabel(entry.a, entry.c, (counts.get(entry.c) ?? 0) > 1);
    return [name, options.ids ? entry.a : '', options.ctp ? ctpLabel(entry.ctp) : ''].filter(Boolean).join(' ');
  };
  const head = `${board.doc} · ${board.published ? '게시본' : `초안 rev ${board.revision}`}`;
  if (options.tier) {
    const group = groups.find((candidate) => matchesTier(candidate, options.tier!));
    if (!group) return `티어 없음: ${options.tier} · ${groups.map((candidate) => candidate.title).join(', ')}`;
    return [`${head} · ${group.title} ${group.entries.length}`, ...group.entries.map((entry: Json, index: number) =>
      `${String(index + 1).padStart(3)}. ${appearanceLabel(entry.a, entry.c)} · ${entry.a} · ${ctpLabel(entry.ctp)}${entry.note ? ` · ${entry.note}` : ''}`)].join('\n');
  }
  return [head, ...groups.map((group) => `■ ${group.title} (${group.entries.length})\n  ${group.entries.map(label).join(' · ') || '-'}`)].join('\n');
}

export function renderAllianceBoard(board: Json): string {
  const rounds: Json[] = board?.rounds ?? [];
  if (!rounds.length) return `${board?.doc ?? ''} · 라운드 없음`;
  const member = (slot: Json, index: number) =>
    `${index + 1}.${appearanceLabel(slot.a, slot.c)}${slot.ctp && slot.ctp !== 'none' ? `[${ctpLabel(slot.ctp, slot.grade)}]` : ''}${roleLabel[slot.role] ? `(${roleLabel[slot.role]})` : ''}`;
  const lines = [`${board.doc} · ${board.published ? '게시본' : `초안 rev ${board.revision}`}`];
  for (const round of rounds) {
    const condition = round.condition ?? {};
    lines.push(`R${round.round} ${condition.label ?? ''}${condition.mode ? ` · ${condition.mode}` : ''}${condition.cancelEffects?.length ? ` · 해제 ${condition.cancelEffects.join('/')}` : ''}`);
    for (const [kind, name] of [['soloDeal', '솔로'], ['tagPlay', '태그']] as const) {
      const team: Json[] | undefined = round.teams?.[kind];
      if (team) lines.push(`  ${name} ${team.map(member).join('  ')}`);
    }
  }
  return lines.join('\n');
}

export function renderDiff(diff: Json): string {
  const changes: Json[] = diff?.changes ?? [];
  const head = `${diff.doc} · 초안 rev ${diff.revision} vs 게시 ${diff.release ? `v${diff.release}` : '없음'}`;
  if (!changes.length) return `${head} · 차이 없음`;
  const name = (change: Json) => (change.label ? appearanceLabel(change.label) : change.id);
  const short = (value: Json) => {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return text === undefined ? '∅' : text.length > 60 ? `${text.slice(0, 57)}…` : text;
  };
  return [`${head} · ${changes.length}건`, ...changes.map((change) => {
    if (change.op === 'added') return `+ ${name(change)}${change.tier ? ` → ${change.tier}` : ''}`;
    if (change.op === 'removed') return `- ${name(change)}`;
    const fields = Object.entries(change.fields ?? {}) as Array<[string, [Json, Json]]>;
    const shown = fields.length > 1 ? fields.filter(([key]) => key !== 'position') : fields;
    return `~ ${name(change)} ${shown.map(([key, [from, to]]) => (key === 'position' ? '순서' : `${key} ${short(from)}→${short(to)}`)).join(' · ')}`;
  })].join('\n');
}

export function renderStatus(status: Json): string {
  const docs: Json[] = status.docs ?? [];
  return [
    `DB ${status.db} · 사용자 ${status.users} (7일 활성 ${status.active7d})`,
    `개인 데이터 ${status.personal?.rows}행 ${status.personal?.size} · 저장 로그 ${status.saveLog?.rows}행 ${status.saveLog?.size}`,
    `게시판 글 ${status.board?.posts} · 댓글 ${status.board?.comments}`,
    '문서',
    ...renderDocs(docs).split('\n').map((line) => `  ${line}`),
    ...(status.cron ?? []).map((job: Json) => `정리 작업 ${job.job} · ${job.schedule}${job.active ? '' : ' · 꺼짐'} · 최근 ${job.last?.status ?? '-'} ${kst(job.last?.at)}`),
  ].join('\n');
}

export function renderDocs(docs: Json[]): string {
  return docs.map((doc) => `${doc.id.padEnd(13)} rev ${doc.revision} · ${doc.release ? `게시 v${doc.release}${doc.unpublished ? ' · 미게시 변경 있음' : ''}` : '미게시'}${doc.pending ? ` · 요청 ${doc.pending}` : ''}${doc.visibility === 'public' ? '' : ` · ${doc.visibility}`}`).join('\n');
}

export function renderHistory(history: Json): string {
  return [
    `${history.doc} 게시 이력`,
    ...(history.releases ?? []).map((release: Json) => `  v${release.version}${release.live ? ' ●' : ''} ${kst(release.at)} ${release.by ?? '-'} · ${release.summary} · ${release.id}`),
    '최근 기록',
    ...(history.events ?? []).map((event: Json) => `  rev ${event.revision} ${event.op} ${kst(event.at)} ${event.by ?? '-'}${event.n ? ` · ${event.n}건` : ''}${event.summary ? ` · ${event.summary}` : ''}`),
  ].join('\n');
}

export function renderRequests(requests: Json[]): string {
  if (!requests?.length) return '대기 요청 없음';
  return requests.map((request) => `${request.id} · ${request.doc} · ${request.by ?? '-'} ${kst(request.at)}${request.message ? ` · ${request.message}` : ''}\n  ${(request.changes ?? [])
    .map((change: Json) => (change.delete ? `- ${change.id}` : `${change.a ? appearanceLabel(change.a) : change.id}${change.tier ? ` → ${change.tier}` : ''}`)).join(' · ')}`).join('\n');
}

export function renderEntities(entities: Json[]): string {
  return entities.length ? entities.map((entity) => `${entity.id} · ${entity.label}`).join('\n') : '항목 없음';
}

export function renderUsers(users: Json[]): string {
  return users.map((user) => `${user.nickname} · ${user.role} · 가입 ${kst(user.joined)} · 최근 로그인 ${kst(user.lastSignIn)} · 개인 데이터 ${user.personalKeys} · 글 ${user.posts}`).join('\n');
}

export function renderBoard(posts: Json[]): string {
  if (!posts?.length) return '게시글 없음';
  return posts.map((post) => `${post.pinned ? '📌 ' : ''}[${post.category}] ${post.title} · ${post.by} · ${kst(post.at)} · 댓글 ${post.comments} · ${post.id}`).join('\n');
}

export function renderMe(rows: Json[]): string {
  if (!rows?.length) return '개인 데이터 없음';
  return rows.map((row) => `${row.key.padEnd(31)} ${personalKeys[row.key] ?? ''} · v${row.version} · ${kb(row.bytes)} · ${kst(row.updatedAt)}`).join('\n');
}

export function renderWrite(result: Json): string {
  if (!result || typeof result !== 'object') return String(result);
  if (result.releaseId) return `✓ 게시 · release ${result.releaseId} · rev ${result.documentRevision}`;
  if ('documentRevision' in result) return `✓ 저장 · rev ${result.documentRevision}`;
  if ('version' in result) return `✓ 저장 · v${result.version}`;
  if ('title' in result) return `✓ ${result.title}${'pinned' in result ? (result.pinned ? ' · 고정' : ' · 고정 해제') : ' · 삭제'}`;
  return JSON.stringify(result);
}
