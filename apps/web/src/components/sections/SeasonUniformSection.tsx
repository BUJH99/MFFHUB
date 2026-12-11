'use client';

import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Image from '@/components/ui/MffImage';
import { Check, Search, Shirt } from 'lucide-react';
import { PageHero } from '@/components/ui/PageHero';
import { thanosvibsAttributeIconUrl } from '@mff-data-hub/data';
import styles from './SeasonUniformSection.module.css';

const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030] as const;
const matrixMinWidth = 720;

type Year = (typeof years)[number];
type Gender = '여성' | '남성';
type SeasonName = '봄' | '여름' | '할로윈' | '홀리데이';

type SeasonHero = {
  name: string;
  portraitId: string;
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

/** `portraitId` is the catalog uniform id; its image lives under mff-assets/uniforms. */
const hero = (name: string, portraitId: string): SeasonHero => ({ name, portraitId, imageUrl: `/mff-assets/uniforms/${portraitId}.webp` });

export const seasonUniforms: SeasonBlock[] = [
  {
    name: '봄',
    rows: [
      {
        gender: '여성',
        heroes: {
          2022: hero('그웬풀', 'gwenpool3'),
          2023: hero('스쿼럴 걸', 'squirrelgirl2'),
          2024: hero('사타나', 'satana2'),
          2025: hero('크레센트', 'crescent3'),
          2026: hero('크리스탈', 'crystal3'),
        },
      },
      {
        gender: '남성',
        heroes: {
          2022: hero('데드풀', 'deadpool6'),
          2023: hero('타노스', 'thanos5'),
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
          2020: hero('인챈트리스', 'enchantress1'),
          2021: hero('실크', 'silk2'),
          2022: hero('스톰', 'storm4'),
          2023: hero('루나 스노우', 'lunasnow4'),
          2024: hero('사일록', 'psylocke4'),
          2025: hero('엠마 프로스트', 'emmafrost4'),
          2026: hero('진 그레이', 'jeangrey4'),
        },
      },
      {
        gender: '남성',
        heroes: {
          2020: hero('케이블', 'cable3'),
          2021: hero('퀵실버', 'quicksilver3'),
          2022: hero('아이스맨', 'iceman2'),
          2023: hero('미스테리오', 'mysterio2'),
          2024: hero('욘두', 'yondu3'),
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
          2023: hero('고스트 라이더', 'ghostrider4'),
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
          2019: hero('그웬풀', 'gwenpool2'),
          2020: hero('화이트 폭스', 'whitefox2'),
          2021: hero('블랙 캣', 'blackcat3'),
          2022: hero('매직', 'magik2'),
          2023: hero('로그', 'rogue4'),
          2024: hero('샤론 로저스', 'sharonrogers6'),
          2025: hero('매들린 프라이어', 'madelynepryor1'),
        },
      },
      {
        gender: '남성',
        heroes: {
          2019: hero('데드풀', 'deadpool3'),
          2020: hero('그루트', 'groot4'),
          2021: hero('킹핀', 'kingpin2'),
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
  { season: '여름', gender: '남성', heroes: [hero('욘두', 'yondu3'), hero('미스테리오', 'mysterio2')] },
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
/** Keys saved before a name fix, mapped to the current key so ownership survives. */
const legacyOwnershipKeys: Record<string, string> = { '여름:남성:2024:온두': '여름:남성:2024:욘두' };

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

const lastPopulatedYear = [...years].reverse().find((year) =>
  seasonUniforms.some((season) => season.rows.some((row) => row.heroes[year])),
);

const shownYears = years.filter((year) => !lastPopulatedYear || year <= lastPopulatedYear);
const seasonMonths: Record<SeasonName, number> = { 봄: 3, 여름: 7, 할로윈: 10, 홀리데이: 12 };

type Cell = { key: string; season: SeasonName; gender: Gender; year: Year; hero: SeasonHero };
const cells: Cell[] = seasonUniforms.flatMap((season) => season.rows.flatMap((row) => shownYears.flatMap((year) => {
  const character = row.heroes[year];
  return character ? [{ key: getSeasonUniformKey(season.name, row.gender, year, character), season: season.name, gender: row.gender, year, hero: character }] : [];
})));
const recommendedCells = (rows: RecommendationRow[]) => rows.flatMap((row) => row.heroes.flatMap((character) => {
  const found = [...cells].reverse().find((cell) => cell.season === row.season && cell.gender === row.gender && cell.hero.name === character.name);
  return found ? [found] : [];
}));
const pvpCells = recommendedCells(pvpRecommendations);
const pveCells = recommendedCells(pveRecommendations);
const pvpKeys = new Set(pvpCells.map((cell) => cell.key));
const pveKeys = new Set(pveCells.map((cell) => cell.key));

/** Current-year season that has not opened yet and has no registered uniform. */
function isUpcoming(season: SeasonName, now = new Date()) {
  const year = now.getFullYear();
  return shownYears.some((value) => value === year) && now.getMonth() + 1 <= seasonMonths[season]
    && !cells.some((cell) => cell.season === season && cell.year === year);
}

function nextSeason(now = new Date()) {
  const month = now.getMonth() + 1;
  const found = (Object.entries(seasonMonths) as [SeasonName, number][]).find(([, value]) => value >= month);
  return found ? `${found[0]} ${found[1]}월` : '봄 3월';
}

type Filter = { owned: 'all' | 'owned' | 'missing'; pvp: boolean; pve: boolean; query: string };
const cellVisible = (cell: Cell, owned: boolean, filter: Filter) => (filter.owned === 'all' || (filter.owned === 'owned') === owned)
  && (!filter.pvp || pvpKeys.has(cell.key)) && (!filter.pve || pveKeys.has(cell.key))
  && (!filter.query || cell.hero.name.includes(filter.query.trim()));

const genderIcon = (gender: Gender) => thanosvibsAttributeIconUrl(gender === '여성' ? 'female' : 'male');

function RecTags({ cellKey }: { cellKey: string }) {
  const pvp = pvpKeys.has(cellKey); const pve = pveKeys.has(cellKey);
  return pvp || pve ? <span className={styles.recTags}>
    {pvp ? <i data-tag="pvp" title="PVP 추천">PVP</i> : null}{pve ? <i data-tag="pve" title="PVE 추천">PVE</i> : null}
  </span> : null;
}

function UniformTile({ cell, owned, dim, onToggleOwned }: { cell: Cell; owned: boolean; dim: boolean; onToggleOwned: (key: string) => void }) {
  const tags = [pvpKeys.has(cell.key) ? 'PVP 추천' : '', pveKeys.has(cell.key) ? 'PVE 추천' : ''].filter(Boolean);
  return <button type="button" className={styles.heroTile} data-owned={owned || undefined} data-dim={dim || undefined}
    aria-pressed={owned} onClick={() => onToggleOwned(cell.key)} data-testid={`season-owned-${cell.key}`}
    aria-label={[`${cell.year} ${cell.season} ${cell.hero.name}`, owned ? '보유' : '미보유', ...tags].join(' · ')}>
    <span className={styles.portraitWrap}>
      <Image src={cell.hero.imageUrl} alt="" width={52} height={52} unoptimized className={styles.portrait} />
      <RecTags cellKey={cell.key} />
      {owned ? <span className={styles.ownedBadge} aria-hidden="true"><Check size={11} strokeWidth={3.5} /></span> : null}
    </span>
    <span className={styles.heroName}>{cell.hero.name}</span>
  </button>;
}

function SeasonMatrix({ ownedUniformKeys, onToggleOwned, filter }: OwnershipControls & { filter: Filter }) {
  return <div className={`${styles.tablePanel} ${styles.matrixPanel}`} data-testid="season-uniform-matrix">
    <table className={`${styles.table} ${styles.matrixTable}`} aria-label="연도별 시즌 유니폼">
      <colgroup><col className={styles.seasonColumn} /><col className={styles.genderColumn} />{shownYears.map((year) => <col key={year} />)}</colgroup>
      <thead><tr><th scope="col">시즌</th><th scope="col" aria-label="성별" />{shownYears.map((year) => <th scope="col" key={year} data-current={year === new Date().getFullYear() || undefined}>{year}</th>)}</tr></thead>
      {seasonUniforms.map((season) => {
        const seasonCells = cells.filter((cell) => cell.season === season.name);
        return <tbody key={season.name} data-season={season.name}>{season.rows.map(({ gender }, index) => <tr key={gender}>
          {index === 0 ? <th scope="rowgroup" rowSpan={season.rows.length} className={styles.seasonLabel} data-season={season.name}><strong>{season.name}</strong><small>{seasonCells.filter((cell) => ownedUniformKeys.has(cell.key)).length}/{seasonCells.length}</small></th> : null}
          <th scope="row" className={styles.genderLabel}><Image src={genderIcon(gender)} alt={gender} title={gender} width={22} height={22} unoptimized /></th>
          {shownYears.map((year) => year === new Date().getFullYear() && isUpcoming(season.name) ? index === 0
            ? <td key={year} rowSpan={season.rows.length} className={styles.upcomingCell}><div aria-label={`${year} ${season.name} 공개 예정`}><strong>{seasonMonths[season.name]}월</strong><span>공개 예정</span></div></td> : null
            : <td key={year}><div className={styles.cellStack}>
            {seasonCells.filter((cell) => cell.year === year && cell.gender === gender).map((cell) => <UniformTile key={cell.key} cell={cell} owned={ownedUniformKeys.has(cell.key)} dim={!cellVisible(cell, ownedUniformKeys.has(cell.key), filter)} onToggleOwned={onToggleOwned} />)}
          </div></td>)}
        </tr>)}</tbody>;
      })}
    </table>
  </div>;
}

function CompactSeasonList({ ownedUniformKeys, onToggleOwned, filter, season }: OwnershipControls & { filter: Filter; season: SeasonName }) {
  const seasonCells = cells.filter((cell) => cell.season === season);
  const years = [...new Set(seasonCells.map((cell) => cell.year))].sort((a, b) => b - a);
  const latest = new Date().getFullYear();
  return <div className={styles.compactSeasons} data-testid="season-uniform-mobile">
    <section className={styles.tablePanel} aria-label={`${season} 시즌 유니폼`}>
      <div className={styles.compactYearHeader}><span>연도</span>{(['여성', '남성'] as const).map((gender) => <span key={gender}><Image src={genderIcon(gender)} alt={gender} title={gender} width={18} height={18} unoptimized /></span>)}</div>
      {isUpcoming(season) ? <div className={styles.compactYear}><span>{latest}</span><p className={styles.upcomingSeason}>{seasonMonths[season]}월 공개 예정</p></div> : null}
      {years.map((year) => {
        const visible = seasonCells.filter((cell) => cell.year === year && cellVisible(cell, ownedUniformKeys.has(cell.key), filter));
        if (!visible.length) return null;
        return <div key={year} className={styles.compactYear}><span>{year}</span>{(['여성', '남성'] as const).map((gender) => <div key={gender}>
          {visible.filter((cell) => cell.gender === gender).map((cell) => <UniformTile key={cell.key} cell={cell} owned={ownedUniformKeys.has(cell.key)} dim={false} onToggleOwned={onToggleOwned} />)}
        </div>)}</div>;
      })}
    </section>
  </div>;
}

function RecommendationList({ tag, list, grid, ownedUniformKeys, onToggleOwned }: { tag: 'PVP' | 'PVE'; list: Cell[]; grid?: boolean } & OwnershipControls) {
  const ownedCount = list.filter((cell) => ownedUniformKeys.has(cell.key)).length;
  return <section className={styles.recommendationPanel} aria-label={`${tag} 추천`}>
    <h3><i data-tag={tag.toLowerCase()}>{tag}</i><small>{ownedCount}/{list.length}</small></h3>
    {grid ? <ul className={styles.recGrid}>{list.map((cell) => {
      const owned = ownedUniformKeys.has(cell.key);
      return <li key={cell.key}><button type="button" className={styles.recTile} data-owned={owned || undefined} aria-pressed={owned}
        aria-label={`${cell.year} ${cell.season} ${cell.hero.name} · ${owned ? '보유' : '미보유'}`} title={`${cell.hero.name} · ${cell.year} ${cell.season}`} onClick={() => onToggleOwned(cell.key)}>
        <Image src={cell.hero.imageUrl} alt="" width={36} height={36} unoptimized className={styles.portrait} />
        {owned ? <span className={styles.ownedBadge} aria-hidden="true"><Check size={9} strokeWidth={3.5} /></span> : null}
      </button></li>;
    })}</ul> : <ul className={styles.recList}>{list.map((cell) => {
      const owned = ownedUniformKeys.has(cell.key);
      return <li key={cell.key} data-owned={owned || undefined}>
        <Image src={cell.hero.imageUrl} alt="" width={40} height={40} unoptimized className={styles.portrait} />
        <span><strong>{cell.hero.name}</strong><small>{cell.year} {cell.season}</small></span>
        <button type="button" className={styles.ownedControl} aria-pressed={owned} aria-label={`${cell.hero.name} ${owned ? '보유' : '보유로 표시'}`} onClick={() => onToggleOwned(cell.key)}><Check size={15} strokeWidth={3} /></button>
      </li>;
    })}</ul>}
  </section>;
}

export function SeasonUniformSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);
  const [season, setSeason] = useState<SeasonName>(() => seasonUniforms.find(({ name }) => seasonMonths[name] >= new Date().getMonth() + 1)?.name ?? '봄');
  const [ownedUniformKeys, setOwnedUniformKeys] = useState<Set<string>>(() => new Set());
  const [ownershipReady, setOwnershipReady] = useState(false);
  const lastPersistedOwnership = useRef<string | null>(null);
  const ownedUniformCount = ownedUniformKeys.size;
  const [filter, setFilter] = useState<Filter>({ owned: 'all', pvp: false, pve: false, query: '' });
  const recommendedMissing = new Set([...pvpCells, ...pveCells].filter((cell) => !ownedUniformKeys.has(cell.key)).map((cell) => cell.key)).size;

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
        if (Array.isArray(parsedKeys)) keys = parsedKeys.map((key) => typeof key === 'string' ? legacyOwnershipKeys[key] ?? key : key)
          .filter((key): key is string => typeof key === 'string' && seasonUniformKeySet.has(key));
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
    <section ref={sectionRef} className={styles.workspace} data-compact={compact || undefined} aria-labelledby="season-uniform-title" data-testid="season-uniform-page">
      <PageHero icon={<Shirt />} title="시즌 유니폼" titleId="season-uniform-title" metrics={[
        { label: '보유', value: ownedUniformCount, unit: `/ ${totalUniforms}`, tone: 'accent' },
        { label: '추천 미보유', value: recommendedMissing, tone: recommendedMissing ? 'danger' : undefined },
        { label: '다음 시즌', value: nextSeason() },
      ]} />
      {compact ? <nav className={styles.seasonTabs} aria-label="시즌">{seasonUniforms.map(({ name }) => {
        const entries = cells.filter((cell) => cell.season === name);
        return <button key={name} type="button" aria-pressed={season === name} onClick={() => setSeason(name)}>
          {name}<small>{entries.filter((cell) => ownedUniformKeys.has(cell.key)).length}/{entries.length}</small>
        </button>;
      })}</nav> : null}
      <div className={styles.filters}>
        <div className={styles.filterGroups}>
          <div className={styles.segment} role="group" aria-label="보유 필터">{([['all', '전체', totalUniforms], ['owned', '보유', ownedUniformCount], ['missing', '미보유', totalUniforms - ownedUniformCount]] as const).map(([value, label, count]) =>
            <button type="button" key={value} aria-pressed={filter.owned === value} onClick={() => setFilter((current) => ({ ...current, owned: value }))}>{label}<small>{count}</small></button>)}</div>
          <div className={styles.segment} role="group" aria-label="추천 표시">
            <button type="button" aria-pressed={filter.pvp} onClick={() => setFilter((current) => ({ ...current, pvp: !current.pvp }))}>PVP 추천</button>
            <button type="button" aria-pressed={filter.pve} onClick={() => setFilter((current) => ({ ...current, pve: !current.pve }))}>PVE 추천</button>
          </div>
        </div>
        <label className={styles.search}><Search size={17} aria-hidden="true" /><input type="search" value={filter.query} placeholder="캐릭터 검색" aria-label="시즌 유니폼 캐릭터 검색" onChange={(event) => { const query = event.currentTarget.value; setFilter((current) => ({ ...current, query })); }} /></label>
      </div>

      <div className={styles.layout}>
        {compact ? <CompactSeasonList ownedUniformKeys={ownedUniformKeys} onToggleOwned={toggleOwnedUniform} filter={filter} season={season} />
          : <SeasonMatrix ownedUniformKeys={ownedUniformKeys} onToggleOwned={toggleOwnedUniform} filter={filter} />}
        <aside className={styles.recommendations} data-testid="season-recommendations" aria-labelledby="season-recommend-title">
          <div className={styles.recHead}><h2 id="season-recommend-title">추천 유니폼</h2>{recommendedMissing ? <span>미보유 {recommendedMissing}</span> : null}</div>
          <RecommendationList tag="PVP" list={pvpCells} ownedUniformKeys={ownedUniformKeys} onToggleOwned={toggleOwnedUniform} />
          <RecommendationList tag="PVE" list={pveCells} grid ownedUniformKeys={ownedUniformKeys} onToggleOwned={toggleOwnedUniform} />
        </aside>
      </div>
    </section>
  );
}
