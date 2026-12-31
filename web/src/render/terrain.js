// Земля: холмы и террасы, берега и обрыв по краю карты. Нарезана на куски,
// чтобы видеокарта рисовала только то, что на экране.

import * as THREE from 'three';
import { TERRAIN, isTree, hash } from '../codes.js';
import { STEP, GRID, mainSplit } from './relief.js';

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
const CLIFF = new THREE.Color(0xa58f6c);
const CLIFF_DARK = new THREE.Color(0x8f7a5c);
const CLIFF_LIGHT = new THREE.Color(0xb9a47e);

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

export function createTerrain(map, material, relief) {
  const { size, terrain } = map;
  const inside = (x, z) => x >= 0 && z >= 0 && x < size && z < size;
  const wet = (x, z) => terrain[z * size + x] === TERRAIN.WATER;

  // Подножие склона темнее, кромка обрыва чуть светлее: так уступы читаются.
  const cornerLight = (cx, cz) => {
    const here = relief.level(cx, cz);
    let higher = 0;
    let lower = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const step = relief.level(cx + dx, cz + dz) - here;
        if (step > 0) higher++;
        else if (step < 0) lower++;
      }
    }
    const crest = higher === 0 && lower > 0 ? 1.06 : 1;
    return (1 - Math.min(higher, 4) * 0.06) * crest * (1 + here * 0.04);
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
        if (!inside(x, z) || wet(x, z)) continue;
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

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const normal = new THREE.Vector3();

  /** Склон: мелкая сетка; крутая середина — камень, кромки — трава. */
  function slope(x, z, tints, triangle, quad) {
    const { low, high } = relief.range(x, z);
    // Цвет травы в точке (u, v) клетки — между цветами её углов.
    const grass = (u, v) =>
      [0, 1, 2].map(
        (k) => (tints[0][k] * (1 - u) + tints[3][k] * u) * (1 - v) + (tints[1][k] * (1 - u) + tints[2][k] * u) * v,
      );
    const point = (i, j) => ({ at: [x + i / GRID, relief.node(x, z, i, j), z + j / GRID], u: i / GRID, v: j / GRID });
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const cell = [point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j)];
        const main = mainSplit(cell[0].at[1], cell[3].at[1], cell[1].at[1], cell[2].at[1]);
        const orders = main ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
        orders.forEach((order, half) => {
          const points = order.map((n) => cell[n]);
          const part = ((points[0].at[1] + points[1].at[1] + points[2].at[1]) / 3 - low) / (high - low);
          let colors;
          if (part > 0.1 && part < 0.9) {
            const tone = hash(x * GRID + i, z * GRID + j, 12 + half);
            const rock = tone < 0.35 ? CLIFF_DARK : tone < 0.7 ? CLIFF : CLIFF_LIGHT;
            // Низ уступа темнее верха.
            const k = 0.86 + part * 0.2;
            colors = points.map(() => [rock.r * k, rock.g * k, rock.b * k]);
          } else {
            colors = points.map((p) => grass(p.u, p.v));
          }
          triangle(points.map((p) => p.at), colors);
        });
      }
    }
  }

  function build(cx, cz) {
    const positions = [];
    const normals = [];
    const colors = [];
    const triangle = (points, tints) => {
      a.fromArray(points[0]);
      b.fromArray(points[1]).sub(a);
      c.fromArray(points[2]).sub(a);
      normal.crossVectors(b, c).normalize();
      for (let n = 0; n < 3; n++) {
        positions.push(...points[n]);
        normals.push(normal.x, normal.y, normal.z);
        colors.push(...tints[n]);
      }
    };
    const quad = (points, tints) => {
      for (const order of [[0, 1, 2], [0, 2, 3]]) {
        triangle(order.map((n) => points[n]), order.map((n) => tints[n]));
      }
    };

    for (let z = cz; z < Math.min(cz + CHUNK, size); z++) {
      for (let x = cx; x < Math.min(cx + CHUNK, size); x++) {
        const water = wet(x, z);
        const sloped = !water && !relief.isFlat(x, z);
        // Еле заметная разница клеток, чтобы угадывалась сетка для стройки.
        const light = 0.985 + hash(x, z, 4) * 0.03;
        const corners = [[x, z], [x, z + 1], [x + 1, z + 1], [x + 1, z]];
        const tints = corners.map(([px, pz]) =>
          water ? scaled([BED.r, BED.g, BED.b], light) : scaled(cornerColor(px, pz), cornerLight(px, pz) * light),
        );

        if (sloped) slope(x, z, tints, triangle, quad);
        else {
          const y = water ? WATER_BED : relief.level(x, z) * STEP;
          quad(corners.map(([px, pz]) => [px, y, pz]), tints);
        }

        for (const [dx, dz, from, to] of SIDES) {
          const nx = x + dx;
          const nz = z + dz;
          // Стенка нужна только над водой и по краю карты: суша с сушей сходится угол в угол.
          let bottom;
          if (!inside(nx, nz)) bottom = EDGE_DEPTH;
          else if (!water && wet(nx, nz)) bottom = WATER_BED;
          else continue;
          const soil = water ? DEEP_SOIL : SOIL;
          const rgb = [soil.r, soil.g, soil.b];
          const parts = sloped ? GRID : 1;
          for (let n = 0; n < parts; n++) {
            const [p, q] = [n / parts, (n + 1) / parts].map((t) => {
              const px = x + from[0] + (to[0] - from[0]) * t;
              const pz = z + from[1] + (to[1] - from[1]) * t;
              return [px, water ? WATER_BED : relief.at(px, pz), pz];
            });
            quad([p, q, [q[0], bottom, q[2]], [p[0], bottom, p[2]]], [rgb, rgb, scaled(rgb, 0.72), scaled(rgb, 0.72)]);
          }
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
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
      meshes[k].castShadow = true;
      meshes[k].receiveShadow = true;
      group.add(meshes[k]);
    }
  };
  for (let k = 0; k < across * across; k++) rebuild(k);
  return { group, rebuild };
}
