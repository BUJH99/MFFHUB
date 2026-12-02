'use client';

import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Image from '@/components/ui/MffImage';
import styles from './SeasonUniformSection.module.css';

const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030] as const;
const matrixMinWidth = 720;

type Year = (typeof years)[number];
type Gender = '여성' | '남성';
type SeasonName = '봄' | '여름' | '할로윈' | '홀리데이';

type SeasonHero = {
  name: string;
  imageUrl: string;
};

type SeasonRow = {
  gender: Gender;
  heroes: Partial<Record<Year, SeasonHero>>;
};

type SeasonBlock = {
  name: SeasonName;
  rows: SeasonRow[];
};

type RecommendationRow = {
  season: SeasonName;
  gender: Gender;
  heroes: SeasonHero[];
};

const portrait = (slug: string) => `/mff-assets/characters/${slug}.webp`;
const hero = (name: string, slug: string): SeasonHero => ({ name, imageUrl: portrait(slug) });

const seasonUniforms: SeasonBlock[] = [
  {
    name: '봄',
    rows: [
      {
        gender: '여성',
        heroes: {
          2022: hero('그웬풀', 'gwenpool4'),
          2023: hero('스쿼럴 걸', 'squirrelgirl2'),
          2024: hero('사타나', 'satana2'),
          2025: hero('크레센트', 'crescent3'),
          2026: hero('크리스탈', 'crystal3'),
        },
      },
      {
        gender: '남성',
        heroes: {
          2022: hero('데드풀', 'deadpool7'),
          2023: hero('타노스', 'thanos6'),
          2024: hero('엔젤', 'angel3'),
          2025: hero('에인션트 원', 'ancientone3'),
          2026: hero('스트라이프', 'stryfe2'),
        },
      },
    ],
  },
  {
    name: '여름',
    rows: [
      {
        gender: '여성',
        heroes: {
          2020: hero('인챈트리스', 'enchantress2'),
          2021: hero('실크', 'silk2'),
          2022: hero('스톰', 'storm5'),
          2023: hero('루나 스노우', 'lunasnow5'),
          2024: hero('사일록', 'psylocke4'),
          2025: hero('엠마 프로스트', 'emmafrost4'),
          2026: hero('진 그레이', 'jeangrey4'),
        },
      },
      {
        gender: '남성',
        heroes: {
          2020: hero('케이블', 'cable5'),
          2021: hero('퀵실버', 'quicksilver4'),
          2022: hero('아이스맨', 'iceman2'),
          2023: hero('미스테리오', 'mysterio2'),
          2024: hero('온두', 'yondu3'),
          2025: hero('그루트', 'groot6'),
          2026: hero('샌드맨', 'sandman1'),
        },
      },
    ],
  },
  {
    name: '할로윈',
    rows: [
      {
        gender: '여성',
        heroes: {
          2022: hero('모건 르 페이', 'morganlefay1'),
          2023: hero('신', 'sin1'),
          2024: hero('웨폰 헥스', 'weaponhex1'),
          2025: hero('메두사', 'medusa3'),
          2026: hero('시스터 그림', 'sistergrimm3'),
        },
      },
      {
        gender: '남성',
        heroes: {
          2022: hero('블랙 볼트', 'blackbolt4'),
          2023: hero('고스트 라이더', 'ghostrider5'),
          2024: hero('어보미네이션', 'abomination1'),
          2025: hero('마일즈 모랄레스', 'milesmorales5'),
          2026: hero('레드 스컬', 'redskull3'),
        },
      },
    ],
  },
  {
    name: '홀리데이',
    rows: [
      {
        gender: '여성',
        heroes: {
          2019: hero('그웬풀', 'gwenpool4'),
          2020: hero('화이트 폭스', 'whitefox2'),
          2021: hero('블랙 캣', 'blackcat3'),
          2022: hero('매직', 'magik3'),
          2023: hero('로그', 'rogue4'),
          2024: hero('샤론 로저스', 'sharonrogers6'),
          2025: hero('매들린 프라이어', 'madelynepryor1'),
        },
      },
      {
        gender: '남성',
        heroes: {
          2019: hero('데드풀', 'deadpool'),
          2020: hero('그루트', 'groot6'),
          2021: hero('킹핀', 'kingpin3'),
          2022: hero('매그니토', 'magneto3'),
          2023: hero('필 콜슨', 'philcoulson2'),
          2024: hero('갬빗', 'gambit2'),
          2025: hero('스칼렛 스파이더', 'scarletspider2'),
        },
      },
    ],
  },
];

