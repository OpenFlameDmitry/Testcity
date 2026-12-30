// Постройки людей. Середина основания — в нуле, вход смотрит на юг (+z).
// Размер: 1 клетка = 1 единица.

import { box, cyl, cone, ball, stone, gem, part, jitter, prism, combine } from './geometry.js';
import { hash } from '../codes.js';

const WOOD = 0x8f5f3c;
const DARK = 0x5d3f2b;
const STONE = 0xc4beb0;
const STONE_DARK = 0x9f998c;
const STONE_LIGHT = 0xd8d3c4;
const PLASTER = 0xf3e9d0;
const GLASS = 0x5f86a8;
const LIT = 0xffd97d;
const RED = 0xc7553e;
const BLUE = 0x4c76b0;
const TERRA = 0xd0803f;
const PURPLE = 0x7458ad;
const STRAW = 0xdfba5e;
const DIRT = 0xc4aa7b;
const PAVE = 0xcbc2aa;
const GOLD = 0xffc93a;
const FACE = Math.PI / 8; // восьмигранник плоской стороной вперёд

/** Площадка под постройкой. */
const plot = (w, d, color) => part(box(w, 0.05, d), color, { y: 0.025 });

/** Брусок, стоящий на высоте `y`. */
const block = (w, h, d, color, x = 0, y = 0, z = 0) => part(box(w, h, d), color, { x, y: y + h / 2, z });

/** Двускатная крыша с фронтонами цвета стен. `along` — вдоль какой оси конёк. */
function gable(w, h, d, roof, wall, x, y, z, along = 'x') {
  const turned = along === 'x';
  const [span, length] = turned ? [d, w] : [w, d];
  const ry = turned ? Math.PI / 2 : 0;
  return [
    part(prism(span, h, length), roof, { ry, x, y, z }),
    part(prism(span * 0.8, h * 0.8, length + 0.02), wall, { ry, x, y, z }),
  ];
}

/** Крыша-пирамида. */
const hip = (w, h, d, color, x, y, z) =>
  part(cone(Math.SQRT1_2, h, 4).rotateY(Math.PI / 4), color, { sx: w, sz: d, x, y: y + h / 2, z });

const pane = (x, y, z, glass = GLASS) => [
  part(box(0.2, 0.23, 0.04), DARK, { x, y, z }),
  part(box(0.14, 0.17, 0.06), glass, { x, y, z }),
];
const sidePane = (x, y, z, glass = GLASS) => [
  part(box(0.04, 0.23, 0.2), DARK, { x, y, z }),
  part(box(0.06, 0.17, 0.14), glass, { x, y, z }),
];
const door = (x, y, z, w = 0.24, h = 0.38) => [
  part(box(w + 0.06, h + 0.03, 0.04), DARK, { x, y: y + (h + 0.03) / 2, z }),
  part(box(w, h, 0.06), WOOD, { x, y: y + h / 2, z }),
  part(box(0.03, 0.03, 0.02), GOLD, { x: x + w * 0.28, y: y + h * 0.48, z: z + 0.04 }),
];
const flag = (x, y, z, color = RED, h = 0.42) => [
  part(cyl(0.015, 0.015, h, 4), DARK, { x, y: y + h / 2, z }),
  part(box(0.24, 0.14, 0.02), color, { x: x + 0.13, y: y + h - 0.08, z }),
];
const chimney = (x, y, z, h) => [
  part(box(0.17, h, 0.17), STONE_DARK, { x, y: y + h / 2, z }),
  part(box(0.22, 0.06, 0.22), DARK, { x, y: y + h, z }),
];
const bush = (x, z, r, salt) => part(jitter(ball(r), r * 0.15, salt), 0x69a947, { x, y: r * 0.85, z });
/** Зубцы по прямой от точки до точки. */
const merlons = (x0, z0, x1, z1, y, count, size = 0.15) =>
  Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    return part(box(size, 0.15, size), STONE_LIGHT, { x: x0 + (x1 - x0) * t, y, z: z0 + (z1 - z0) * t });
  });
const barrel = (x, z, y = 0.05) => [
  part(cyl(0.11, 0.11, 0.26, 8), WOOD, { x, y: y + 0.13, z }),
  part(cyl(0.118, 0.118, 0.04, 8), 0x5f5650, { x, y: y + 0.18, z }),
];
const crate = (x, y, z, size = 0.26, ry = 0) => part(box(size, size, size), 0xbd8f57, { x, y: y + size / 2, z, ry });

