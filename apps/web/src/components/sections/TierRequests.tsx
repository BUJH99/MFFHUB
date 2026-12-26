'use client';

import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { ArrowRight, Layers3, Send, Shuffle, Users, X } from 'lucide-react';
import { thanosvibsAttributeIconUrl, type TierListMode } from '@mff-data-hub/data';
import Image from '@/components/ui/MffImage';
import { listAppProfiles } from '@/lib/auth';
import { tierEntitiesToRows } from '@/lib/collabTier';
import { contentError, readContent } from '@/lib/collaboration';
import type { ContentEntity, ContentManagement, ContentProposal } from '@/lib/collaborationTypes';
import { avatarTones, initialsAvatarFallback } from '@/lib/imageFallback';
import { defaultGearForEntry, getGearOption, typeLabels, type EditableTierEntry, type EditableTierRow, type TierGearId } from '@/lib/tierListEditor';
import {
  groupTierRequests, isSingleTierRequest, joinTierReasons, pendingTierVotes, relativeTime, tierRankOf, tierRequestHistory, tierRequestMessage,
  tierRequestReason, tierRequestReasons, tierRequestReplies, tierStep, tierStepText, type TierRequestBundle, type TierRequestGroup, type TierRequestStatus,
} from '@/lib/tierRequests';
import type { CollaborativeWorkspace } from '@/lib/useCollaborativeDocument';
import { useModalDialog } from '@/lib/useModalDialog';
import { tierShort, tierTone } from './TierEntryDetails';
import styles from './TierRequests.module.css';

const toneColors: Record<string, [string, string]> = {
  meta: ['#be123c', '#fff3f5'], niche: ['#c2410c', '#fff6ef'], s: ['#b45309', '#fff9ec'], a: ['#15803d', '#f1faf4'],
  b: ['#0f766e', '#effaf8'], c: ['#1d4ed8', '#f1f5ff'], d: ['#4338ca', '#f3f3ff'], e: ['#7e22ce', '#faf5ff'], f: ['#78350f', '#fbf7f2'],
  poop: ['#64748b', '#f5f7f9'], other: ['#475569', '#f5f7f9'],
};
const toneOf = (title?: string) => toneColors[tierTone(title)] ?? toneColors.other;
const toneStyle = (title?: string) => ({ '--tone': toneOf(title)[0], '--tint': toneOf(title)[1] }) as CSSProperties;
const avatarPalette = [['#e0ecff', '#1d4ed8'], ['#fde7ef', '#be123c'], ['#e3f4ec', '#0b6b4a'], ['#fff1dc', '#8a4300'], ['#f4ebfc', '#7a33ad'], ['#e6f6f8', '#0f766e']];
const hash = (value: string) => [...value].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
const statusLook: Record<TierRequestStatus, { label: string; tone: string }> = {
  pending: { label: '대기', tone: 'pending' }, accepted: { label: '반영', tone: 'accepted' }, rejected: { label: '반려', tone: 'rejected' },
};
const modeLabels: Record<TierListMode, string> = { pve: 'PVE', pvp: 'PVP', support: 'Support' };

type Chip = '' | 'up' | 'down' | 'new' | 'conflict';
const chipDefs: { value: Exclude<Chip, ''>; mark: string; label: string }[] = [
  { value: 'up', mark: '▲', label: '상승' }, { value: 'down', mark: '▼', label: '하락' }, { value: 'new', mark: '+', label: '신규' }, { value: 'conflict', mark: '⇄', label: '의견 갈림' },
];

function entryLookup(...sets: ContentEntity[][]) {
  const entries = new Map<string, EditableTierEntry>();
  const ctp: Record<string, string> = {};
  const titles = new Map<string, string>();
  for (const set of sets) {
    const { rows, ctpByKey } = tierEntitiesToRows(set);
    for (const row of rows) {
      if (!titles.has(row.tier)) titles.set(row.tier, row.title ?? row.tier);
      for (const entry of row.entries) if (!entries.has(entry.key)) { entries.set(entry.key, entry); if (ctpByKey[entry.key]) ctp[entry.key] = ctpByKey[entry.key]; }
    }
  }
  return { entries, ctp, titles };
}

/** Requests for characters that are not on the board carry their own entry payload. */
function payloadEntities(published: ContentEntity[], items: { id: string; payload?: Record<string, unknown> | null }[]) {
  const groups = published.filter((entity) => !entity.deleted && entity.payload.type === 'tier-group');
  return [...groups, ...items.flatMap(({ id, payload }) => payload ? [{ id, payload, version: 0 }] : [])];
}

export function TierPill({ title, variant = 'solid', size = 'sm' }: { title?: string; variant?: 'solid' | 'ring' | 'soft'; size?: 'sm' | 'md' | 'lg' }) {
  if (!title) return <span className={styles.pill} data-variant="plain" data-size={size}>신규</span>;
  const short = tierShort(title);
  return <span className={styles.pill} style={toneStyle(title)} data-variant={variant} data-size={size} data-long={short.length > 2 || undefined} title={title}>{short}</span>;
}

