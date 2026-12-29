// Природа: деревья, камни, горы, растения. Размер: 1 клетка = 1 единица.

import { box, cyl, cone, ball, stone, gem, part, jitter, peak, combine } from './geometry.js';

function flowers(petal, heart) {
  const spots = [[-0.22, -0.1], [0.05, 0.18], [0.24, -0.16], [-0.05, -0.27], [0.2, 0.2]];
  return combine(
    spots.flatMap(([x, z]) => [
      part(cyl(0.008, 0.008, 0.08, 3), 0x5f9a42, { x, z, y: 0.04 }),
      part(gem(0.055), petal, { x, z, y: 0.095, sy: 0.4 }),
      part(gem(0.022), heart, { x, z, y: 0.115 }),
    ]),
  );
}

function bushParts() {
  return [
    part(jitter(ball(0.19), 0.025, 21), 0x5e9c46, { y: 0.11, sy: 0.8 }),
    part(jitter(ball(0.13), 0.02, 23), 0x6fae4d, { x: 0.15, y: 0.09, z: 0.08 }),
    part(jitter(ball(0.12), 0.02, 25), 0x54903f, { x: -0.13, y: 0.08, z: -0.06 }),
  ];
}

export const NATURE = {
  pine: () =>
    combine([
      part(cyl(0.05, 0.07, 0.22, 5), 0x8a5a3c, { y: 0.11 }),
      part(cone(0.31, 0.44), 0x3f8250, { y: 0.37 }),
      part(cone(0.25, 0.4), 0x4a9159, { y: 0.57, ry: 0.4 }),
      part(cone(0.17, 0.34), 0x58a164, { y: 0.77, ry: 0.8 }),
    ]),

  oak: () =>
    combine([
      part(cyl(0.055, 0.08, 0.3, 5), 0x8f623f, { y: 0.15 }),
      part(jitter(ball(0.3), 0.045, 3), 0x6aac48, { y: 0.52, sy: 0.9 }),
      part(jitter(ball(0.19), 0.035, 5), 0x82bd51, { x: 0.15, y: 0.68, z: 0.07 }),
      part(jitter(ball(0.17), 0.03, 7), 0x5c9c43, { x: -0.17, y: 0.47, z: 0.09 }),
    ]),

  birch: () =>
    combine([
      part(cyl(0.035, 0.05, 0.46, 5), 0xf1ede0, { y: 0.23 }),
      part(box(0.085, 0.03, 0.085), 0x6b6058, { y: 0.17 }),
      part(box(0.078, 0.025, 0.078), 0x6b6058, { y: 0.31 }),
      part(jitter(ball(0.21), 0.035, 11), 0x9cc955, { y: 0.66, sy: 1.3 }),
      part(jitter(ball(0.13), 0.025, 13), 0xb6d768, { x: 0.11, y: 0.52, z: 0.08 }),
    ]),

  bush: () => combine(bushParts()),

  berries: () =>
    combine([
      ...bushParts(),
      ...[
        [0.02, 0.27, 0.07], [-0.12, 0.2, 0.1], [0.14, 0.19, -0.06], [0.22, 0.14, 0.12],
        [-0.19, 0.12, 0.03], [0.04, 0.16, 0.17], [-0.05, 0.24, -0.09],
      ].map(([x, y, z]) => part(gem(0.04), 0xd9463c, { x, y, z })),
    ]),

  rock: () =>
    combine([
      part(jitter(stone(0.24), 0.02, 31), 0xa8a6a2, { y: 0.11, sy: 0.7 }),
      part(jitter(stone(0.15), 0.02, 33), 0x94928f, { x: 0.24, y: 0.07, z: 0.14, sy: 0.75 }),
      part(jitter(stone(0.11), 0.01, 35), 0xbab8b3, { x: -0.22, y: 0.05, z: 0.17 }),
    ]),

  gold: () =>
    combine([
      part(jitter(stone(0.27), 0.025, 41), 0x86818c, { y: 0.12, sy: 0.65 }),
      part(jitter(stone(0.14), 0.015, 43), 0x76727e, { x: -0.25, y: 0.07, z: 0.13 }),
      part(gem(0.11), 0xffc52e, { x: 0.02, y: 0.3, z: 0.02, sy: 1.7, rz: -0.25 }),
      part(gem(0.08), 0xffd858, { x: 0.18, y: 0.21, z: 0.08, sy: 1.6, rz: -0.6 }),
      part(gem(0.07), 0xffb81f, { x: -0.14, y: 0.23, z: -0.05, sy: 1.5, rz: 0.5 }),
      part(gem(0.055), 0xffe27a, { x: 0.2, y: 0.07, z: 0.25 }),
    ]),

  flowersWhite: () => flowers(0xfff7e4, 0xf2b93b),
  flowersYellow: () => flowers(0xffd84a, 0xe58a2b),
  flowersPink: () => flowers(0xf29bc0, 0xfff1a8),

  tuft: () =>
    combine([
      part(cone(0.035, 0.15, 4), 0x6fab47, { y: 0.07, rz: 0.2, x: -0.04 }),
      part(cone(0.035, 0.18, 4), 0x7db84f, { y: 0.085, x: 0.02 }),
      part(cone(0.03, 0.13, 4), 0x689f43, { y: 0.06, rz: -0.3, x: 0.08 }),
      part(cone(0.03, 0.12, 4), 0x7db84f, { y: 0.06, x: -0.2, z: 0.18, rz: -0.2 }),
      part(cone(0.03, 0.14, 4), 0x6fab47, { y: 0.07, x: -0.14, z: 0.2, rz: 0.25 }),
    ]),

  reeds: () =>
    combine(
      [[-0.18, 0.02, 0.34], [-0.08, 0.14, 0.27], [0.02, -0.04, 0.4], [0.14, 0.1, 0.3], [0.2, -0.12, 0.24]].flatMap(
        ([x, z, h]) => [
          part(cyl(0.009, 0.014, h, 3), 0x7f9d45, { x, z, y: h / 2 }),
          part(cyl(0.024, 0.024, 0.09, 5), 0x8d5f36, { x, z, y: h }),
        ],
      ),
    ),

  mountainSmall: () =>
    combine([
      peak([[0.74, 0, 0x8e8a81], [0.4, 0.55, 0xa9a59a]], 1.12, 6, 51),
      part(jitter(stone(0.16), 0.02, 53), 0x99958c, { x: 0.45, y: 0.08, z: 0.3 }),
    ]),

  mountainMid: () =>
    combine([
      peak([[0.86, 0, 0x857f78], [0.5, 0.78, 0x9b968e], [0.22, 1.36, 0xeef2f8]], 1.85, 7, 61),
      peak([[0.4, 0, 0x8e8a81], [0.2, 0.42, 0xa29e93]], 0.82, 5, 63).translate(0.48, 0, 0.3),
    ]),

  mountainTall: () =>
    combine([
      peak(
        [[0.95, 0, 0x807a75], [0.6, 0.85, 0x948f89], [0.37, 1.55, 0xa9a5a0], [0.23, 1.98, 0xf3f6fb]],
        2.65,
        8,
        71,
      ),
      peak([[0.45, 0, 0x8a857d], [0.23, 0.55, 0x9f9a91]], 1.08, 5, 73).translate(-0.5, 0, 0.32),
    ]),
};