function stall(x, z, cloth, goods) {
  const posts = [[-0.4, -0.24], [0.4, -0.24], [-0.4, 0.24], [0.4, 0.24]].map(([dx, dz]) =>
    part(box(0.06, 0.78, 0.06), WOOD, { x: x + dx, y: 0.43, z: z + dz }),
  );
  const awning = [0, 1, 2, 3, 4].map((i) =>
    part(box(0.19, 0.06, 0.68), i % 2 ? 0xf6efdc : cloth, { x: x - 0.38 + i * 0.19, y: 0.86, z, rx: 0.24 }),
  );
  const fruit = [[-0.28, 0], [-0.1, 0.08], [0.08, 0.02], [0.27, 0.07], [0.18, -0.05], [-0.18, -0.03]].map(
    ([dx, dz], i) => part(gem(0.075), goods[i % goods.length], { x: x + dx, y: 0.4, z: z + 0.1 + dz }),
  );
  return [...posts, ...awning, block(0.86, 0.3, 0.36, 0xbd8f57, x, 0.05, z + 0.08), ...fruit];
}

function turret(x, z, h, r) {
  return [
    part(cyl(r, r * 1.1, h, 8), STONE, { x, y: h / 2 + 0.03, z, ry: FACE }),
    part(cyl(r * 1.22, r * 1.08, 0.18, 8), STONE_LIGHT, { x, y: h + 0.1, z, ry: FACE }),
    part(cone(r * 1.34, r * 2, 8), BLUE, { x, y: h + 0.19 + r, z, ry: FACE }),
    ...flag(x, h + 0.14 + r * 2, z, RED, 0.36),
    ...pane(x, h * 0.64, z + r, LIT),
  ];
}

/** Откуда идёт дым. */
export const CHIMNEYS = {
  house0: [0.42, 1.48, -0.38],
  house1: [-0.36, 1.56, -0.4],
  house2: [-0.4, 1.68, -0.35],
};

