import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import {
  STUDIO_ASSET_TITLE_MAX_LENGTH, STUDIO_IMAGE_MAX_BYTES,
  type AssetPeerComparison, type SheetSourceConfig, type StudioAssetChanges, type UnifiedAsset, type UnifiedAssetCategory,
} from '../../packages/data/src/syncStudioTypes';
import { sha256 } from '../assets/cache';
import { jsonBytes, readJson, replaceFiles, workspacePath } from '../assets/files';
import { AssetInputError } from '../assets/overrides';

export const STUDIO_EDITS_FILE = 'packages/data/studio-asset-edits.json';
export const STUDIO_IMAGES_DIR = 'packages/data/studio-asset-images';
export const STUDIO_IMAGE_FILENAME = /^[a-f0-9]{64}\.(?:png|jpg|webp)$/;
const imageBase64 = /^(?:[A-Za-z0-9+/]+={0,2})$/;
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/;
const maxPixels = 16_777_216;

type StoredImage = { file: string; sha256: string; width: number; height: number; bytes: number; format: string };
type Edit = {
  key: string;
  version: string;
  updatedAt: string;
  title?: string;
  category?: UnifiedAssetCategory;
  image?: StoredImage;
  created?: true;
};
type EditFile = { schemaVersion: 1; assets: Edit[] };

export class StudioAssetConflict extends Error {}

export function studioAssetKey(asset: UnifiedAsset, source?: SheetSourceConfig) {
  if (asset.cardId) return `card:${asset.cardId}`;
  if (asset.reviewedId) return `reviewed:${asset.reviewedId}`;
  if (asset.sheet && source) return `${asset.id}:${source.spreadsheetId}:${source.gid}`;
  return asset.id;
}

export async function readStudioAssetEdits(root: string): Promise<EditFile> {
  const manifest = await readJson<EditFile>(await workspacePath(root, STUDIO_EDITS_FILE));
  if (!manifest) return { schemaVersion: 1, assets: [] };
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.assets)) throw new Error('Invalid Studio asset edits');
  return manifest;
}

function preview(image: StoredImage, title: string): AssetPeerComparison {
  const { file, ...metadata } = image;
  return { ...metadata, id: `studio-image:${image.sha256}`, origin: 'local', title, subtitle: file, previewUrl: `/media/studio/${file}` };
}

export function applyStudioAssetEdit(asset: UnifiedAsset, edit: Edit | undefined): UnifiedAsset {
  if (!edit) return asset;
  const { title = asset.title, category = asset.category, version, updatedAt, image, created } = edit;
  return {
    ...asset, title, category,
    studioEdit: {
      version, updatedAt, created, image: image && preview(image, title),
      originalCategory: category !== asset.category ? asset.category : undefined,
    },
  };
}

export function manuallyAddedStudioAssets(edits: Edit[]): UnifiedAsset[] {
  return edits.flatMap((edit) => {
    if (!edit.created || !edit.title || !edit.category || !edit.image) return [];
    const image = preview(edit.image, edit.title);
    return [applyStudioAssetEdit({
      ...image, id: edit.key, category: edit.category, subtitle: '', tags: [], matchedPeers: [],
    }, edit)];
  });
}

function normalizedTitle(title: string | undefined) {
  if (title === undefined) return undefined;
  const value = title.trim();
  if (!value || value.length > STUDIO_ASSET_TITLE_MAX_LENGTH || /[\r\n\0]/.test(value)) {
    throw new AssetInputError(`이름을 ${STUDIO_ASSET_TITLE_MAX_LENGTH}자 이내로 입력해 주세요.`);
  }
  return value;
}

async function uploadedImage(encoded: string): Promise<{ image: StoredImage; bytes: Buffer }> {
  if (!imageBase64.test(encoded) || encoded.length % 4 !== 0 || encoded.length > Math.ceil(STUDIO_IMAGE_MAX_BYTES / 3) * 4) {
    throw new AssetInputError('8MB 이하의 PNG, JPEG 또는 WebP 이미지를 선택해 주세요.');
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > STUDIO_IMAGE_MAX_BYTES) throw new AssetInputError('8MB 이하의 이미지를 선택해 주세요.');
  const input = sharp(bytes, { limitInputPixels: maxPixels, failOn: 'error' });
  const metadata = await input.metadata().catch(() => undefined);
  const { format, width, height, pages, orientation } = metadata ?? {};
  if ((format !== 'png' && format !== 'jpeg' && format !== 'webp') || !width || !height || (pages ?? 1) > 1) {
    throw new AssetInputError('PNG, JPEG 또는 단일 프레임 WebP 이미지를 선택해 주세요.');
  }
  await input.stats().catch(() => { throw new AssetInputError('이미지 파일을 읽을 수 없어요.'); });
  const hash = sha256(bytes);
  const rotated = (orientation ?? 1) >= 5;
  const file = `${hash}.${format === 'jpeg' ? 'jpg' : format}`;
  return { bytes, image: { file, sha256: hash, width: rotated ? height : width, height: rotated ? width : height, bytes: bytes.length, format: format.toUpperCase() } };
}

export async function saveStudioAsset(root: string, target: { key: string; expectedVersion: string | null } | { createId: string }, changes: StudioAssetChanges) {
  const creation = 'createId' in target;
  if (creation && !uuid.test(target.createId)) throw new AssetInputError('잘못된 등록 요청이에요.');
  const key = creation ? `manual:${target.createId}` : target.key;
  const manifest = await readStudioAssetEdits(root);
  const existing = manifest.assets.find((asset) => asset.key === key);
  if (creation && existing?.created) return key;
  if (!creation && (existing?.version ?? null) !== target.expectedVersion) {
    throw new StudioAssetConflict('다른 창에서 에셋이 변경됐어요. 최신 내용을 불러온 뒤 다시 저장해 주세요.');
  }
  const title = normalizedTitle(changes.title);
  if (creation && (!title || !changes.category || !changes.image)) throw new AssetInputError('이름, 분류, 이미지를 입력해 주세요.');
  if (existing?.created && changes.image === null) throw new AssetInputError('직접 추가한 항목에는 이미지가 필요해요.');
  const upload = typeof changes.image === 'string' ? await uploadedImage(changes.image) : undefined;
  const image = changes.image === null ? undefined : upload?.image ?? existing?.image;
  const edit: Edit = {
    key, title: title ?? existing?.title, category: changes.category ?? existing?.category, image,
    version: randomUUID(), updatedAt: new Date().toISOString(), created: creation || existing?.created ? true : undefined,
  };
  manifest.assets = [...manifest.assets.filter((asset) => asset.key !== key), edit];
  const files: Array<[string, Buffer | string]> = [];
  if (upload) files.push([await workspacePath(root, `${STUDIO_IMAGES_DIR}/${upload.image.file}`), upload.bytes]);
  files.push([await workspacePath(root, STUDIO_EDITS_FILE), jsonBytes(manifest)]);
  await replaceFiles(files);
  return key;
}
