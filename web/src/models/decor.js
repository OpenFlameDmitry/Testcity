// Украшения: клумбы, фонари, колодцы, фонтаны и прочее.

import { box, cyl, cone, ball, gem, part, jitter, prism, combine } from './geometry.js';

const WOOD = 0x9a6a40;
const DARK = 0x55402f;
const STONE = 0xc4beb0;
const STONE_LIGHT = 0xd8d3c4;
const WATER = 0x63bcd9;
const LIT = 0xffd97d;
const RED = 0xc7553e;
const BLUE = 0x4c76b0;
const GOLD = 0xffc93a;

export const DECOR = {
  flowerbed: () => {
    const colors = [0xf29bc0, 0xffd84a, 0xfff4dd, 0xe4604f, 0x9d8ae0];
    const flowers = [];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const x = -0.24 + i * 0.16 + (j % 2) * 0.03;
        const z = -0.24 + j * 0.16;
        flowers.push(
          part(ball(0.06), 0x5f9a42, { x, y: 0.14, z, sy: 0.6 }),
          part(gem(0.055), colors[(i * 2 + j) % colors.length], { x, y: 0.2, z, sy: 0.6 }),
        );
      }
    }
    return combine([
      part(box(0.84, 0.1, 0.84), STONE, { y: 0.05 }),
      part(box(0.72, 0.04, 0.72), 0x8a6241, { y: 0.11 }),
      ...flowers,
    ]);
  },

  bench: () =>
    combine([
      part(box(0.68, 0.05, 0.26), 0xac7843, { y: 0.23, z: 0.02 }),
      part(box(0.68, 0.2, 0.05), 0x9c6a3a, { y: 0.42, z: -0.13 }),
      ...[-0.28, 0.28].flatMap((x) => [
        part(box(0.06, 0.22, 0.26), DARK, { x, y: 0.11, z: 0.02 }),
        part(box(0.05, 0.32, 0.05), DARK, { x, y: 0.37, z: -0.13 }),
      ]),
    ]),

  lantern: () =>
    combine([
      part(cyl(0.1, 0.13, 0.09, 6), 0x9f998c, { y: 0.045 }),
      part(cyl(0.028, 0.038, 0.74, 5), DARK, { y: 0.45 }),
      part(box(0.17, 0.04, 0.17), DARK, { y: 0.82 }),
      part(box(0.13, 0.17, 0.13), LIT, { y: 0.92 }),
      part(cone(0.14, 0.13, 4).rotateY(Math.PI / 4), DARK, { y: 1.07 }),
      part(ball(0.03), GOLD, { y: 1.15 }),
    ]),

  well: () =>
    combine([
      part(cyl(0.31, 0.34, 0.32, 10), STONE, { y: 0.16 }),
      part(cyl(0.33, 0.33, 0.05, 10), STONE_LIGHT, { y: 0.33 }),
      part(cyl(0.24, 0.24, 0.02, 10), 0x4f8fb5, { y: 0.362 }),
      ...[-0.28, 0.28].map((x) => part(box(0.06, 0.64, 0.06), WOOD, { x, y: 0.56 })),
      part(box(0.58, 0.035, 0.035), DARK, { y: 0.74 }),
      part(prism(0.54, 0.26, 0.8), RED, { y: 0.86, ry: Math.PI / 2 }),
      part(cyl(0.07, 0.055, 0.11, 8), WOOD, { x: 0.1, y: 0.52 }),
      part(box(0.012, 0.18, 0.012), DARK, { x: 0.1, y: 0.65 }),
    ]),

  fountain: () =>
    combine([
      part(cyl(0.94, 0.97, 0.07, 12), 0xcbc2aa, { y: 0.035 }),
      part(cyl(0.8, 0.84, 0.24, 12), STONE, { y: 0.17 }),
      part(cyl(0.7, 0.7, 0.04, 12), WATER, { y: 0.29 }),
      part(cyl(0.13, 0.17, 0.52, 8), STONE_LIGHT, { y: 0.52 }),
      part(cyl(0.4, 0.2, 0.13, 10), STONE, { y: 0.82 }),
      part(cyl(0.33, 0.33, 0.03, 10), WATER, { y: 0.895 }),
      part(cyl(0.055, 0.075, 0.22, 6), STONE_LIGHT, { y: 1.0 }),
      part(cone(0.1, 0.36, 6), 0xcdf0fb, { y: 1.28 }),
      part(gem(0.06), 0xe6f8ff, { y: 1.5 }),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return part(gem(0.045), 0xbfe9f7, { x: Math.sin(a) * 0.45, y: 0.62, z: Math.cos(a) * 0.45, sy: 2 });
      }),
    ]),

  statue: () =>
    combine([
      part(box(0.58, 0.08, 0.58), 0x9f998c, { y: 0.04 }),
      part(box(0.42, 0.34, 0.42), STONE, { y: 0.25 }),
      part(box(0.5, 0.06, 0.5), STONE_LIGHT, { y: 0.45 }),
      ...[-0.06, 0.06].map((x) => part(box(0.08, 0.2, 0.09), 0x8fa0ab, { x, y: 0.58 })),
      part(cyl(0.1, 0.12, 0.27, 7), 0xaebcc6, { y: 0.81 }),
      part(ball(0.09), 0xc4d0d8, { y: 1.03 }),
      part(cone(0.075, 0.13, 6), RED, { y: 1.16 }),
      part(box(0.04, 0.46, 0.022), 0xe2e9ed, { x: 0.18, y: 1.03 }),
      part(box(0.12, 0.032, 0.04), GOLD, { x: 0.18, y: 0.81 }),
      part(cyl(0.12, 0.12, 0.04, 8), BLUE, { x: -0.13, y: 0.8, z: 0.09, rx: Math.PI / 2 }),
      part(gem(0.045), GOLD, { x: -0.13, y: 0.8, z: 0.12, sz: 0.5 }),
    ]),

  haystack: () =>
    combine([
      part(jitter(cyl(0.31, 0.39, 0.3, 9), 0.022, 121), 0xd9b255, { y: 0.15 }),
      part(jitter(cone(0.35, 0.4, 9), 0.022, 122), 0xe8c468, { y: 0.5 }),
      part(cyl(0.016, 0.016, 0.24, 4), DARK, { y: 0.78 }),
      part(jitter(ball(0.13), 0.02, 123), 0xd9b255, { x: 0.34, y: 0.07, z: 0.22, sy: 0.6 }),
    ]),
};
