import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './csv';
import type { Emblem, EmblemCollection, EmblemDataset, EmblemLevel } from '../src/emblems';

// From the repository root: npx tsx packages/data/scripts/build-emblems.ts
const root = fileURLToPath(new URL('../../../', import.meta.url));
const audit = 'output/asset-audit/thanosvibs-emblems';
const sheets = 'output/mff-sheet-assets/MFF-Sheets-Assets/assets/emblems';
const manifestPath = 'packages/data/asset-overrides.json';
// Collections THANO$VIB$ does not have yet, read from in-game screenshots.
const supplementPath = 'packages/data/emblem-supplement.json';
const readText = (file: string) => readFile(path.join(root, file), 'utf8').then(text => text.replace(/^\uFEFF/, ''));
const readJson = async <T,>(file: string) => JSON.parse(await readText(file)) as T;
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

const buffLabels: Record<string, string> = {
  'All Basic Attacks': '모든 일반 공격력',
  'All Element Damage': '모든 속성 피해량',
  'All Resistances': '모든 저항력',
  'Basic Damage Dealt to Aliens': '외계인 대상 기본 피해량 증가',
  'Basic Damage Dealt to Blasts': '블래스트 타입 대상 기본 피해량 증가',
  'Basic Damage Dealt to Boss Types': '보스 타입 대상 기본 피해량 증가',
  'Basic Damage Dealt to Energy Projection Ability': '에너지 투사 능력 대상 기본 피해량 증가',
  'Basic Damage Dealt to Females': '여성 대상 기본 피해량 증가',
  'Basic Damage Dealt to Humans': '인간 대상 기본 피해량 증가',
  'Basic Damage Dealt to Mutants': '뮤턴트 대상 기본 피해량 증가',
  'Basic Damage Dealt to Phoenix Force Ability': '피닉스 포스 능력 대상 기본 피해량 증가',
  'Basic Damage Dealt to Villains': '슈퍼 빌런 대상 기본 피해량 증가',
  'Cold Damage': '냉기 피해량',
  'Decreases Additional Pierce Damage': '추가 관통 피해 감소',
  'Decreases Basic Damage Received from Aliens': '외계인에게 받는 기본 피해량 감소',
  'Decreases Basic Damage Received from Boss Types': '보스 타입에게 받는 기본 피해량 감소',
  'Decreases Basic Damage Received from Combats': '컴뱃 타입에게 받는 기본 피해량 감소',
  'Decreases Basic Damage Received from Humans': '인간에게 받는 기본 피해량 감소',
  'Decreases Basic Damage Received from Machine Ability': '기계 능력 대상에게 받는 기본 피해량 감소',
  'Decreases Basic Damage Received from Males': '남성에게 받는 기본 피해량 감소',
  'Decreases Basic Damage Received from Strong Ability': '괴력 능력 대상에게 받는 기본 피해량 감소',
  'Decreases Basic Damage Received from Villains': '슈퍼 빌런에게 받는 기본 피해량 감소',
  Dodge: '회피율', 'Energy Attack': '에너지 공격력', 'Fire Damage': '화염 피해량', HP: '생명력',
  'Ignore Dodge': '회피 무시', 'Instinct Attack': '천성 공격력', 'Lightning Damage': '전기 피해량',
  'Mind Damage': '정신 피해량', 'Movement Speed': '이동 속도', 'Physical Attack': '물리 공격력',
  'Poison Damage': '독 피해량', 'Recovery Rate': '회복률',
  'Physical Defense': '물리 방어력', 'Energy Defense': '에너지 방어력', 'All Basic Defenses': '모든 일반 방어력',
};

const farmingLabels: Record<string, string> = {
  multi1_normal: '멀티버스 사가 (일반)',
  multi1_hidden: '멀티버스 사가 (히든)',
  nofarm: '상시 파밍 불가 (상자·이벤트)',
  'World Boss Legend: Corvus & Proxima (Stage 50+ Drop)': '월드 보스 레전드+: 콜버스 & 프록시마 (50단계 이상 드롭)',
  'World Boss Legend: Black Dwarf & Ebony Maw (Stage 50+ Drop)': '월드 보스 레전드+: 블랙 드워프 & 에보니 모 (50단계 이상 드롭)',
  'World Boss Legend: Thanos & The Black Order (Stage 60/80 Drop)': '월드 보스 레전드+: 타노스 & 블랙 오더 (60/80단계 드롭)',
};

