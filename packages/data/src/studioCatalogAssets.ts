import { isSheetExcludedCategory } from './assetIdentity';
import { normalizeMffSourceImageUrl } from './imageUrls';
import { mffAttributeGroups } from './mffAttributes';
import { uniformPortraitAliases } from './uniformPortraitAliases';
import type {
  CatalogAssetSource, CatalogCharacterReference, CatalogImageKind, CatalogImageVariant, RelatedCatalogAsset,
  StudioAssetSubcategory, StudioCharacterType, UnifiedAsset, UnifiedAssetCategory,
} from './syncStudioTypes';

type Image = { name?: string; imageUrl?: string; sourceImageUrl?: string; localImageUrl?: string; portraitId?: string; baseCharacter?: boolean };
type RuntimeCharacter = CatalogCharacterReference & Image & { type?: string; uniforms?: Image[]; artifact?: Image };
type SourceImage = Image & { id?: string; characterId?: string; portraitUrl?: string; localPortraitUrl?: string };
type SourceAppearance = SourceImage & { uniform?: string };
type SourceCatalog = { characters?: (SourceImage & { combatType?: string })[]; uniforms?: SourceImage[]; artifacts?: SourceImage[]; attributes?: SourceAppearance[] };
type CatalogEntity = {
  id: string;
  entityId: string;
  kind: CatalogImageKind;
  character: CatalogCharacterReference;
  title: string;
  sources: string[];
  localSources: string[];
  characterType?: StudioCharacterType;
  baseAppearance?: boolean;
};

const categories = { portrait: 'characters', uniform: 'uniforms', artifact: 'artifacts' } as const;
const thumbnailPrefix = '/images-thumbnails/portraits/md/';
const portraitPrefix = '/images/portraits/';

const attributeSections = ['side', 'gender', 'species', 'instinct', 'skill', 'ability'] as const;
const attributesByIcon = new Map<string, { group: typeof attributeSections[number]; label: string }>(attributeSections.flatMap((group) =>
  mffAttributeGroups[group].options.map(([, filename, label]) => [filename, { group, label }] as const)));

export const studioAssetSubcategories: Partial<Record<UnifiedAssetCategory | 'all', ReadonlyArray<readonly [StudioAssetSubcategory, string]>>> = {
  characters: [...mffAttributeGroups.type.options.map(([, id, label]) => [id, label] as const), ['unclassified', '타입 미분류']],
  attributes: attributeSections.map((group) => [group, mffAttributeGroups[group].label]),
};

export function studioAttribute(sourceKey?: string, reviewedId?: string) {
  const reviewedIcon = reviewedId?.replace(/^attribute-/, '').replace(/^buff-/, 'buff_').replace(/^instinct-/, 'instinct_');
  return (reviewedIcon ? attributesByIcon.get(reviewedIcon) : undefined) ?? attributesByIcon.get(imageStem(sourceKey) ?? '');
}

export function studioAssetSubcategory(asset: UnifiedAsset, category: string = asset.category): StudioAssetSubcategory | undefined {
  if (category === 'characters') return asset.characterType ?? 'unclassified';
  if (category === 'attributes') return studioAttribute(asset.sourceKey, asset.reviewedId)?.group ?? 'ability';
}

function characterType(value?: string) {
  return mffAttributeGroups.type.options.find(([key]) => key.toLowerCase() === value?.trim().toLowerCase())?.[1];
}

