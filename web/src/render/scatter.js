// Расставляет модели по клеткам. Одинаковые объекты рисуются разом (инстансинг),
// отдельно для каждого куска карты.

import * as THREE from 'three';
import { TERRAIN, FEATURE, isTree, hash } from '../codes.js';
import { getModel } from '../models/registry.js';
import { CHUNK } from './terrain.js';

const SIMPLE = {
  [FEATURE.BUSH]: 'bush',
  [FEATURE.BERRIES]: 'berries',
  [FEATURE.ROCK]: 'rock',
  [FEATURE.GOLD]: 'gold',
  [FEATURE.TUFT]: 'tuft',
  [FEATURE.REEDS]: 'reeds',
  [FEATURE.RUINS]: 'ruins',
  [FEATURE.TREASURE]: 'treasure',
};
const TREES = { [FEATURE.PINE]: 'pine', [FEATURE.OAK]: 'oak', [FEATURE.BIRCH]: 'birch' };
const FLOWERS = ['flowersWhite', 'flowersYellow', 'flowersPink'];
// Мелочь тени не отбрасывает: их всё равно не разглядеть.
const NO_SHADOW = new Set([...FLOWERS, 'tuft', 'reeds']);

/** Для каждой горной клетки — сколько шагов до края хребта. */
export function mountainDepth(map) {
  const { size, terrain } = map;
  const depth = new Uint8Array(size * size);
  let queue = [];
  for (let i = 0; i < depth.length; i++) if (terrain[i] !== TERRAIN.MOUNTAIN) queue.push(i);
  for (let level = 1; queue.length; level++) {
    const next = [];
    for (const i of queue) {
      const x = i % size;
      const z = (i - x) / size;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
          const j = nz * size + nx;
          if (terrain[j] === TERRAIN.MOUNTAIN && !depth[j]) {
            depth[j] = level;
            next.push(j);
          }
        }
      }
    }
    queue = next;
  }
  return depth;
}

function mountain(depth, x, z) {
  const roll = hash(x, z, 11);
  const spread = hash(x, z, 4);
  if (depth <= 1) return roll < 0.4 ? ['mountainMid', 0.65 + spread * 0.25] : ['mountainSmall', 0.75 + spread * 0.45];
  if (depth === 2) return roll < 0.3 ? ['mountainTall', 0.9 + spread * 0.35] : ['mountainMid', 0.75 + spread * 0.45];
  return roll < 0.45 ? ['mountainTall', 0.95 + spread * 0.4] : ['mountainMid', 0.7 + spread * 0.55];
}

/** Что и где стоит в клетке: вызывает put(имя, x, z, поворот, размер). */
export function tileObjects(map, depth, x, z, put) {
  const i = z * map.size + x;
  const feature = map.features[i];
  const turn = (salt) => hash(x, z, salt) * Math.PI * 2;
  const cx = x + 0.5;
  const cz = z + 0.5;

  if (map.terrain[i] === TERRAIN.MOUNTAIN) {
    const [name, scale] = mountain(depth[i], x, z);
    put(name, cx + (hash(x, z, 1) - 0.5) * 0.45, cz + (hash(x, z, 2) - 0.5) * 0.45, turn(3), scale);
  } else if (isTree(feature)) {
    const count = map.variants[i] % 5 < 2 ? 1 : 2;
    for (let n = 0; n < count; n++) {
      const offset = count === 1 ? 0.3 : 0.22;
      const side = count === 1 ? 0 : n === 0 ? -1 : 1;
      put(
        TREES[feature],
        cx + side * offset + (hash(x, z, 20 + n) - 0.5) * 0.3,
        cz + side * offset * (map.variants[i] & 8 ? 1 : -1) + (hash(x, z, 30 + n) - 0.5) * 0.3,
        turn(40 + n),
        0.85 + hash(x, z, 50 + n) * 0.45,
      );
    }
  } else if (feature === FEATURE.FLOWERS) {
    put(FLOWERS[Math.floor(hash(x >> 2, z >> 2, 5) * FLOWERS.length)], cx, cz, turn(6), 0.9 + hash(x, z, 7) * 0.3);
  } else if (SIMPLE[feature]) {
    const special = feature === FEATURE.RUINS || feature === FEATURE.TREASURE;
    put(SIMPLE[feature], cx, cz, special ? (hash(x, z, 8) - 0.5) * 0.9 : turn(8), special ? 1.1 : 0.9 + hash(x, z, 9) * 0.25);
  }
}

export function createScatter(map, material, relief) {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const depth = mountainDepth(map);
  const across = Math.ceil(map.size / CHUNK);
  const chunks = [];

  /** На какой высоте стоит объект: горы и деревья чуть вкопаны, чтобы не висеть над склоном. */
  function ground(name, x, z) {
    if (name.startsWith('mountain')) return relief.range(Math.floor(x), Math.floor(z)).low - 0.1;
    return relief.at(x, z) - (name === 'pine' || name === 'oak' || name === 'birch' ? 0.04 : 0);
  }

  function build(x0, z0) {
    const chunk = new THREE.Group();
    const lists = new Map();
    const put = (name, x, z, turn, scale) => {
      if (!lists.has(name)) lists.set(name, []);
      lists.get(name).push([x, z, turn, scale]);
    };
    for (let z = z0; z < Math.min(z0 + CHUNK, map.size); z++) {
      for (let x = x0; x < Math.min(x0 + CHUNK, map.size); x++) {
        const i = z * map.size + x;
        // Под постройками и дорогами природу не видно.
        if (!map.roads[i] && !map.occupied[i]) tileObjects(map, depth, x, z, put);
      }
    }

    for (const [name, items] of lists) {
      const mesh = new THREE.InstancedMesh(getModel(name), material, items.length);
      items.forEach(([x, z, turn, scale], n) => {
        dummy.position.set(x, ground(name, x, z), z);
        dummy.rotation.set(0, turn, 0);
        const tall = name.startsWith('mountain') ? 1 + hash(Math.floor(x * 10), Math.floor(z * 10), 61) * 0.3 : 1;
        dummy.scale.set(scale, scale * tall, scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
        // Чуть разные оттенки, у гор — заметнее, чтобы склоны не сливались.
        const range = name.startsWith('mountain') ? 0.26 : 0.14;
        const light = 1 + (hash(Math.floor(x * 10), Math.floor(z * 10), 60) - 0.5) * range;
        mesh.setColorAt(n, tint.setRGB(light, light, light));
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = !NO_SHADOW.has(name);
      mesh.receiveShadow = true;
      chunk.add(mesh);
    }
    return chunk;
  }

  const rebuild = (k) => {
    if (chunks[k]) {
      group.remove(chunks[k]);
      for (const mesh of chunks[k].children) mesh.dispose();
    }
    chunks[k] = build((k % across) * CHUNK, Math.floor(k / across) * CHUNK);
    group.add(chunks[k]);
  };
  for (let k = 0; k < across * across; k++) rebuild(k);
  return { group, rebuild };
}
