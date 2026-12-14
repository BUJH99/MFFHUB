'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ShieldOff } from 'lucide-react';
import { adminAccessMessages, isLoopbackHost, useAdminAccess } from '@/lib/useAdminAccess';

// Load the studio bundle only once access is confirmed.
const SyncStudio = dynamic(() => import('./SyncStudio'), { ssr: false, loading: () => <GateNotice title="스튜디오 불러오는 중" /> });

function GateNotice({ title, body }: { title: string; body?: string }) {
  return <main className="grid min-h-screen place-items-center bg-slate-50 px-4 text-slate-950">
    <section className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm" aria-live="polite">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-slate-100 text-slate-500"><ShieldOff size={24} aria-hidden="true" /></div>
      <h1 className="mt-4 text-lg font-black">{title}</h1>
      {body ? <>
        <p className="mt-2 text-sm font-bold leading-6 text-slate-500">{body}</p>
        <Link href="/" className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-sm font-black text-white hover:bg-slate-800">
          <ArrowLeft size={16} aria-hidden="true" />홈으로
        </Link>
      </> : null}
    </section>
  </main>;
}

/** Deployed sites show the studio to administrators only; the local studio server stays open on this PC. */
export default function SyncStudioGate() {
  const [local, setLocal] = useState<boolean>();
  const access = useAdminAccess();
  useEffect(() => setLocal(isLoopbackHost()), []);
  if (local || access === 'admin') return <SyncStudio />;
  if (local === undefined || access === 'checking') return <GateNotice title="관리자 권한 확인 중" />;
  return <GateNotice title="관리자 전용 페이지" body={adminAccessMessages[access]} />;
}
