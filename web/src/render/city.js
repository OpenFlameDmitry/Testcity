// Всё построенное игроком: здания, дороги, стены, дым из труб и крылья мельниц.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIND, TERRAIN, isStamp, hash } from '../codes.js';
import { getModel, modelName } from '../models/registry.js';
import { CHIMNEYS } from '../models/buildings.js';
import { piece, SIDES } from '../models/pieces.js';
import { CHUNK } from './terrain.js';

const RISE = 0.55; // сколько секунд вырастает новая постройка
const PUFFS = 3;
const MAX_SMOKE = 80;
const WALLISH = new Set([KIND.WALL, KIND.GATE, KIND.TOWER]);

/**
 * Куда смотрят соседи клетки. `has(x, y)` отвечает, тянуться ли в эту клетку.
 */
export function maskAt(x, y, has) {
  let mask = 0;
  for (const [bit, dx, dy] of SIDES) if (has(x + dx, y + dy)) mask |= bit;
  return mask;
}

/** Кто с кем соединяется: дорога, стена или забор (с учётом ещё не построенных `extra`). */
export function links(map, kind, extra) {
  return (x, y) => {
    if (x < 0 || y < 0 || x >= map.size || y >= map.size) return false;
    const i = y * map.size + x;
    if (extra?.has(i)) return true;
    const below = map.objects.get(map.occupied[i])?.kind;
    if (kind === KIND.ROAD) return !!map.roads[i] || below === KIND.GATE;
    if (kind === KIND.WALL) return WALLISH.has(below);
    return below === KIND.FENCE;
  };
}

/** Поворот постройки на экране. */
export function turnOf(map, { kind, x, y, rot }) {
  // Ворота встают поперёк стены, в которой стоят.
  if (kind === KIND.GATE) {
    const wall = links(map, KIND.WALL);
    const alongX = wall(x - 1, y) || wall(x + 1, y);
    const alongZ = wall(x, y - 1) || wall(x, y + 1);
    if (alongX !== alongZ) return alongX ? 0 : Math.PI / 2;
    // На углу стены и без стен ворота разворачиваются по дороге.
    const road = links(map, KIND.ROAD);
    const goesX = road(x - 1, y) || road(x + 1, y);
    const goesZ = road(x, y - 1) || road(x, y + 1);
    if (goesX !== goesZ) return goesZ ? 0 : Math.PI / 2;
  }
  if (kind >= KIND.OAK && kind <= KIND.BIRCH) return hash(x, y, 41) * Math.PI * 2;
  return (rot * Math.PI) / 2;
}