function Avatar({ id, name, size = 'sm' }: { id?: string; name: string; size?: 'xs' | 'sm' | 'md' }) {
  const [bg, ink] = avatarPalette[hash(id ?? name) % avatarPalette.length];
  return <span className={styles.avatar} data-size={size} style={{ '--avatar-bg': bg, '--avatar-ink': ink } as CSSProperties} title={name} aria-hidden="true">{name.charAt(0)}</span>;
}

function Face({ entry, size, dim, added }: { entry?: EditableTierEntry; size: number; dim?: boolean; added?: boolean }) {
  return <span className={styles.face} style={{ '--face': `${size / 16}rem` } as CSSProperties} data-dim={dim || undefined} data-added={added || undefined} title={entry?.displayName}>
    {entry ? <Image src={entry.imageUrl} alt="" fill sizes={`${size}px`} unoptimized className={styles.faceImage}
      onError={(event) => initialsAvatarFallback(event, entry.displayName, avatarTones.slate)} /> : <span className={styles.faceEmpty}>?</span>}
  </span>;
}

function TypeBadge({ entry, size = 14 }: { entry?: EditableTierEntry; size?: number }) {
  return entry ? <Image src={thanosvibsAttributeIconUrl(entry.type.toLowerCase())} alt={typeLabels[entry.type]} title={typeLabels[entry.type]} width={size} height={size} unoptimized /> : null;
}

const voteFaces = (votes: { createdBy?: string }[], nameOf: (id?: string) => string) => votes.slice(0, 3).map((vote, index) =>
  <Avatar key={`${vote.createdBy ?? 'anon'}-${index}`} id={vote.createdBy} name={nameOf(vote.createdBy)} size="xs" />);

