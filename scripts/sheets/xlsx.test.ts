import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import catalog from '../../packages/data/generated/catalog-runtime.json';
import { sha256 } from '../assets/cache';
import { readJson, SHEET_LIBRARY, workspacePath } from '../assets/files';
import { DEFAULT_SHEET_SOURCE, writeAssetOverrides } from '../assets/overrides';
import { resolveCharacterFromKoreanLabel } from './koreanAliases';
import { syncSheetAssets, type SheetAssetManifest } from './sync-sheets-assets';
import { extractSheetPlacementsFromXlsx, readZipEntries } from './xlsx';

function zip(parts: Record<string, string | Buffer>): Buffer {
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(parts)) {
    const pathname = Buffer.from(name);
    const plain = Buffer.from(data);
    const method = typeof data === 'string' ? 8 : 0;
    const contents = method === 8 ? deflateRawSync(plain) : plain;
    const crc = crc32(plain);
    const file = Buffer.alloc(30);
    file.writeUInt32LE(0x04034b50);
    file.writeUInt16LE(20, 4);
    file.writeUInt16LE(method, 8);
    file.writeUInt32LE(crc, 14);
    file.writeUInt32LE(contents.length, 18);
    file.writeUInt32LE(plain.length, 22);
    file.writeUInt16LE(pathname.length, 26);
    files.push(file, pathname, contents);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(contents.length, 20);
    entry.writeUInt32LE(plain.length, 24);
    entry.writeUInt16LE(pathname.length, 28);
    entry.writeUInt32LE(offset, 42);
    directory.push(entry, pathname);
    offset += file.length + pathname.length + contents.length;
  }
  const footer = Buffer.alloc(22);
  footer.writeUInt32LE(0x06054b50);
  footer.writeUInt16LE(directory.length / 2, 8);
  footer.writeUInt16LE(directory.length / 2, 10);
  footer.writeUInt32LE(Buffer.concat(directory).length, 12);
  footer.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, ...directory, footer]);
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4ioAAAAASUVORK5CYII=', 'base64');
const xlsxParts = {
  'xl/workbook.xml': '<workbook xmlns:r="urn:r"><sheets><sheet name="이미지" r:id="rId5"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId5" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>특성 &amp; &#xD654;&#50684; &lt;A&gt; &quot;B&quot; &apos;C&apos;</t></si><si><r><t>샤론 </t></r><r><t>로져스</t></r></si></sst>',
  'xl/worksheets/sheet1.xml': '<worksheet xmlns:r="urn:r"><sheetData><row><c r="B1"/><c t="s" r="A1"><v>0</v></c><c r="G634" t="s"><v>1</v></c></row></sheetData><mergeCells><mergeCell ref="A1:Z1"/></mergeCells><drawing r:id="rId2"/></worksheet>',
  'xl/worksheets/_rels/sheet1.xml.rels': '<Relationships><Relationship Id="rId2" Target="../drawings/drawing1.xml"/></Relationships>',
  'xl/drawings/drawing1.xml': '<xdr:wsDr xmlns:xdr="urn:xdr" xmlns:a="urn:a" xmlns:r="urn:r"><xdr:oneCellAnchor><xdr:from><xdr:col>6</xdr:col><xdr:row>632</xdr:row></xdr:from><xdr:pic><a:blip r:embed="rId9"/></xdr:pic></xdr:oneCellAnchor></xdr:wsDr>',
  'xl/drawings/_rels/drawing1.xml.rels': '<Relationships><Relationship Id="rId9" Target="../media/./image1.png"/></Relationships>',
  'xl/media/image1.png': png,
};
const xlsx = zip(xlsxParts);

