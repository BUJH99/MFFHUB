import { Fragment, useEffect, useRef, useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { BadgeCheck, Bolt, BookOpen, Box, ChevronDown, Crown, Ellipsis, Gem, Image, Layers3, Medal, Package, Shirt, Skull, Sparkles, Sword, Swords, UsersRound } from 'lucide-react';
import { studioAssetSubcategories } from '@mff-data-hub/data/studio-catalog-assets';
import type { StudioAssetSubcategory, StudioAssetsResponse, UnifiedAsset, UnifiedAssetCategory } from '@mff-data-hub/data/studio';
import { CATEGORY_LABELS } from '@/lib/syncStudioClient';
import { number } from './StudioUi';
import styles from './SyncStudio.module.css';

type Category = UnifiedAssetCategory | 'all';
const icons = {
  all: Layers3, characters: UsersRound, uniforms: Shirt, artifacts: Sparkles, attributes: Bolt,
  ctp: Gem, 'comic-cards': BookOpen, emblems: BadgeCheck, items: Package, 'odins-blessings': Crown,
  materials: Box, 'team-ups': Swords, 'epic-quests': BookOpen, 'character-types': Image,
  'world-boss': Skull, 'tier-growth': Medal, 'x-swords': Sword, other: Ellipsis,
} satisfies Record<Category, typeof Layers3>;
const categories: Category[] = ['all', ...Object.keys(CATEGORY_LABELS) as UnifiedAssetCategory[]];

function CategoryButton({ category, selected, hasActiveChild, count, eligible, disabled, onChoose }: {
  category: Category; selected: boolean; hasActiveChild: boolean; count?: number; eligible: boolean; disabled: boolean;
  onChoose: (category: Category) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `category:${category}`, disabled: !eligible, data: { category } });
  const Icon = icons[category];
  return <button ref={setNodeRef} type="button" className={styles.categoryItem} aria-pressed={selected} disabled={disabled}
    data-active-child={hasActiveChild || undefined} data-drop-target={eligible || undefined} data-over={isOver && eligible || undefined} onClick={() => onChoose(category)}>
    <Icon size={17} aria-hidden="true" /><span>{category === 'all' ? '전체 에셋' : CATEGORY_LABELS[category]}</span>
    <span className={styles.categoryCount}>{count === undefined ? '—' : number(count)}</span>
  </button>;
}

export default function AssetCategorySidebar({ active, subcategory, counts, subcategoryCounts, dragAsset, moveAsset, movePending, onChoose, onCancel }: {
  active: Category; subcategory?: StudioAssetSubcategory;
  counts?: StudioAssetsResponse['categoryCounts']; subcategoryCounts?: StudioAssetsResponse['subcategoryCounts'];
  dragAsset: UnifiedAsset | null; moveAsset: UnifiedAsset | null;
  movePending: boolean; onChoose: (category: Category, subcategory?: StudioAssetSubcategory) => void; onCancel: () => void;
}) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const moving = dragAsset ?? moveAsset;
  const activeLabel = active === 'all' ? '전체 에셋' : CATEGORY_LABELS[active];
  const children = studioAssetSubcategories[active];
  const selectedChild = children?.find(([id]) => id === subcategory)?.[1];
  useEffect(() => {
    if (moveAsset) list.current?.querySelector<HTMLButtonElement>('[data-drop-target]')?.focus();
  }, [moveAsset]);

  function choose(category: Category, child?: StudioAssetSubcategory) {
    if (moving || child || !studioAssetSubcategories[category]) setOpen(false);
    onChoose(category, child);
  }

  return <aside className={styles.assetCategories} aria-label="에셋 분류" data-moving={!!moving || undefined}>
    <h2 className={styles.categoryHeading}>분류</h2>
    <button type="button" className={styles.categoryMobileToggle} aria-expanded={open || !!moving} aria-controls="studio-categories"
      onClick={() => setOpen((value) => !value)} disabled={!!moving}>
      <Layers3 size={17} aria-hidden="true" />{selectedChild ? activeLabel + ' · ' + selectedChild : activeLabel}<ChevronDown size={16} aria-hidden="true" />
    </button>
    {moving && <div className={styles.categoryMoveHint} role="status">
      <strong title={moving.title}>{moving.title}</strong>
      <span>{dragAsset ? '옮길 분류에 놓으세요' : '옮길 분류를 선택하세요'}</span>
      {moveAsset && !dragAsset && <button type="button" className={styles.textButton} onClick={onCancel}>이동 취소</button>}
    </div>}
    <div id="studio-categories" ref={list} role="group" aria-label={moving ? '옮길 분류' : '분류 목록'} className={styles.categoryList} data-open={open || !!moving}>
      {categories.map((category) => {
        const eligible = !!moving && category !== 'all' && category !== moving.category;
        const current = active === category;
        return <Fragment key={category}>
          <CategoryButton category={category} count={counts && (counts[category] ?? 0)}
            selected={current && !subcategory} hasActiveChild={current && !!subcategory}
            eligible={eligible} disabled={movePending || (!!moveAsset && !eligible)} onChoose={choose} />
          {current && children && <div className={styles.categoryChildren} role="group" aria-label={activeLabel + ' 소목차'}>
            {children.filter(([child]) => child !== 'unclassified' || subcategory === child || !!subcategoryCounts?.[child]).map(([child, label]) =>
              <button key={child} type="button" className={styles.categoryChild} aria-pressed={subcategory === child}
                disabled={!!moving || movePending} onClick={() => choose(category, child)}>
                <span>{label}</span><span className={styles.categoryCount}>{subcategoryCounts ? number(subcategoryCounts[child] ?? 0) : '—'}</span>
              </button>
            )}
          </div>}
        </Fragment>;
      })}
    </div>
  </aside>;
}
