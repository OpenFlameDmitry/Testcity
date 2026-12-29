// Все модели игра берёт отсюда по имени.
// Чтобы заменить нарисованную кодом модель файлом, достаточно вернуть здесь
// загруженную из файла геометрию (с цветом в вершинах) под тем же именем.
// Размер: 1 клетка карты = 1 единица, низ модели на высоте 0.

import { NATURE } from './nature.js';
import { PLACES } from './places.js';

const builders = { ...NATURE, ...PLACES };
const cache = new Map();

export function getModel(name) {
  let geometry = cache.get(name);
  if (!geometry) {
    geometry = builders[name]();
    geometry.userData.shared = true;
    cache.set(name, geometry);
  }
  return geometry;
}
