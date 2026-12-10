'use client';

import { useCallback, useState } from 'react';
import { createTierSeed, validateTierEntities } from '@/lib/collabTier';
import { createAllianceSeed, validateAllianceEntities } from '@/lib/collabAlliance';
import { contentDocuments, type ContentDocumentId } from '@/lib/collaborationTypes';
import { useCollaborativeDocument } from '@/lib/useCollaborativeDocument';
import { CollaborationToolbar } from './CollaborationToolbar';
import { CardSelect } from './ui/CardSelect';

const documentOptions = Object.entries(contentDocuments).map(([value, document]) => ({ value, label: document.title }));
const disabledDocumentOptions = documentOptions.map((option) => ({ ...option, disabled: true }));

export function ContentAdminOverview() {
  const [documentId, setDocumentId] = useState<ContentDocumentId>('alliance-abx');
  const document = contentDocuments[documentId];
  const seed = useCallback(() => document.kind === 'tier' ? createTierSeed(document.mode) : createAllianceSeed(document.mode), [document]);
  const workspace = useCollaborativeDocument(documentId, seed, document.kind === 'tier' ? validateTierEntities : validateAllianceEntities);
  return <section className="rounded-lg border border-emerald-100 bg-white p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
      <div><h2 className="text-xl font-bold text-slate-950">공용 자료 관리</h2><p className="mt-1 text-sm text-slate-500">자료별 편집 권한·발행 이력·수정 제안·원천 데이터 검토 관리</p></div>
      <div className="flex max-w-full items-center gap-2.5">
        <span aria-hidden="true" className="shrink-0 whitespace-nowrap text-sm font-medium text-slate-600">관리할 자료</span>
        <div className="w-[10.25rem] min-w-0 [&>button]:min-h-10 [&>button]:rounded-lg [&>button]:px-2.5 [&>button]:text-sm [&>button]:font-semibold">
          <CardSelect label="관리할 자료" variant="filter" value={documentId} options={workspace.saving ? disabledDocumentOptions : documentOptions}
            menuClassName="[&_[role=option]]:gap-1.5 [&_[role=option]]:whitespace-nowrap [&_[role=option]]:px-2"
            onChange={(value) => setDocumentId(value as ContentDocumentId)} />
        </div>
      </div>
    </div>
    <CollaborationToolbar workspace={workspace} />
    <p className="text-xs leading-6 text-slate-500">초안 초기화 후 각 티어리스트·ABX·ABL 화면의 편집자 작업실에서 내용 수정 · 복원은 새 초안을 만들며, 발행해야 조회 화면에 반영됨</p>
  </section>;
}
