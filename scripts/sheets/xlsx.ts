import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

const END = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX_ENTRY_BYTES = 128 * 1024 * 1024;
const MAX_TOTAL_BYTES = 512 * 1024 * 1024;

export function readZipEntries(buffer: Buffer): Map<string, Buffer> {
  let end = buffer.length - 22;
  const earliest = Math.max(0, end - 0xffff);
  while (end >= earliest) {
    if (buffer.readUInt32LE(end) === END && end + 22 + buffer.readUInt16LE(end + 20) === buffer.length) break;
    end--;
  }
  if (end < earliest) throw new Error('ZIP end of central directory was not found');
  const count = buffer.readUInt16LE(end + 10);
  const size = buffer.readUInt32LE(end + 12);
  let cursor = buffer.readUInt32LE(end + 16);
  if (buffer.readUInt32LE(end + 4) !== 0 || count !== buffer.readUInt16LE(end + 8)
    || count === 0xffff || cursor + size !== end) throw new Error('Unsupported or invalid ZIP directory');

  const directoryStart = cursor;
  const entries = new Map<string, Buffer>();
  let totalBytes = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > end || buffer.readUInt32LE(cursor) !== CENTRAL) throw new Error('Invalid ZIP central entry');
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameEnd = cursor + 46 + buffer.readUInt16LE(cursor + 28);
    const local = buffer.readUInt32LE(cursor + 42);
    const next = nameEnd + buffer.readUInt16LE(cursor + 30) + buffer.readUInt16LE(cursor + 32);
    totalBytes += uncompressedSize;
    if (next > end || ![0, 8].includes(method) || flags & 1 || uncompressedSize > MAX_ENTRY_BYTES || totalBytes > MAX_TOTAL_BYTES) {
      throw new Error('Unsupported ZIP compression, encryption or entry size');
    }
    const name = buffer.toString('utf8', cursor + 46, nameEnd);
    if (!name || entries.has(name) || local + 30 > directoryStart || buffer.readUInt32LE(local) !== LOCAL
      || buffer.readUInt16LE(local + 8) !== method) throw new Error('Invalid ZIP local entry');
    const localNameEnd = local + 30 + buffer.readUInt16LE(local + 26);
    const start = localNameEnd + buffer.readUInt16LE(local + 28);
    if (start + compressedSize > directoryStart || buffer.toString('utf8', local + 30, localNameEnd) !== name) {
      throw new Error(`Invalid ZIP data bounds for ${name}`);
    }
    const compressed = buffer.subarray(start, start + compressedSize);
    const contents = method === 0 ? compressed : inflateRawSync(compressed, { maxOutputLength: Math.max(1, uncompressedSize) });
    if (contents.length !== uncompressedSize) throw new Error(`Invalid ZIP entry size for ${name}`);
    entries.set(name, contents);
    cursor = next;
  }
  if (cursor !== end) throw new Error('ZIP directory length does not match its entries');
  return entries;
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXml(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/g, (_, value: string) => {
    if (!value.startsWith('#')) return entities[value];
    const code = value.startsWith('#x') ? parseInt(value.slice(2), 16) : Number(value.slice(1));
    return String.fromCodePoint(code);
  });
}

type XmlElement = { attributes: Record<string, string>; contents: string };

function elements(xml: string, name: string): XmlElement[] {
  const prefix = '(?:[\\w.-]+:)?';
  const pattern = new RegExp(`<${prefix}${name}(?=[\\s/>])([^<>]*?)(?:/>|>([\\s\\S]*?)<\\/${prefix}${name}\\s*>)`, 'g');
  return Array.from(xml.matchAll(pattern), ([, raw, contents]) => ({
    attributes: Object.fromEntries(Array.from(raw.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
      ([, key, double, single]) => [key, decodeXml(double ?? single)])),
    contents: contents ?? '',
  }));
}

function text(xml: string, name: string): string {
  return elements(xml, name).map(({ contents }) => decodeXml(contents)).join('');
}

function relationshipPath(document: string): string {
  return path.posix.join(path.posix.dirname(document), '_rels', path.posix.basename(document) + '.rels');
}

