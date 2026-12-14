import type { Metadata } from 'next';
import SyncStudioGate from '@/components/sync-studio/SyncStudioGate';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: '에셋·데이터 동기화 | MFF Data Hub',
  description: 'THANO$VIB$ 데이터·Google Sheets 고화질 에셋 비교·관리·동기화',
};

export default function SyncPage() {
  return <SyncStudioGate />;
}
