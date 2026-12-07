import type { Metadata } from 'next';
import SyncStudio from '@/components/sync-studio/SyncStudio';

export const metadata: Metadata = {
  title: '에셋·데이터 동기화 | MFF Data Hub',
  description: 'THANO$VIB$ 데이터와 Google Sheets 고화질 에셋을 한곳에서 비교, 관리 및 동기화합니다.',
};

export default function SyncPage() {
  return <SyncStudio />;
}
