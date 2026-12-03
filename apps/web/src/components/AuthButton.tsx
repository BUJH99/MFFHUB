'use client';

import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import type { Session, User } from '@supabase/supabase-js';
import { AlertTriangle, ArrowLeftRight, BadgeCheck, Eye, EyeOff, KeyRound, Loader2, LockKeyhole, LogIn, LogOut, Mail, Save, ShieldCheck, UserRound, UserPlus, X } from 'lucide-react';
import { clearAccountConnection, connectAccount, getConnectedAccount, switchConnectedAccount } from '@/lib/accountSwitch';
import {
  authCompletionPath,
  createProfileFallback,
  ensureAppProfile,
  formatAuthError,
  normalizeAuthEmail,
  normalizeLoginId,
  signInEmail,
  updateAppProfile,
  validateContactEmail,
  validateLoginId,
  validatePassword,
  validateSignupCode,
  type AppProfile,
} from '@/lib/auth';
import { hasSupabaseConfig, supabase } from '@/lib/supabase';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import styles from './AuthButton.module.css';

type AuthMode = 'login' | 'signup' | 'recover' | 'profile';
type AuthDraft = {
  loginId: string;
  email: string;
  password: string;
  nickname: string;
  newPassword: string;
  signupCode: string;
};

const emptyDraft: AuthDraft = {
  loginId: '',
  email: '',
  password: '',
  nickname: '',
  newPassword: '',
  signupCode: '',
};

function ModalShell({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useModalDialog({ initialFocus: '[data-auth-heading]', restoreFocusPreventScroll: true });
  const titleId = useId();
  const descriptionId = useId();

  return (
    <dialog
      ref={dialogRef}
      className={styles.modal}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      data-testid="auth-dialog"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (isDialogBackdropClick(event)) onClose(); }}
    >
      <button type="button" aria-label="계정 패널 닫기" onClick={onClose} className={styles.closeButton}>
        <X size={22} strokeWidth={1.7} />
      </button>
      <div className={styles.panel}>
        <header className={styles.intro}>
          <span className={styles.wordmark}>
            <Image src="/brand/mff-auth-wordmark.png" alt="MFF DATA HUB" width={2172} height={724} unoptimized className={styles.wordmarkImage} />
          </span>
          <h2 id={titleId} data-auth-heading tabIndex={-1}>{title}</h2>
          <p id={descriptionId}>{subtitle}</p>
        </header>
        {children}
      </div>
    </dialog>
  );
}