const unlockLabels: Record<string, string> = {
  '6★ Rank Up Ticket': '6★ 진급권',
  'Tier-2 Advancement Ticket': '티어-2 승급권',
  'Superior 1st Potential Realization Ticket': '상급 1차 잠재력 돌파권',
  'Level 6 Potential Enhance Ticket': '6레벨 잠재력 강화권',
  'Superior 2nd Potential Realization Ticket': '상급 2차 잠재력 돌파권',
  'Dimension Chest: 6★ ISO-8 (Awakened)': '차원 상자: 6★ 각성 ISO-8',
  'Level 8 Potential Enhance Ticket': '8레벨 잠재력 강화권',
  "Odin's Blessing Chest": '오딘의 축복 상자',
  'Dimension Chest: C.T.P.': '차원 상자: C.T.P.',
  '4★ Artifact Chest': '4★ 아티팩트 상자',
  'Dimension Chest: Premium Comic Cards': '차원 상자: 프리미엄 코믹스 카드',
  "Selector: Odin's Blessing": '선택권: 오딘의 축복',
  'Selector: C.T.P.': '선택권: C.T.P.',
  'Selector: 4★ Artifact': '선택권: 4★ 아티팩트',
  'Selector: Premium Comic Card': '선택권: 프리미엄 코믹스 카드',
  'Selector: Mighty C.T.P.': '선택권: 강력한 C.T.P.',
  'Dimension Chest: Brilliant C.T.P.': '차원 상자: 찬란한 C.T.P.',
  'Uniform Upgrade Ticket: Mythic': '신화 유니폼 강화권',
  'Selector: 5★ Artifact': '선택권: 5★ 아티팩트',
  'Selector: 6★ Artifact': '선택권: 6★ 아티팩트',
};

const collectionNames = [
  { id: 'amazing-spider-man', nameKo: '어메이징 스파이더맨', nameEn: 'AMAZING SPIDER-MAN' },
  { id: 'iron-man', nameKo: '아이언맨', nameEn: 'IRON MAN' },
  { id: 'shield', nameKo: 'S.H.I.E.L.D.', nameEn: 'S.H.I.E.L.D.' },
] as const;
const sourceModes: Record<string, EmblemCollection['modeScope']> = {
  'Timeline Battle': 'timeline', 'World Boss': 'world-boss', 'Dimension Rift': 'dimension-rift',
};
const rarityOrder = ['Mythic', 'Legendary', 'Heroic', 'Rare', 'Advanced', 'Normal'];
const clean = (text: string) => text.replaceAll('â\u0098\u0085', '★').replaceAll('â˜…', '★').replace('S.H.I.E.L.D. (S.H.I.E.L.D.)', 'S.H.I.E.L.D.');

type SourceEmblem = { id: number; emblem_id: number; name: string; collection: string; rarity: Emblem['rarity']; buff: string; flags: string[]; levels: number[] };
type SourceReward = { reward: string; qty: number };
type SourceCollection = {
  name: string; emblems: number;
  passive_rewards: { passive_level: number; collection_stars: number; rewards: (SourceReward & { probability: number })[] }[];
  unlock_rewards: (SourceReward & { collection_stars: number })[];
};
type ReviewedAsset = { id: string; category: string; nameKo: string; nameEn: string; sheet: { cell: string; sha256: string }; preferred?: { publicUrl: string; sha256: string } };
type EmblemStatic = { modes: Record<string, string>; farming: Record<string, string>; buffs: Record<string, [string, string[], string[]?]> };
type SourceLevel = { level: number; stars: number } & Record<`${'data' | 'kits' | 'gold'}_${'cost' | 'cumulative'}`, number>;
type Supplement = {
  collections: { id: EmblemCollection['id']; nameKo: string; nameEn: string; modeScope: EmblemCollection['modeScope']; emblemCount: number }[];
  collectionLogos: Partial<Record<EmblemCollection['id'], string>>;
  unaffiliatedLogo: string;
  emblems: (Pick<Emblem, 'id' | 'nameKo' | 'nameEn' | 'rarity' | 'modeScope' | 'buffEn' | 'buffCategory' | 'levels'>
    & { verified: { level: number; value: number }; levelsEstimated: boolean })[];
};
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

function translate(labels: Record<string, string>, name: string) {
  const label = labels[name];
  assert(label, `Missing Korean label for ${name}`);
  return label;
}

