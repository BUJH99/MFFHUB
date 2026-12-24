'use client';

import { getAccountScope, hasScopedAccountValue, isCurrentAccountScope, subscribeAccountData } from '@/lib/accountStorage';
import { getScopedAccessToken } from '@/lib/personalDataScope';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CardSelect } from '@/components/ui/CardSelect';
import { ArrowLeft, ChevronLeft, ChevronRight, Inbox, PenLine, Pin, Search, Trash2, UserRound, X } from 'lucide-react';
import { readAppProfile, type AppProfile } from '@/lib/auth';
import { hasSupabaseConfig, supabase } from '@/lib/supabase';
import { isLocalAdmin } from '@/lib/localAdmin';
import { localAdminProfile, localEditorProfile } from '@/lib/localAdminProfiles';
import { useModalDialog } from '@/lib/useModalDialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  type BoardCategory,
  type BoardPost,
  type BoardRow,
  boardStorageKey,
  categories,
  normalizeCategory,
  getCategoryMeta,
  normalizePost,
  readLocalPosts,
  writeLocalPosts,
  createLocalId,
  formatDate,
} from '@/lib/boardPosts';
import styles from './BoardSection.module.css';

const filters = ['notice', 'strategy', 'question', 'general'] as const;
const compactBoardQuery = '(max-width: 900px)';
const postsPerPage = 10;

function Composer({ category, title, body, busy, status, onCategory, onTitle, onBody, onSubmit, onClose }: {
  category: BoardCategory; title: string; body: string; busy: boolean; status: string;
  onCategory: (category: BoardCategory) => void; onTitle: (title: string) => void; onBody: (body: string) => void;
  onSubmit: () => void; onClose: () => void;
}) {
  const dialogRef = useModalDialog({ initialFocus: '#board-post-title' });
  return <dialog ref={dialogRef} className={styles.composer} aria-labelledby="board-compose-heading"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className={styles.dialogHeading}><h2 id="board-compose-heading">글쓰기</h2><button type="button" aria-label="글쓰기 닫기" disabled={busy} onClick={onClose}><X size={20} aria-hidden="true" /></button></div>
    {!hasSupabaseConfig ? <p className={styles.localNote}>이 브라우저에만 저장</p> : null}
    <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <div className={styles.composerField}><span>분류</span><CardSelect variant="box" label="분류" value={category} disabled={busy} options={categories.map((item) => ({ value: item.value, label: item.label }))} onChange={(value) => onCategory(normalizeCategory(value))} /></div>
      <label>제목<input id="board-post-title" value={title} maxLength={120} onChange={(event) => onTitle(event.currentTarget.value)} disabled={busy} required /></label>
      <label>내용<textarea value={body} maxLength={10000} onChange={(event) => onBody(event.currentTarget.value)} disabled={busy} required /></label>
      {status ? <p role="status" className={styles.formStatus}>{status}</p> : null}
      <div className={styles.dialogActions}><button type="button" className={styles.secondary} disabled={busy} onClick={onClose}>취소</button><button type="submit" className={styles.primary} disabled={busy}>{busy ? '등록 중…' : '게시글 등록'}</button></div>
    </form>
  </dialog>;
}

