// Куски дорог, мостов, стен и заборов. Каждый занимает одну клетку и тянется
// в стороны соседей: биты маски — восток, запад, юг (+z), север (−z).

import { box, cyl, gem, part, combine, groundShade } from './geometry.js';

export const EAST = 1;
export const WEST = 2;
export const SOUTH = 4;
export const NORTH = 8;
export const SIDES = [
  [EAST, 1, 0],
  [WEST, -1, 0],
  [SOUTH, 0, 1],
  [NORTH, 0, -1],
];

const EDGE = 0xb59a6e;
const PATH = 0xd8c397;

/** Отрезок от середины клетки к её краю. */
function arm(dx, dz, width, height, y, color) {
  return part(box(dx ? 0.5 : width, height, dx ? width : 0.5), color, { x: dx * 0.25, y, z: dz * 0.25 });
}

function road(mask, variant) {
  const parts = [
    part(cyl(0.39, 0.39, 0.02, 8), EDGE, { y: 0.01, ry: Math.PI / 8 }),
    part(cyl(0.31, 0.31, 0.028, 8), PATH, { y: 0.014, ry: Math.PI / 8 }),
  ];
  for (const [bit, dx, dz] of SIDES) {
    if (mask & bit) parts.push(arm(dx, dz, 0.72, 0.02, 0.01, EDGE), arm(dx, dz, 0.58, 0.028, 0.014, PATH));
  }
  const pebbles = [[-0.12, -0.08], [0.1, 0.12], [0.14, -0.14], [-0.06, 0.16]];
  pebbles.forEach(([x, z], i) => {
    const color = (i + variant) % 2 ? 0xc3ad81 : 0xe6d4ac;
    const spin = (variant * Math.PI) / 2;
    parts.push(
      part(gem(0.055), color, {
        x: x * Math.cos(spin) - z * Math.sin(spin),
        y: 0.028,
        z: x * Math.sin(spin) + z * Math.cos(spin),
        sy: 0.22,
      }),
    );
  });
  return combine(parts);
}

/** Заполняет серединку, когда дороги идут вплотную — получается площадь. */
function corner() {
  return part(box(0.64, 0.027, 0.64), PATH, { y: 0.0135 });
}

function bridge(mask) {
  const wood = 0xb0814f;
  const rail = 0x835a37;
  const alongX = mask & (EAST | WEST) && !(mask & (NORTH | SOUTH));
  const alongZ = mask & (NORTH | SOUTH) && !(mask & (EAST | WEST));
  const w = alongZ ? 0.8 : 1;
  const d = alongX ? 0.8 : 1;
  const parts = [part(box(w, 0.07, d), wood, { y: 0.015 })];
  for (const t of [-0.33, -0.11, 0.11, 0.33]) {
    parts.push(part(alongZ ? box(w, 0.008, 0.025) : box(0.025, 0.008, d), rail, { x: alongZ ? 0 : t, y: 0.052, z: alongZ ? t : 0 }));
  }
  for (const [bit, dx, dz] of SIDES) {
    if (mask & bit) continue;
    const reach = dx ? w / 2 - 0.04 : d / 2 - 0.04;
    parts.push(part(box(dx ? 0.05 : w, 0.045, dx ? d : 0.05), rail, { x: dx * reach, y: 0.23, z: dz * reach }));
    for (const t of [-0.42, 0, 0.42]) {
      parts.push(
        part(box(0.06, 0.22, 0.06), rail, {
          x: dx ? dx * reach : t * w,
          y: 0.13,
          z: dz ? dz * reach : t * d,
        }),
      );
    }
  }
  for (const [x, z] of [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]]) {
    parts.push(part(cyl(0.05, 0.06, 0.46, 5), rail, { x, y: -0.23, z }));
  }
  return combine(parts);
}

function wall(mask) {
  const stone = 0xc2bcae;
  const base = 0x9c968a;
  const cap = 0xd6d1c3;
  const straight = mask === (EAST | WEST) || mask === (NORTH | SOUTH);
  const parts = [];
  // Столб — только на углах, концах и перекрёстках.
  if (!straight) {
    parts.push(part(box(0.42, 0.74, 0.42), stone, { y: 0.37 }), part(box(0.5, 0.09, 0.5), cap, { y: 0.78 }));
    for (const [x, z] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) {
      parts.push(part(box(0.12, 0.1, 0.12), cap, { x, y: 0.87, z }));
    }
  }
  for (const [bit, dx, dz] of SIDES) {
    if (!(mask & bit)) continue;
    parts.push(
      arm(dx, dz, 0.34, 0.12, 0.06, base),
      arm(dx, dz, 0.27, 0.46, 0.34, stone),
      arm(dx, dz, 0.32, 0.06, 0.59, cap),
    );
    for (const t of [0.13, 0.38]) {
      parts.push(part(box(dx ? 0.13 : 0.3, 0.11, dx ? 0.3 : 0.13), cap, { x: dx * t, y: 0.67, z: dz * t }));
    }
  }
  return combine(parts);
}

function fence(mask) {
  const wood = 0x9a6a40;
  const parts = [
    part(cyl(0.05, 0.058, 0.4, 5), wood, { y: 0.2 }),
    part(cyl(0.062, 0.062, 0.04, 5), 0x7d5332, { y: 0.41 }),
  ];
  for (const [bit, dx, dz] of SIDES) {
    if (!(mask & bit)) continue;
    parts.push(arm(dx, dz, 0.035, 0.05, 0.14, wood), arm(dx, dz, 0.035, 0.05, 0.29, wood));
    parts.push(part(box(0.04, 0.34, 0.04), wood, { x: dx * 0.33, y: 0.17, z: dz * 0.33 }));
  }
  return combine(parts);
}

const BUILDERS = { road, corner, bridge, wall, fence };
const cache = new Map();

/** Готовый кусок: 'road' | 'corner' | 'bridge' | 'wall' | 'fence'. */
export function piece(type, mask = 0, variant = 0) {
  const key = `${type}:${mask}:${variant}`;
  let geometry = cache.get(key);
  if (!geometry) {
    geometry = BUILDERS[type](mask, variant);
    if (type === 'wall' || type === 'fence') groundShade(geometry);
    geometry.userData.shared = true;
    cache.set(key, geometry);
  }
  return geometry;
}
