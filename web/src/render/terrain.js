// Земля: плоские клетки, берега и обрыв по краю карты. Нарезана на куски,
// чтобы видеокарта рисовала только то, что на экране.

import * as THREE from 'three';
import { TERRAIN, isTree, hash } from '../codes.js';

export const CHUNK = 16;
export const WATER_BED = -0.45;
const EDGE_DEPTH = -1.7;

const GRASS = new THREE.Color(0x9bcb66);
const GRASS_DARK = new THREE.Color(0x85ba58);
const FOREST = new THREE.Color(0x74a850);
const SAND = new THREE.Color(0xead8a2);
const ROCK = new THREE.Color(0xa9a794);
const BED = new THREE.Color(0x679791);
const SOIL = new THREE.Color(0xb08a5c);
const DEEP_SOIL = new THREE.Color(0x806045);

/** Крупные мягкие пятна на траве. */
function patches(x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const tx = (x - xi) * (x - xi) * (3 - 2 * (x - xi));
  const tz = (z - zi) * (z - zi) * (3 - 2 * (z - zi));
  const top = hash(xi, zi, 9) * (1 - tx) + hash(xi + 1, zi, 9) * tx;
  const bottom = hash(xi, zi + 1, 9) * (1 - tx) + hash(xi + 1, zi + 1, 9) * tx;
  return top * (1 - tz) + bottom * tz;
}

// Какой край клетки смотрит в какую сторону: [сосед, начало ребра, конец ребра].
const SIDES = [
  [1, 0, [1, 0], [1, 1]],
  [-1, 0, [0, 1], [0, 0]],
  [0, 1, [1, 1], [0, 1]],
  [0, -1, [0, 0], [1, 0]],
];

export function createTerrain(map, material) {
  const { size, terrain } = map;
  const inside = (x, z) => x >= 0 && z >= 0 && x < size && z < size;
  const height = (x, z) =>
    !inside(x, z) ? EDGE_DEPTH : terrain[z * size + x] === TERRAIN.WATER ? WATER_BED : 0;

  // Мягкая тень в углах рядом с деревьями и горами.
  const shade = (cx, cz) => {
    let crowd = 0;
    for (let dz = -1; dz <= 0; dz++) {
      for (let dx = -1; dx <= 0; dx++) {
        if (!inside(cx + dx, cz + dz)) continue;
        const i = (cz + dz) * size + cx + dx;
        if (isTree(map.features[i]) || terrain[i] === TERRAIN.MOUNTAIN) crowd++;
      }
    }
    return 1 - crowd * 0.055;
  };

  const color = new THREE.Color();
  const tileColor = (x, z) => {
    const i = z * size + x;
    switch (terrain[i]) {
      case TERRAIN.WATER:
        return color.copy(BED);
      case TERRAIN.SAND:
        return color.copy(SAND);
      case TERRAIN.MOUNTAIN:
        return color.copy(ROCK);
      default:
        if (isTree(map.features[i])) return color.copy(FOREST);
        return color.copy(GRASS).lerp(GRASS_DARK, THREE.MathUtils.smoothstep(patches(x / 6, z / 6), 0.35, 0.65));
    }
  };

  // Цвет угла — среднее по соседним клеткам суши, поэтому границы мягкие.
  const cornerColor = (cx, cz) => {
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let z = cz - 1; z <= cz; z++) {
      for (let x = cx - 1; x <= cx; x++) {
        if (!inside(x, z) || terrain[z * size + x] === TERRAIN.WATER) continue;
        const tile = tileColor(x, z);
        r += tile.r;
        g += tile.g;
        b += tile.b;
        n++;
      }
    }
    return [r / n, g / n, b / n];
  };

  const scaled = (rgb, k) => [rgb[0] * k, rgb[1] * k, rgb[2] * k];

  function build(cx, cz) {
    const positions = [];
    const normals = [];
    const colors = [];
    const indices = [];
    const quad = (corners, normal, tints) => {
      const base = positions.length / 3;
      corners.forEach((corner, n) => {
        positions.push(...corner);
        normals.push(...normal);
        colors.push(...tints[n]);
      });
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    for (let z = cz; z < Math.min(cz + CHUNK, size); z++) {
      for (let x = cx; x < Math.min(cx + CHUNK, size); x++) {
        const h = height(x, z);
        const corners = [[x, z], [x, z + 1], [x + 1, z + 1], [x + 1, z]];
        // Еле заметная разница клеток, чтобы угадывалась сетка для стройки.
        const light = 0.985 + hash(x, z, 4) * 0.03;
        quad(
          corners.map(([cx, cz]) => [cx, h, cz]),
          [0, 1, 0],
          corners.map(([cx, cz]) => {
            const rgb = h < 0 ? [BED.r, BED.g, BED.b] : cornerColor(cx, cz);
            return scaled(rgb, shade(cx, cz) * light);
          }),
        );
        for (const [dx, dz, from, to] of SIDES) {
          const low = height(x + dx, z + dz);
          if (low >= h) continue;
          const soil = h < 0 ? DEEP_SOIL : SOIL;
          const rgb = [soil.r, soil.g, soil.b];
          quad(
            [
              [x + from[0], h, z + from[1]],
              [x + to[0], h, z + to[1]],
              [x + to[0], low, z + to[1]],
              [x + from[0], low, z + from[1]],
            ],
            [dx, 0, dz],
            [rgb, rgb, scaled(rgb, 0.72), scaled(rgb, 0.72)],
          );
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    return geometry;
  }

  const group = new THREE.Group();
  const meshes = [];
  const across = Math.ceil(size / CHUNK);
  const rebuild = (k) => {
    const geometry = build((k % across) * CHUNK, Math.floor(k / across) * CHUNK);
    if (meshes[k]) {
      meshes[k].geometry.dispose();
      meshes[k].geometry = geometry;
    } else {
      meshes[k] = new THREE.Mesh(geometry, material);
      group.add(meshes[k]);
    }
  };
  for (let k = 0; k < across * across; k++) rebuild(k);
  return { group, rebuild };
}
