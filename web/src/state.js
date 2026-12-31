// Мир на Rust, его копия для отрисовки и память города на устройстве.

import { World } from '../pkg/testcity_core.js';

const cityKey = (seed) => `testcity.city.${seed}`;
const EMPTY = '1;;;';

/** Переписывает из Rust то, что меняется при стройке. */
export function syncMap(map) {
  const { world, size } = map;
  map.features = world.features();
  map.roads = world.roads();
  map.objects = new Map();
  map.occupied = new Int32Array(size * size);
  const flat = world.objects();
  for (let n = 0; n < flat.length; n += 5) {
    const [id, kind, x, y, rot] = flat.subarray(n, n + 5);
    const [w, h] = World.footprint(kind, rot);
    map.objects.set(id, { id, kind, x, y, rot, w, h });
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) map.occupied[(y + dy) * size + x + dx] = id;
    }
  }
}

export function createMap(seed) {
  const world = new World(seed);
  try {
    const saved = localStorage.getItem(cityKey(seed));
    // Непонятную запись не затираем молча: откладываем копию.
    if (saved && !world.importState(saved)) localStorage.setItem(`${cityKey(seed)}.bad`, saved);
  } catch {
    // хранилище может быть недоступно
  }
  const map = {
    world,
    size: world.size,
    seed: world.seed,
    start: { x: world.startX, y: world.startY },
    terrain: world.terrain(),
    variants: world.variants(),
    explored: world.explored(),
    heights: world.heights(),
  };
  syncMap(map);
  return map;
}

export const objectAt = (map, x, y) => map.objects.get(map.occupied[y * map.size + x]);

export const hasCity = (map) => map.world.exportState() !== EMPTY;

export function saveCity(map) {
  try {
    localStorage.setItem(cityKey(map.seed), map.world.exportState());
  } catch {
    // нет места или хранилище закрыто: город проживёт до закрытия игры
  }
}

export function forgetCity(seed) {
  try {
    localStorage.removeItem(cityKey(seed));
  } catch {
    // нечего забывать
  }
}
