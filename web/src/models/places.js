// Особые места: руины, клады и стоянка переселенцев.

import * as THREE from 'three';
import { box, cyl, cone, ball, stone, gem, part, jitter, prism, combine } from './geometry.js';

const column = (x, z, height) => [
  part(box(0.2, 0.07, 0.2), 0xbdb6a2, { x, z, y: 0.105 }),
  part(cyl(0.065, 0.08, height, 7), 0xded7c2, { x, z, y: 0.14 + height / 2 }),
];

function tent(cloth, trim) {
  return [
    part(prism(1.2, 0.82, 1.25), cloth),
    // вход и конёк
    part(prism(0.46, 0.56, 0.02), 0x4a382c, { z: 0.63 }),
    part(box(0.07, 0.05, 1.27), trim, { y: 0.815 }),
  ];
}

export const PLACES = {
  ruins: () =>
    combine([
      part(box(0.92, 0.07, 0.92), 0xc9c2ad, { y: 0.035 }),
      ...column(-0.3, -0.3, 0.62),
      ...column(0.3, -0.3, 0.62),
      ...column(-0.3, 0.3, 0.28),
      ...column(0.3, 0.3, 0.12),
      part(box(0.82, 0.09, 0.17), 0xe4ddc9, { y: 0.81, z: -0.3 }),
      part(cyl(0.065, 0.065, 0.4, 7), 0xd3ccb7, { x: 0.12, y: 0.13, z: 0.2, rz: Math.PI / 2, ry: 0.6 }),
      part(jitter(stone(0.09), 0.015, 81), 0xbab39f, { x: -0.05, y: 0.11, z: 0.02 }),
      part(ball(0.1), 0x7fa85a, { x: -0.33, y: 0.09, z: 0.1, sy: 0.35 }),
      part(ball(0.07), 0x719b4f, { x: 0.36, y: 0.08, z: -0.04, sy: 0.4 }),
      part(ball(0.06), 0x7fa85a, { x: -0.12, y: 0.86, z: -0.3, sy: 0.4 }),
    ]),

  treasure: () =>
    combine([
      part(box(0.42, 0.2, 0.28), 0x9b5f33, { y: 0.11 }),
      part(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 8, 1, false, 0, Math.PI), 0xb4723e, {
        y: 0.21,
        rz: Math.PI / 2,
      }),
      part(box(0.05, 0.22, 0.3), 0xf2c14e, { x: -0.13, y: 0.12 }),
      part(box(0.05, 0.22, 0.3), 0xf2c14e, { x: 0.13, y: 0.12 }),
      part(box(0.08, 0.09, 0.03), 0xffda6a, { y: 0.19, z: 0.15 }),
      ...[[0.3, 0.16], [0.24, 0.26], [-0.29, 0.2], [0.34, -0.02], [-0.02, 0.28]].map(([x, z]) =>
        part(cyl(0.055, 0.055, 0.025, 8), 0xffcf3f, { x, z, y: 0.015 }),
      ),
      part(gem(0.06), 0x6fd0e8, { x: -0.24, y: 0.05, z: 0.29 }),
    ]),

  tentRed: () => combine(tent(0xd9694f, 0x4d7fd1)),
  tentCream: () => combine(tent(0xefe0bd, 0xd9694f)),

  campfire: () =>
    combine([
      ...Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2;
        return part(stone(0.07), 0x9d9a94, { x: Math.sin(a) * 0.23, y: 0.04, z: Math.cos(a) * 0.23 });
      }),
      part(cyl(0.035, 0.035, 0.34, 5), 0x6e4a2f, { y: 0.06, rz: Math.PI / 2, ry: 0.5 }),
      part(cyl(0.035, 0.035, 0.34, 5), 0x7d5636, { y: 0.09, rz: Math.PI / 2, ry: -0.6 }),
    ]),

  flame: () =>
    combine([
      part(cone(0.1, 0.3, 5), 0xff8a2a, { y: 0.15 }),
      part(cone(0.055, 0.2, 5), 0xffd84a, { y: 0.11, x: 0.04, z: 0.05 }),
    ]),

  flag: () =>
    combine([
      part(cyl(0.03, 0.04, 1.45, 5), 0x8a5a3c, { y: 0.72 }),
      part(ball(0.06), 0xf2c14e, { y: 1.48 }),
      part(box(0.52, 0.32, 0.03), 0x4d7fd1, { x: 0.29, y: 1.24 }),
      part(gem(0.08), 0xffda6a, { x: 0.29, y: 1.24, sz: 0.5 }),
    ]),

  supplies: () =>
    combine([
      part(box(0.26, 0.24, 0.26), 0xb4854f, { y: 0.12 }),
      part(box(0.2, 0.19, 0.2), 0xc99a60, { x: 0.27, y: 0.095, z: 0.04, ry: 0.4 }),
      part(box(0.18, 0.17, 0.18), 0xa87a46, { x: 0.02, y: 0.325, ry: 0.7 }),
      part(cyl(0.11, 0.11, 0.3, 8), 0x8f603a, { x: -0.28, y: 0.15, z: 0.05 }),
      part(cyl(0.118, 0.118, 0.04, 8), 0x5f5650, { x: -0.28, y: 0.21, z: 0.05 }),
    ]),
};