function MobileReader({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const dialogRef = useModalDialog({ initialFocus: '[data-board-back]', lockScroll: false, restoreFocusPreventScroll: true });
  return (
    <dialog ref={dialogRef} className={styles.readerDialog} aria-labelledby="board-reader-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className={styles.readerNav}>
        <button type="button" data-board-back onClick={onClose}><ArrowLeft size={17} aria-hidden="true" />목록으로</button>
      </div>
      {children}
    </dialog>
  );
}

export function BoardSection() {
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [posts, setPosts] = useState<BoardPost[]>([]);
  const [category, setCategory] = useState<BoardCategory>('general');
  const [filter, setFilter] = useState<BoardCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BoardPost | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  const [page, setPage] = useState(0);
  const [compact, setCompact] = useState(false);
  const [mobileReading, setMobileReading] = useState(false);

  const canWrite = !hasSupabaseConfig || Boolean(profile);

  const loadPosts = async () => {
    const owner = getAccountScope();
    if (!supabase) {
      if (isLocalAdmin()) {
        setProfile(localAdminProfile);
        if (!hasScopedAccountValue(boardStorageKey, owner)) {
          const createdAt = localEditorProfile.createdAt ?? new Date().toISOString();
          writeLocalPosts([{ id: 'local-editor-example', userId: localEditorProfile.userId, authorNickname: localEditorProfile.nickname,
            category: 'general', title: '테스트 회원이 작성한 게시글', body: '관리자 게시글 삭제 기능을 점검하기 위한 글입니다.', isPinned: false, createdAt, updatedAt: createdAt }]);
        }
      }
      const loadedPosts = readLocalPosts();
      setPosts(loadedPosts);
      return loadedPosts;
    }

    const { data: userData } = await supabase.auth.getUser();
    if (userData.user) {
      setProfile(await readAppProfile(userData.user.id));
    } else {
      setProfile(null);
    }

    const { data, error } = await supabase
      .from('board_posts')
      .select('id, user_id, author_nickname, category, title, body, is_pinned, created_at, updated_at')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;
    const loadedPosts = (data ?? []).map((row) => normalizePost(row as BoardRow)).filter((post): post is BoardPost => Boolean(post));
    if (isCurrentAccountScope(owner)) setPosts(loadedPosts);
    return loadedPosts;
  };

  useEffect(() => {
    const refresh = async () => {
      try {
        await loadPosts();
        setLoadFailed(false);
      } catch {
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    };
    void refresh();
    return subscribeAccountData([boardStorageKey], () => { void refresh(); });
  }, []);

  useEffect(() => {
    const media = window.matchMedia(compactBoardQuery);
    const update = () => {
      setCompact(media.matches);
      if (!media.matches) setMobileReading(false);
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const visiblePosts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return posts.filter((post) => {
      const matchesFilter = filter === 'all' || post.category === filter;
      const matchesOwner = !onlyMine || (!hasSupabaseConfig || post.userId === profile?.userId);
      const matchesQuery = !normalizedQuery
        || post.title.toLowerCase().includes(normalizedQuery)
        || post.body.toLowerCase().includes(normalizedQuery)
        || post.authorNickname.toLowerCase().includes(normalizedQuery);
      return matchesFilter && matchesQuery && matchesOwner;
    }).sort((left, right) => Number(right.isPinned) - Number(left.isPinned) || right.createdAt.localeCompare(left.createdAt));
  }, [filter, posts, query, onlyMine, profile]);
  const pageCount = Math.max(1, Math.ceil(visiblePosts.length / postsPerPage));
  const currentPage = Math.min(page, pageCount - 1);
  const pagePosts = visiblePosts.slice(currentPage * postsPerPage, (currentPage + 1) * postsPerPage);
  const selectedPost = pagePosts.find((post) => post.id === selectedId) ?? pagePosts[0];
  const openComposer = () => {
    if (filter !== 'all') setCategory(filter);
    setStatus('');
    setComposerOpen(true);
  };
  const selectPost = (id: string) => {
    setSelectedId(id);
    if (compact) setMobileReading(true);
  };

  const submitPost = async () => {
    const owner = getAccountScope();
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (!trimmedTitle || !trimmedBody) {
      setStatus('제목과 내용 입력 필요');
      return;
    }

    setBusy(true);
    try {
      let submittedPostId: string | null = null;
      if (supabase) {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) throw new Error('로그인 필요');
        if (!isCurrentAccountScope(owner) || userData.user.id !== owner.userId) return;
        const userId = userData.user.id;
        const token = await getScopedAccessToken(owner);

        const author = profile?.nickname ?? 'Agent';
        const { error } = await supabase.from('board_posts').insert({
          user_id: userId,
          author_nickname: author,
          category,
          title: trimmedTitle,
          body: trimmedBody,
        }).setHeader('Authorization', `Bearer ${token}`);
        if (error) throw error;
        if (!isCurrentAccountScope(owner)) return;
        const loadedPosts = await loadPosts();
        submittedPostId = loadedPosts.filter((post) => post.userId === userId && post.title === trimmedTitle && post.body === trimmedBody)
          .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0]?.id ?? null;
      } else {
        const now = new Date().toISOString();
        const nextPost: BoardPost = {
          id: createLocalId(),
          userId: profile?.userId ?? 'local-user',
          authorNickname: profile?.nickname ?? 'LOCAL',
          category,
          title: trimmedTitle,
          body: trimmedBody,
          isPinned: false,
          createdAt: now,
          updatedAt: now,
        };
        const nextPosts = [nextPost, ...readLocalPosts()];
        writeLocalPosts(nextPosts);
        setPosts(nextPosts);
        submittedPostId = nextPost.id;
      }

      setTitle('');
      setBody('');
      setStatus('등록 완료');
      setComposerOpen(false);
      setFilter('all');
      setOnlyMine(false);
      setQuery('');
      setPage(0);
      setSelectedId(submittedPostId);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '등록 실패');
    } finally {
      setBusy(false);
    }
  };

  const deletePost = async (post: BoardPost) => {
    const owner = getAccountScope();
    setBusy(true);
    try {
      if (supabase) {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) throw new Error('로그인 필요');
        if (!isCurrentAccountScope(owner) || userData.user.id !== owner.userId) return;
        const token = await getScopedAccessToken(owner);

        const { error } = await supabase.from('board_posts').delete().eq('id', post.id).setHeader('Authorization', `Bearer ${token}`);
        if (error) throw error;
        if (!isCurrentAccountScope(owner)) return;
        await loadPosts();
      } else {
        const nextPosts = readLocalPosts().filter((item) => item.id !== post.id);
        writeLocalPosts(nextPosts);
        setPosts(nextPosts);
      }
      if (selectedId === post.id) {
        setSelectedId(null);
        setMobileReading(false);
      }
      setStatus('삭제 완료');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '삭제 실패');
    } finally {
      setBusy(false);
    }
  };

  const reader = selectedPost ? (
    <article key={selectedPost.id} className={styles.reader} aria-label="선택한 게시글" data-testid="board-post-reader">
      <span className={styles.category} data-category={selectedPost.category}>
        {selectedPost.isPinned ? <Pin size={12} aria-label="고정된 글" /> : null}
        {getCategoryMeta(selectedPost.category).label}
      </span>
      <h3 id="board-reader-title">{selectedPost.title}</h3>
      <div className={styles.readerMeta}>
        <span>{selectedPost.authorNickname}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={selectedPost.createdAt}>{formatDate(selectedPost.createdAt, true)}</time>
        {profile?.userId === selectedPost.userId || !hasSupabaseConfig ? (
          <button type="button" className={styles.deleteButton} disabled={busy} onClick={() => setPendingDelete(selectedPost)} aria-label={`${selectedPost.title} 삭제`} title="삭제">
            <Trash2 size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <p className={styles.postBody}>{selectedPost.body}</p>
    </article>
  ) : null;

  return (
    <section className={styles.board} data-testid="board-section" aria-label="게시판">
      <header className={styles.heading}>
        <h2>게시판</h2>
        <div className={styles.writeAction}>
          {!canWrite ? <span className={styles.loginNote}>로그인 후 글쓰기</span> : null}
          <button type="button" className={styles.primary} disabled={!canWrite} onClick={openComposer}><PenLine size={16} aria-hidden="true" />글쓰기</button>
        </div>
      </header>
      <div className={styles.toolbar}>
        <div className={styles.tabs} role="group" aria-label="게시글 분류">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => { setFilter('all'); setPage(0); }}>전체</button>
          {filters.map((item) => (
            <button type="button" key={item} aria-pressed={filter === item} onClick={() => { setFilter(item); setPage(0); }}>{getCategoryMeta(item).label}</button>
          ))}
        </div>
        <div className={styles.searchTools}>
          <div className={styles.search}>
            <Search size={17} aria-hidden="true" />
            <input type="search" aria-label="게시글 검색" value={query} onChange={(event) => { setQuery(event.currentTarget.value); setPage(0); }} placeholder="게시글 검색" />
            {query ? <button type="button" aria-label="검색어 지우기" onClick={() => { setQuery(''); setPage(0); }}><X size={15} aria-hidden="true" /></button> : null}
          </div>
          <button type="button" aria-pressed={onlyMine} className={styles.mineToggle} onClick={() => { setOnlyMine((current) => !current); setPage(0); }}>
            <UserRound size={17} aria-hidden="true" />내 글만
          </button>
        </div>
      </div>
      {status && !composerOpen ? <p className={styles.status} role="status">{status}</p> : null}
      {loadFailed && pagePosts.length ? <p className={styles.status} role="status">게시글을 새로 불러오기 실패</p> : null}
      <div className={styles.layout} data-reader={Boolean(reader && !compact)}>
        <div className={styles.listPane} aria-busy={loading}>
          <div className={styles.listHeading} aria-hidden="true"><span>분류</span><span>제목</span><span>작성자</span><span>작성일</span></div>
          {pagePosts.length ? (
            <ul className={styles.list} aria-label="게시글 목록" role="list">
              {pagePosts.map((post) => (
                <li key={post.id}>
                  <button type="button" className={styles.postRow} aria-pressed={compact ? undefined : selectedPost?.id === post.id}
                    aria-haspopup={compact ? 'dialog' : undefined} onClick={() => selectPost(post.id)}>
                    <span className={styles.category} data-category={post.category}>{getCategoryMeta(post.category).label}</span>
                    <span className={styles.postTitle} title={post.title}>
                      {post.isPinned ? <Pin size={13} aria-label="고정된 글" /> : null}
                      <span>{post.title}</span>
                    </span>
                    <span className={styles.author}>{post.authorNickname}</span>
                    <time className={styles.postDate} dateTime={post.createdAt}>{formatDate(post.createdAt)}</time>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.empty}>
              {!loading ? <Inbox size={23} aria-hidden="true" /> : null}
              <p role="status">{loading ? '게시글을 불러오는 중' : loadFailed ? '게시글 불러오기 실패' : filter !== 'all' || query.trim() || onlyMine ? '조건에 맞는 글 없음' : '아직 게시글 없음'}</p>
            </div>
          )}
          {pageCount > 1 ? (
            <nav className={styles.pagination} aria-label="게시글 페이지">
              <button type="button" aria-label="이전 게시글 페이지" disabled={currentPage === 0} onClick={() => { setPage(currentPage - 1); setSelectedId(null); }}><ChevronLeft size={17} aria-hidden="true" /></button>
              <span>{currentPage + 1} / {pageCount}</span>
              <button type="button" aria-label="다음 게시글 페이지" disabled={currentPage === pageCount - 1} onClick={() => { setPage(currentPage + 1); setSelectedId(null); }}><ChevronRight size={17} aria-hidden="true" /></button>
            </nav>
          ) : null}
        </div>
        {!compact && reader ? <div className={styles.readerPane}>{reader}</div> : null}
      </div>
      {compact && mobileReading && reader ? <MobileReader onClose={() => setMobileReading(false)}>{reader}</MobileReader> : null}
      {composerOpen ? <Composer category={category} title={title} body={body} busy={busy} status={status} onCategory={setCategory} onTitle={setTitle} onBody={setBody} onSubmit={() => void submitPost()} onClose={() => setComposerOpen(false)} /> : null}
      {pendingDelete ? <ConfirmDialog titleId="board-delete-title" title="게시글 삭제" description={`「${pendingDelete.title}」을 삭제하면 되돌릴 수 없음`} confirmLabel="삭제" classNames={{ dialog: styles.confirmDialog, actions: styles.dialogActions, cancel: styles.secondary, confirm: styles.danger, error: styles.status }} onConfirm={() => void deletePost(pendingDelete)} onClose={() => setPendingDelete(null)} /> : null}
    </section>
  );
}
