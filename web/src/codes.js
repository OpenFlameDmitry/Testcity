// Коды клеток. Должны совпадать с перечислениями в core/src/map.rs.

export const TERRAIN = Object.freeze({ GRASS: 0, WATER: 1, SAND: 2, MOUNTAIN: 3 });

export const FEATURE = Object.freeze({
  NONE: 0,
  PINE: 1,
  OAK: 2,
  BIRCH: 3,
  BUSH: 4,
  BERRIES: 5,
  ROCK: 6,
  GOLD: 7,
  FLOWERS: 8,
  TUFT: 9,
  REEDS: 10,
  RUINS: 11,
  TREASURE: 12,
  CAMP: 13,
});

export const isTree = (feature) => feature >= FEATURE.PINE && feature <= FEATURE.BIRCH;

/** Виды построек. Должны совпадать с модулем kind в core/src/city.rs. */
export const KIND = Object.freeze({
  TOWNHALL: 1,
  HOUSE: 2,
  FARM: 3,
  WINDMILL: 4,
  LUMBER: 5,
  QUARRY: 6,
  MINE: 7,
  FISHER: 8,
  WAREHOUSE: 9,
  MARKET: 10,
  SAGE_TOWER: 11,
  CASTLE: 12,
  ROAD: 20,
  WALL: 21,
  FENCE: 22,
  GATE: 23,
  TOWER: 24,
  OAK: 30,
  PINE: 31,
  BIRCH: 32,
  FLOWERBED: 33,
  BENCH: 34,
  LANTERN: 35,
  WELL: 36,
  FOUNTAIN: 37,
  STATUE: 38,
  HAYSTACK: 39,
  BANNER: 40,
});

/** Ответы на «можно ли здесь?». Должны совпадать с Verdict в core/src/city.rs. */
export const VERDICT = Object.freeze({
  OK: 0,
  OUTSIDE: 1,
  UNEXPLORED: 2,
  WATER: 3,
  MOUNTAIN: 4,
  OCCUPIED: 5,
  RESOURCE: 6,
  SECRET: 7,
  CAMP: 8,
  NEED_GOLD: 9,
  NEED_ROCKS: 10,
  NEED_FOREST: 11,
  NEED_WATER: 12,
  NEED_GRASS: 13,
  NOTHING: 14,
  FOREST: 15,
  SLOPE: 16,
});

export const isLine = (kind) => kind === KIND.ROAD || kind === KIND.WALL || kind === KIND.FENCE;
export const isBuilding = (kind) => kind >= KIND.TOWNHALL && kind <= KIND.CASTLE;
/** Украшения ставятся одним касанием, без подтверждения. */
export const isStamp = (kind) => kind >= KIND.OAK;

/** Повторяемое «случайное» число от 0 до 1 для клетки. */
export function hash(x, y, salt = 0) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(salt + 1, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
