// Order of the pictures inside the two texture arrays. The bake scripts and the game share this list.
export const FOLIAGE = ['rain', 'dense', 'rubber', 'silveroak', 'pine', 'palm', 'banana', 'bamboo', 'fern', 'shrub', 'flower', 'teatop',
  'teashoot', 'creeper', 'tallgrass', 'weeds', 'taro', 'litter', 'palmbark', 'culm', 'bark', 'barkpale', 'barkpine', 'rock'];
export const SURFACE = ['plain', 'plaster', 'laterite', 'tiles', 'concrete', 'wood', 'sheet', 'granite', 'moss', 'rubble', 'thatch', 'soil'];
/** Layers without holes: they tile and ignore alpha */
export const SOLID = new Set(['teatop', 'palmbark', 'culm', 'bark', 'barkpale', 'barkpine', 'rock']);
const index = (list) => Object.fromEntries(list.map((n, i) => [n, i]));
export const F = index(FOLIAGE), T = index(SURFACE);
/** Tree models baked from ez-tree, in file order */
export const TREES = ['rainA', 'rainB', 'broadA', 'broadB', 'silveroak', 'pine', 'banyan', 'rubber', 'shola', 'sapling'];
/** Everything that has a far picture: baked trees, then the palms and clumps made in code */
export const CELLS = [...TREES, 'coconutA', 'coconutB', 'areca', 'banana', 'bamboo', 'shrubfar'];
