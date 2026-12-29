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

/** Повторяемое «случайное» число от 0 до 1 для клетки. */
export function hash(x, y, salt = 0) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(salt + 1, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
