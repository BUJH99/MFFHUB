'use client';

import { useEffect, useState } from 'react';
import { getAccountScope, setAccountScope } from '@/lib/accountStorage';
import { isLocalAdmin } from '@/lib/localAdmin';
import { localAdminProfile } from '@/lib/localAdminProfiles';
import { AppShell } from './AppShell';

export function LocalAdmin() {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isLocalAdmin()) { setAvailable(false); return; }
    const previousUser = getAccountScope().userId;
    setAccountScope(localAdminProfile.userId);
    setAvailable(true);
    return () => { if (getAccountScope().userId === localAdminProfile.userId) setAccountScope(previousUser); };
  }, []);

  if (available) return <AppShell initialSection="admin" />;
  return <main className="p-6 text-sm text-slate-600">
    <p role="status">{available === false ? 'localhost 또는 127.0.0.1에서 열어 주세요.' : '로컬 관리자 불러오는 중'}</p>
  </main>;
}
