// Рамка вокруг выбранной клетки или постройки.

import * as THREE from 'three';

export function createMarker() {
  const material = new THREE.MeshBasicMaterial({ color: 0xfff6b8, depthTest: false, transparent: true });
  const group = new THREE.Group();
  const bars = [0, 1, 2, 3].map(() => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1), material);
    bar.renderOrder = 10;
    group.add(bar);
    return bar;
  });
  group.visible = false;

  /** Подгоняет рамку под основание w×h и задаёт цвет. */
  group.userData.fit = (w, h, color) => {
    const t = 0.08;
    material.color.set(color);
    bars[0].scale.set(w + 0.02, 1, t);
    bars[0].position.set(0, 0, -h / 2 + 0.03);
    bars[1].scale.set(w + 0.02, 1, t);
    bars[1].position.set(0, 0, h / 2 - 0.03);
    bars[2].scale.set(t, 1, h - 0.14);
    bars[2].position.set(-w / 2 + 0.03, 0, 0);
    bars[3].scale.set(t, 1, h - 0.14);
    bars[3].position.set(w / 2 - 0.03, 0, 0);
  };
  return group;
}