function imageKey(url?: string) {
  return url && normalizeMffSourceImageUrl(url).split(/[?#]/, 1)[0]
    .replace(/^https?:\/\/(?:www\.)?thanosvibs\.money(?=\/)/i, '');
}

function imageStem(key?: string) {
  return key?.split('/').at(-1)?.replace(/\.[^.]+$/, '');
}

export function buildStudioCatalogEntities(runtime: RuntimeCharacter[], thanos?: SourceCatalog): CatalogEntity[] {
  const names = new Map(thanos?.characters?.map(({ id, name }) => [id, name]));
  const characters = new Map<string, CatalogCharacterReference>();
  for (const { id, name, englishName } of runtime) characters.set(id, { id, name, englishName: englishName ?? names.get(id) });
  for (const { id, name } of thanos?.characters ?? []) {
    if (id && name && !characters.has(id)) characters.set(id, { id, name, englishName: name });
  }

  const entities = new Map<string, CatalogEntity>();
  function add(kind: CatalogImageKind, character: CatalogCharacterReference, image: Image, type?: StudioCharacterType) {
    const paths = [...new Set([image.sourceImageUrl, image.imageUrl, image.localImageUrl].map(imageKey))];
    const sources = paths.filter((key): key is string => !!key && (kind === 'artifact'
      ? key.startsWith('/images/artifacts/')
      : key.startsWith(thumbnailPrefix) || key.startsWith(portraitPrefix)));
    const localSources = paths.filter((key): key is string => !!key && key.startsWith('/mff-assets/' + categories[kind] + '/'));
    const title = image.name || character.name;
    const entityId = kind === 'portrait' ? character.id : image.portraitId || imageStem(sources[0] ?? localSources[0]) || title;
    const id = kind === 'portrait' ? character.assetId! : `catalog:${kind}:${encodeURIComponent(character.id)}:${encodeURIComponent(entityId)}`;
    const previous = entities.get(id);
    if (previous) {
      previous.sources = [...new Set([...previous.sources, ...sources])];
      previous.localSources = [...new Set([...previous.localSources, ...localSources])];
      previous.characterType ??= type;
      return;
    }
    entities.set(id, { id, entityId, kind, character, title, sources, localSources, characterType: type, baseAppearance: image.baseCharacter || undefined });
  }

  for (const character of characters.values()) character.assetId = 'catalog:character:' + encodeURIComponent(character.id);
  for (const item of runtime) {
    const character = characters.get(item.id)!;
    add('portrait', character, item, characterType(item.type));
    for (const uniform of item.uniforms ?? []) add('uniform', character, uniform);
    if (item.artifact) add('artifact', character, item.artifact);
  }
  for (const item of thanos?.characters ?? []) {
    const character = item.id && characters.get(item.id);
    if (character) add('portrait', character, { name: character.name, imageUrl: item.portraitUrl, localImageUrl: item.localPortraitUrl }, characterType(item.combatType));
  }
  for (const item of thanos?.attributes ?? []) {
    const character = item.characterId && characters.get(item.characterId);
    if (character) add('uniform', character, {
      name: item.uniform, portraitId: item.portraitId, baseCharacter: item.baseCharacter,
      imageUrl: item.portraitUrl, localImageUrl: item.localPortraitUrl,
    });
  }
  for (const [kind, rows] of [['uniform', thanos?.uniforms], ['artifact', thanos?.artifacts]] as const) {
    for (const item of rows ?? []) {
      const character = item.characterId && characters.get(item.characterId);
      if (character) add(kind, character, { ...item, imageUrl: item.imageUrl ?? item.portraitUrl });
    }
  }
  return [...entities.values()];
}

function pixels(image: CatalogImageVariant) {
  return (image.width ?? 0) * (image.height ?? 0);
}

export function assetDisplayImage(asset: UnifiedAsset) {
  return asset.studioEdit?.image ?? asset.preferredImage ?? asset.catalogPreview ?? asset;
}

function summarize(asset: UnifiedAsset): RelatedCatalogAsset {
  const { width, height, format } = assetDisplayImage(asset);
  const { id, title, origin, previewUrl, fallbackPreviewUrl, baseAppearance } = asset;
  return { id, title, origin, previewUrl, fallbackPreviewUrl, width, height, format, baseAppearance, catalogSources: asset.catalogSources ?? [] };
}

export function mergeStudioCatalogImages(assets: UnifiedAsset[], entities: CatalogEntity[]) {
  const bySource = new Map(assets.flatMap((asset) => !asset.sheet && asset.sourceKey ? [[asset.sourceKey, asset] as const] : []));
  const localOwners = new Map<string, string | null>();
  for (const entity of entities) {
    for (const key of entity.localSources) {
      localOwners.set(key, localOwners.has(key) ? null : entity.id);
    }
  }

  const aliases = new Map<string, UnifiedAsset>();
  const portraits = new Map<string, UnifiedAsset>();
  const catalog = entities.map((entity): UnifiedAsset => {
    const { character, id, entityId, title, kind } = entity;
    const raw = new Map<UnifiedAsset, CatalogImageVariant['role']>();
    for (const key of entity.sources) {
      const source = bySource.get(key);
      if (source) raw.set(source, 'original');
      const alternate = key.startsWith(thumbnailPrefix) ? key.replace(thumbnailPrefix, portraitPrefix)
        : key.startsWith(portraitPrefix) ? key.replace(portraitPrefix, thumbnailPrefix) : undefined;
      const variant = alternate && bySource.get(alternate);
      if (variant && !raw.has(variant)) raw.set(variant, key.startsWith(thumbnailPrefix) ? 'full-portrait' : 'original');
    }
    for (const key of entity.localSources) {
      const local = bySource.get(key);
      if (localOwners.get(key) === id && local?.catalogSourcePreviewUrl) raw.set(local, kind);
    }

    const catalogImages = [...raw].map(([asset, role]): CatalogImageVariant => ({
      id: asset.id, origin: asset.origin, title, subtitle: character.name, role,
      previewUrl: asset.catalogSourcePreviewUrl ?? asset.previewUrl,
      sourceKey: asset.sourceKey, sourceUrl: asset.sourceUrl, width: asset.width, height: asset.height,
      bytes: asset.bytes, format: asset.format, sha256: asset.sha256,
    })).sort((a, b) => pixels(b) - pixels(a) || Number(b.format === 'PNG') - Number(a.format === 'PNG')
      || Number(b.origin === 'thanos') - Number(a.origin === 'thanos'));
    const catalogSources: CatalogAssetSource[] = [];
    for (const origin of ['thanos', 'local'] as const) {
      if (catalogImages.some((image) => image.origin === origin)) catalogSources.push(origin);
    }
    const original = bySource.get(entity.sources[0]) ?? [...raw.keys()][0];
    const [catalogPreview] = catalogImages;
    const composite: UnifiedAsset = {
      ...original, id, title, subtitle: kind === 'portrait' ? character.englishName ?? character.id : character.name,
      category: categories[kind], origin: catalogSources[0] ?? 'local', matchedCharacter: character,
      catalogImages, catalogPreview, catalogSources, catalogEntityId: entityId, baseAppearance: entity.baseAppearance,
      previewUrl: catalogPreview?.previewUrl ?? '',
      fallbackPreviewUrl: catalogImages.find((image) => image.previewUrl !== catalogPreview?.previewUrl)?.previewUrl,
      sourceKey: original?.sourceKey ?? entity.sources[0] ?? entity.localSources[0],
      width: catalogPreview?.width, height: catalogPreview?.height, format: catalogPreview?.format,
      bytes: catalogPreview?.bytes, sha256: catalogPreview?.sha256, matchedPeers: original?.matchedPeers ?? [],
      tags: [entityId, ...entity.sources, ...entity.localSources.filter((key) => localOwners.get(key) === id),
        ...catalogImages.flatMap(({ sourceKey }) => sourceKey ? [sourceKey] : [])],
    };
    if (kind === 'portrait') {
      composite.characterType = entity.characterType;
      composite.relatedAssets = { uniforms: [], artifacts: [] };
      portraits.set(character.id, composite);
    }
    // Legacy source-based IDs resolve to the character when its portrait also represents a uniform.
    for (const asset of raw.keys()) {
      if (kind === 'portrait' || !aliases.has(asset.id)) aliases.set(asset.id, composite);
    }
    return composite;
  });
  for (const { legacy, uniform } of uniformPortraitAliases) {
    const old = bySource.get(legacy);
    const current = bySource.get(uniform);
    if (!old?.sha256 || !current || old.sha256 !== current.sha256 || aliases.has(old.id)) continue;
    const asset = aliases.get(current.id);
    if (asset?.category !== 'uniforms') continue;
    aliases.set(old.id, asset);
    asset.tags.push(legacy);
  }
  for (const asset of catalog) {
    const related = portraits.get(asset.matchedCharacter!.id)?.relatedAssets;
    if (asset.category === 'uniforms') related?.uniforms.push(summarize(asset));
    if (asset.category === 'artifacts') related?.artifacts.push(summarize(asset));
  }

  const residuals = assets.filter((asset) => !aliases.has(asset.id)).map((asset): UnifiedAsset => {
    if (asset.sheet || !isSheetExcludedCategory(asset.category)) return asset;
    const key = asset.sourceKey ?? '';
    const catalogUnlinked = /^\/(?:images|mff-assets)\/banners\//.test(key) ? 'banner'
      : localOwners.get(key) === null ? 'ambiguous' : 'unlinked';
    return { ...asset, category: 'other', catalogUnlinked };
  });
  return { listed: [...catalog, ...residuals], aliases };
}

export function studioOriginMatches(asset: UnifiedAsset, origin: string): boolean {
  if (origin === 'matched') return asset.origin === 'both';
  if (origin === 'sheets-only') return asset.origin === 'sheets';
  if (origin === 'applied') return !!(asset.appliedOverride || asset.promotedRecord || asset.preferredImage);
  if (origin === 'sheets') return !!asset.sheet;
  if (asset.catalogSources && (origin === 'thanos' || origin === 'local')) return asset.catalogSources.includes(origin);
  if ((asset.reviewedId || asset.cardId) && (origin === 'thanos' || origin === 'local')) {
    return asset.origin === origin || asset.matchedPeers.some((peer) => peer.origin === origin);
  }
  return origin === 'all' || asset.origin === origin;
}

export function studioOriginCounts() {
  return { all: 0, matched: 0, 'sheets-only': 0, thanos: 0, local: 0, applied: 0 };
}
