// Туман неизвестности: картинка «что разведано», которую читают все материалы.

import * as THREE from 'three';

export const MIST_GLSL = /* glsl */ `
uniform sampler2D uExplored;
uniform float uMapSize;
uniform float uReveal;
uniform float uTime;
uniform vec3 uMistA;
uniform vec3 uMistB;
varying vec2 vMapXZ;

float mistHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float mistNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mistHash(i), mistHash(i + vec2(1.0, 0.0)), f.x),
    mix(mistHash(i + vec2(0.0, 1.0)), mistHash(i + vec2(1.0, 1.0)), f.x),
    f.y);
}

vec3 applyMist(vec3 color, vec2 xz) {
  if (uReveal > 0.5) return color;
  vec2 drift = vec2(uTime * 0.11, uTime * 0.07);
  float seen = texture2D(uExplored, xz / uMapSize).r;
  float ragged = mistNoise(xz * 0.8 + drift) - 0.5;
  float fog = 1.0 - smoothstep(0.15, 0.85, seen + ragged * 0.5);
  float cloud = mistNoise(xz * 0.17 - drift * 0.35) * 0.7 + mistNoise(xz * 0.47 + drift * 0.2) * 0.3;
  return mix(color, mix(uMistB, uMistA, cloud), fog);
}
`;

export function createMist(size) {
  const data = new Uint8Array(size * size);
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;

  const uniforms = {
    uExplored: { value: texture },
    uMapSize: { value: size },
    uReveal: { value: 0 },
    uTime: { value: 0 },
    uMistA: { value: new THREE.Color(0xc3cfdf) },
    uMistB: { value: new THREE.Color(0x96a7c2) },
  };

  return {
    uniforms,
    setExplored(explored) {
      data.set(explored);
      texture.needsUpdate = true;
    },
  };
}

/** Добавляет туман в обычный материал three.js. */
export function withMist(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMapXZ;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  vec4 mapPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    mapPosition = instanceMatrix * mapPosition;
  #endif
  vMapXZ = (modelMatrix * mapPosition).xz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${MIST_GLSL}`)
      .replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n  gl_FragColor.rgb = applyMist(gl_FragColor.rgb, vMapXZ);',
      );
  };
  return material;
}