describe('Google Sheets XLSX', () => {
  it('reads stored and deflated entries and rejects truncated archives', () => {
    const entries = readZipEntries(xlsx);
    expect(entries.get('xl/media/image1.png')).toEqual(png);
    expect(entries.get('xl/workbook.xml')?.toString()).toContain('이미지');
    expect(() => readZipEntries(xlsx.subarray(0, -1))).toThrow(/ZIP/);
  });

  it('resolves cell values, merged headers, and media relationships', () => {
    const result = extractSheetPlacementsFromXlsx(xlsx);
    expect(result.sheetName).toBe('이미지');
    expect(result.anchors).toEqual([{ row: 633, col: 6, cell: 'G633', part: 'xl/media/image1.png' }]);
    expect(result.entries.get(result.anchors[0].part)).toEqual(png);
    expect(result.headers.get(1)).toBe('특성 & 화염 <A> "B" \'C\'');
    expect(result.values.get('G634')).toBe('샤론 로져스');
    expect(() => extractSheetPlacementsFromXlsx(xlsx, 'missing')).toThrow(/worksheet/);
  });

  it('syncs type icons at their pinned cells and aliases while removing character and artifact images', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'mff-sheet-sync-'));
    try {
      const locations = [
        { col: 0, row: 1, image: 1 }, { col: 1, row: 630, image: 1 },
        { col: 19, row: 13, image: 2 }, { col: 0, row: 176, image: 2 }, { col: 2, row: 630, image: 2 },
        { col: 19, row: 11, image: 3 }, { col: 0, row: 343, image: 3 }, { col: 3, row: 630, image: 3 },
        { col: 19, row: 23, image: 4 }, { col: 0, row: 486, image: 4 }, { col: 4, row: 630, image: 4 },
        { col: 1, row: 2, image: 5 }, { col: 2, row: 2, image: 6 },
        { col: 1, row: 621, image: 7 }, { col: 1, row: 628, image: 6 },
      ];
      const bytes = await Promise.all(['red', 'blue', 'green', 'gold', 'black', 'orange', 'pink'].map((background) =>
        sharp({ create: { width: 4, height: 4, channels: 3, background } }).png().toBuffer()));
      const drawing = locations.map(({ col, row, image }) => `<xdr:oneCellAnchor><xdr:from><xdr:col>${col}</xdr:col><xdr:row>${row - 1}</xdr:row></xdr:from><xdr:pic><a:blip r:embed="rId${image}"/></xdr:pic></xdr:oneCellAnchor>`).join('');
      const links = bytes.map((_, index) => `<Relationship Id="rId${index + 1}" Target="../media/image${index + 1}.png"/>`).join('');
      const source = zip({
        ...xlsxParts,
        'xl/worksheets/sheet1.xml': '<worksheet xmlns:r="urn:r"><sheetData><row><c r="A621" t="inlineStr"><is><t>아티팩트</t></is></c></row></sheetData><drawing r:id="rId2"/></worksheet>',
        'xl/drawings/drawing1.xml': `<xdr:wsDr xmlns:xdr="urn:xdr" xmlns:a="urn:a" xmlns:r="urn:r">${drawing}</xdr:wsDr>`,
        'xl/drawings/_rels/drawing1.xml.rels': `<Relationships>${links}</Relationships>`,
        ...Object.fromEntries(bytes.map((image, index) => [`xl/media/image${index + 1}.png`, image])),
      });
      const typeCells = [
        ['combat', 'A1', 'B630'], ['blast', 'T13', 'A176', 'C630'],
        ['speed', 'T11', 'A343', 'D630'], ['universal', 'T23', 'A486', 'E630'],
      ];
      await writeAssetOverrides(root, {
        schemaVersion: 1, sheetSource: DEFAULT_SHEET_SOURCE, overrides: {}, promoted: [],
        reviewed: { sheetSource: DEFAULT_SHEET_SOURCE, assets: typeCells.map(([id, cell], index) => ({
          id, nameEn: id, category: 'character-types', sheet: { cell, sha256: sha256(bytes[index]) },
        })) },
      });
      for (const category of ['characters', 'artifacts']) {
        const stale = path.join(root, SHEET_LIBRARY, 'assets', category, 'stale.png');
        await mkdir(path.dirname(stale), { recursive: true });
        await writeFile(stale, png);
      }
      await writeFile(path.join(root, 'output/mff-sheet-assets/source.xlsx'), source);

      const first = await syncSheetAssets(root, { offline: true });
      const manifest = (await readJson<SheetAssetManifest>(path.join(root, SHEET_LIBRARY, 'manifest.json')))!;
      const csvPath = path.join(root, SHEET_LIBRARY, 'index.csv');
      const csv = await readFile(csvPath, 'utf8');
      expect(first.counts).toMatchObject({ images: 5, cells: 12 });
      expect(first.categories['character-types'].images).toBe(4);
      expect(manifest.images.find((image) => image.path.startsWith('assets/items/'))?.placements.map(({ cell }) => cell)).toEqual(['B628']);
      expect(csv).not.toMatch(/B621|B2,|C2,|assets\/(?:characters|artifacts)\//);
      for (const [, ...cells] of typeCells) {
        const image = manifest.images.find(({ placements }) => placements.some(({ cell }) => cell === cells[0]))!;
        expect(image.placements.map(({ cell }) => cell)).toEqual(cells);
        expect(image.path).toMatch(/^assets\/character-types\//);
        expect(sha256(await readFile(path.join(root, SHEET_LIBRARY, image.path)))).toBe(image.sha256);
      }
      for (const category of ['characters', 'artifacts']) {
        expect(first.categories).not.toHaveProperty(category);
        await expect(readFile(path.join(root, SHEET_LIBRARY, 'assets', category, 'stale.png'))).rejects.toMatchObject({ code: 'ENOENT' });
      }

      const second = await syncSheetAssets(root, { offline: true });
      expect(second.counts).toEqual(first.counts);
      expect(second.categories).toEqual(first.categories);
      expect(await readFile(csvPath, 'utf8')).toBe(csv);
    } finally {
      const { dir, base } = path.parse(path.resolve(root));
      if (dir !== path.resolve(tmpdir()) || !base.startsWith('mff-sheet-sync-')) throw new Error('Unexpected test directory');
      await rm(await workspacePath(dir, base), { recursive: true, force: true });
    }
  });

  it.each([
    ['가모라', 'gamora'], ['샤론 로저스', 'captainamericasharonrogers'], ['샤론 로져스', 'captainamericasharonrogers'],
    [' M.O.D.O.K. ', 'modok'], ['U.S. 에이전트', 'usagent'], ['X 23', 'x23'], ['로비 레예스', 'ghostriderrobbiereyes'],
    ['썬 버드', 'sunbird'], ['옐로우재킷', 'yellowjacket'], ['케이트 비숍', 'hawkeyekatebishop'], ['스파이터 우먼', 'spiderwoman'],
    ['미즈 마블', 'msmarvelkamalakhan'], ['제인 포스터', 'thorjanefoster'], ['아마데우스 조', 'hulkamadeuscho'],
    ['땅상어 제프', 'jeffthelandshark'], ['더 후드', 'thehood'], ['네가소닉', 'negasonicteenagewarhead'],
    ['나디아 반 다인', 'waspnadiavandyne'], ['벌쳐', 'vulture'], ['모비어스', 'morbius'], ['크레이븐', 'kraventhehunter'],
    ['키드 카이쥬', 'kidkaiju'], ['위플래쉬', 'whiplash'], ['비너스', 'venusaphrodite'],
    ['에이브릴 킨케이드', 'quasaravrilkincaid'], ['웬델 본', 'quasarwendellvaughn'],
  ])('resolves the catalog character for %s', (label, id) => {
    expect(resolveCharacterFromKoreanLabel(label, catalog)?.id).toBe(id);
  });

  it('leaves headings and unknown labels unmatched', () => {
    expect(resolveCharacterFromKoreanLabel('일반', catalog)).toBeUndefined();
    expect(resolveCharacterFromKoreanLabel(' ', catalog)).toBeUndefined();
  });
});
