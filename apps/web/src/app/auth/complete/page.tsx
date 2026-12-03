'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatAuthError, validatePassword } from '@/lib/auth';
import { createIsolatedSessionClient } from '@/lib/supabase';
import styles from '@/components/AuthButton.module.css';

type EmailAction = { tokenHash: string; type: 'signup' | 'recovery' };

export default function AuthCompletionPage() {
  const [action, setAction] = useState<EmailAction | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const verified = useRef<ReturnType<typeof createIsolatedSessionClient> | null>(null);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const url = new URL(window.location.href);
    const type = url.searchParams.get('type');
    const tokenHash = url.searchParams.get('token_hash');
    window.history.replaceState(window.history.state, '', url.pathname);
    if ((type === 'signup' || type === 'recovery') && tokenHash && tokenHash.length <= 256) {
      setAction({ tokenHash, type });
    }
    setReady(true);
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!action || busy || done) return;
    const recovering = action.type === 'recovery';
    if (recovering) {
      const validation = validatePassword(password);
      if (validation || password !== confirmation) { setError(validation ?? '새 비밀번호가 서로 달라요.'); return; }
    }
    setBusy(true);
    setError('');
    try {
      if (!verified.current) {
        const client = createIsolatedSessionClient();
        const { data, error: verificationError } = await client.auth.verifyOtp({ type: action.type, token_hash: action.tokenHash });
        if (verificationError || !data.session) throw new Error('링크가 만료됐거나 이미 사용됐어요. 새 링크를 요청해 주세요.');
        verified.current = client;
      }
      if (recovering) {
        const { error: updateError } = await verified.current.auth.updateUser({ password });
        if (updateError) throw updateError;
      }
      await verified.current.auth.signOut({ scope: recovering ? 'global' : 'local' }).catch(() => undefined);
      verified.current = null;
      setPassword('');
      setConfirmation('');
      setDone(true);
    } catch (cause) {
      setError(formatAuthError(cause));
    } finally {
      setBusy(false);
    }
  };

  const recovering = action?.type === 'recovery';
  return (
    <main className={styles.completion}>
      <section className={styles.completionCard} aria-labelledby="auth-complete-title">
        <h1 id="auth-complete-title">{recovering ? '새 비밀번호 설정' : '가입 이메일 확인'}</h1>
        {!ready ? <p role="status" className={styles.helpText}>링크를 확인하고 있어요.</p> : null}
        {ready && !action ? <p role="alert" className={styles.helpText}>유효한 링크를 찾을 수 없어요. 받은 이메일의 링크를 다시 열어 주세요.</p> : null}
        {done ? <p role="status" className={styles.helpText}>{recovering ? '비밀번호를 바꿨어요. 새 비밀번호로 로그인하세요.' : '이메일 인증이 끝났어요. 가입한 이메일로 로그인하세요.'}</p> : null}
        {action && !done ? (
          <form className={styles.form} onSubmit={submit}>
            {recovering ? <>
              <label className={styles.fieldLabel}>새 비밀번호
                <span className={styles.inputFrame}><input className={styles.input} type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} required /></span>
              </label>
              <label className={styles.fieldLabel}>새 비밀번호 확인
                <span className={styles.inputFrame}><input className={styles.input} type="password" autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} required /></span>
              </label>
            </> : <p className={styles.helpText}>이메일 인증을 마치려면 아래 버튼을 눌러 주세요.</p>}
            <button type="submit" className={styles.submitButton} disabled={busy}>{busy ? '처리 중…' : recovering ? '비밀번호 변경' : '이메일 인증 완료'}</button>
          </form>
        ) : null}
        {error ? <p role="alert" className={styles.status}>{error}</p> : null}
        <Link className={styles.textAction} href="/">로그인 화면으로</Link>
      </section>
    </main>
  );
}
