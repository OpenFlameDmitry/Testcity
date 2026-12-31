// Рельеф: уровни углов клеток приходят из Rust, а здесь по ним считается
// высота любой точки и на землю укладывается всё плоское (дороги, стены).

import * as THREE from 'three';

export const STEP = 0.8; // высота одного уровня в клетках
export const GRID = 4; // на столько частей делится склон по каждой стороне
const CEILING = 5 * STEP; // выше земли не бывает

const clamp = (v, low, high) => (v < low ? low : v > high ? high : v);

// Профиль склона: пологие кромки и крутая середина — получается уступ, а не горка.
const EASE = Array.from({ length: GRID + 1 }, (_, i) => {
  const t = clamp((i / GRID - 0.15) / 0.7, 0, 1);
  return t * t * (3 - 2 * t);
});

/** По какой диагонали делить четырёхугольник: по той, что соединяет близкие высоты. */
export const mainSplit = (h00, h10, h01, h11) => Math.abs(h00 - h11) <= Math.abs(h10 - h01);

export function createRelief(map) {
  const { size, heights } = map;
  const side = size + 1;
  const level = (cx, cz) => heights[clamp(cz, 0, size) * side + clamp(cx, 0, size)];

  const isFlat = (x, z) => {
    const here = level(x, z);
    return level(x + 1, z) === here && level(x, z + 1) === here && level(x + 1, z + 1) === here;
  };

  /** Высота узла (i, j) мелкой сетки внутри клетки (x, z). */
  function node(x, z, i, j) {
    const u = EASE[i];
    const north = level(x, z) + (level(x + 1, z) - level(x, z)) * u;
    const south = level(x, z + 1) + (level(x + 1, z + 1) - level(x, z + 1)) * u;
    return (north + (south - north) * EASE[j]) * STEP;
  }

  /** Высота земли в точке — ровно по тем треугольникам, что нарисованы. */
  function at(px, pz) {
    const x = clamp(Math.floor(px), 0, size - 1);
    const z = clamp(Math.floor(pz), 0, size - 1);
    if (isFlat(x, z)) return level(x, z) * STEP;
    const u = clamp(px - x, 0, 1) * GRID;
    const v = clamp(pz - z, 0, 1) * GRID;
    const i = Math.min(GRID - 1, Math.floor(u));
    const j = Math.min(GRID - 1, Math.floor(v));
    const s = u - i;
    const t = v - j;
    const a = node(x, z, i, j);
    const b = node(x, z, i + 1, j);
    const c = node(x, z, i, j + 1);
    const d = node(x, z, i + 1, j + 1);
    if (mainSplit(a, b, c, d)) return s >= t ? a + (b - a) * s + (d - b) * t : a + (d - c) * s + (c - a) * t;
    return s + t <= 1 ? a + (b - a) * s + (c - a) * t : d + (c - d) * (1 - s) + (b - d) * (1 - t);
  }

  /** Самый низкий и самый высокий угол площадки w×h. */
  function range(x, z, w = 1, h = 1) {
    let low = Infinity;
    let high = -Infinity;
    for (let cz = z; cz <= z + h; cz++) {
      for (let cx = x; cx <= x + w; cx++) {
        const value = level(cx, cz) * STEP;
        if (value < low) low = value;
        if (value > high) high = value;
      }
    }
    return { low, high };
  }

  /** Точка, где луч из камеры впервые касается земли. */
  function pick(ray) {
    const { origin, direction } = ray;
    if (direction.y >= 0) return null;
    const point = new THREE.Vector3();
    const under = (t) => {
      ray.at(t, point);
      return point.y <= at(point.x, point.z);
    };
    const end = (-STEP - origin.y) / direction.y;
    const stride = 0.12;
    for (let t = Math.max(0, (CEILING - origin.y) / direction.y); t <= end; t += stride) {
      if (!under(t)) continue;
      let above = t - stride;
      let below = t;
      for (let i = 0; i < 8; i++) {
        const middle = (above + below) / 2;
        if (under(middle)) below = middle;
        else above = middle;
      }
      return ray.at(below, point);
    }
    return null;
  }

  /**
   * Кладёт плоский кусок (с серединой в нуле) на клетку (x, z): каждая вершина
   * поднимается на высоту земли под ней. Возвращает новую геометрию в координатах карты.
   */
  function drape(geometry, x, z, lift = 0) {
    // На склоне кусок режется по тем же линиям, что и земля под ним.
    const result = isFlat(x, z) ? geometry.clone() : conform(geometry, x, z);
    result.translate(x + 0.5, 0, z + 0.5);
    const p = result.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + at(p.getX(i), p.getZ(i)) + lift);
    result.userData = {};
    return result;
  }

  /** Диагональ ячейки (i, j) мелкой сетки как прямая nx·x + nz·z = offset (от середины клетки). */
  function diagonal(x, z, i, j) {
    const x0 = -0.5 + i / GRID;
    const z0 = -0.5 + j / GRID;
    const main = mainSplit(node(x, z, i, j), node(x, z, i + 1, j), node(x, z, i, j + 1), node(x, z, i + 1, j + 1));
    return main ? [1, -1, x0 - z0] : [1, 1, x0 + z0 + 1 / GRID];
  }

  /**
   * Режет треугольники куска по мелкой сетке и диагоналям её ячеек: после этого
   * каждый обрывок целиком лежит на одной грани земли и не тонет в ней.
   */
  function conform(geometry, x, z) {
    const names = Object.keys(geometry.attributes);
    const sources = names.map((name) => geometry.attributes[name]);
    const where = names.indexOf('position');
    const out = names.map(() => []);
    const vertex = (i) => sources.map((a) => Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize)));
    const between = (a, b, t) => a.map((values, n) => values.map((value, k) => value + (b[n][k] - value) * t));

    /** Делит треугольники прямой nx·x + nz·z = offset. */
    function cut(triangles, nx, nz, offset) {
      const result = [];
      for (const triangle of triangles) {
        const distance = triangle.map((v) => nx * v[where][0] + nz * v[where][2] - offset);
        if (distance.every((d) => d >= -1e-6) || distance.every((d) => d <= 1e-6)) {
          result.push(triangle);
          continue;
        }
        for (const sign of [1, -1]) {
          const polygon = [];
          for (let k = 0; k < 3; k++) {
            const a = distance[k] * sign;
            const b = distance[(k + 1) % 3] * sign;
            if (a >= 0) polygon.push(triangle[k]);
            if (a * b < 0) polygon.push(between(triangle[k], triangle[(k + 1) % 3], a / (a - b)));
          }
          for (let k = 1; k + 1 < polygon.length; k++) result.push([polygon[0], polygon[k], polygon[k + 1]]);
        }
      }
      return result;
    }

    const cell = (value) => clamp(Math.floor((value + 0.5) * GRID), 0, GRID - 1);
    const count = geometry.attributes.position.count;
    for (let n = 0; n < count; n += 3) {
      let triangles = [[vertex(n), vertex(n + 1), vertex(n + 2)]];
      // Донышки сверху не видны — не режем и не рисуем.
      const [u, v, w] = triangles[0].map((corner) => corner[where]);
      const up = (v[2] - u[2]) * (w[0] - u[0]) - (v[0] - u[0]) * (w[2] - u[2]);
      if (up < 0 && Math.abs(u[1] - v[1]) < 1e-6 && Math.abs(u[1] - w[1]) < 1e-6) continue;

      for (let line = 1; line < GRID; line++) {
        const at = -0.5 + line / GRID;
        triangles = cut(cut(triangles, 1, 0, at), 0, 1, at);
      }
      for (const triangle of triangles) {
        const middle = [0, 2].map((k) => (triangle[0][where][k] + triangle[1][where][k] + triangle[2][where][k]) / 3);
        for (const piece of cut([triangle], ...diagonal(x, z, cell(middle[0]), cell(middle[1])))) {
          for (const corner of piece) corner.forEach((values, k) => out[k].push(...values));
        }
      }
    }

    const result = new THREE.BufferGeometry();
    names.forEach((name, n) => {
      result.setAttribute(name, new THREE.Float32BufferAttribute(out[n], sources[n].itemSize));
    });
    return result;
  }

  return { level, isFlat, node, at, range, pick, drape };
}
