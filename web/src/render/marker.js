// Рамка вокруг выбранной клетки или постройки. Лежит по земле, повторяя склоны.

import * as THREE from 'three';

const THICK = 0.08;
const STEP = 0.25;

export function createMarker() {
  const material = new THREE.MeshBasicMaterial({
    color: 0xfff6b8,
    depthTest: false,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.add(mesh);
  group.visible = false;

  /** Обводит площадку w×h с левым верхним углом (x, z). */
  group.userData.fit = (relief, x, z, w, h, color) => {
    material.color.set(color);
    const cx = x + w / 2;
    const cz = z + h / 2;
    const positions = [];
    // Полоска от (x0, z0) до (x1, z1), разбитая на короткие отрезки.
    const strip = (x0, z0, x1, z1) => {
      const length = Math.hypot(x1 - x0, z1 - z0);
      const parts = Math.max(1, Math.ceil(length / STEP));
      const nx = (-(z1 - z0) / length) * THICK;
      const nz = ((x1 - x0) / length) * THICK;
      const point = (t, side) => {
        const px = x0 + (x1 - x0) * t + nx * side;
        const pz = z0 + (z1 - z0) * t + nz * side;
        return [px - cx, relief.at(px, pz) + 0.09, pz - cz];
      };
      for (let i = 0; i < parts; i++) {
        const a = point(i / parts, 0);
        const b = point((i + 1) / parts, 0);
        const c = point((i + 1) / parts, 1);
        const d = point(i / parts, 1);
        positions.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    };
    strip(x, z, x + w, z);
    strip(x + w, z, x + w, z + h);
    strip(x + w, z + h, x, z + h);
    strip(x, z + h, x, z);
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry();
    mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    group.position.set(cx, 0, cz);
  };
  return group;
}