export function TierRequestInbox({ workspace, mode, management, published, currentRelease, nextVersion, onChanged }: {
  workspace: CollaborativeWorkspace;
  mode: TierListMode;
  management?: ContentManagement;
  published: ContentEntity[];
  currentRelease?: { version: number; createdAt: string };
  nextVersion: number;
  onChanged: () => void;
}) {
  const [tab, setTab] = useState<TierRequestStatus>('pending');
  const [chip, setChip] = useState<Chip>('');
  const [selected, setSelected] = useState('');
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<ContentEntity[]>();
  const [draftKey, setDraftKey] = useState(0);
  const [profiles, setProfiles] = useState<Map<string, string>>(() => new Map());
  const [others, setOthers] = useState<{ label: string; lookup: Map<string, string> }[]>([]);
  const { documentId, isAdmin } = workspace;

  useEffect(() => {
    let live = true;
    void readContent(documentId, 'draft').then((snapshot) => { if (live) setDraft(snapshot.entities); }, () => { if (live) setDraft(undefined); });
    return () => { live = false; };
  }, [documentId, draftKey]);
  useEffect(() => {
    if (!isAdmin) return undefined;
    let live = true;
    void listAppProfiles().then((rows) => { if (live) setProfiles(new Map(rows.map((row) => [row.userId, row.nickname]))); }, () => undefined);
    return () => { live = false; };
  }, [isAdmin]);
  useEffect(() => {
    let live = true;
    const boards = (['pve', 'pvp', 'support'] as const).filter((board) => board !== mode);
    void Promise.all(boards.map((board) => readContent(`tier-${board}`, 'published').then((snapshot) => {
      const lookup = new Map<string, string>();
      for (const row of tierEntitiesToRows(snapshot.entities).rows) for (const entry of row.entries) {
        if (entry.catalogId && !lookup.has(entry.catalogId)) lookup.set(entry.catalogId, (row.title ?? row.tier).replace(/^PV[EP]\s+/i, ''));
      }
      return { label: modeLabels[board], lookup };
    }, () => ({ label: modeLabels[board], lookup: new Map<string, string>() })))).then((value) => { if (live) setOthers(value); });
    return () => { live = false; };
  }, [mode]);

  const proposals = useMemo(() => management?.proposals ?? [], [management]);
  const { groups, bundles, rank } = useMemo(() => groupTierRequests(proposals, published), [proposals, published]);
  const lookup = useMemo(() => entryLookup(published, draft ?? [], payloadEntities(published, [
    ...groups.map((group) => ({ id: group.entityId, payload: group.votes[0]?.payload })),
    ...bundles.flatMap((bundle) => bundle.changes.map((change) => ({ id: change.entityId, payload: change.payload }))),
  ])), [bundles, draft, groups, published]);
  const titleOf = (tierId?: string) => tierId ? lookup.titles.get(tierId) ?? tierId : undefined;
  const names = useMemo(() => {
    const map = new Map(profiles);
    management?.members.forEach((member) => { if (member.nickname && !map.has(member.userId)) map.set(member.userId, member.nickname); });
    return map;
  }, [management, profiles]);
  const nameOf = (id?: string) => (id && names.get(id)) || '요청자';

  const inTab = groups.filter((group) => group.status === tab);
  const visible = inTab.filter((group) => !chip || (chip === 'conflict' ? group.conflict : group.kind === chip));
  const visibleBundles = chip ? [] : bundles.filter((bundle) => bundle.status === tab);
  const keys = [...visible.map((group) => group.key), ...visibleBundles.map((bundle) => bundle.key)];
  const activeKey = keys.includes(selected) ? selected : keys[0];
  const group = visible.find((item) => item.key === activeKey);
  const bundle = visibleBundles.find((item) => item.key === activeKey);
  const since = currentRelease ? Date.parse(currentRelease.createdAt) : Number.NEGATIVE_INFINITY;

  const run = async (label: string, action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(label); }
    catch (cause) { setError(contentError(cause)); }
    finally { setBusy(false); setDraftKey((value) => value + 1); onChanged(); }
  };

  return <div className={styles.inboxRoot}><div className={styles.inbox}>
    <section className={styles.listCard} aria-label="받은 요청">
      <div className={styles.listTools}>
        <div className={styles.segment} role="group" aria-label="처리 상태">
          {(['pending', 'accepted', 'rejected'] as const).map((value) => <button key={value} type="button" aria-pressed={tab === value} onClick={() => { setTab(value); setChip(''); }}>
            {statusLook[value].label}<span data-tone={statusLook[value].tone}>{groups.filter((item) => item.status === value).length + bundles.filter((item) => item.status === value).length}</span>
          </button>)}
        </div>
        <div className={styles.chips} role="group" aria-label="요청 종류">
          {chipDefs.map((item) => <button key={item.value} type="button" aria-pressed={chip === item.value} data-kind={item.value} onClick={() => setChip(chip === item.value ? '' : item.value)}>
            <span aria-hidden="true">{item.mark}</span>{item.label} {inTab.filter((entry) => item.value === 'conflict' ? entry.conflict : entry.kind === item.value).length}
          </button>)}
        </div>
      </div>
      {keys.length ? <ul className={styles.requestList}>
        {visible.map((item) => {
          const entry = lookup.entries.get(item.entityId);
          const fromTitle = titleOf(item.from);
          const toTitle = titleOf(item.top);
          const step = tierStep(rank, item.from, item.top);
          const name = entry?.displayName ?? item.entityId;
          return <li key={item.key}><button type="button" className={styles.requestItem} aria-pressed={item.key === activeKey} onClick={() => setSelected(item.key)}
            aria-label={`${name} ${fromTitle ? tierShort(fromTitle) : '신규'} → ${tierShort(toTitle)} · ${item.votes.length}명 요청`}>
            <span className={styles.itemFace}><Face entry={entry} size={48} /><span className={styles.typeDot}><TypeBadge entry={entry} /></span></span>
            <span className={styles.itemBody}>
              <strong>{name}</strong>
              <span className={styles.itemMove}>
                <TierPill title={fromTitle} variant="ring" /><ArrowRight size={12} aria-hidden="true" /><TierPill title={toTitle} />
                {step.kind === 'up' || step.kind === 'down' ? <span className={styles.step} data-kind={step.kind}>{tierStepText(step)}</span> : null}
                {item.conflict ? <span className={styles.conflict} title={item.targets.map((target) => `${tierShort(titleOf(target))} ${item.tally[target]}명`).join(' · ')}><Shuffle size={11} aria-hidden="true" />갈림</span> : null}
              </span>
            </span>
            <span className={styles.itemMeta}>
              <span className={styles.voters}>{voteFaces(item.votes, nameOf)}{item.votes.length > 1 ? <b>{item.votes.length}명</b> : null}</span>
              <small>{relativeTime(item.latest)}</small>
            </span>
          </button></li>;
        })}
        {visibleBundles.map((item) => <li key={item.key}><button type="button" className={styles.requestItem} aria-pressed={item.key === activeKey} onClick={() => setSelected(item.key)}
          aria-label={`${nameOf(item.proposal.createdBy)} 묶음 제안 · ${item.changes.length}명`}>
          <span className={styles.itemFace}><span className={styles.bundleIcon}><Layers3 size={22} aria-hidden="true" /></span></span>
          <span className={styles.itemBody}><strong>{tierRequestReason(item.proposal.message)}</strong><span className={styles.itemNote}>묶음 제안 · {item.changes.length}명</span></span>
          <span className={styles.itemMeta}><span className={styles.voters}><Avatar id={item.proposal.createdBy} name={nameOf(item.proposal.createdBy)} size="xs" /></span><small>{relativeTime(item.proposal.createdAt)}</small></span>
        </button></li>)}
      </ul> : <p className={styles.empty}>{management ? '해당 요청 없음' : '불러오는 중'}</p>}
    </section>

    <section className={styles.detailCard} aria-label="요청 상세" aria-busy={busy || undefined}>
      {group ? <GroupDetail key={group.key} group={group} mode={mode} lookup={lookup} titleOf={titleOf} rank={rank} published={published} draft={draft ?? published}
        management={management} others={others} nameOf={nameOf} nextVersion={nextVersion} since={since} canReview={workspace.canPublish && !busy}
        choice={choices[group.key] ?? group.top} onChoice={(value) => setChoices((current) => ({ ...current, [group.key]: value }))}
        reply={replies[group.key] ?? ''} onReply={(value) => setReplies((current) => ({ ...current, [group.key]: value }))}
        onReview={(status, tierId) => {
          const entry = lookup.entries.get(group.entityId);
          const short = tierShort(titleOf(tierId));
          const replyText = (replies[group.key] ?? '').trim();
          void run(status === 'accepted' ? `v${nextVersion} 초안에 ${short} 담음` : '반려 완료', () => workspace.execute('review_tier_request', {
            entityId: group.entityId, proposalIds: group.votes.map((vote) => vote.proposalId), status,
            message: status === 'accepted' ? replyText || tierRequestReplies[0] : replyText,
            ...(status === 'accepted' ? { tierId, otherMessage: `${short} 반영${replyText ? ` · ${replyText}` : ''}` } : {}),
            summary: `${entry?.displayName ?? group.entityId} ${group.from ? tierShort(titleOf(group.from)) : '신규'} → ${short} 요청 ${status === 'accepted' ? '반영' : '반려'}`,
          }));
        }} />
        : bundle ? <BundleDetail key={bundle.key} bundle={bundle} lookup={lookup} titleOf={titleOf} rank={rank} nameOf={nameOf} canReview={workspace.canPublish && !busy}
          reply={replies[bundle.key] ?? ''} onReply={(value) => setReplies((current) => ({ ...current, [bundle.key]: value }))}
          onReview={(status) => void run(status === 'accepted' ? '제안 반영' : '반려 완료', () => workspace.execute('review_proposal', {
            proposalId: bundle.proposal.id, status, message: (replies[bundle.key] ?? '').trim() || (status === 'accepted' ? tierRequestReplies[0] : ''),
          }))} />
        : <p className={styles.empty}>선택한 요청 없음</p>}
      {error ? <p className={styles.error} role="alert">{error}</p> : notice ? <p className={styles.notice} role="status">{notice}</p> : null}
    </section>
  </div></div>;
}