const pvpRecommendations: RecommendationRow[] = [
  { season: '봄', gender: '남성', heroes: [hero('스트라이프', 'stryfe2'), hero('엔젤', 'angel3')] },
  { season: '여름', gender: '여성', heroes: [hero('엠마 프로스트', 'emmafrost4')] },
  { season: '할로윈', gender: '여성', heroes: [hero('웨폰 헥스', 'weaponhex1')] },
  { season: '홀리데이', gender: '여성', heroes: [hero('매들린 프라이어', 'madelynepryor1')] },
];

const pveRecommendations: RecommendationRow[] = [
  { season: '봄', gender: '여성', heroes: [hero('사타나', 'satana2'), hero('크레센트', 'crescent3'), hero('크리스탈', 'crystal3')] },
  { season: '봄', gender: '남성', heroes: [hero('에인션트 원', 'ancientone3')] },
  { season: '여름', gender: '남성', heroes: [hero('온두', 'yondu3'), hero('미스테리오', 'mysterio2')] },
  { season: '할로윈', gender: '여성', heroes: [hero('신', 'sin1'), hero('모건 르 페이', 'morganlefay1'), hero('메두사', 'medusa3')] },
  { season: '할로윈', gender: '남성', heroes: [hero('마일즈 모랄레스', 'milesmorales5'), hero('어보미네이션', 'abomination1')] },
  { season: '홀리데이', gender: '여성', heroes: [hero('화이트 폭스', 'whitefox2'), hero('블랙 캣', 'blackcat3'), hero('로그', 'rogue4')] },
  { season: '홀리데이', gender: '남성', heroes: [hero('필 콜슨', 'philcoulson2'), hero('스칼렛 스파이더', 'scarletspider2'), hero('갬빗', 'gambit2')] },
];

const totalUniforms = seasonUniforms.reduce(
  (count, season) => count + season.rows.reduce((rowCount, row) => rowCount + Object.keys(row.heroes).length, 0),
  0,
);

const seasonUniformOwnershipStorageKey = 'mff-data-hub:season-uniform-ownership:v1';

const getSeasonUniformKey = (season: SeasonName, gender: Gender, year: Year, character: SeasonHero) =>
  `${season}:${gender}:${year}:${character.name}`;

const seasonUniformKeySet = new Set(
  seasonUniforms.flatMap((season) =>
    season.rows.flatMap((row) =>
      years.flatMap((year) => {
        const character = row.heroes[year];

        return character ? [getSeasonUniformKey(season.name, row.gender, year, character)] : [];
      }),
    ),
  ),
);

type OwnershipControls = {
  ownedUniformKeys: ReadonlySet<string>;
  onToggleOwned: (key: string) => void;
};

type UniformOwnership = {
  key: string;
  owned: boolean;
  onToggleOwned: (key: string) => void;
};

const lastPopulatedYear = [...years].reverse().find((year) =>
  seasonUniforms.some((season) => season.rows.some((row) => row.heroes[year])),
);

function HeroTile({ hero: character, ownership }: { hero: SeasonHero; ownership?: UniformOwnership }) {
  return (
    <div className={styles.heroTile}>
      <Image src={character.imageUrl} alt="" width={36} height={36} unoptimized className={styles.portrait} />
      <span className={styles.heroName}>{character.name}</span>
      {ownership ? (
        <label className={styles.ownedControl} data-owned={ownership.owned || undefined}>
          <input
            type="checkbox"
            checked={ownership.owned}
            onChange={() => ownership.onToggleOwned(ownership.key)}
            data-testid={`season-owned-${ownership.key}`}
            aria-label={`${character.name} 시즌 유니폼 보유`}
          />
          <span>{ownership.owned ? '보유' : '미보유'}</span>
        </label>
      ) : null}
    </div>
  );
}

