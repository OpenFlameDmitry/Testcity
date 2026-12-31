// Кирпичики для моделей: простые фигуры, раскрашенные по вершинам.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from '../codes.js';

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (top, bottom, h, sides = 6) => new THREE.CylinderGeometry(top, bottom, h, sides);
export const cone = (r, h, sides = 7) => new THREE.ConeGeometry(r, h, sides);
export const ball = (r) => new THREE.IcosahedronGeometry(r, 0);
export const stone = (r) => new THREE.DodecahedronGeometry(r, 0);
export const gem = (r) => new THREE.OctahedronGeometry(r, 0);

const color = new THREE.Color();

function paint(geometry, hex) {
  color.set(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Фигура нужного цвета: масштаб, поворот, затем перенос. */
export function part(source, hex, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  geometry.scale(sx, sy, sz);
  if (rx) geometry.rotateX(rx);
  if (rz) geometry.rotateZ(rz);
  if (ry) geometry.rotateY(ry);
  geometry.translate(x, y, z);
  return paint(geometry, hex);
}

/** Слегка мнёт фигуру, чтобы кроны и камни не были одинаково ровными. */
export function jitter(geometry, amount, salt) {
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // Одинаковые точки сдвигаются одинаково, поэтому фигура не рвётся.
    const key = Math.round(p.getX(i) * 997) * 31 + Math.round(p.getZ(i) * 991);
    const height = Math.round(p.getY(i) * 983);
    p.setXYZ(
      i,
      p.getX(i) + (hash(key, height, salt) - 0.5) * amount * 2,
      p.getY(i) + (hash(key, height, salt + 1) - 0.5) * amount * 2,
      p.getZ(i) + (hash(key, height, salt + 2) - 0.5) * amount * 2,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Гора из колец: у каждого пояса свой цвет, поэтому снег лежит ровно по склону.
 * rings — список [радиус, высота, цвет пояса над этим кольцом].
 */
export function peak(rings, top, sides, salt) {
  const points = rings.map(([radius, y], ring) =>
    Array.from({ length: sides }, (_, s) => {
      const angle = (s / sides) * Math.PI * 2 + ring * 0.35;
      const r = radius * (0.82 + hash(s, ring, salt) * 0.36);
      const lift = ring === 0 ? 0 : (hash(s, ring, salt + 7) - 0.5) * 0.16;
      return [Math.sin(angle) * r, y + lift, Math.cos(angle) * r];
    }),
  );

  const positions = [];
  const colors = [];
  const triangle = (a, b, c, hex) => {
    color.set(hex);
    positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  };

  for (let ring = 0; ring < rings.length; ring++) {
    const hex = rings[ring][2];
    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides;
      const a = points[ring][s];
      const b = points[ring][next];
      if (ring === rings.length - 1) {
        triangle(a, b, [0, top, 0], hex);
      } else {
        const c = points[ring + 1][next];
        const d = points[ring + 1][s];
        triangle(a, b, c, hex);
        triangle(a, c, d, hex);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Треугольная призма: двускатная палатка или крыша. Вход смотрит вперёд (+z). */
export function prism(width, height, length) {
  const w = width / 2;
  const l = length / 2;
  const [a, b, top] = [[-w, 0, l], [w, 0, l], [0, height, l]];
  const [c, d, back] = [[-w, 0, -l], [w, 0, -l], [0, height, -l]];
  const faces = [a, b, top, d, c, back, c, a, top, c, top, back, b, d, back, b, back, top];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export const combine = (parts) => mergeGeometries(parts);

/**
 * Запечённое затенение: низ стен и всё, что смотрит вниз, чуть темнее.
 * Крыши и дворики, смотрящие вверх, остаются как есть.
 */
export function groundShade(geometry, reach = 0.55, depth = 0.3) {
  const p = geometry.attributes.position;
  const c = geometry.attributes.color;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    d.fromBufferAttribute(p, i + 2).sub(a);
    const up = b.cross(d).normalize().y;
    if (up > 0.6) continue;
    for (let k = i; k < i + 3; k++) {
      const h = Math.min(1, Math.max(0, p.getY(k) / reach));
      let light = 1 - depth * (1 - h * h * (3 - 2 * h));
      if (up < -0.5) light *= 0.78;
      c.setXYZ(k, c.getX(k) * light, c.getY(k) * light, c.getZ(k) * light);
    }
  }
  return geometry;
}
