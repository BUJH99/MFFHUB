'use client';

import type { ReactNode } from 'react';
import Image from 'next/image';
import { ArrowRight, ChartNoAxesColumnIncreasing, Database, Swords } from 'lucide-react';
import styles from './SplashScreen.module.css';

type SplashScreenProps = {
  onStart: () => void;
  authAction: ReactNode;
};

export function SplashScreen({ onStart, authAction }: SplashScreenProps) {
  return (
    <main className={styles.screen} aria-labelledby="splash-title">
      <Image
        className={styles.artwork}
        src="/brand/splash/comic-background.webp"
        alt=""
        aria-hidden="true"
        width={1671}
        height={941}
        priority
        unoptimized
        draggable={false}
      />

      <div className={styles.content}>
        <p className={styles.eyebrow}><span>MARVEL</span> FUTURE FIGHT</p>

        <h1 id="splash-title" className={styles.wordmark} aria-label="MFF DATA HUB">
          <span className={styles.initials} aria-hidden="true">MFF</span>
          <span className={styles.wordmarkLine} aria-hidden="true"><span>DATA</span> HUB</span>
        </h1>

        <p className={styles.headline}>나의 히어로, <span>나만의 전략.</span></p>
        <p className={styles.description}>캐릭터부터 팀 편성, <wbr />성장 기록까지 한곳에서.</p>

        <div className={styles.actions}>
          <button type="button" className={styles.startButton} onClick={onStart}>
            시작하기 <ArrowRight size={24} strokeWidth={1.8} aria-hidden="true" />
          </button>
          {authAction}
        </div>

        <ul className={styles.features} aria-label="허브 주요 기능">
          <li><Database size={20} strokeWidth={1.6} aria-hidden="true" /><span>캐릭터 DB</span></li>
          <li><Swords size={20} strokeWidth={1.6} aria-hidden="true" /><span>PVE / PVP</span></li>
          <li><ChartNoAxesColumnIncreasing size={20} strokeWidth={1.8} aria-hidden="true" /><span>기록과 분석</span></li>
        </ul>
      </div>
    </main>
  );
}
