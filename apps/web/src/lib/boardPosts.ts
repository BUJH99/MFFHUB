import { accountStorage } from '@/lib/accountStorage';
import { readStoredList } from './browserStorage';
import { isRecord, stringOr } from './valueGuards';
export type BoardCategory = 'general' | 'strategy' | 'question' | 'notice';

export type BoardPost = {
  id: string;
  userId: string;
  authorNickname: string;
  category: BoardCategory;
  title: string;
  body: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BoardRow = {
  id?: string | null;
  user_id?: string | null;
  author_nickname?: string | null;
  category?: string | null;
  title?: string | null;
  body?: string | null;
  is_pinned?: boolean | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export const boardStorageKey = 'mff-data-hub:board-posts:v1';

export const categories: Array<{ value: BoardCategory; label: string; badgeClass: string; filterClass: string; accentClass: string }> = [
  {
    value: 'general',
    label: '자유',
    badgeClass: 'bg-slate-100 text-slate-700 ring-slate-200',
    filterClass: 'bg-slate-950 text-white',
    accentClass: 'border-l-slate-300',
  },
  {
    value: 'strategy',
    label: '공략',
    badgeClass: 'bg-blue-50 text-blue-700 ring-blue-100',
    filterClass: 'bg-blue-600 text-white',
    accentClass: 'border-l-blue-500',
  },
  {
    value: 'question',
    label: '질문',
    badgeClass: 'bg-violet-50 text-violet-700 ring-violet-100',
    filterClass: 'bg-violet-600 text-white',
    accentClass: 'border-l-violet-500',
  },
  {
    value: 'notice',
    label: '공지',
    badgeClass: 'bg-amber-50 text-amber-700 ring-amber-100',
    filterClass: 'bg-amber-500 text-white',
    accentClass: 'border-l-amber-500',
  },
];

export function normalizeCategory(value: unknown): BoardCategory {
  return categories.some((category) => category.value === value) ? value as BoardCategory : 'general';
}

export function getCategoryMeta(value: BoardCategory) {
  return categories.find((category) => category.value === value) ?? categories[0];
}

export function normalizePost(row: unknown): BoardPost | null {
  if (!isRecord(row) || typeof row.id !== 'string' || !row.id
    || typeof row.title !== 'string' || !row.title || typeof row.body !== 'string' || !row.body) return null;
  const createdAt = stringOr(row.created_at ?? row.createdAt, new Date().toISOString());

  return {
    id: row.id,
    userId: stringOr(row.user_id ?? row.userId, 'local-user'),
    authorNickname: stringOr(row.author_nickname ?? row.authorNickname, 'Agent'),
    category: normalizeCategory(row.category),
    title: row.title,
    body: row.body,
    isPinned: Boolean(row.is_pinned ?? row.isPinned),
    createdAt,
    updatedAt: stringOr(row.updated_at ?? row.updatedAt, createdAt),
  };
}

export function readLocalPosts() {
  return readStoredList(boardStorageKey, normalizePost);
}

export function writeLocalPosts(posts: BoardPost[]) {
  accountStorage.setItem(boardStorageKey, JSON.stringify(posts));
}

export function createLocalId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `local-${Date.now()}`;
}

export function formatDate(value: string, includeYear = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return includeYear ? `${date.getFullYear()}.${month}.${day}` : `${month}.${day}`;
}