function Field({
  autoComplete,
  icon,
  label,
  placeholder,
  type = 'text',
  value,
  onChange,
  allowReveal = true,
}: {
  autoComplete?: string;
  icon: ReactNode;
  label: string;
  placeholder?: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  allowReveal?: boolean;
}) {
  const inputId = useId();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const canReveal = type === 'password' && allowReveal;

  return (
    <div className={styles.field}>
      <label className={styles.fieldLabel} htmlFor={inputId}>{label}</label>
      <div className={styles.inputFrame}>
        <span className={styles.fieldIcon} aria-hidden="true">{icon}</span>
        <input
          id={inputId}
          autoComplete={autoComplete}
          placeholder={placeholder}
          type={canReveal && passwordVisible ? 'text' : type}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          className={styles.input}
        />
        {canReveal ? (
          <button type="button" className={styles.revealButton} aria-label={`${label} ${passwordVisible ? '숨기기' : '보기'}`} aria-pressed={passwordVisible} aria-controls={inputId} onClick={() => setPasswordVisible((visible) => !visible)}>
            {passwordVisible ? <Eye size={21} strokeWidth={1.7} /> : <EyeOff size={21} strokeWidth={1.7} />}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function AuthTabs({ id, mode, busy, onChange }: { id: string; mode: 'login' | 'signup'; busy: boolean; onChange: (mode: 'login' | 'signup') => void }) {
  return (
    <div className={styles.tabs} role="tablist" aria-label="계정 접속 방식">
      {(['login', 'signup'] as const).map((value) => (
        <button
          key={value}
          id={`${id}-${value}-tab`}
          role="tab"
          type="button"
          aria-selected={mode === value}
          aria-controls={`${id}-${value}-panel`}
          tabIndex={mode === value ? 0 : -1}
          disabled={busy}
          onClick={() => onChange(value)}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const nextMode = event.key === 'Home' ? 'login' : event.key === 'End' ? 'signup' : value === 'login' ? 'signup' : 'login';
            onChange(nextMode);
            event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[id="${id}-${nextMode}-tab"]`)?.focus();
          }}
        >
          {value === 'login' ? '로그인' : '회원가입'}
        </button>
      ))}
    </div>
  );
}

function AuthSubmitButton({ busy, icon, children }: { busy: boolean; icon: ReactNode; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      aria-busy={busy}
      className={styles.submitButton}
    >
      {busy ? <Loader2 size={21} className={styles.spinner} /> : icon}
      {busy ? '처리 중…' : children}
    </button>
  );
}

function AccountSwitchPanel({ session, profile, busy, setBusy, setStatus, onSwitched }: {
  session: Session;
  profile: AppProfile;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  setStatus: (status: string) => void;
  onSwitched: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const connected = getConnectedAccount(session, profile);
  const isAdmin = profile.role === 'admin';
  if (session.user.id !== profile.userId || (!isAdmin && !connected)) return null;

  const addAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = signInEmail(loginId) ? validatePassword(password) : '아이디 또는 이메일을 확인해 주세요.';
    if (validation) { setStatus(validation); return; }
    setBusy(true);
    setStatus('준비됨');
    try {
      await connectAccount(session, loginId, password);
      setLoginId('');
      setAdding(false);
      setStatus('계정 연결 완료');
    } catch (error) {
      setStatus(formatAuthError(error));
    } finally {
      setPassword('');
      setBusy(false);
    }
  };

  const switchAccount = async () => {
    setBusy(true);
    setStatus('전환 중…');
    try {
      await switchConnectedAccount(session);
      onSwitched();
    } catch (error) {
      setStatus(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.switchPanel} aria-label="계정 전환" aria-busy={busy}>
      <div className={styles.switchHeading}>
        <h3><ArrowLeftRight size={17} aria-hidden="true" /> 계정 전환</h3>
        {isAdmin && connected ? <button type="button" className={styles.switchTextButton} disabled={busy} onClick={() => {
          clearAccountConnection();
          setStatus('계정 연결 해제 완료');
        }}>연결 해제</button> : null}
      </div>
      {connected ? (
        <button type="button" className={styles.switchAccountButton} disabled={busy} onClick={switchAccount} aria-label={`${connected.loginId} 계정으로 전환`}>
          <span className={styles.switchAvatar}>{connected.nickname.slice(0, 1).toUpperCase()}</span>
          <span className={styles.switchIdentity}><strong>{connected.nickname}</strong><small>{connected.loginId}</small></span>
          <span className={styles.switchAction}>{busy ? '처리 중…' : '전환'} <ArrowLeftRight size={17} aria-hidden="true" /></span>
        </button>
      ) : adding ? (
        <form className={styles.switchForm} aria-label="일반 계정 로그인" onSubmit={addAccount}>
          <Field icon={<UserRound size={19} />} label="연결할 아이디 또는 이메일" value={loginId} onChange={setLoginId} autoComplete="username" />
          <Field icon={<LockKeyhole size={19} />} label="연결할 비밀번호" value={password} onChange={setPassword} autoComplete="current-password" type="password" />
          <div className={styles.profileActions}>
            <button type="button" className={styles.signOutButton} disabled={busy} onClick={() => { setAdding(false); setLoginId(''); setPassword(''); setStatus('준비됨'); }}>취소</button>
            <AuthSubmitButton busy={busy} icon={<UserPlus size={18} />}>계정 연결</AuthSubmitButton>
          </div>
        </form>
      ) : (
        <button type="button" className={styles.switchAccountButton} disabled={busy} onClick={() => { setAdding(true); setStatus('준비됨'); }}>
          <UserPlus size={19} aria-hidden="true" /> 일반 계정 추가
        </button>
      )}
    </section>
  );
}

type AuthButtonProps = {
  variant?: 'default' | 'splash';
  onSignedIn?: () => void;
};

export function AuthButton({ variant = 'default', onSignedIn }: AuthButtonProps = {}) {
  const authTabsId = useId();
  const currentAuthUser = useRef<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [draft, setDraft] = useState<AuthDraft>(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('준비됨');

  const refreshProfile = useCallback(async (user: User) => {
    try {
      const nextProfile = await ensureAppProfile(user);
      if (currentAuthUser.current !== user.id) return;
      setProfile(nextProfile);
      setDraft((current) => ({ ...current, nickname: nextProfile.nickname }));
    } catch {
      if (currentAuthUser.current !== user.id) return;
      const fallback = createProfileFallback(user);
      setProfile(fallback);
      setDraft((current) => ({ ...current, nickname: fallback.nickname }));
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    let observedAuthEvent = false;

    supabase.auth.getSession().then(({ data }) => {
      if (!active || observedAuthEvent) return;
      currentAuthUser.current = data.session?.user.id ?? null;
      setSession(data.session);
      if (data.session?.user) void refreshProfile(data.session.user);
    }).catch(() => undefined);

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      observedAuthEvent = true;
      if (currentAuthUser.current !== (nextSession?.user.id ?? null)) {
        setProfile(null);
        setDraft(emptyDraft);
      }
      currentAuthUser.current = nextSession?.user.id ?? null;
      setSession(nextSession);
      if (nextSession?.user) {
        setTimeout(() => { if (active) void refreshProfile(nextSession.user); }, 0);
      } else {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      currentAuthUser.current = null;
      listener.subscription.unsubscribe();
    };
  }, [refreshProfile]);

  const openAuth = (nextMode: AuthMode) => {
    if (mode !== nextMode) setDraft((current) => ({ ...current, password: '', signupCode: '' }));
    setMode(nextMode);
    setStatus('준비됨');
    setOpen(true);
  };

  const updateDraft = (patch: Partial<AuthDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setStatus('준비됨');
  };

  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;

    const email = signInEmail(draft.loginId);
    const passwordError = validatePassword(draft.password);
    if (!email || passwordError) {
      setStatus(!email ? '아이디 또는 이메일을 확인해 주세요.' : passwordError ?? '비밀번호를 확인해 주세요.');
      return;
    }

    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: draft.password,
      });
      if (error) throw error;
      if (currentAuthUser.current && currentAuthUser.current !== data.session?.user.id) return;
      currentAuthUser.current = data.session?.user.id ?? null;
      if (data.user) await refreshProfile(data.user);
      setDraft((current) => ({ ...current, password: '' }));
      setStatus('로그인 완료');
      setOpen(false);
      if (data.session) onSignedIn?.();
    } catch (error) {
      setStatus(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const submitSignup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;

    const loginError = validateLoginId(draft.loginId);
    const emailError = validateContactEmail(draft.email);
    const passwordError = validatePassword(draft.password);
    const signupCodeError = validateSignupCode(draft.signupCode);
    const nickname = draft.nickname.trim();
    const validation = emailError ?? loginError ?? passwordError ?? signupCodeError;
    if (validation || !nickname || nickname.length > 40) {
      setStatus(validation ?? '닉네임은 1~40자로 입력해 주세요.');
      return;
    }

    const loginId = normalizeLoginId(draft.loginId);
    setBusy(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: normalizeAuthEmail(draft.email),
        password: draft.password,
        options: {
          emailRedirectTo: new URL(authCompletionPath, window.location.origin).href,
          data: {
            login_id: loginId,
            nickname,
            signup_invite: draft.signupCode.trim(),
          },
        },
      });
      if (error) throw error;
      setStatus('가입 요청 완료. 받은 이메일의 가입 확인 링크를 열어 주세요.');
      setDraft((current) => ({ ...current, password: '', signupCode: '' }));
    } catch (error) {
      const code = (error as {code?: string} | null)?.code;
      setStatus(code === 'unexpected_failure' ? '초대 코드와 이메일, 사용하려는 아이디를 확인해 주세요.' : formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const submitRecovery = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || busy) return;
    const validation = validateContactEmail(draft.email);
    if (validation) { setStatus(validation); return; }

    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizeAuthEmail(draft.email), {
        redirectTo: new URL(authCompletionPath, window.location.origin).href,
      });
      if (error && error.code !== 'user_not_found') throw error;
      setStatus('전송 요청 완료. 가입된 주소라면 비밀번호 재설정 이메일을 받을 수 있어요.');
    } catch (error) {
      setStatus(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const resendConfirmation = async () => {
    if (!supabase || busy) return;
    const validation = validateContactEmail(draft.email);
    if (validation) { setStatus(validation); return; }

    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: normalizeAuthEmail(draft.email),
        options: { emailRedirectTo: new URL(authCompletionPath, window.location.origin).href },
      });
      if (error && error.code !== 'user_not_found') throw error;
      setStatus('전송 요청 완료. 가입 확인이 남아 있는 주소라면 이메일을 받을 수 있어요.');
    } catch (error) {
      setStatus(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const submitProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !session?.user || !profile) return;

    const nickname = draft.nickname.trim();
    const password = draft.newPassword.trim();
    if (!nickname) {
      setStatus('닉네임을 입력해주세요.');
      return;
    }
    if (password) {
      const passwordError = validatePassword(password);
      if (passwordError) {
        setStatus(passwordError);
        return;
      }
    }

    setBusy(true);
    try {
      const nextProfile = await updateAppProfile(profile.userId, nickname);
      if (currentAuthUser.current !== profile.userId) return;
      const { error } = await supabase.auth.updateUser({
        data: {
          login_id: nextProfile.loginId,
          nickname: nextProfile.nickname,
        },
        ...(password ? { password } : {}),
      });
      if (error) throw error;
      if (currentAuthUser.current !== profile.userId) return;
      setProfile(nextProfile);
      setDraft((current) => ({ ...current, newPassword: '' }));
      setStatus('프로필 저장 완료');
    } catch (error) {
      setStatus(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      clearAccountConnection();
      setDraft(emptyDraft);
      setStatus('로그아웃 완료');
      setOpen(false);
    } catch (error) {
      setStatus(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const signedIn = Boolean(session?.user);
  const roleLabel = profile?.role === 'admin' ? '관리자' : '일반';
  const statusKind = status.includes('완료') ? 'success' : 'error';
  const title = signedIn ? '내 계정' : mode === 'signup' ? '회원가입' : mode === 'recover' ? '비밀번호 재설정' : '로그인';
  const subtitle = signedIn ? '계정 정보와 개인 데이터를 관리하세요.'
    : mode === 'signup' ? '초대받은 이메일을 인증하면 가입이 완료돼요.'
    : mode === 'recover' ? '가입할 때 사용한 이메일로 링크를 보내 드려요.'
    : '로그인하고 내 데이터를 이어서 관리하세요.';

  return (
    <>
      <button
        type="button"
        onClick={() => openAuth(signedIn ? 'profile' : 'login')}
        className={`${styles.trigger}${variant === 'splash' ? ` ${styles.splashTrigger}` : ''}`}
        data-signed-in={signedIn}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {signedIn ? <UserRound size={18} /> : <LogIn size={18} />}
        <span>{signedIn ? profile?.nickname ?? 'Agent' : '로그인'}</span>
      </button>

      {open && typeof document !== 'undefined' ? createPortal((
        <ModalShell title={title} subtitle={subtitle} onClose={() => setOpen(false)}>
          {!hasSupabaseConfig ? (
            <div className={styles.configurationNotice} role="status">
              <AlertTriangle size={20} aria-hidden="true" />
              <div>
                <strong>Supabase 환경변수가 필요합니다.</strong>
                <p>`.env.local`에 URL과 anon key를 넣으면 로그인, 회원가입, 개인 데이터 저장이 활성화됩니다.</p>
              </div>
            </div>
          ) : null}

          {hasSupabaseConfig && signedIn && profile ? (
            <form onSubmit={submitProfile} className={`${styles.form} ${styles.profileForm}`} aria-busy={busy}>
              <div className={styles.profileSummary}>
                <div className={styles.profileIdentity}>
                  <span className={styles.avatar}>{(profile.nickname || profile.loginId).slice(0, 1).toUpperCase()}</span>
                  <div>
                    <strong>{profile.loginId}</strong>
                    <p>{profile.userId}</p>
                  </div>
                </div>
                <span className={styles.roleBadge} data-admin={profile.role === 'admin'}>
                  {profile.role === 'admin' ? <ShieldCheck size={14} /> : <BadgeCheck size={14} />}
                  {roleLabel}
                </span>
              </div>
              <Field icon={<UserRound size={22} strokeWidth={1.7} />} label="닉네임" value={draft.nickname} onChange={(value) => updateDraft({ nickname: value })} autoComplete="nickname" placeholder="표시할 닉네임" />
              <Field icon={<LockKeyhole size={22} strokeWidth={1.7} />} label="새 비밀번호" type="password" value={draft.newPassword} onChange={(value) => updateDraft({ newPassword: value })} autoComplete="new-password" placeholder="변경할 때만 입력" />
              <div className={styles.profileActions}>
                <AuthSubmitButton busy={busy} icon={<Save size={21} />}>저장</AuthSubmitButton>
                <button
                  type="button"
                  onClick={signOut}
                  disabled={busy}
                  className={styles.signOutButton}
                >
                  <LogOut size={18} /> 로그아웃
                </button>
              </div>
            </form>
          ) : null}

          {hasSupabaseConfig && session && profile ? (
            <AccountSwitchPanel key={session.user.id} session={session} profile={profile} busy={busy} setBusy={setBusy} setStatus={setStatus} onSwitched={() => {
              setOpen(false);
              onSignedIn?.();
            }} />
          ) : null}

          {hasSupabaseConfig && !signedIn && mode !== 'recover' ? <AuthTabs id={authTabsId} mode={mode === 'signup' ? 'signup' : 'login'} busy={busy} onChange={openAuth} /> : null}

          {hasSupabaseConfig && !signedIn && mode === 'login' ? (
            <form key="login" onSubmit={submitLogin} className={styles.form} role="tabpanel" id={`${authTabsId}-login-panel`} aria-labelledby={`${authTabsId}-login-tab`} aria-busy={busy}>
              <Field icon={<UserRound size={22} strokeWidth={1.7} />} label="아이디 또는 이메일" value={draft.loginId} onChange={(value) => updateDraft({ loginId: value })} autoComplete="username" />
              <Field icon={<LockKeyhole size={22} strokeWidth={1.7} />} label="비밀번호" type="password" value={draft.password} onChange={(value) => updateDraft({ password: value })} autoComplete="current-password" placeholder="비밀번호 입력" />
              <AuthSubmitButton busy={busy} icon={<LogIn size={22} strokeWidth={1.8} />}>로그인</AuthSubmitButton>
              <button className={styles.textAction} type="button" onClick={() => openAuth('recover')} disabled={busy}>비밀번호 찾기</button>
            </form>
          ) : null}

          {hasSupabaseConfig && !signedIn && mode === 'signup' ? (
            <form key="signup" onSubmit={submitSignup} className={`${styles.form} ${styles.signupForm}`} role="tabpanel" id={`${authTabsId}-signup-panel`} aria-labelledby={`${authTabsId}-signup-tab`} aria-busy={busy}>
              <Field icon={<Mail size={22} strokeWidth={1.7} />} label="이메일" type="email" value={draft.email} onChange={(value) => updateDraft({ email: value })} autoComplete="email" />
              <Field icon={<UserRound size={22} strokeWidth={1.7} />} label="프로필 아이디" value={draft.loginId} onChange={(value) => updateDraft({ loginId: value })} autoComplete="off" placeholder="영문/숫자 조합" />
              <Field icon={<LockKeyhole size={22} strokeWidth={1.7} />} label="비밀번호" type="password" value={draft.password} onChange={(value) => updateDraft({ password: value })} autoComplete="new-password" placeholder="6자 이상" />
              <Field icon={<UserPlus size={22} strokeWidth={1.7} />} label="닉네임" value={draft.nickname} onChange={(value) => updateDraft({ nickname: value })} autoComplete="nickname" placeholder="게시판 표시 이름" />
              <Field icon={<ShieldCheck size={22} strokeWidth={1.7} />} label="회원가입 코드" type="password" value={draft.signupCode} onChange={(value) => updateDraft({ signupCode: value })} autoComplete="one-time-code" placeholder="초대코드 입력" allowReveal={false} />
              <AuthSubmitButton busy={busy} icon={<KeyRound size={22} strokeWidth={1.8} />}>가입</AuthSubmitButton>
              <button className={styles.textAction} type="button" onClick={resendConfirmation} disabled={busy}>가입 확인 메일 다시 받기</button>
            </form>
          ) : null}

          {hasSupabaseConfig && !signedIn && mode === 'recover' ? (
            <form onSubmit={submitRecovery} className={styles.form} aria-busy={busy}>
              <Field icon={<Mail size={22} strokeWidth={1.7} />} label="가입 이메일" type="email" value={draft.email} onChange={(value) => updateDraft({ email: value })} autoComplete="email" />
              <AuthSubmitButton busy={busy} icon={<Mail size={21} />}>재설정 링크 받기</AuthSubmitButton>
              <p className={styles.helpText}>이메일 없이 만든 기존 계정은 관리자에게 복구를 요청해 주세요.</p>
              <button className={styles.textAction} type="button" onClick={() => openAuth('login')} disabled={busy}>로그인으로 돌아가기</button>
            </form>
          ) : null}

          {status !== '준비됨' ? (
            <p className={styles.status} data-kind={statusKind} role="status" aria-live="polite" aria-atomic="true">
              {statusKind === 'success' ? <BadgeCheck size={17} /> : <AlertTriangle size={17} />}
              {status}
            </p>
          ) : null}
        </ModalShell>
      ), document.body) : null}
    </>
  );
}