function OwnedUniformTile({ season, row, year, ownedUniformKeys, onToggleOwned }: {
  season: SeasonName;
  row: SeasonRow;
  year: Year;
} & OwnershipControls) {
  const character = row.heroes[year];
  if (!character) return null;
  const key = getSeasonUniformKey(season, row.gender, year, character);
  return <HeroTile hero={character} ownership={{ key, owned: ownedUniformKeys.has(key), onToggleOwned }} />;
}

function SeasonMatrix(ownership: OwnershipControls) {
  return (
    <div className={`${styles.tablePanel} ${styles.matrixPanel}`} data-testid="season-uniform-matrix">
      <table className={`${styles.table} ${styles.matrixTable}`} aria-label="연도별 시즌 유니폼">
        <colgroup>
          <col className={styles.seasonColumn} />
          <col className={styles.genderColumn} />
          {years.map((year) => <col key={year} className={lastPopulatedYear && year > lastPopulatedYear ? styles.futureColumn : undefined} />)}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">시즌</th>
            <th scope="col">성별</th>
            {years.map((year) => <th scope="col" key={year}>{year}</th>)}
          </tr>
        </thead>
        {seasonUniforms.map((season) => (
          <tbody key={season.name}>
            {season.rows.map((row, rowIndex) => (
              <tr key={row.gender}>
                {rowIndex === 0 ? (
                  <th scope="rowgroup" rowSpan={season.rows.length} className={styles.seasonLabel} data-season={season.name}>{season.name}</th>
                ) : null}
                <th scope="row" className={styles.genderLabel}>{row.gender}</th>
                {years.map((year) => (
                  <td key={year}>
                    <OwnedUniformTile season={season.name} row={row} year={year} {...ownership} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function CompactSeasonList(ownership: OwnershipControls) {
  return (
    <div className={styles.compactSeasons} data-testid="season-uniform-mobile">
      {seasonUniforms.map((season) => {
        const seasonYears = years.filter((year) => season.rows.some((row) => row.heroes[year])).reverse();
        return (
          <div key={season.name} className={styles.tablePanel}>
            <table className={`${styles.table} ${styles.compactTable}`} aria-label={`${season.name} 시즌 유니폼`}>
              <colgroup>
                <col className={styles.yearColumn} />
                {season.rows.map((row) => <col key={row.gender} />)}
              </colgroup>
              <thead>
                <tr><th colSpan={season.rows.length + 1} className={styles.compactSeasonTitle} data-season={season.name}>{season.name}</th></tr>
                <tr>
                  <th scope="col">연도</th>
                  {season.rows.map((row) => <th scope="col" key={row.gender}>{row.gender}</th>)}
                </tr>
              </thead>
              <tbody>
                {seasonYears.map((year) => (
                  <tr key={year}>
                    <th scope="row">{year}</th>
                    {season.rows.map((row) => (
                      <td key={row.gender}>
                        {row.heroes[year] ? <OwnedUniformTile season={season.name} row={row} year={year} {...ownership} /> : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

function RecommendationTable({ title, rows }: { title: string; rows: RecommendationRow[] }) {
  return (
    <div className={`${styles.tablePanel} ${styles.recommendationPanel}`} style={{ flexGrow: rows.length }}>
      <table className={`${styles.table} ${styles.recommendationTable}`} aria-label={title}>
        <colgroup>
          <col className={styles.seasonColumn} />
          <col className={styles.genderColumn} />
          <col />
        </colgroup>
        <thead>
          <tr><th colSpan={3} className={styles.recommendationTitle}>{title}</th></tr>
          <tr><th scope="col">시즌</th><th scope="col">성별</th><th scope="col">캐릭터</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.season}-${row.gender}`}>
              <th scope="row" className={styles.seasonLabel} data-season={row.season}>{row.season}</th>
              <td className={styles.genderLabel}>{row.gender}</td>
              <td>
                <div className={styles.recommendationHeroes}>
                  {row.heroes.map((character) => <HeroTile key={character.name} hero={character} />)}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SeasonUniformSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);
  const [ownedUniformKeys, setOwnedUniformKeys] = useState<Set<string>>(() => new Set());
  const [ownershipReady, setOwnershipReady] = useState(false);
  const lastPersistedOwnership = useRef<string | null>(null);
  const ownedUniformCount = ownedUniformKeys.size;
  const missingUniformCount = Math.max(totalUniforms - ownedUniformCount, 0);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const updateLayout = () => setCompact(section.clientWidth < matrixMinWidth);
    updateLayout();
    const observer = new ResizeObserver(updateLayout);
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const hydrate = () => {
      let keys: string[] = [];
      try {
        const storedKeys = accountStorage.getItem(seasonUniformOwnershipStorageKey);
        const parsedKeys: unknown = storedKeys ? JSON.parse(storedKeys) : [];
        if (Array.isArray(parsedKeys)) keys = parsedKeys.filter((key): key is string => typeof key === 'string' && seasonUniformKeySet.has(key));
      } catch {
        keys = [];
      }
      lastPersistedOwnership.current = JSON.stringify([...new Set(keys)]);
      setOwnedUniformKeys(new Set(keys));
      setOwnershipReady(true);
    };
    hydrate();
    return subscribeAccountData([seasonUniformOwnershipStorageKey], hydrate);
  }, []);

  useEffect(() => {
    if (!ownershipReady) {
      return;
    }

    const raw = JSON.stringify([...ownedUniformKeys]);
    if (raw === lastPersistedOwnership.current) return;
    accountStorage.setItem(seasonUniformOwnershipStorageKey, raw);
    lastPersistedOwnership.current = raw;
  }, [ownedUniformKeys, ownershipReady]);

  const toggleOwnedUniform = (key: string) => {
    setOwnedUniformKeys((currentKeys) => {
      const nextKeys = new Set(currentKeys);

      if (nextKeys.has(key)) {
        nextKeys.delete(key);
      } else {
        nextKeys.add(key);
      }

      return nextKeys;
    });
  };

  return (
    <section ref={sectionRef} className={styles.workspace} aria-labelledby="season-uniform-title" data-testid="season-uniform-page">
      <header className={styles.summary}>
        <div className={styles.summaryTitle}>
          <h2 id="season-uniform-title">시즌 유니폼</h2>
          <span>{years[0]}–{years[years.length - 1]}</span>
        </div>
        <div className={styles.summaryStats}>
          <span>총 <strong>{totalUniforms}</strong>종</span>
          <span className={styles.ownedStat}>보유 <strong>{ownedUniformCount}</strong>종</span>
          <span>미보유 <strong>{missingUniformCount}</strong>종</span>
          <span>PVP 추천 <strong>{pvpRecommendations.reduce((sum, row) => sum + row.heroes.length, 0)}</strong>명</span>
          <span>PVE 추천 <strong>{pveRecommendations.reduce((sum, row) => sum + row.heroes.length, 0)}</strong>명</span>
        </div>
      </header>

      <div className={styles.layout}>
        {compact ? <CompactSeasonList ownedUniformKeys={ownedUniformKeys} onToggleOwned={toggleOwnedUniform} />
          : <SeasonMatrix ownedUniformKeys={ownedUniformKeys} onToggleOwned={toggleOwnedUniform} />}
        <div className={styles.recommendations} data-testid="season-recommendations">
          <RecommendationTable title="PVP 추천" rows={pvpRecommendations} />
          <RecommendationTable title="PVE 추천" rows={pveRecommendations} />
        </div>
      </div>
    </section>
  );
}
