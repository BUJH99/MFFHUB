import { BookOpen, ChartNoAxesColumnIncreasing, GalleryVerticalEnd, MessageSquare, UsersRound } from 'lucide-react';
import type { Section } from '@/lib/navigation';
import styles from './MobileNav.module.css';

const items = [
  { label: '정보', Icon: GalleryVerticalEnd, section: 'accountCards' },
  { label: '랭킹', Icon: ChartNoAxesColumnIncreasing, section: 'userScores' },
  { label: '내 캐릭터', Icon: UsersRound, section: 'myCharacters' },
  { label: '캐릭터 DB', Icon: BookOpen, section: 'db' },
  { label: '게시판', Icon: MessageSquare, section: 'board' },
] as const;
const accountSections: Section[] = ['accountCards', 'accountXSwords', 'accountTeamUps', 'ctpInventory', 'artifactInventory', 'emblemInventory', 'shieldArchive'];

export function MobileNav({ section, setSection }: { section?: Section; setSection?: (section: Section) => void }) {
  return (
    <nav aria-label="모바일 주요 메뉴" className={`mff-mobile-nav ${styles.nav}`}>
      {items.map(({ label, Icon, section: target }) => {
        const active = section === target || (target === 'accountCards' && section !== undefined && accountSections.includes(section));
        return (
          <button type="button" key={target} onClick={() => setSection?.(target)} aria-current={active ? 'page' : undefined} className={`${styles.item} ${active ? styles.active : ''}`}>
            <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
