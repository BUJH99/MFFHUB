'use client';

import { useId, useState, type FormEvent } from 'react';
import { Copy, KeyRound } from 'lucide-react';
import { createSignupInvite, formatAuthError } from '@/lib/auth';
import { isLocalAdmin } from '@/lib/localAdmin';

export function SignupInviteForm() {
  const titleId = useId();
  const [email, setEmail] = useState('');
  const [invite, setInvite] = useState<Awaited<ReturnType<typeof createSignupInvite>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const issue = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setInvite(null);
    setMessage('');
    try {
      setInvite(await createSignupInvite(email));
    } catch (error) {
      setMessage(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.code);
      setMessage('초대 코드 복사 완료');
    } catch {
      setMessage('아래 코드에서 직접 복사 필요');
    }
  };

  return (
    <section aria-labelledby={titleId} className="rounded-lg border border-emerald-100 bg-white p-5">
      <h2 id={titleId} className="text-xl font-bold text-slate-950">회원 초대</h2>
      <p className="mt-1 text-sm text-slate-600">{isLocalAdmin() ? '테스트용 초대 코드 발급과 복사를 확인할 수 있습니다.' : '발급한 코드를 초대할 사람에게 전달 · 해당 이메일로 7일 안에 한 번 가입 가능'}</p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={issue} aria-busy={busy}>
        <label className="grid min-w-48 grow gap-1 text-sm font-semibold text-slate-700">
          초대할 이메일
          <input type="email" autoComplete="off" required value={email} disabled={busy}
            onChange={event => { setEmail(event.target.value); setInvite(null); setMessage(''); }}
            className="min-h-11 rounded-md border border-slate-300 px-3 font-normal text-slate-950" />
        </label>
        <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-emerald-800 px-4 text-sm font-bold text-white disabled:opacity-50">
          <KeyRound size={16} aria-hidden="true" />{busy ? '발급 중…' : '초대 코드 발급'}
        </button>
      </form>
      {invite ? (
        <div className="mt-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-950">
          <p className="break-all">{invite.email} · {new Date(invite.expiresAt).toLocaleDateString('ko-KR')}까지</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input aria-label="발급한 초대 코드" readOnly value={invite.code} onFocus={event => event.currentTarget.select()}
              className="min-h-10 min-w-52 grow rounded-md border border-emerald-200 bg-white px-2 font-mono text-sm" />
            <button type="button" onClick={copy} className="inline-flex min-h-10 items-center gap-2 rounded-md bg-white px-3 font-semibold">
              <Copy size={15} aria-hidden="true" /> 복사
            </button>
          </div>
        </div>
      ) : null}
      {message ? <p role={invite ? 'status' : 'alert'} className="mt-3 text-sm text-slate-700">{message}</p> : null}
    </section>
  );
}
