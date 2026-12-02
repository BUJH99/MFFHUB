'use client';

import { useCallback, useState } from 'react';
import { createTierSeed, validateTierEntities } from '@/lib/collabTier';
import { createAllianceSeed, validateAllianceEntities } from '@/lib/collabAlliance';
import { contentDocuments, type ContentDocumentId } from '@/lib/collaborationTypes';
import { useCollaborativeDocument } from '@/lib/useCollaborativeDocument';
import { CollaborationToolbar } from './CollaborationToolbar';

export function ContentAdminOverview() {
  const [documentId, setDocumentId] = useState<ContentDocumentId>('alliance-abx');
  const seed = useCallback(() => documentId.startsWith('tier-') ? createTierSeed(documentId === 'tier-pve' ? 'pve' : 'pvp') : createAllianceSeed(documentId === 'alliance-abx' ? 'ABX' : 'ABL'), [documentId]);
  const workspace = useCollaborativeDocument(documentId, seed, documentId.startsWith('tier-') ? validateTierEntities : validateAllianceEntities);
  return <section className="rounded-lg border border-emerald-100 bg-white p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
      <div><h2 className="text-xl font-bold text-slate-950">공용 자료 관리</h2><p className="mt-1 text-sm text-slate-500">자료별 편집 권한, 발행 이력, 수정 제안과 원천 데이터 검토를 관리합니다.</p></div>
      <label className="flex items-center gap-2 text-sm text-slate-600">관리할 자료<select className="min-h-10 rounded-md border border-slate-200 bg-white px-3" value={documentId} disabled={workspace.saving} onChange={(event) => setDocumentId(event.target.value as ContentDocumentId)}>{Object.entries(contentDocuments).map(([id,item]) => <option key={id} value={id}>{item.title}</option>)}</select></label>
    </div>
    <CollaborationToolbar workspace={workspace} />
    <p className="text-xs leading-6 text-slate-500">초안 초기화 후 각 티어리스트·ABX·ABL 화면의 편집자 작업실에서 내용을 수정하세요. 복원은 새 초안을 만들며, 발행해야 조회 화면에 반영됩니다.</p>
  </section>;
}
