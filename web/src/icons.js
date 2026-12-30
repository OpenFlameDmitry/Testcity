// Картинки для меню стройки: каждая модель снимается отдельной маленькой камерой,
// поэтому при замене моделей картинки меняются сами.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIND } from './codes.js';
import { getModel, modelName } from './models/registry.js';
import { piece, EAST, WEST, SOUTH, NORTH } from './models/pieces.js';

const SIZE = 144;

/** Уголок из трёх кусков — так видно, что это линия. */
function corner(type) {
  return mergeGeometries([
    piece(type, EAST).clone().translate(-1, 0, 0),
    piece(type, WEST | SOUTH).clone(),
    piece(type, NORTH).clone().translate(0, 0, 1),
  ]);
}

function pictureOf(kind) {
  if (kind === KIND.ROAD) return corner('road');
  if (kind === KIND.WALL) return corner('wall');
  if (kind === KIND.FENCE) return corner('fence');
  if (kind === KIND.WINDMILL) {
    return mergeGeometries([getModel('windmill').clone(), getModel('blades').clone().rotateZ(0.5).translate(0, 1.7, 0.7)]);
  }
  return getModel(modelName(kind, 0, 0));
}

/** Возвращает картинки (data URL) для перечисленных построек. */
export function renderIcons(kinds) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff0d2, 1.75);
  sun.position.set(-0.55, 1, 0.45);
  scene.add(new THREE.HemisphereLight(0xeef6ff, 0xb39a72, 1.9), sun);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const corners = new THREE.Vector3();
  const center = new THREE.Vector3();
  const pictures = new Map();

  for (const kind of kinds) {
    const geometry = pictureOf(kind);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    box.getCenter(center);
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    camera.position.set(center.x + 4, center.y + 7, center.z + 8);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    // Кадр — по размеру модели.
    let reach = 0;
    for (let n = 0; n < 8; n++) {
      corners.set(n & 1 ? box.max.x : box.min.x, n & 2 ? box.max.y : box.min.y, n & 4 ? box.max.z : box.min.z);
      corners.applyMatrix4(camera.matrixWorldInverse);
      reach = Math.max(reach, Math.abs(corners.x), Math.abs(corners.y));
    }
    camera.left = camera.bottom = -reach * 0.94;
    camera.right = camera.top = reach * 0.94;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    pictures.set(kind, renderer.domElement.toDataURL());
    scene.remove(mesh);
    if (!geometry.userData.shared) geometry.dispose();
  }

  material.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return pictures;
}
