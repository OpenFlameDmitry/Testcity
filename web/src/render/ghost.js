// Прозрачная заготовка: показывает, что и где появится, зелёным или красным.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIND, TERRAIN } from '../codes.js';
import { getModel, modelName } from '../models/registry.js';
import { piece } from '../models/pieces.js';
import { maskAt, links, turnOf } from './city.js';
import { createMarker } from './marker.js';

const GOOD = new THREE.Color(0x6fe063);
const BAD = new THREE.Color(0xff5c48);
const MARK = new THREE.Color(0xffe066);
const MAX_TILES = 400;

export function createGhost() {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.72 });

  const tiles = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthTest: false, depthWrite: false }),
    MAX_TILES,
  );
  for (let i = 0; i < MAX_TILES; i++) tiles.setColorAt(i, GOOD);
  tiles.count = 0;
  tiles.renderOrder = 8;
  tiles.frustumCulled = false;

  const model = new THREE.Mesh(new THREE.BufferGeometry(), material);
  model.renderOrder = 9;
  model.frustumCulled = false;
  const blades = new THREE.Mesh(getModel('blades'), material);
  blades.renderOrder = 9;
  // Яркая рамка вокруг основания: заготовку не спутать с готовым домом.
  const frame = createMarker();
  group.add(tiles, model, blades, frame);
  group.visible = false;
  let lift = 0;

  const dummy = new THREE.Object3D();

  function paint(cells) {
    const count = Math.min(cells.length, MAX_TILES);
    for (let i = 0; i < count; i++) {
      const [x, y, color] = cells[i];
      dummy.position.set(x + 0.5, 0.06, y + 0.5);
      dummy.updateMatrix();
      tiles.setMatrixAt(i, dummy.matrix);
      tiles.setColorAt(i, color);
    }
    tiles.count = count;
    tiles.instanceMatrix.needsUpdate = true;
    tiles.instanceColor.needsUpdate = true;
  }

  function use(geometry) {
    if (model.geometry !== geometry && !model.geometry.userData.shared) model.geometry.dispose();
    model.geometry = geometry;
    model.visible = true;
  }

  return {
    group,

    /** Постройка с основанием w×h в клетке (x, y). */
    object(map, kind, x, y, w, h, rot, ok) {
      group.visible = true;
      material.color.set(ok ? 0xffffff : 0xff9c8c);
      use(getModel(modelName(kind, x, y)));
      const turn = turnOf(map, { kind, x, y, rot });
      model.position.set(x + w / 2, 0, y + h / 2);
      model.rotation.y = turn;
      blades.visible = kind === KIND.WINDMILL;
      blades.position.set(x + w / 2 + Math.sin(turn) * 0.7, 1.7, y + h / 2 + Math.cos(turn) * 0.7);
      blades.rotation.set(0, turn, 0.5);
      const cells = [];
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) cells.push([x + dx, y + dy, ok ? GOOD : BAD]);
      paint(cells);
      frame.visible = true;
      frame.userData.fit(w + 0.24, h + 0.24, ok ? GOOD : BAD);
      frame.position.set(x + w / 2, 0.1, y + h / 2);
      lift = 1;
    },

    /** Дорога, стена или забор по клеткам `path`. */
    line(map, kind, path, ok) {
      group.visible = true;
      blades.visible = false;
      material.color.set(ok ? 0xffffff : 0xff9c8c);
      const has = links(map, kind, new Set(path));
      const parts = [];
      const cells = [];
      for (const i of path) {
        const x = i % map.size;
        const y = (i - x) / map.size;
        cells.push([x, y, ok ? GOOD : BAD]);
        let type = 'wall';
        if (kind === KIND.ROAD) type = map.terrain[i] === TERRAIN.WATER ? 'bridge' : 'road';
        else if (kind === KIND.FENCE) type = 'fence';
        parts.push(piece(type, maskAt(x, y, has)).clone().translate(x + 0.5, 0.01, y + 0.5));
      }
      use(mergeGeometries(parts));
      model.position.set(0, 0, 0);
      model.rotation.y = 0;
      frame.visible = false;
      lift = 0;
      paint(cells);
    },

    /** Только отметка начала линии. */
    start(x, y) {
      group.visible = true;
      model.visible = false;
      blades.visible = false;
      frame.visible = false;
      lift = 0;
      paint([[x, y, MARK]]);
    },

    /** Заготовка здания чуть покачивается над землёй. */
    update(time) {
      if (!group.visible || !lift) return;
      const up = 0.16 + Math.sin(time * 4) * 0.06;
      model.position.y = up;
      blades.position.y = 1.7 + up;
    },

    hide() {
      group.visible = false;
    },
  };
}
