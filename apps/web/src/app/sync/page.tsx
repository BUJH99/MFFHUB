import type { Metadata } from 'next';
import SyncStudio from '@/components/sync-studio/SyncStudio';

export const metadata: Metadata = {
  title: '에셋·데이터 동기화 | MFF Data Hub',
  description: 'THANO$VIB$ 데이터·Google Sheets 고화질 에셋 비교·관리·동기화',
};

export default function SyncPage() {
  return <SyncStudio />;
}
