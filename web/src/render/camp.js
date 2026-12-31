// Стоянка переселенцев в начале игры: палатки, костёр, знамя.

import * as THREE from 'three';
import { getModel } from '../models/registry.js';

export const LAYOUT = [
  ['tentRed', -1.6, -0.6, 0.65, 1.15],
  ['tentCream', 1.6, -0.45, -0.7, 1.05],
  ['flag', 0, -1.7, 0, 1.25],
  ['campfire', 0, 0.4, 0, 1.5],
  ['supplies', 1.45, 1.2, -0.35, 1.25],
  ['flame', 0, 0.4, 0, 1.5],
];

export function buildCamp(start, material) {
  const group = new THREE.Group();
  let flame = null;
  for (const [name, x, z, turn, scale] of LAYOUT) {
    const mesh = new THREE.Mesh(getModel(name), material);
    mesh.position.set(start.x + 0.5 + x, 0, start.y + 0.5 + z);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(scale);
    mesh.castShadow = name !== 'flame';
    mesh.receiveShadow = name !== 'flame';
    group.add(mesh);
    if (name === 'flame') flame = mesh;
  }
  return { group, flame };
}
