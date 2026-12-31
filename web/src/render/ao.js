// Мягкое затенение у подножия деревьев, скал и построек (ambient occlusion):
// картинка на всю карту, которую читает материал земли.

import * as THREE from 'three';
import { KIND } from '../codes.js';
import { tileObjects, mountainDepth } from './scatter.js';
import { LAYOUT } from './camp.js';
import { CHUNK } from './terrain.js';

const RES = 4; // точек картинки на клетку
const REACH = 2; // на сколько клеток пятно может выйти за свою

// Пятно под объектом: [радиус, сила]. Радиус умножается на размер объекта.
const SPOTS = {
  pine: [0.66, 0.46],
  oak: [0.7, 0.46],
  birch: [0.55, 0.4],
  mountainSmall: [1.1, 0.5],
  mountainMid: [1.22, 0.55],
  mountainTall: [1.36, 0.6],
  rock: [0.58, 0.45],
  gold: [0.58, 0.45],
  bush: [0.42, 0.3],
  berries: [0.44, 0.32],
  ruins: [0.85, 0.42],
  treasure: [0.48, 0.36],
};
const CAMP = { tentRed: [1.05, 0.48], tentCream: [1.05, 0.48], flag: [0.35, 0.3], campfire: [0.55, 0.2], supplies: [0.65, 0.42] };

export function createShade(size) {
  const side = size * RES;
  const data = new Uint8Array(side * side).fill(255);
  const texture = new THREE.DataTexture(data, side, side, THREE.RedFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;

  let map = null;
  let depth = null;
  let clip = null; // область, которую сейчас перерисовываем (в точках картинки)

  /**
   * Затемняет прямоугольник [x0, x1]×[z0, z1] и его окрестность шириной `soft`.
   * Круглое пятно — это прямоугольник нулевого размера.
   */
  function stamp(x0, z0, x1, z1, soft, strength) {
    const left = Math.max(clip.x0, Math.floor((x0 - soft) * RES));
    const right = Math.min(clip.x1, Math.ceil((x1 + soft) * RES));
    const top = Math.max(clip.z0, Math.floor((z0 - soft) * RES));
    const bottom = Math.min(clip.z1, Math.ceil((z1 + soft) * RES));
    for (let j = top; j < bottom; j++) {
      const z = (j + 0.5) / RES;
      const dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
      for (let i = left; i < right; i++) {
        const x = (i + 0.5) / RES;
        const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
        const near = 1 - Math.hypot(dx, dz) / soft;
        if (near <= 0) continue;
        const value = 255 * (1 - strength * near * near * (3 - 2 * near));
        const k = j * side + i;
        if (value < data[k]) data[k] = value;
      }
    }
  }

  const spot = (x, z, radius, strength) => stamp(x, z, x, z, radius, strength);

  function building({ kind, x, y, w, h }) {
    if (kind === KIND.FARM) stamp(x + 0.2, y + 0.2, x + w - 0.2, y + h - 0.2, 0.45, 0.22);
    else if (kind === KIND.WALL || kind === KIND.GATE || kind === KIND.TOWER) stamp(x + 0.25, y + 0.25, x + 0.75, y + 0.75, 0.65, 0.5);
    else if (kind === KIND.FENCE) stamp(x + 0.4, y + 0.4, x + 0.6, y + 0.6, 0.35, 0.24);
    else if (kind >= KIND.OAK && kind <= KIND.BIRCH) spot(x + 0.5, y + 0.5, 0.75, 0.46);
    else if (kind >= KIND.OAK) spot(x + 0.5, y + 0.5, 0.65, kind === KIND.FLOWERBED ? 0.2 : 0.4);
    else stamp(x + 0.15, y + 0.15, x + w - 0.15, y + h - 0.15, 0.8, 0.55);
  }

  /** Перерисовывает затенение на клетках [x0, x1)×[z0, z1). */
  function paint(x0, z0, x1, z1) {
    x0 = Math.max(0, x0);
    z0 = Math.max(0, z0);
    x1 = Math.min(size, x1);
    z1 = Math.min(size, z1);
    clip = { x0: x0 * RES, z0: z0 * RES, x1: x1 * RES, z1: z1 * RES };
    for (let j = clip.z0; j < clip.z1; j++) data.fill(255, j * side + clip.x0, j * side + clip.x1);

    const put = (name, x, z, turn, scale) => {
      const look = SPOTS[name];
      if (look) spot(x, z, look[0] * scale, look[1]);
    };
    for (let z = Math.max(0, z0 - REACH); z < Math.min(size, z1 + REACH); z++) {
      for (let x = Math.max(0, x0 - REACH); x < Math.min(size, x1 + REACH); x++) {
        const i = z * size + x;
        if (!map.roads[i] && !map.occupied[i]) tileObjects(map, depth, x, z, put);
      }
    }
    for (const object of map.objects.values()) {
      const near =
        object.x < x1 + REACH && object.x + object.w > x0 - REACH && object.y < z1 + REACH && object.y + object.h > z0 - REACH;
      if (near) building(object);
    }
    for (const [name, x, z] of LAYOUT) {
      if (CAMP[name]) spot(map.start.x + 0.5 + x, map.start.y + 0.5 + z, ...CAMP[name]);
    }
    texture.needsUpdate = true;
  }

  return {
    texture,
    setMap(next) {
      map = next;
      depth = mountainDepth(map);
      paint(0, 0, size, size);
    },
    /** Перерисовывает куски, где что-то построили или снесли. */
    rebuild(dirty) {
      const across = Math.ceil(size / CHUNK);
      for (const k of dirty) {
        const x = (k % across) * CHUNK;
        const z = Math.floor(k / across) * CHUNK;
        paint(x - REACH, z - REACH, x + CHUNK + REACH, z + CHUNK + REACH);
      }
    },
  };
}

/** Умножает цвет земли на картинку затенения. Материал должен уже быть с туманом. */
export function withShade(material, texture) {
  const mist = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    mist(shader, renderer);
    shader.uniforms.uShade = { value: texture };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uShade;')
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight *= texture2D(uShade, vMapXZ / uMapSize).r;\n  #include <opaque_fragment>',
      );
  };
  material.customProgramCacheKey = () => 'mist+shade';
  return material;
}
