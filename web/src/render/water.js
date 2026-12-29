// Вода: одна лёгкая поверхность с пеной у берегов и бликами.

import * as THREE from 'three';
import { TERRAIN } from '../codes.js';
import { MIST_GLSL } from './mist.js';
import { WATER_BED } from './terrain.js';

const LEVEL = -0.14;

export function createWaterMaterial(mistUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...mistUniforms,
      uDeep: { value: new THREE.Color(0x4aa4cd) },
      uShallow: { value: new THREE.Color(0x74c6d8) },
      uFoam: { value: new THREE.Color(0xe2f7f4) },
    },
    vertexShader: /* glsl */ `
      attribute float shore;
      uniform float uTime;
      varying float vShore;
      varying vec2 vMapXZ;
      void main() {
        vShore = shore;
        vec3 p = position;
        if (p.y > -0.2) p.y += sin(uTime * 1.5 + p.x * 1.7 + p.z * 1.1) * 0.022;
        vec4 world = modelMatrix * vec4(p, 1.0);
        vMapXZ = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${MIST_GLSL}
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uFoam;
      varying float vShore;
      void main() {
        float wave = sin(vMapXZ.x * 2.3 + uTime * 1.1 + sin(vMapXZ.y * 1.3)) *
                     sin(vMapXZ.y * 2.9 - uTime * 0.9);
        vec3 color = mix(uDeep, uShallow, smoothstep(0.25, 1.0, vShore) * 0.85);
        color = mix(color, uFoam, smoothstep(0.87, 1.04, vShore + wave * 0.09) * 0.85);
        color += smoothstep(0.84, 1.0, wave) * 0.09;
        gl_FragColor = vec4(applyMist(color, vMapXZ), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function buildWater(map, material) {
  const { size, terrain } = map;
  const wet = (x, z) => x < 0 || z < 0 || x >= size || z >= size || terrain[z * size + x] === TERRAIN.WATER;
  // Угол касается суши, если хотя бы одна из четырёх клеток вокруг него — не вода.
  const shore = (cx, cz) => (wet(cx - 1, cz - 1) && wet(cx, cz - 1) && wet(cx - 1, cz) && wet(cx, cz) ? 0 : 1);

  const positions = [];
  const shores = [];
  const indices = [];
  const quad = (corners, values) => {
    const base = positions.length / 3;
    corners.forEach((corner) => positions.push(...corner));
    shores.push(...values);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      if (terrain[z * size + x] !== TERRAIN.WATER) continue;
      quad(
        [[x, LEVEL, z], [x, LEVEL, z + 1], [x + 1, LEVEL, z + 1], [x + 1, LEVEL, z]],
        [shore(x, z), shore(x, z + 1), shore(x + 1, z + 1), shore(x + 1, z)],
      );
      // Торец воды там, где река уходит за край карты.
      const walls = [];
      if (z === size - 1) walls.push([[x + 1, z + 1], [x, z + 1]]);
      if (z === 0) walls.push([[x, z], [x + 1, z]]);
      if (x === size - 1) walls.push([[x + 1, z], [x + 1, z + 1]]);
      if (x === 0) walls.push([[x, z + 1], [x, z]]);
      for (const [a, b] of walls) {
        quad(
          [[a[0], LEVEL, a[1]], [b[0], LEVEL, b[1]], [b[0], WATER_BED, b[1]], [a[0], WATER_BED, a[1]]],
          [0, 0, 0, 0],
        );
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('shore', new THREE.Float32BufferAttribute(shores, 1));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return new THREE.Mesh(geometry, material);
}