type Lookup = ReturnType<typeof entryLookup>;

function GroupDetail({ group, mode, lookup, titleOf, rank, published, draft, management, others, nameOf, nextVersion, since, canReview, choice, onChoice, reply, onReply, onReview }: {
  group: TierRequestGroup; mode: TierListMode; lookup: Lookup; titleOf: (id?: string) => string | undefined; rank: (id?: string) => number;
  published: ContentEntity[]; draft: ContentEntity[]; management?: ContentManagement; others: { label: string; lookup: Map<string, string> }[];
  nameOf: (id?: string) => string; nextVersion: number; since: number; canReview: boolean;
  choice: string; onChoice: (value: string) => void; reply: string; onReply: (value: string) => void;
  onReview: (status: 'accepted' | 'rejected', tierId: string) => void;
}) {
  const entry = lookup.entries.get(group.entityId);
  const name = entry?.displayName ?? group.entityId;
  const gear = entry ? getGearOption((lookup.ctp[group.entityId] as TierGearId | undefined) ?? defaultGearForEntry(entry, mode)) : undefined;
  const ladder = useMemo(() => tierEntitiesToRows(published).rows, [published]);
  const draftRows = useMemo(() => tierEntitiesToRows(draft).rows, [draft]);
  const applied = group.status === 'accepted' ? group.votes.find((vote) => vote.status === 'accepted')?.to ?? group.top : undefined;
  const pick = group.status === 'pending' ? choice : applied ?? group.top;
  const maxVotes = Math.max(1, ...Object.values(group.tally));
  const fromIndex = ladder.findIndex((row) => row.tier === group.from);
  const pickIndex = ladder.findIndex((row) => row.tier === pick);
  const showArrow = fromIndex >= 0 && pickIndex >= 0 && fromIndex !== pickIndex;
  const span = Math.abs(fromIndex - pickIndex) + 1;
  const fromTitle = titleOf(group.from);
  const pickTitle = titleOf(pick);
  const pickStep = tierStep(rank, group.from, pick);
  const history = tierRequestHistory(management?.releases ?? [], group.entityId);
  const reviewedNow = group.votes.some((vote) => Date.parse(vote.reviewedAt ?? '') >= since);
  const statusText = group.status === 'pending' ? '대기' : group.status === 'accepted' ? (reviewedNow ? `v${nextVersion} 초안에 담김` : '반영') : '반려';
  const preview = (() => {
    const target = draftRows.find((row) => row.tier === pick);
    const holder = draftRows.find((row) => row.entries.some((item) => item.key === group.entityId));
    const rows: { row: EditableTierRow; add: boolean }[] = target ? [{ row: target, add: true }] : [];
    if (holder && holder.tier !== pick) rows.push({ row: holder, add: false });
    return rows;
  })();

  return <article className={styles.detail} aria-labelledby="tier-request-detail-title">
    <header className={styles.detailHead}>
      <span className={styles.headFace}><Face entry={entry} size={64} />{gear ? <span className={styles.ctpBadge} title={`CTP ${gear.label}`}><Image src={gear.iconSrc} alt="" width={18} height={18} unoptimized /></span> : null}</span>
      <div className={styles.headCopy}>
        <h2 id="tier-request-detail-title">{name}<TypeBadge entry={entry} size={20} /></h2>
        <span>{[entry?.sourceLabel, gear ? `CTP ${gear.label}` : ''].filter(Boolean).join(' · ')}</span>
      </div>
      <span className={styles.status} data-tone={group.status}>{statusText}</span>
    </header>

    <section className={styles.block} aria-labelledby="tier-request-ladder">
      <div className={styles.blockTitle}>
        <h3 id="tier-request-ladder">요청한 티어</h3>
        <span>{fromTitle ? `현재 ${tierShort(fromTitle)}` : '보드 미등록'} · {group.votes.length}명 · {group.targets.map((target) => `${tierShort(titleOf(target))} ${group.tally[target]}`).join(' / ')}</span>
      </div>
      <div className={styles.ladder} style={{ '--columns': ladder.length } as CSSProperties}>
        {ladder.map((row) => {
          const votes = group.tally[row.tier] ?? 0;
          return <div key={`bar-${row.tier}`} className={styles.barCell} style={toneStyle(row.title)}>
            {votes ? <b>{votes}명</b> : null}
            <span className={styles.bar} style={{ height: votes ? `${Math.round(14 + 62 * votes / maxVotes) / 16}rem` : 0 }} />
          </div>;
        })}
        {showArrow ? <div className={styles.arrow} aria-hidden="true" data-dir={pickIndex < fromIndex ? 'up' : 'down'}
          style={{ gridColumn: `${Math.min(fromIndex, pickIndex) + 1} / ${Math.max(fromIndex, pickIndex) + 2}`, '--inset': `calc(100% / ${2 * span})`,
            '--from': toneOf(fromTitle)[0], '--to': toneOf(pickTitle)[0] } as CSSProperties}>
          <span className={styles.arrowHead} /><span className={styles.arrowLine} /><span className={styles.arrowDot} />
        </div> : <div className={styles.arrowSpacer} aria-hidden="true" />}
        {ladder.map((row) => {
          const isFrom = row.tier === group.from;
          const isPick = row.tier === pick;
          const votes = group.tally[row.tier] ?? 0;
          const step = tierStep(rank, group.from, row.tier);
          return <div key={`tier-${row.tier}`} className={styles.rung} style={toneStyle(row.title)} data-from={isFrom || undefined} data-pick={isPick || undefined}
            data-voted={votes > 0 || undefined}>
            <span className={styles.rungPill} data-long={tierShort(row.title).length > 2 || undefined} title={row.title}>{tierShort(row.title)}</span>
            <small data-kind={isFrom ? 'from' : step.kind}>{isFrom ? '현재' : isPick ? (group.from ? tierStepText(step) : '추가') : ''}</small>
          </div>;
        })}
      </div>
    </section>

    <section className={styles.effect} aria-label="반영 미리보기">
      <div className={styles.previewCol}>
        <h3>반영하면</h3>
        {preview.map(({ row, add }) => {
          const already = add && row.entries.some((item) => item.key === group.entityId);
          const count = row.entries.length;
          const faces = row.entries.slice(0, 15);
          return <div key={row.tier} className={styles.previewRow} style={toneStyle(row.title)}>
            <span className={styles.previewTier}><TierPill title={row.title} size="md" /><small>{already ? count : add ? `${count} → ${count + 1}` : `${count} → ${count - 1}`}</small></span>
            <span className={styles.previewFaces}>
              {faces.map((item) => <Face key={item.key} entry={item} size={30} dim={!add && item.key === group.entityId} added={already && item.key === group.entityId} />)}
              {row.entries.length > faces.length ? <span className={styles.more}>+{row.entries.length - faces.length}</span> : null}
              {add && !already ? <Face entry={entry} size={30} added /> : null}
            </span>
          </div>;
        })}
      </div>
      <div className={styles.contextCol}>
        <div><h3>버전별</h3><span className={styles.history}>
          {history.length ? history.map((item) => <span key={item.version}><small>v{item.version}</small><TierPill title={item.title} /></span>) : <span className={styles.muted}>미등록</span>}
        </span></div>
        <div><h3>다른 보드</h3>
          {others.map((board) => {
            const title = entry?.catalogId ? board.lookup.get(entry.catalogId) : undefined;
            return <span key={board.label} className={styles.otherRow}>{board.label}{title ? <TierPill title={title} /> : <span className={styles.pill} data-variant="plain">—</span>}</span>;
          })}
        </div>
      </div>
    </section>

    <section className={styles.block} aria-labelledby="tier-request-reasons">
      <h3 id="tier-request-reasons" className={styles.subTitle}>요청 이유</h3>
      {group.targets.map((target) => {
        const step = tierStep(rank, group.from, target);
        return <div key={target} className={styles.reasonGroup}>
          <span className={styles.reasonTier}><TierPill title={titleOf(target)} size="md" /><small data-kind={step.kind}>{group.from ? tierStepText(step) : '신규'}</small></span>
          <ul>{group.votes.filter((vote) => vote.to === target).map((vote) => <li key={vote.proposalId}>
            <Avatar id={vote.createdBy} name={nameOf(vote.createdBy)} size="md" />
            <span><strong>{nameOf(vote.createdBy)}</strong><span>{vote.reason}</span></span>
            <small>{relativeTime(vote.createdAt)}</small>
          </li>)}</ul>
        </div>;
      })}
    </section>

    {group.status === 'pending' && canReview ? <section className={styles.process} aria-label="처리">
      <div className={styles.processRow}><span>반영할 티어</span>
        {group.targets.map((target) => <button key={target} type="button" className={styles.choice} aria-pressed={target === pick} onClick={() => onChoice(target)}>
          <TierPill title={titleOf(target)} size="md" />{group.from ? tierStepText(tierStep(rank, group.from, target)) || '유지' : '추가'} · {group.tally[target]}명
        </button>)}
      </div>
      <div className={styles.processRow}><span>답변</span>
        {tierRequestReplies.map((label) => <button key={label} type="button" className={styles.replyChip} aria-pressed={reply === label} onClick={() => onReply(reply === label ? '' : label)}>{label}</button>)}
      </div>
      <div className={styles.processActions}>
        <span>{group.votes.length > 1 ? `같은 캐릭터 요청 ${group.votes.length}건 함께 처리 · 요청자 알림` : '요청자 알림'}</span>
        <button type="button" className={styles.reject} disabled={!reply} onClick={() => onReview('rejected', pick)}>반려</button>
        <button type="button" className={styles.accept} onClick={() => onReview('accepted', pick)}><Layers3 size={16} aria-hidden="true" />v{nextVersion}에 {tierShort(pickTitle)}로 담기</button>
      </div>
    </section> : group.status !== 'pending' ? <section className={styles.result} data-tone={group.status} aria-label="처리 결과">
      <strong>{group.status === 'accepted' ? `${fromTitle ? tierShort(fromTitle) : '신규'} → ${tierShort(pickTitle)} · ${statusText}` : '반려됨 · 요청자에게 답변 전달'}</strong>
      <span>답변 · {group.votes.find((vote) => vote.reply)?.reply || '없음'}</span>
    </section> : <p className={styles.readOnly}>반영·반려 · 발행 권한 필요</p>}
    {pickStep.kind === 'same' && group.status === 'pending' ? <p className={styles.readOnly}>요청 티어 = 현재 티어</p> : null}
  </article>;
}

