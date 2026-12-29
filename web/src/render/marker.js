// Рамка вокруг выбранной клетки.

import * as THREE from 'three';

export function createMarker() {
  const material = new THREE.MeshBasicMaterial({ color: 0xfff6b8, depthTest: false, transparent: true });
  const group = new THREE.Group();
  for (const [x, z, w, d] of [[0, -0.47, 1.02, 0.08], [0, 0.47, 1.02, 0.08], [-0.47, 0, 0.08, 0.86], [0.47, 0, 0.08, 0.86]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), material);
    bar.position.set(x, 0, z);
    bar.renderOrder = 10;
    group.add(bar);
  }
  group.visible = false;
  return group;
}
