// Все модели игра берёт отсюда по имени.
// Чтобы заменить нарисованную кодом модель файлом, достаточно вернуть здесь
// загруженную из файла геометрию (с цветом в вершинах) под тем же именем.
// Размер: 1 клетка карты = 1 единица, низ модели на высоте 0.

import { NATURE } from './nature.js';
import { PLACES } from './places.js';
import { BUILDINGS } from './buildings.js';
import { DECOR } from './decor.js';
import { KIND, hash } from '../codes.js';
import { groundShade } from './geometry.js';

const builders = { ...NATURE, ...PLACES, ...BUILDINGS, ...DECOR, banner: PLACES.flag };
const cache = new Map();
// Огонь светится сам, крылья мельницы крутятся, а мелочь слишком мала для затенения.
const NO_SHADE = new Set(['flame', 'blades', 'flowersWhite', 'flowersYellow', 'flowersPink', 'tuft', 'reeds']);

export function getModel(name) {
  let geometry = cache.get(name);
  if (!geometry) {
    geometry = builders[name]();
    if (!NO_SHADE.has(name)) groundShade(geometry);
    geometry.userData.shared = true;
    cache.set(name, geometry);
  }
  return geometry;
}

const BY_KIND = {
  [KIND.TOWNHALL]: 'townhall',
  [KIND.FARM]: 'farm',
  [KIND.WINDMILL]: 'windmill',
  [KIND.LUMBER]: 'lumber',
  [KIND.QUARRY]: 'quarry',
  [KIND.MINE]: 'mine',
  [KIND.FISHER]: 'fisher',
  [KIND.WAREHOUSE]: 'warehouse',
  [KIND.MARKET]: 'market',
  [KIND.SAGE_TOWER]: 'sageTower',
  [KIND.CASTLE]: 'castle',
  [KIND.GATE]: 'gate',
  [KIND.TOWER]: 'tower',
  [KIND.OAK]: 'oak',
  [KIND.PINE]: 'pine',
  [KIND.BIRCH]: 'birch',
  [KIND.FLOWERBED]: 'flowerbed',
  [KIND.BENCH]: 'bench',
  [KIND.LANTERN]: 'lantern',
  [KIND.WELL]: 'well',
  [KIND.FOUNTAIN]: 'fountain',
  [KIND.STATUE]: 'statue',
  [KIND.HAYSTACK]: 'haystack',
  [KIND.BANNER]: 'banner',
};

/** Модель постройки. Домов три вида: какой достанется — зависит от места. */
export const modelName = (kind, x, y) =>
  kind === KIND.HOUSE ? `house${Math.floor(hash(x, y, 70) * 3)}` : BY_KIND[kind];
