/** Canonical source IDs. Keep this normalization stable across sync and catalog joins. */
export const slugify = (name: string) =>
  name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '').trim();