export const BUILDINGS = {
  house0: () =>
    combine([
      plot(1.86, 1.86, DIRT),
      block(1.5, 0.12, 1.12, STONE, 0, 0.03, -0.15),
      block(1.4, 0.56, 1.02, PLASTER, 0, 0.15, -0.15),
      ...[-0.68, -0.08, 0.68].map((x) => part(box(0.07, 0.56, 0.02), DARK, { x, y: 0.43, z: 0.37 })),
      part(box(1.42, 0.06, 0.02), DARK, { y: 0.68, z: 0.37 }),
      ...door(-0.36, 0.1, 0.36),
      ...pane(0.3, 0.45, 0.37, LIT),
      ...sidePane(0.71, 0.43, -0.15),
      ...gable(1.62, 0.62, 1.34, RED, PLASTER, 0, 0.71, -0.15),
      ...chimney(0.42, 0.9, -0.38, 0.5),
      bush(0.68, 0.62, 0.14, 91),
      bush(0.44, 0.72, 0.09, 92),
      part(gem(0.05), 0xf29bc0, { x: -0.72, y: 0.09, z: 0.65 }),
      part(gem(0.05), 0xffd84a, { x: -0.58, y: 0.09, z: 0.74 }),
      part(box(0.26, 0.02, 0.48), PAVE, { x: -0.36, y: 0.06, z: 0.64 }),
    ]),

  house1: () =>
    combine([
      plot(1.86, 1.86, DIRT),
      block(1.24, 0.12, 1.34, STONE, 0, 0.03, -0.1),
      block(1.14, 0.62, 1.24, 0xeedfc0, 0, 0.15, -0.1),
      ...[-0.55, 0.55].map((x) => part(box(0.07, 0.62, 0.02), DARK, { x, y: 0.46, z: 0.53 })),
      ...gable(1.4, 0.74, 1.46, BLUE, 0xeedfc0, 0, 0.77, -0.1, 'z'),
      part(box(1.08, 0.06, 0.02), DARK, { y: 0.8, z: 0.65 }),
      ...pane(0, 1.0, 0.65, LIT),
      ...door(0, 0.1, 0.53, 0.26, 0.4),
      ...pane(-0.36, 0.47, 0.53),
      ...pane(0.36, 0.47, 0.53),
      ...sidePane(-0.58, 0.45, -0.1),
      ...sidePane(0.58, 0.45, -0.1),
      ...chimney(-0.36, 0.95, -0.4, 0.55),
      part(box(0.28, 0.02, 0.32), PAVE, { y: 0.06, z: 0.74 }),
      ...barrel(0.74, 0.35),
      bush(-0.72, 0.66, 0.13, 93),
    ]),

  house2: () =>
    combine([
      plot(1.86, 1.86, DIRT),
      block(1.3, 0.5, 1.14, STONE_LIGHT, 0, 0.03, -0.12),
      block(1.46, 0.5, 1.3, PLASTER, 0, 0.53, -0.12),
      ...[-0.7, -0.24, 0.24, 0.7].map((x) => part(box(0.06, 0.5, 0.02), DARK, { x, y: 0.78, z: 0.54 })),
      part(box(1.48, 0.06, 0.02), DARK, { y: 0.56, z: 0.54 }),
      ...pane(-0.47, 0.8, 0.54, LIT),
      ...pane(0, 0.8, 0.54),
      ...pane(0.47, 0.8, 0.54, LIT),
      ...door(0.28, 0.05, 0.45),
      ...pane(-0.3, 0.32, 0.45),
      ...sidePane(0.74, 0.8, -0.12),
      hip(1.7, 0.66, 1.54, TERRA, 0, 1.03, -0.12),
      ...chimney(-0.4, 1.15, -0.35, 0.47),
      bush(-0.7, 0.66, 0.12, 94),
      part(gem(0.05), 0xd9463c, { x: -0.45, y: 0.09, z: 0.62 }),
    ]),

  townhall: () =>
    combine([
      plot(2.94, 2.94, PAVE),
      block(2.36, 0.12, 1.76, STONE_DARK, 0, 0.04, -0.4),
      block(2.24, 0.66, 1.64, STONE, 0, 0.16, -0.4),
      block(2.36, 0.08, 1.76, STONE_LIGHT, 0, 0.82, -0.4),
      block(2.2, 0.56, 1.6, PLASTER, 0, 0.9, -0.4),
      ...[-1.07, -0.56, 0.56, 1.07].map((x) => part(box(0.07, 0.56, 0.02), DARK, { x, y: 1.18, z: 0.41 })),
      part(box(2.22, 0.06, 0.02), DARK, { y: 1.43, z: 0.41 }),
      ...[-0.82, 0.82].flatMap((x) => pane(x, 1.18, 0.41, LIT)),
      ...[-0.3, 0.3].flatMap((x) => pane(x, 1.18, 0.41)),
      ...[-0.72, 0.72].flatMap((x) => pane(x, 0.52, 0.43, LIT)),
      ...[-1.13, 1.13].flatMap((x) => sidePane(x, 1.18, -0.4, LIT)),
      ...door(0, 0.16, 0.43, 0.36, 0.5),
      block(0.92, 0.08, 0.24, STONE_LIGHT, 0, 0.05, 0.57),
      block(0.7, 0.1, 0.16, STONE, 0, 0.08, 0.5),
      hip(2.54, 0.74, 1.94, BLUE, 0, 1.46, -0.4),
      block(0.74, 0.82, 0.74, PLASTER, 0, 1.6, -0.4),
      part(cyl(0.23, 0.23, 0.05, 12), STONE_LIGHT, { rx: Math.PI / 2, y: 2.14, z: -0.02 }),
      part(box(0.03, 0.15, 0.02), DARK, { y: 2.19, z: 0.02 }),
      part(box(0.11, 0.03, 0.02), DARK, { x: 0.04, y: 2.14, z: 0.02 }),
      block(0.86, 0.08, 0.86, STONE_LIGHT, 0, 2.4, -0.4),
      hip(0.98, 0.74, 0.98, BLUE, 0, 2.48, -0.4),
      ...flag(0, 3.18, -0.4),
      ...[-0.8, 0.8].flatMap((x) => [
        part(cyl(0.025, 0.03, 0.5, 5), DARK, { x, y: 0.3, z: 0.98 }),
        part(box(0.11, 0.13, 0.11), LIT, { x, y: 0.6, z: 0.98 }),
        part(cone(0.1, 0.09, 4), DARK, { x, y: 0.71, z: 0.98 }),
      ]),
      bush(-1.24, 1.2, 0.18, 95),
      bush(1.24, 1.2, 0.18, 96),
    ]),

  farm: () => {
    const parts = [part(box(3.9, 0.06, 2.9), 0xa87d52, { y: 0.03 })];
    for (let row = 0; row < 7; row++) {
      const z = -1.24 + row * 0.41;
      parts.push(part(box(2.34, 0.04, 0.18), 0x8c653e, { x: -0.69, y: 0.07, z }));
      for (let n = 0; n < 10; n++) {
        const x = -1.76 + n * 0.237 + (hash(n, row, 3) - 0.5) * 0.08;
        const h = 0.21 + hash(n, row, 4) * 0.11;
        const color = (n + row) % 3 ? 0xf2cd63 : 0xe2b54b;
        parts.push(part(cone(0.078, h, 4), color, { x, y: 0.07 + h / 2, z: z + (hash(n, row, 5) - 0.5) * 0.06 }));
      }
    }
    parts.push(
      block(1.05, 0.62, 1.15, 0xb8503f, 1.3, 0.05, -0.62),
      ...gable(1.22, 0.54, 1.3, 0x7a5236, 0xb8503f, 1.3, 0.67, -0.62, 'z'),
      ...door(1.3, 0.05, -0.04, 0.38, 0.44),
      part(box(0.5, 0.035, 0.02), PLASTER, { x: 1.3, y: 0.27, z: 0.0, rz: 0.84 }),
      part(box(0.5, 0.035, 0.02), PLASTER, { x: 1.3, y: 0.27, z: 0.0, rz: -0.84 }),
      ...pane(1.3, 0.92, 0.04),
      // стог
      part(cyl(0.24, 0.3, 0.26, 8), STRAW, { x: 1.5, y: 0.18, z: 0.62 }),
      part(cone(0.28, 0.3, 8), 0xe9c76c, { x: 1.5, y: 0.46, z: 0.62 }),
      // пугало
      part(box(0.04, 0.55, 0.04), DARK, { x: 0.68, y: 0.33, z: 0.9 }),
      part(box(0.36, 0.04, 0.04), DARK, { x: 0.68, y: 0.45, z: 0.9 }),
      part(box(0.18, 0.2, 0.08), BLUE, { x: 0.68, y: 0.42, z: 0.9 }),
      part(ball(0.08), 0xe8d9b5, { x: 0.68, y: 0.64, z: 0.9 }),
      part(cone(0.13, 0.12, 6), WOOD, { x: 0.68, y: 0.74, z: 0.9 }),
    );
    // изгородь спереди и справа
    for (let x = -1.88; x <= 1.9; x += 0.47) parts.push(part(box(0.06, 0.24, 0.06), WOOD, { x, y: 0.17, z: 1.4 }));
    parts.push(part(box(3.8, 0.04, 0.03), WOOD, { y: 0.22, z: 1.4 }));
    for (let z = -1.36; z <= 1.0; z += 0.47) parts.push(part(box(0.06, 0.24, 0.06), WOOD, { x: 1.9, y: 0.17, z }));
    parts.push(part(box(0.03, 0.04, 2.76), WOOD, { x: 1.9, y: 0.22 }));
    return combine(parts);
  },

  windmill: () =>
    combine([
      plot(1.84, 1.84, DIRT),
      part(cyl(0.7, 0.78, 0.22, 8), STONE, { y: 0.14, ry: FACE }),
      part(cyl(0.44, 0.64, 1.36, 8), PLASTER, { y: 0.92, ry: FACE }),
      part(cyl(0.52, 0.5, 0.1, 8), WOOD, { y: 1.64, ry: FACE }),
      part(cone(0.62, 0.62, 8), TERRA, { y: 2.0, ry: FACE }),
      ...door(0, 0.25, 0.59),
      ...pane(0, 1.14, 0.49, LIT),
      part(cyl(0.08, 0.08, 0.32, 6), DARK, { rx: Math.PI / 2, y: 1.7, z: 0.52 }),
      part(ball(0.14), 0xe7dcc2, { x: 0.72, y: 0.16, z: 0.36, sy: 1.2 }),
      part(ball(0.12), 0xddd0b2, { x: 0.6, y: 0.14, z: 0.62, sy: 1.2 }),
    ]),

  blades: () =>
    combine([
      ...[0, 1, 2, 3].flatMap((i) => {
        const angle = (i * Math.PI) / 2;
        const turned = (geometry) => geometry.rotateZ(angle);
        return [
          part(turned(box(0.06, 1.08, 0.04).translate(0, 0.54, 0)), DARK),
          part(turned(box(0.25, 0.76, 0.02).translate(0.14, 0.66, 0)), 0xf6efdc),
          part(turned(box(0.28, 0.03, 0.03).translate(0.12, 0.66, 0.01)), WOOD),
        ];
      }),
      part(cyl(0.11, 0.11, 0.12, 8), WOOD, { rx: Math.PI / 2 }),
    ]),

  lumber: () => {
    const logs = [
      ...[0.42, 0.66, 0.9, 1.14].map((x) => [x, 0.165]),
      ...[0.54, 0.78, 1.02].map((x) => [x, 0.37]),
      ...[0.66, 0.9].map((x) => [x, 0.575]),
    ].flatMap(([x, y]) => [
      part(cyl(0.118, 0.118, 1.06, 7), 0x97663d, { rx: Math.PI / 2, x, y, z: -0.3 }),
      part(cyl(0.082, 0.082, 1.09, 7), 0xdfb985, { rx: Math.PI / 2, x, y, z: -0.3 }),
    ]);
    return combine([
      plot(2.92, 1.92, DIRT),
      ...[-1.28, -0.18].flatMap((x) => [
        block(0.1, 0.96, 0.1, WOOD, x, 0.03, -0.78),
        block(0.1, 0.78, 0.1, WOOD, x, 0.03, 0.14),
      ]),
      part(box(1.4, 0.08, 1.26), 0x8b6a47, { x: -0.73, y: 0.95, z: -0.32, rx: 0.18 }),
      block(0.82, 0.08, 0.38, WOOD, -0.73, 0.34, -0.3),
      ...[-1.05, -0.41].map((x) => block(0.07, 0.32, 0.3, DARK, x, 0.03, -0.3)),
      part(cyl(0.21, 0.21, 0.025, 12), 0xd6dade, { rx: Math.PI / 2, x: -0.73, y: 0.5, z: -0.3 }),
      ...logs,
      part(cyl(0.14, 0.17, 0.2, 8), WOOD, { x: -0.36, y: 0.14, z: 0.62 }),
      part(cyl(0.12, 0.12, 0.02, 8), 0xdfb985, { x: -0.36, y: 0.25, z: 0.62 }),
      part(box(0.04, 0.34, 0.04), DARK, { x: -0.26, y: 0.36, z: 0.62, rz: -0.7 }),
      part(box(0.13, 0.11, 0.04), 0xc9ced3, { x: -0.36, y: 0.3, z: 0.62, rz: -0.7 }),
      ...[0.09, 0.15, 0.21].map((y, i) => part(box(0.82 - i * 0.06, 0.05, 0.3), 0xd8ae72, { x: 0.74, y, z: 0.6, ry: i * 0.05 })),
    ]);
  },

  quarry: () =>
    combine([
      plot(2.92, 1.92, 0xb1aa99),
      part(jitter(stone(0.52), 0.05, 101), 0x9a958a, { x: -0.9, y: 0.24, z: -0.38, sy: 0.85 }),
      part(jitter(stone(0.34), 0.04, 102), 0xaaa599, { x: -0.38, y: 0.17, z: -0.6 }),
      part(jitter(stone(0.24), 0.03, 103), 0x8d887e, { x: -1.14, y: 0.12, z: 0.28 }),
      ...[[0.42, 0.05, 0.42, 0.1], [0.88, 0.05, 0.46, -0.15], [0.65, 0.29, 0.44, 0.25], [1.18, 0.05, 0.02, 0.4]].map(
        ([x, y, z, ry]) => part(box(0.4, 0.24, 0.3), STONE_LIGHT, { x, y: y + 0.12, z, ry }),
      ),
      part(cyl(0.05, 0.068, 1.52, 6), WOOD, { x: 0.25, y: 0.79, z: -0.45 }),
      block(1.08, 0.08, 0.08, WOOD, 0.73, 1.45, -0.45),
      part(box(0.6, 0.06, 0.06), DARK, { x: 0.45, y: 1.28, z: -0.45, rz: 0.75 }),
      part(box(0.018, 0.6, 0.018), DARK, { x: 1.2, y: 1.17, z: -0.45 }),
      part(box(0.32, 0.2, 0.24), STONE_LIGHT, { x: 1.2, y: 0.8, z: -0.45 }),
      block(0.46, 0.16, 0.3, WOOD, -0.36, 0.14, 0.54),
      ...[0.37, 0.71].map((z) => part(cyl(0.1, 0.1, 0.05, 8), DARK, { rx: Math.PI / 2, x: -0.42, y: 0.13, z })),
      ...[[-0.46, 0.52], [-0.3, 0.57], [-0.24, 0.49]].map(([x, z], i) =>
        part(jitter(stone(0.09), 0.012, 104 + i), 0xbdb8ab, { x, y: 0.34, z }),
      ),
    ]),

  mine: () =>
    combine([
      plot(1.86, 1.86, 0xbba379),
      part(jitter(stone(0.78), 0.07, 111), 0x8f877c, { y: 0.26, z: -0.36, sy: 0.84 }),
      part(jitter(stone(0.44), 0.05, 112), 0x9d958a, { x: -0.54, y: 0.16, z: -0.22 }),
      part(jitter(stone(0.38), 0.04, 113), 0x847d73, { x: 0.58, y: 0.14, z: -0.34 }),
      block(0.48, 0.54, 0.32, 0x2b221c, 0, 0.05, 0.28),
      ...[-0.28, 0.28].map((x) => block(0.11, 0.62, 0.13, WOOD, x, 0.04, 0.46)),
      block(0.76, 0.12, 0.15, WOOD, 0, 0.64, 0.46),
      ...[-0.1, 0.1].map((x) => part(box(0.03, 0.03, 0.5), 0x6a625b, { x, y: 0.07, z: 0.7 })),
      block(0.36, 0.18, 0.28, 0x6f655c, 0, 0.11, 0.74),
      ...[[-0.08, 0.72], [0.09, 0.77], [0.01, 0.69]].map(([x, z]) => part(gem(0.08), GOLD, { x, y: 0.32, z })),
      part(gem(0.13), GOLD, { x: 0.36, y: 0.8, z: -0.14, sy: 1.6, rz: -0.4 }),
      part(gem(0.1), 0xffdd66, { x: -0.38, y: 0.74, z: -0.12, sy: 1.5, rz: 0.5 }),
      part(gem(0.09), GOLD, { x: 0.04, y: 0.96, z: -0.4, sy: 1.5 }),
      part(cyl(0.02, 0.025, 0.46, 5), DARK, { x: 0.46, y: 0.28, z: 0.52 }),
      part(box(0.1, 0.12, 0.1), LIT, { x: 0.46, y: 0.54, z: 0.52 }),
    ]),

  fisher: () =>
    combine([
      part(box(1.84, 0.05, 1.84), 0xcdb98c, { y: 0.025 }),
      ...[[-0.64, -0.74], [0.36, -0.74], [-0.64, 0.02], [0.36, 0.02]].map(([x, z]) =>
        part(cyl(0.05, 0.05, 0.24, 5), DARK, { x, y: 0.14, z }),
      ),
      block(1.24, 0.08, 1.0, WOOD, -0.14, 0.22, -0.36),
      block(0.88, 0.5, 0.74, 0xd2ab78, -0.22, 0.3, -0.42),
      ...gable(1.06, 0.48, 0.96, STRAW, 0xd2ab78, -0.22, 0.8, -0.42),
      ...door(-0.32, 0.3, -0.04, 0.2, 0.32),
      ...pane(0.04, 0.58, -0.04, LIT),
      ...[0.52, 0.86].map((x) => part(cyl(0.022, 0.022, 0.6, 4), DARK, { x, y: 0.33, z: -0.5 })),
      part(box(0.4, 0.03, 0.03), DARK, { x: 0.69, y: 0.62, z: -0.5 }),
      ...[0.59, 0.69, 0.79].map((x) => part(gem(0.055), 0xa4cada, { x, y: 0.5, z: -0.5, sy: 1.9, sz: 0.45 })),
      part(box(0.36, 0.05, 1.3), 0xac7e50, { x: 0.28, y: 0.11, z: 0.74 }),
      ...[0.62, 1.06, 1.36].flatMap((z) =>
        [0.12, 0.44].map((x) => part(cyl(0.032, 0.032, 0.56, 5), DARK, { x, y: -0.14, z })),
      ),
      block(0.3, 0.13, 0.5, 0x96603a, 0.74, -0.09, 1.06),
      part(cone(0.212, 0.26, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2), 0x96603a, {
        x: 0.74,
        y: -0.025,
        z: 1.44,
        sy: 0.43,
      }),
      block(0.24, 0.03, 0.09, WOOD, 0.74, 0.04, 1.0),
      ...barrel(-0.68, 0.5),
    ]),

  warehouse: () =>
    combine([
      plot(2.92, 1.92, DIRT),
      block(2.26, 0.1, 1.36, STONE_DARK, -0.2, 0.03, -0.2),
      block(2.16, 0.66, 1.26, 0xc29260, -0.2, 0.13, -0.2),
      ...[-1.1, -0.86, -0.62, 0.22, 0.46, 0.7].map((x) =>
        part(box(0.03, 0.66, 0.02), 0x9f7348, { x, y: 0.46, z: 0.44 }),
      ),
      block(0.66, 0.54, 0.04, DARK, -0.2, 0.13, 0.44),
      ...[-0.36, -0.04].map((x) => block(0.28, 0.48, 0.05, WOOD, x, 0.13, 0.45)),
      ...[-0.36, -0.04].map((x) => part(box(0.34, 0.035, 0.02), DARK, { x, y: 0.37, z: 0.48, rz: 0.95 })),
      ...gable(2.4, 0.64, 1.54, 0x9a5240, 0xc29260, -0.2, 0.79, -0.2),
      crate(1.18, 0.05, -0.46, 0.34),
      crate(1.2, 0.05, -0.06, 0.29, 0.3),
      crate(1.18, 0.39, -0.42, 0.27, 0.5),
      ...barrel(1.12, 0.42),
      ...barrel(1.3, 0.66),
    ]),

  market: () =>
    combine([
      plot(2.94, 2.94, PAVE),
      ...stall(-0.76, -0.74, RED, [0xd9463c, 0xf29b3a]),
      ...stall(0.76, -0.74, BLUE, [0xffd84a, 0xf6efdc]),
      ...stall(-0.76, 0.64, 0x5f9f48, [0x8fcf55, 0xd9463c]),
      ...stall(0.76, 0.64, PURPLE, [0x9fc4d4, 0xf29bc0]),
      part(cyl(0.2, 0.25, 0.16, 8), STONE, { y: 0.12 }),
      ...flag(0, 0.12, 0, RED, 1.4),
      crate(0.02, 0.05, 1.2, 0.24, 0.4),
      ...barrel(-1.3, -0.04),
    ]),

  sageTower: () =>
    combine([
      plot(1.84, 1.84, PAVE),
      part(cyl(0.64, 0.72, 0.3, 8), STONE_DARK, { y: 0.18, ry: FACE }),
      part(cyl(0.44, 0.52, 1.55, 8), 0xdcd6e2, { y: 1.08, ry: FACE }),
      part(cyl(0.62, 0.48, 0.16, 8), STONE, { y: 1.9, ry: FACE }),
      part(cyl(0.46, 0.46, 0.48, 8), 0xdcd6e2, { y: 2.2, ry: FACE }),
      part(cyl(0.6, 0.6, 0.08, 8), 0x5f468f, { y: 2.46, ry: FACE }),
      part(cone(0.6, 0.98, 8), PURPLE, { y: 2.99, ry: FACE }),
      part(gem(0.14), 0x9ff2ff, { y: 3.66, sy: 1.5 }),
      ...[[0.42, 3.3, 0.1], [-0.4, 3.0, 0.3], [-0.2, 3.5, -0.35]].map(([x, y, z]) =>
        part(gem(0.05), 0xc9f8ff, { x, y, z, sy: 1.4 }),
      ),
      ...door(0, 0.33, 0.48),
      block(0.36, 0.1, 0.2, STONE, 0, 0.05, 0.74),
      block(0.32, 0.2, 0.14, STONE, 0, 0.1, 0.6),
      ...pane(0, 1.28, 0.45, LIT),
      ...pane(0, 2.22, 0.44, LIT),
      ...sidePane(-0.44, 1.55, 0, LIT),
      ...sidePane(0.43, 2.22, 0, LIT),
      block(0.6, 0.42, 0.56, PLASTER, 0.56, 0.05, 0.22),
      ...gable(0.72, 0.3, 0.68, PURPLE, PLASTER, 0.56, 0.47, 0.22, 'z'),
      ...pane(0.58, 0.28, 0.51, LIT),
    ]),

  castle: () => {
    const parts = [plot(4.96, 4.96, 0xbcb29b)];
    const curtain = (x, z, w, d) => parts.push(block(w, 0.86, d, STONE, x, 0.03, z));
    curtain(0, -2.0, 3.6, 0.34);
    curtain(-2.0, 0, 0.34, 3.6);
    curtain(2.0, 0, 0.34, 3.6);
    curtain(-1.3, 2.0, 1.0, 0.34);
    curtain(1.3, 2.0, 1.0, 0.34);
    parts.push(
      ...merlons(-1.45, -2.0, 1.45, -2.0, 0.96, 9),
      ...merlons(-2.0, -1.45, -2.0, 1.45, 0.96, 9),
      ...merlons(2.0, -1.45, 2.0, 1.45, 0.96, 9),
      ...merlons(-1.45, 2.0, -1.05, 2.0, 0.96, 2),
      ...merlons(1.05, 2.0, 1.45, 2.0, 0.96, 2),
    );
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) parts.push(...turret(x, z, 1.55, 0.4));
    // надвратные башни и ворота
    for (const x of [-0.6, 0.6]) {
      parts.push(
        block(0.52, 1.3, 0.56, STONE_LIGHT, x, 0.03, 2.0),
        hip(0.66, 0.54, 0.7, BLUE, x, 1.33, 2.0),
        ...pane(x, 0.95, 2.29, LIT),
      );
    }
    parts.push(
      block(0.7, 0.36, 0.42, STONE_LIGHT, 0, 0.86, 2.0),
      ...merlons(-0.2, 2.0, 0.2, 2.0, 1.3, 3, 0.12),
      block(0.7, 0.84, 0.12, DARK, 0, 0.03, 1.96),
      ...[-0.2, 0, 0.2].map((x) => block(0.16, 0.8, 0.04, WOOD, x, 0.03, 2.03)),
      part(gem(0.1), GOLD, { y: 1.04, z: 2.23, sz: 0.4 }),
      part(box(0.72, 0.03, 1.6), PAVE, { y: 0.065, z: 1.15 }),
      // донжон
      block(2.1, 1.65, 1.5, STONE_LIGHT, 0, 0.03, -0.45),
      block(2.24, 0.12, 1.64, STONE, 0, 1.66, -0.45),
      ...merlons(-1.02, 0.28, 1.02, 0.28, 1.85, 7),
      ...merlons(-1.02, -1.18, 1.02, -1.18, 1.85, 7),
      ...merlons(-1.02, -0.94, -1.02, 0.04, 1.85, 3),
      ...merlons(1.02, -0.94, 1.02, 0.04, 1.85, 3),
      hip(1.72, 0.95, 1.18, BLUE, 0, 1.78, -0.45),
      ...[-0.74, -0.34, 0.34, 0.74].flatMap((x) => pane(x, 1.34, 0.31, LIT)),
      ...[-0.74, 0.74].flatMap((x) => pane(x, 0.7, 0.31)),
      ...door(0, 0.03, 0.31, 0.44, 0.66),
      ...[-0.42, 0.42].flatMap((x) => [
        part(box(0.2, 0.56, 0.03), RED, { x, y: 0.78, z: 0.32 }),
        part(gem(0.07), GOLD, { x, y: 0.86, z: 0.34, sz: 0.5 }),
      ]),
      // главная башня
      part(cyl(0.44, 0.48, 1.6, 8), STONE, { y: 2.45, z: -0.8, ry: FACE }),
      part(cyl(0.58, 0.46, 0.18, 8), STONE_LIGHT, { y: 3.3, z: -0.8, ry: FACE }),
      part(cone(0.64, 1.05, 8), BLUE, { y: 3.9, z: -0.8, ry: FACE }),
      ...pane(0, 2.9, -0.34, LIT),
      ...flag(0, 4.36, -0.8, RED, 0.5),
    );
    return combine(parts);
  },

  gate: () =>
    combine([
      ...[-0.38, 0.38].flatMap((x) => [
        block(0.26, 0.98, 0.46, STONE, x, 0, 0),
        block(0.32, 0.08, 0.52, STONE_LIGHT, x, 0.98, 0),
        hip(0.32, 0.3, 0.46, BLUE, x, 1.06, 0),
      ]),
      block(0.52, 0.24, 0.34, STONE_LIGHT, 0, 0.72, 0),
      ...[-0.15, 0.15].map((x) => block(0.1, 0.1, 0.36, STONE_LIGHT, x, 0.96, 0)),
      ...[-0.23, 0.23].map((x) => block(0.05, 0.62, 0.24, WOOD, x, 0.02, 0.3)),
      part(gem(0.07), GOLD, { y: 0.84, z: 0.19, sz: 0.5 }),
    ]),

  tower: () =>
    combine([
      part(cyl(0.38, 0.44, 1.32, 8), STONE, { y: 0.66, ry: FACE }),
      part(cyl(0.5, 0.42, 0.18, 8), STONE_LIGHT, { y: 1.38, ry: FACE }),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return part(box(0.12, 0.13, 0.1), STONE_LIGHT, { x: Math.sin(a) * 0.43, y: 1.52, z: Math.cos(a) * 0.43, ry: a });
      }),
      part(cyl(0.26, 0.28, 0.34, 8), PLASTER, { y: 1.62, ry: FACE }),
      part(cone(0.46, 0.66, 8), BLUE, { y: 2.11, ry: FACE }),
      ...flag(0, 2.38, 0, RED, 0.34),
      ...pane(0, 0.86, 0.38, LIT),
      ...door(0, 0.02, 0.4, 0.18, 0.32),
    ]),
};