function BundleDetail({ bundle, lookup, titleOf, rank, nameOf, canReview, reply, onReply, onReview }: {
  bundle: TierRequestBundle; lookup: Lookup; titleOf: (id?: string) => string | undefined; rank: (id?: string) => number; nameOf: (id?: string) => string;
  canReview: boolean; reply: string; onReply: (value: string) => void; onReview: (status: 'accepted' | 'rejected') => void;
}) {
  const author = nameOf(bundle.proposal.createdBy);
  return <article className={styles.detail} aria-labelledby="tier-bundle-title">
    <header className={styles.detailHead}>
      <Avatar id={bundle.proposal.createdBy} name={author} size="md" />
      <div className={styles.headCopy}><h2 id="tier-bundle-title">{author} 묶음 제안</h2><span>{relativeTime(bundle.proposal.createdAt)} · {bundle.changes.length}명</span></div>
      <span className={styles.status} data-tone={bundle.status}>{statusLook[bundle.status].label}</span>
    </header>
    <section className={styles.block}><p className={styles.bundleNote}>{tierRequestReason(bundle.proposal.message)}</p>
      <ul className={styles.bundleList}>{bundle.changes.map((change) => {
        const entry = lookup.entries.get(change.entityId);
        const step = change.to ? tierStep(rank, change.from, change.to) : undefined;
        return <li key={change.entityId}><Face entry={entry} size={36} /><strong>{entry?.displayName ?? change.entityId}</strong>
          <span className={styles.itemMove}><TierPill title={titleOf(change.from)} variant="ring" /><ArrowRight size={12} aria-hidden="true" />
            {change.to === null ? <span className={styles.pill} data-variant="plain">제외</span> : <TierPill title={titleOf(change.to)} />}
            {step && (step.kind === 'up' || step.kind === 'down') ? <span className={styles.step} data-kind={step.kind}>{tierStepText(step)}</span> : null}
          </span></li>;
      })}</ul>
    </section>
    {bundle.status === 'pending' && canReview ? <section className={styles.process} aria-label="처리">
      <div className={styles.processRow}><span>답변</span>
        {tierRequestReplies.map((label) => <button key={label} type="button" className={styles.replyChip} aria-pressed={reply === label} onClick={() => onReply(reply === label ? '' : label)}>{label}</button>)}
      </div>
      <div className={styles.processActions}><span>제안 전체 반영 · 초안 변경 시 다시 불러오기 필요</span>
        <button type="button" className={styles.reject} disabled={!reply} onClick={() => onReview('rejected')}>반려</button>
        <button type="button" className={styles.accept} onClick={() => onReview('accepted')}><Layers3 size={16} aria-hidden="true" />초안에 담기</button>
      </div>
    </section> : bundle.status !== 'pending' ? <section className={styles.result} data-tone={bundle.status}><strong>{statusLook[bundle.status].label}</strong><span>답변 · {bundle.proposal.reviewMessage || '없음'}</span></section> : null}
  </article>;
}