export function createCity(map, materials) {
  const group = new THREE.Group();
  const across = Math.ceil(map.size / CHUNK);
  const chunks = [];
  const born = new Map(); // номер постройки → когда появилась
  const slots = new Map(); // номер постройки → где она нарисована
  const spinners = new Map();
  const smokers = new Map();
  const dummy = new THREE.Object3D();

  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), materials.smoke, MAX_SMOKE * PUFFS);
  smoke.count = 0;
  smoke.frustumCulled = false;
  group.add(smoke);

  function place(object) {
    const turn = turnOf(map, object);
    const scale = isStamp(object.kind) && object.kind <= KIND.BIRCH ? 1.05 + hash(object.x, object.y, 42) * 0.25 : 1;
    dummy.position.set(object.x + object.w / 2, 0, object.y + object.h / 2);
    dummy.rotation.set(0, turn, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    return dummy.matrix;
  }

  function extras(object, name) {
    const center = new THREE.Vector3(object.x + object.w / 2, 0, object.y + object.h / 2);
    const turn = turnOf(map, object);
    const spot = ([x, y, z]) => new THREE.Vector3(x, y, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn).add(center);
    if (object.kind === KIND.WINDMILL) {
      const blades = new THREE.Mesh(getModel('blades'), materials.models);
      blades.position.copy(spot([0, 1.7, 0.7]));
      blades.rotation.order = 'YXZ';
      blades.rotation.y = turn;
      spinners.set(object.id, blades);
      group.add(blades);
    }
    if (CHIMNEYS[name]) smokers.set(object.id, spot(CHIMNEYS[name]));
  }

  function lineMesh(x0, y0) {
    const parts = [];
    const add = (geometry, x, z) => parts.push(geometry.clone().translate(x, 0, z));
    const road = links(map, KIND.ROAD);
    const wall = links(map, KIND.WALL);
    const fence = links(map, KIND.FENCE);
    const paved = (x, y) => x < map.size && y < map.size && map.roads[y * map.size + x] && map.terrain[y * map.size + x] !== TERRAIN.WATER;
    for (let y = y0; y < Math.min(y0 + CHUNK, map.size); y++) {
      for (let x = x0; x < Math.min(x0 + CHUNK, map.size); x++) {
        const i = y * map.size + x;
        if (map.roads[i]) {
          const water = map.terrain[i] === TERRAIN.WATER;
          add(piece(water ? 'bridge' : 'road', maskAt(x, y, road), water ? 0 : i % 4), x + 0.5, y + 0.5);
          if (!water && paved(x + 1, y) && paved(x, y + 1) && paved(x + 1, y + 1)) add(piece('corner'), x + 1, y + 1);
        }
        const below = map.objects.get(map.occupied[i])?.kind;
        // Из башни тоже выходят куски стены, чтобы не было щели.
        const stone = below === KIND.WALL || (below === KIND.TOWER && maskAt(x, y, wall));
        if (stone) add(piece('wall', maskAt(x, y, wall)), x + 0.5, y + 0.5);
        if (below === KIND.FENCE) add(piece('fence', maskAt(x, y, fence)), x + 0.5, y + 0.5);
      }
    }
    if (!parts.length) return null;
    const mesh = new THREE.Mesh(mergeGeometries(parts), materials.models);
    mesh.geometry.computeBoundingSphere();
    return mesh;
  }

  function clear(chunk) {
    for (const id of chunk.ids) {
      slots.delete(id);
      smokers.delete(id);
      if (spinners.has(id)) {
        group.remove(spinners.get(id));
        spinners.delete(id);
      }
    }
    for (const mesh of chunk.group.children) {
      if (mesh.isInstancedMesh) mesh.dispose();
      else mesh.geometry.dispose();
    }
    group.remove(chunk.group);
  }

  /** `byChunk` — постройки, разложенные по кускам карты. */
  function rebuild(k, byChunk) {
    if (chunks[k]) clear(chunks[k]);
    const chunk = { group: new THREE.Group(), ids: [] };
    const lists = new Map();
    for (const object of byChunk.get(k) ?? []) {
      chunk.ids.push(object.id);
      if (object.kind === KIND.WALL || object.kind === KIND.FENCE) continue;
      const name = modelName(object.kind, object.x, object.y);
      if (!lists.has(name)) lists.set(name, []);
      lists.get(name).push(object);
      extras(object, name);
    }
    for (const [name, objects] of lists) {
      const mesh = new THREE.InstancedMesh(getModel(name), materials.models, objects.length);
      objects.forEach((object, n) => {
        const matrix = place(object).clone();
        mesh.setMatrixAt(n, matrix);
        slots.set(object.id, { mesh, index: n, matrix });
      });
      // С запасом по высоте, чтобы растущую постройку не отсекло.
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += 2;
      chunk.group.add(mesh);
    }
    const lines = lineMesh((k % across) * CHUNK, Math.floor(k / across) * CHUNK);
    if (lines) chunk.group.add(lines);
    chunks[k] = chunk;
    group.add(chunk.group);
  }

  function sorted() {
    const byChunk = new Map();
    for (const object of map.objects.values()) {
      const k = Math.floor(object.y / CHUNK) * across + Math.floor(object.x / CHUNK);
      if (!byChunk.has(k)) byChunk.set(k, []);
      byChunk.get(k).push(object);
    }
    return byChunk;
  }

  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const grown = new THREE.Matrix4();
  const stretch = new THREE.Vector3();

  function grow(now) {
    for (const [id, since] of born) {
      const slot = slots.get(id);
      const t = Math.min(1, (now - since) / RISE);
      if (slot) {
        // Выпрыгивает чуть выше своего роста и садится на место.
        const k = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
        slot.matrix.decompose(position, quaternion, scale);
        const wide = 0.8 + 0.2 * Math.min(1.05, k);
        stretch.set(scale.x * wide, scale.y * Math.max(0.05, k), scale.z * wide);
        slot.mesh.setMatrixAt(slot.index, t < 1 ? grown.compose(position, quaternion, stretch) : slot.matrix);
        slot.mesh.instanceMatrix.needsUpdate = true;
      }
      if (t === 1) born.delete(id);
    }
  }

  function puff(time) {
    let n = 0;
    for (const [id, at] of smokers) {
      if (n >= MAX_SMOKE * PUFFS) break;
      for (let p = 0; p < PUFFS; p++) {
        const phase = (time * 0.28 + p / PUFFS + hash(id, 1, 5)) % 1;
        dummy.position.set(
          at.x + Math.sin(phase * 4 + id) * 0.05 + phase * 0.22,
          at.y + phase * 0.75,
          at.z,
        );
        dummy.rotation.set(phase * 2, phase * 3, 0);
        dummy.scale.setScalar((0.05 + phase * 0.09) * (1 - Math.max(0, phase - 0.7) / 0.3));
        dummy.updateMatrix();
        smoke.setMatrixAt(n++, dummy.matrix);
      }
    }
    smoke.count = n;
    smoke.instanceMatrix.needsUpdate = true;
  }

  const byChunk = sorted();
  for (let k = 0; k < across * across; k++) rebuild(k, byChunk);

  return {
    group,
    /** Перерисовывает куски, где что-то изменилось. */
    refresh(dirty) {
      const byChunk = sorted();
      for (const k of dirty) rebuild(k, byChunk);
    },
    /** Пусть эти постройки вырастут из земли. */
    rise(ids, now) {
      for (const id of ids) born.set(id, now);
      grow(now);
    },
    update(time) {
      grow(time);
      puff(time);
      for (const [id, blades] of spinners) blades.rotation.z = -time * 0.9 - hash(id, 2, 5) * 6;
    },
  };
}