function relationships(entries: Map<string, Buffer>, document: string): Map<string, string> {
  const xml = entries.get(relationshipPath(document))?.toString('utf8') ?? '';
  const links = new Map<string, string>();
  for (const { attributes: { Id, Target, TargetMode } } of elements(xml, 'Relationship')) {
    if (!Id || !Target || TargetMode === 'External' || /[\\:\x00]/.test(Target)) continue;
    const target = path.posix.normalize(Target.startsWith('/') ? Target.slice(1) : path.posix.join(path.posix.dirname(document), Target));
    if (target.startsWith('xl/')) links.set(Id, target);
  }
  return links;
}

export type SheetAnchor = { row: number; col: number; cell: string; part: string };
const cellPattern = /^([A-Z]+)([1-9]\d*)$/;

function columnName(col: number): string {
  let result = '';
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result;
  return result;
}

export function extractSheetPlacementsFromXlsx(xlsxBuffer: Buffer, requestedSheet?: string) {
  const entries = readZipEntries(xlsxBuffer);
  function xml(name: string): string {
    const entry = entries.get(name);
    if (!entry) throw new Error(`Missing XLSX part ${name}`);
    return entry.toString('utf8').replace(/<!--[\s\S]*?-->/g, '');
  }
  const workbook = 'xl/workbook.xml';
  const sheets = elements(xml(workbook), 'sheet');
  const index = requestedSheet === undefined ? 0 : sheets.findIndex(({ attributes }) => attributes.name === requestedSheet);
  const sheet = sheets[index];
  const sheetName = sheet?.attributes.name;
  if (!sheetName) throw new Error(`XLSX worksheet ${requestedSheet ?? ''} was not found`);
  const workbookLinks = relationships(entries, workbook);
  const sheetPath = workbookLinks.get(sheet.attributes['r:id']) ?? `xl/worksheets/sheet${index + 1}.xml`;
  const sheetXml = xml(sheetPath);
  const strings = entries.has('xl/sharedStrings.xml')
    ? elements(xml('xl/sharedStrings.xml'), 'si').map(({ contents }) => text(contents, 't')) : [];
  const values = new Map<string, string>();
  for (const { attributes: { r, t }, contents } of elements(sheetXml, 'c')) {
    if (!cellPattern.test(r ?? '')) continue;
    if (t === 'inlineStr') values.set(r, text(contents, 't'));
    if (t !== 's') continue;
    const sharedIndex = text(contents, 'v');
    if (!/^\d+$/.test(sharedIndex) || strings[Number(sharedIndex)] === undefined) throw new Error(`Invalid shared string at ${r}`);
    values.set(r, strings[Number(sharedIndex)]);
  }
  const headers = new Map<number, string>();
  for (const { attributes: { ref } } of elements(sheetXml, 'mergeCell')) {
    const [first, last] = (ref ?? '').split(':');
    const row = first.match(cellPattern)?.[2];
    const value = values.get(first);
    if (row && last === 'Z' + row && value !== undefined) headers.set(Number(row), value);
  }

  const sheetLinks = relationships(entries, sheetPath);
  const drawingRefs = elements(sheetXml, 'drawing');
  const drawingPaths = drawingRefs.length
    ? drawingRefs.map(({ attributes }) => sheetLinks.get(attributes['r:id']) ?? 'xl/drawings/drawing1.xml')
    : entries.has('xl/drawings/drawing1.xml') && sheets.length === 1 ? ['xl/drawings/drawing1.xml'] : [];
  const anchors: SheetAnchor[] = [];
  const occupied = new Set<string>();
  for (const drawing of new Set(drawingPaths)) {
    const links = relationships(entries, drawing);
    const document = xml(drawing);
    for (const { contents } of [...elements(document, 'oneCellAnchor'), ...elements(document, 'twoCellAnchor')]) {
      const blip = elements(contents, 'blip')[0];
      if (!blip) continue;
      const from = elements(contents, 'from')[0]?.contents ?? '';
      const startRow = text(from, 'row');
      const startCol = text(from, 'col');
      const row = Number(startRow) + 1;
      const col = Number(startCol);
      const part = links.get(blip.attributes['r:embed']);
      const cell = columnName(col) + row;
      if (!/^\d+$/.test(startRow) || !/^\d+$/.test(startCol) || row > 1048576 || col > 16383
        || !part?.startsWith('xl/media/') || !entries.has(part) || occupied.has(cell)) {
        throw new Error(`Invalid or duplicate XLSX image anchor at ${cell}`);
      }
      occupied.add(cell);
      anchors.push({ row, col, cell, part });
    }
  }
  anchors.sort((a, b) => a.row - b.row || a.col - b.col);
  return { sheetName, anchors, values, headers, entries };
}