export function TierRequestDialog({ workspace, mode, entry, rows, entities, proposals, mine, version, onSent, onClose }: {
  workspace: CollaborativeWorkspace; mode: TierListMode; entry: EditableTierEntry; rows: EditableTierRow[]; entities: ContentEntity[];
  proposals: ContentProposal[]; mine: ContentProposal[]; version?: number; onSent: () => void; onClose: () => void;
}) {
  const dialogRef = useModalDialog();
  const rank = useMemo(() => tierRankOf(entities), [entities]);
  const currentIndex = rows.findIndex((row) => row.tier === entry.tier);
  const [to, setTo] = useState(() => rows[currentIndex > 0 ? currentIndex - 1 : currentIndex + 1]?.tier ?? entry.tier);
  const [chips, setChips] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentAt, setSentAt] = useState<number>();
  const entity = entities.find((item) => !item.deleted && item.id === entry.key);
  const baseId = workspace.document.publishedReleaseId;
  const votes = useMemo(() => pendingTierVotes(proposals, entry.key), [entry.key, proposals]);
  const reason = joinTierReasons(chips, note);
  const titleOf = (tierId?: string) => rows.find((row) => row.tier === tierId)?.title ?? tierId;
  const step = tierStep(rank, entry.tier, to);
  const joining = votes.get(to)?.length ?? 0;
  const lookup = useMemo(() => entryLookup(entities, payloadEntities(entities, mine.filter(isSingleTierRequest).map((item) => ({ id: item.changes[0].id, payload: item.changes[0].payload })))), [entities, mine]);
  const myRequests = mine.filter(isSingleTierRequest).sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
  const counts = (['pending', 'accepted', 'rejected'] as const).map((status) => ({ status, count: myRequests.filter((item) => item.status === status).length }));
  const current = useMemo(() => new Map(entities.filter((item) => !item.deleted && item.payload.type === 'tier-entry').map((item) => [item.id, String(item.payload.tierId)])), [entities]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!entity || !baseId || to === entity.payload.tierId || busy || !reason || sentAt) return;
    const target = entities.filter((item) => !item.deleted && item.payload.type === 'tier-entry' && item.payload.tierId === to);
    const position = Math.max(0, ...target.map((item) => Number(item.payload.position) || 0)) + 1024;
    const proposal = entities.map((item) => item === entity ? { ...item, payload: { ...item.payload, tierId: to, position } } : item);
    setBusy(true); setError('');
    try { await workspace.submitProposal(tierRequestMessage(entry.displayName, reason), proposal, baseId); setSentAt(Date.now()); onSent(); }
    catch (cause) { setError(contentError(cause)); }
    finally { setBusy(false); }
  };
  const close = () => { if (!busy) onClose(); };

  return <dialog ref={dialogRef} className={styles.sendDialog} aria-labelledby="tier-request-entry-title" onCancel={(event) => { event.preventDefault(); close(); }}>
    <div className={styles.sendGrid}>
      <form className={styles.sendCard} onSubmit={submit}>
        <header className={styles.sendHead}>
          <Face entry={entry} size={48} />
          <div><h2 id="tier-request-entry-title">{entry.displayName} 티어 변경 요청</h2><span>{modeLabels[mode]} · 공용 v{version ?? '—'} 기준</span></div>
          <button type="button" className={styles.close} aria-label="닫기" disabled={busy} onClick={close}><X size={18} /></button>
        </header>
        <div className={styles.sendSection}>
          <h3>옮길 티어</h3>
          <div className={styles.tierOptions} role="group" aria-label="옮길 티어">
            {rows.map((row) => {
              const isCurrent = row.tier === entry.tier;
              const tierVotes = votes.get(row.tier) ?? [];
              const rowStep = tierStep(rank, entry.tier, row.tier);
              return <button key={row.tier} type="button" className={styles.tierOption} aria-pressed={!isCurrent && row.tier === to} disabled={isCurrent || Boolean(sentAt)}
                data-current={isCurrent || undefined} style={toneStyle(row.title)} onClick={() => setTo(row.tier)}
                aria-label={`${row.title ?? row.tier}${isCurrent ? ' · 현재' : ''}${tierVotes.length ? ` · ${tierVotes.length}명 요청 중` : ''}`}>
                <span className={styles.optionPill} data-long={tierShort(row.title).length > 2 || undefined}>{tierShort(row.title)}</span>
                <span className={styles.optionStep}><b data-kind={rowStep.kind}>{tierStepText(rowStep)}</b>{isCurrent ? <em>현재</em> : null}</span>
                {tierVotes.length ? <span className={styles.optionVotes}><Users size={14} aria-hidden="true" />{tierVotes.length}명 요청 중</span> : null}
              </button>;
            })}
          </div>
        </div>
        {joining && !sentAt ? <p className={styles.joinNote}><Users size={15} aria-hidden="true" />{tierShort(titleOf(to))} 요청 {joining}명 대기 중 → 보내면 같은 요청에 합쳐짐</p> : null}
        <div className={styles.sendSection}>
          <h3>이유</h3>
          <div className={styles.reasonChips} role="group" aria-label="이유 빠른 선택">
            {tierRequestReasons(mode).map((label) => <button key={label} type="button" className={styles.replyChip} aria-pressed={chips.includes(label)} disabled={Boolean(sentAt)}
              onClick={() => setChips((value) => value.includes(label) ? value.filter((item) => item !== label) : [...value, label])}>{label}</button>)}
          </div>
          <textarea aria-label="요청 이유" rows={3} maxLength={600} value={note} disabled={Boolean(sentAt)} placeholder="근거 한 줄 · 예: 월보 솔로 딜 상위권" onChange={(event) => setNote(event.target.value)} />
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
        </div>
        <footer className={styles.sendFoot}>
          <span className={styles.itemMove}><TierPill title={titleOf(entry.tier)} variant="ring" size="md" /><ArrowRight size={13} aria-hidden="true" /><TierPill title={titleOf(to)} size="md" />
            {step.kind === 'up' || step.kind === 'down' ? <span className={styles.step} data-kind={step.kind}>{tierStepText(step)}</span> : null}</span>
          <button type="submit" className={styles.accept} disabled={!entity || !baseId || to === entry.tier || busy || !reason || Boolean(sentAt)}><Send size={15} aria-hidden="true" />{sentAt ? '보냄' : busy ? '보내는 중' : '요청 보내기'}</button>
        </footer>
      </form>

      <section className={styles.mineCard} aria-labelledby="tier-request-mine">
        <header><h2 id="tier-request-mine">내 요청</h2><span>{counts.map(({ status, count }) => <span key={status} className={styles.status} data-tone={status}>{statusLook[status].label} {count}</span>)}</span></header>
        {myRequests.length ? <ol>{myRequests.map((item) => {
          const change = item.changes[0];
          const target = lookup.entries.get(change.id);
          const fresh = sentAt !== undefined && Date.parse(item.createdAt) >= sentAt - 60000 && change.id === entry.key;
          return <li key={item.id} data-fresh={fresh || undefined}>
            <Face entry={target} size={40} />
            <div>
              <span className={styles.mineHead}><strong>{target?.displayName ?? change.id}</strong>
                <TierPill title={lookup.titles.get(current.get(change.id) ?? '')} variant="ring" /><ArrowRight size={11} aria-hidden="true" /><TierPill title={lookup.titles.get(String(change.payload?.tierId))} />
                <span className={styles.status} data-tone={item.status}>{statusLook[item.status].label}</span></span>
              <span className={styles.mineReason}>{tierRequestReason(item.message)}</span>
              {item.reviewMessage ? <span className={styles.mineReply}><b>답변</b>{item.reviewMessage}</span> : null}
              <small>{relativeTime(item.createdAt)}</small>
            </div>
          </li>;
        })}</ol> : <p className={styles.empty}>보낸 요청 없음</p>}
      </section>
    </div>
  </dialog>;
}
