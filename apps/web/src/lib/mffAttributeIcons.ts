import { thanosvibsAttributeIconUrl } from '@mff-data-hub/data/images';
import { mffAttributeGroups, type MffAttributeGroup } from '@mff-data-hub/data/mff-attributes';

export type AttributeFilterKey = Exclude<MffAttributeGroup, 'skill'>;

export type MffAttributeIcon = {
  key: string;
  group: AttributeFilterKey;
  label: string;
  src: string;
};

export type FilterIconGroup = {
  key: AttributeFilterKey;
  label: string;
  options: MffAttributeIcon[];
};

const filterOrder = ['type', 'species', 'gender', 'side', 'instinct', 'ability'] as const;
export const filterIconGroups: FilterIconGroup[] = filterOrder.map((key) => {
  const { label, options } = mffAttributeGroups[key];
  return {
    key, label, options: options.map(([value, filename, name]) => ({
      key: value, group: key, label: name,
      src: filename === 'flame' ? '/mff-assets/attributes/flame.png' : thanosvibsAttributeIconUrl(filename),
    })),
  };
});

export function normalizeAttributeKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

const iconsByGroupAndKey = new Map<string, MffAttributeIcon>();
const iconsByKey = new Map<string, MffAttributeIcon>();
for (const group of filterIconGroups) {
  for (const option of group.options) {
    iconsByGroupAndKey.set(`${group.key}:${normalizeAttributeKey(option.key)}`, option);
    iconsByKey.set(normalizeAttributeKey(option.key), option);
  }
}

const attributeAliases: Record<string, string> = {
  weaponmaster: 'weaponsmaster',
};

export function getMffAttributeIcon(value?: string, group?: AttributeFilterKey) {
  if (!value || value === 'ALL' || value === 'Any' || value === 'Unknown') return undefined;
  const normalized = attributeAliases[normalizeAttributeKey(value)] ?? normalizeAttributeKey(value);
  const key = group === 'side' && normalized === 'other' ? 'neutral' : normalized;
  return group ? iconsByGroupAndKey.get(`${group}:${key}`) : iconsByKey.get(key);
}

export function getMffAbilityIcons(tags: string[] = []) {
  const icons = tags
    .map((tag) => getMffAttributeIcon(tag, 'ability'))
    .filter((item): item is MffAttributeIcon => Boolean(item));
  return Array.from(new Map(icons.map((item) => [item.key, item])).values());
}
