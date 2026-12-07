// These older character paths are byte-identical copies of the local uniform images.
export const uniformPortraitAliases = [
  'blackcat3', 'deadpool', 'dormammu1', 'greengoblin4', 'hulk8', 'jeangrey3', 'magneto3',
  'morganlefay1', 'shuri', 'spiderman11', 'thanos6', 'valkyrie2', 'whitefox2',
].map((id) => ({
  legacy: `/mff-assets/characters/${id}.webp`,
  uniform: `/mff-assets/uniforms/${id}.webp`,
  thumbnail: `/images-thumbnails/portraits/md/${id}.png`,
  full: `/images/portraits/${id}.png`,
}));
