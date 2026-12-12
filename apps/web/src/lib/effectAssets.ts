import { resolveMffImageUrl, thanosvibsAttributeIconUrl } from '@mff-data-hub/data/images';

/** Effect keys drawn with the game's own attribute icon (filename without extension). */
export const EFFECT_ASSET: Partial<Record<string, string>> = {
  phys: 'strong', energy: 'energyprojection', def: 'durability', heal: 'healing', allSpd: 'fastmovement',
  burn: 'buff_burn', shock: 'buff_shock', stun: 'buff_paralyze', silence: 'buff_silence', snare: 'buff_snare',
  flame: 'flame', cold: 'chill', lightning: 'shock', poison: 'poison', mind: 'mind',
};

/** Every attribute icon the effect icons need; the web asset sync caches these. */
export const effectAssetNames = [...new Set([...Object.values(EFFECT_ASSET), 'buff_fracture'])] as string[];

/** Source URL of an effect asset; flame keeps the locally fixed copy used by the attribute filters. */
export const effectAssetSource = (name: string) => (name === 'flame' ? '/mff-assets/attributes/flame.png' : thanosvibsAttributeIconUrl(name));

export const effectAssetUrl = (name: string) => resolveMffImageUrl(effectAssetSource(name));
