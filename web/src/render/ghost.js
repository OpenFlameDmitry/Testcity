// Прозрачная заготовка: показывает, что и где появится, зелёным или красным.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIND, TERRAIN } from '../codes.js';
import { getModel, modelName } from '../models/registry.js';
import { piece } from '../models/pieces.js';
import { maskAt, links, turnOf, baseHeight } from './city.js';
import { createMarker } from './marker.js';
import { GRID } from './relief.js';

const GOOD = new THREE.Color(0x6fe063);
const BAD = new THREE.Color(0xff5c48);
const MARK = new THREE.Color(0xffe066);
const MAX_TILES = 400;

export function createGhost() {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.72 });

  // Цветные клетки под заготовкой лежат по земле, поэтому строятся заново на каждый показ.
  const tiles = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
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
  let base = 0;
  let relief = null;

  function paint(cells) {
    const positions = [];
    const colors = [];
    for (const [x, y, color] of cells.slice(0, MAX_TILES)) {
      const parts = relief.isFlat(x, y) ? 1 : GRID;
      // Чуть меньше клетки, чтобы соседние не слипались.
      const point = (i, j) => {
        const px = x + 0.03 + (i / parts) * 0.94;
        const pz = y + 0.03 + (j / parts) * 0.94;
        return [px, relief.at(px, pz) + 0.07, pz];
      };
      for (let j = 0; j < parts; j++) {
        for (let i = 0; i < parts; i++) {
          const corners = [point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j)];
          for (const n of [0, 1, 2, 0, 2, 3]) {
            positions.push(...corners[n]);
            colors.push(color.r, color.g, color.b);
          }
        }
      }
    }
    tiles.geometry.dispose();
    tiles.geometry = new THREE.BufferGeometry();
    tiles.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    tiles.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }

  function use(geometry) {
    if (model.geometry !== geometry && !model.geometry.userData.shared) model.geometry.dispose();
    model.geometry = geometry;
    model.visible = true;
  }

  return {
    group,

    /** Высоты новой карты. */
    setRelief(next) {
      relief = next;
    },

    /** Постройка с основанием w×h в клетке (x, y). */
    object(map, kind, x, y, w, h, rot, ok) {
      group.visible = true;
      material.color.set(ok ? 0xffffff : 0xff9c8c);
      use(getModel(modelName(kind, x, y)));
      const turn = turnOf(map, { kind, x, y, rot });
      base = baseHeight(relief, { kind, x, y, w, h });
      model.position.set(x + w / 2, base, y + h / 2);
      model.rotation.y = turn;
      blades.visible = kind === KIND.WINDMILL;
      blades.position.set(x + w / 2 + Math.sin(turn) * 0.7, base + 1.7, y + h / 2 + Math.cos(turn) * 0.7);
      blades.rotation.set(0, turn, 0.5);
      const cells = [];
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) cells.push([x + dx, y + dy, ok ? GOOD : BAD]);
      paint(cells);
      frame.visible = true;
      frame.userData.fit(relief, x - 0.12, y - 0.12, w + 0.24, h + 0.24, ok ? GOOD : BAD);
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
        parts.push(relief.drape(piece(type, maskAt(x, y, has)), x, y, 0.01));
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
      model.position.y = base + up;
      blades.position.y = base + 1.7 + up;
    },

    hide() {
      group.visible = false;
    },
  };
}