async function main() {
  const [source, collectionSource, levels, staticData, csv, manifestText, supplement] = await Promise.all([
    readJson<SourceEmblem[]>(`${audit}/emblems.json`),
    readJson<SourceCollection[]>(`${audit}/emblems-collections.json`),
    readJson<SourceLevel[]>(`${audit}/emblems-levels.json`),
    readJson<EmblemStatic>(`${audit}/emblems-static.json`),
    readText(`${audit}/emblem-matches.csv`),
    readText(manifestPath),
    readJson<Supplement>(supplementPath),
  ]);
  const manifest = JSON.parse(manifestText) as { reviewed: { assets: ReviewedAsset[] } };
  const [columns, ...rows] = parseCsv(csv);
  const matches = new Map(rows.map(row => {
    const match = Object.fromEntries(columns.map((column, index) => [column, row[index]]));
    return [Number(match.emblem_id), match];
  }));
  const supplementIds = new Set(supplement.emblems.map(emblem => emblem.id));
  const reviewedEmblems = new Map(manifest.reviewed.assets.filter(asset => asset.category === 'emblems').map(asset => [asset.id, asset]));
  const reviewed = new Map([...reviewedEmblems].filter(([id]) => !supplementIds.has(id) && !id.startsWith('emblem-collection-')));
  const materials = Object.fromEntries(manifest.reviewed.assets.filter(asset => asset.category === 'materials').map(asset => [asset.nameEn, asset.nameKo]));
  assert.equal(source.length, 63);
  assert.equal(matches.size, source.length);
  assert.equal(reviewed.size, source.length);

  const collections: EmblemCollection[] = collectionNames.map(names => {
    const entry = collectionSource.find(item => clean(item.name) === names.nameEn);
    assert(entry, `Missing collection ${names.nameEn}`);
    const modeScope = sourceModes[staticData.modes[entry.name]];
    assert(modeScope, `Missing mode for ${entry.name}`);
    return {
      ...names, modeScope, emblemCount: entry.emblems, maxStars: entry.emblems * 6,
      passiveRewards: entry.passive_rewards.map(tier => ({
        passiveLevel: tier.passive_level, collectionStars: tier.collection_stars,
        rewards: tier.rewards.map(({ probability, reward, qty }) => ({ probability, rewardEn: reward, rewardKo: translate(materials, reward), qty })),
      })),
      unlockRewards: entry.unlock_rewards.map(({ collection_stars, reward, qty }) => {
        const rewardEn = clean(reward);
        const passive = /^Passive Reward Lv\.([1-6])$/.exec(rewardEn);
        return { collectionStars: collection_stars, rewardEn, rewardKo: passive ? `패시브 보상 Lv.${passive[1]}` : translate(unlockLabels, rewardEn), qty };
      }),
    };
  });

  const assets = await Promise.all(source.map(async (entry, index) => {
    const { id: numericId, emblem_id: emblemId, rarity, buff: buffEn, flags } = entry;
    assert.equal(numericId, index + 1);
    assert.equal(emblemId, 32_000_000 + numericId);
    assert.equal(entry.levels.length, 60);
    assert(rarityOrder.includes(rarity));
    const match = matches.get(emblemId);
    const asset = match && reviewed.get(match.id);
    assert(asset && match && /^emblem-[a-z0-9-]+$/.test(asset.id), `Missing reviewed match for ${emblemId}`);
    const { id, nameKo, nameEn, sheet: { cell, sha256 } } = asset;
    assert.deepEqual([cell, sha256, nameKo, nameEn, rarity, entry.collection], [match.cell, match.sheet_sha256, match.nameKo, match.nameEn, match.rarity, match.collection], id);

    const bytes = await readFile(path.join(root, sheets, cell.toLowerCase() + '.png'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, id);
    const size = ['D636', 'E636'].includes(cell) ? 512 : 256;
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [size, size], id);
    const imageUrl = `/mff-assets/emblems/${id}.png`;
    const preferred = { publicUrl: imageUrl, sha256 };
    if (asset.preferred) assert.deepEqual(asset.preferred, preferred, id);
    const collection = collections.find(item => item.nameEn === clean(entry.collection));
    assert(collection || entry.collection === 'None', `Unknown collection for ${id}`);
    const [staticBuff, staticFlags, modes] = staticData.buffs[entry.name];
    assert.deepEqual([buffEn, flags], [staticBuff, staticFlags], id);
    const unrestricted = flags.includes('nores');
    assert.equal(unrestricted, rarity === 'Mythic', id);
    const modeScope = unrestricted ? 'all' : collection?.modeScope ?? sourceModes[modes?.[0] ?? ''];
    assert(modeScope, `Missing mode for ${id}`);
    const category = flags.filter(flag => flag === 'Offensive' || flag === 'Defensive');
    assert.equal(category.length, 1, id);
    const emblem: Emblem = {
      id, numericId, emblemId, nameKo, nameEn, imageUrl, rarity, collectionId: collection?.id ?? 'none', modeScope,
      buffEn, buffKo: translate(buffLabels, buffEn), buffCategory: category[0] === 'Offensive' ? 'offensive' : 'defensive',
      farmingSources: flags.filter(flag => flag in staticData.farming).map(flag => translate(farmingLabels, flag)),
      levels: entry.levels,
    };
    assert(emblem.farmingSources.length > 0, id);
    return { asset, preferred, bytes, emblem };
  }));
  // Supplement: verified against its reviewed image record and the one level read in game.
  const verifiedPublic = async (publicUrl: string, label: string) => {
    const review = [...reviewedEmblems.values()].find(asset => asset.preferred?.publicUrl === publicUrl);
    assert(review?.preferred, `Missing reviewed image for ${label}`);
    const bytes = await readFile(path.join(root, 'apps/web/public', publicUrl));
    assert.equal(sha(bytes), review.preferred.sha256, label);
    return review;
  };
  assert.equal(supplement.collections.length, 1, 'Supplement emblems belong to one collection');
  for (const entry of supplement.collections) {
    assert(!collections.some(collection => collection.id === entry.id), entry.id);
    collections.push({ ...entry, maxStars: entry.emblemCount * 6, passiveRewards: [], unlockRewards: [] });
  }
  for (const collection of collections) {
    const logoUrl = supplement.collectionLogos[collection.id];
    assert(logoUrl, `Missing logo for ${collection.id}`);
    await verifiedPublic(logoUrl, collection.id);
    collection.logoUrl = logoUrl;
  }
  await verifiedPublic(supplement.unaffiliatedLogo, 'WBL+ logo');
  const supplementCollection = supplement.collections[0].id;
  const extra: Emblem[] = await Promise.all(supplement.emblems.map(async (entry, index) => {
    const { id, nameKo, nameEn, rarity, modeScope, buffEn, buffCategory, levels: values, verified, levelsEstimated } = entry;
    const imageUrl = `/mff-assets/emblems/${id}.png`;
    const review = await verifiedPublic(imageUrl, id);
    assert.deepEqual([review.nameKo, review.nameEn], [nameKo, nameEn], id);
    assert(rarityOrder.includes(rarity), id);
    assert.equal(values.length, 60, id);
    assert.equal(values[verified.level - 1], verified.value, id);
    assert.equal(modeScope === 'all', rarity === 'Mythic', id);
    return {
      id, numericId: source.length + index + 1, nameKo, nameEn, imageUrl, rarity, collectionId: supplementCollection, modeScope,
      buffEn, buffKo: translate(buffLabels, buffEn), buffCategory, farmingSources: [], levels: values, ...(levelsEstimated ? { levelsEstimated } : {}),
    };
  }));
  assert.equal(extra.length, supplement.collections.reduce((sum, entry) => sum + entry.emblemCount, 0));
  assert.equal(new Set([...assets.map(({ emblem }) => emblem.id), ...extra.map(emblem => emblem.id)]).size, source.length + extra.length);
  assert.equal(levels.length, 60);
  const levelTable: EmblemLevel[] = levels.map((row, index) => {
    assert.equal(row.level, index + 1);
    return {
      level: row.level, stars: row.stars, dataCost: row.data_cost, dataCumulative: row.data_cumulative,
      kitsCost: row.kits_cost, kitsCumulative: row.kits_cumulative, goldCost: row.gold_cost, goldCumulative: row.gold_cumulative,
    };
  });
  const collectionOrder = [...collections.map(item => item.id), 'none'];
  const emblems = [...assets.map(item => item.emblem), ...extra].sort((a, b) => collectionOrder.indexOf(a.collectionId) - collectionOrder.indexOf(b.collectionId)
    || rarityOrder.indexOf(a.rarity) - rarityOrder.indexOf(b.rarity) || a.numericId - b.numericId);
  const dataset: EmblemDataset = { emblems, collections, levelTable, unaffiliatedLogoUrl: supplement.unaffiliatedLogo };

  // Replace only the reviewed emblem records, preserving all other manifest bytes.
  const newline = manifestText.includes('\r\n') ? '\r\n' : '\n';
  const formatEntry = (asset: ReviewedAsset) => json(asset).trimEnd().split('\n').map(line => '      ' + line).join(newline);
  let nextManifest = manifestText;
  for (const { asset, preferred } of assets) {
    const before = formatEntry(asset);
    assert(nextManifest.includes(before), `Unexpected manifest formatting for ${asset.id}`);
    nextManifest = nextManifest.replace(before, formatEntry({ ...asset, preferred }));
  }

  await mkdir(path.join(root, 'apps/web/public/mff-assets/emblems'), { recursive: true });
  await Promise.all(assets.map(({ emblem, bytes }) => writeFile(path.join(root, 'apps/web/public', emblem.imageUrl), bytes)));
  await writeFile(path.join(root, manifestPath), nextManifest);
  await writeFile(path.join(root, 'packages/data/generated/emblems.json'), json(dataset));
  console.log(`Verified and copied ${assets.length} emblem PNGs, added ${extra.length} supplement emblems, and generated ${collections.length} collections and ${levelTable.length} level rows.`);
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
