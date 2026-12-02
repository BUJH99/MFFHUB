'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthButton } from '@/components/AuthButton';
import { SplashScreen } from '@/components/SplashScreen';
import { retryAccountSession, usePersonalDataScope } from '@/lib/personalDataScope';

const AppShell = dynamic(() => import('@/components/AppShell').then((module) => module.AppShell), {
  loading: () => (
    <div role="status" className="flex min-h-dvh items-center justify-center bg-white text-sm text-emerald-800">
      MFF DATA HUB를 준비하고 있어요…
    </div>
  ),
});

export function AppEntry() {
  const scope = usePersonalDataScope();
  const [entered, setEntered] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const enterWorkspace = useCallback(() => setEntered(true), []);

  useEffect(() => {
    if (!entered || !workspaceRef.current) return;
    const workspace = workspaceRef.current;
    const focusMain = () => {
      const target = workspace.querySelector<HTMLElement>('main h1, main');
      if (!target) return false;
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      return true;
    };

    if (focusMain()) return;
    // The app may finish loading after the entry transition has committed.
    const observer = new MutationObserver(() => {
      if (focusMain()) observer.disconnect();
    });
    observer.observe(workspace, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [entered, scope.ready, scope.generation]);

  return entered ? (
    scope.ready ? <div ref={workspaceRef}><AppShell key={`${scope.userId ?? 'guest'}:${scope.generation}`} /></div> : (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-white p-6 text-center text-emerald-900">
        <p role="status">{scope.error ?? '내 계정 데이터를 준비하고 있어요…'}</p>
        {scope.error ? <button type="button" className="rounded border border-emerald-300 px-4 py-2" onClick={() => void retryAccountSession()}>다시 시도</button> : null}
      </main>
    )
  ) : (
    <SplashScreen onStart={enterWorkspace} authAction={<AuthButton variant="splash" onSignedIn={enterWorkspace} />} />
  );
}
