// Сцена three.js: свет, карта, камера и цикл отрисовки.

import * as THREE from 'three';
import { CameraRig, HOME_DISTANCE } from './camera.js';
import { createMist, withMist } from './render/mist.js';
import { createTerrain, CHUNK } from './render/terrain.js';
import { buildWater, createWaterMaterial } from './render/water.js';
import { createScatter } from './render/scatter.js';
import { createCity } from './render/city.js';
import { createGhost } from './render/ghost.js';
import { buildCamp } from './render/camp.js';
import { createMarker } from './render/marker.js';

/** Что сейчас на каждой клетке — чтобы после стройки перерисовать только изменившееся. */
function snapshot(map) {
  const codes = new Int32Array(map.size * map.size);
  for (let i = 0; i < codes.length; i++) codes[i] = map.features[i] | (map.roads[i] << 4) | (map.occupied[i] << 5);
  return codes;
}

export class GameView {
  constructor(canvas, { onTile, onGrab, onStats }) {
    this.canvas = canvas;
    this.onStats = onStats;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x96a7c2);
    this.camera = new THREE.PerspectiveCamera(32, 1, 1, 400);

    const sky = new THREE.HemisphereLight(0xeef6ff, 0xb39a72, 1.9);
    const sun = new THREE.DirectionalLight(0xfff0d2, 1.75);
    sun.position.set(-0.55, 1, 0.45);
    this.scene.add(sky, sun);

    this.marker = createMarker();
    this.ghost = createGhost();
    this.scene.add(this.marker, this.ghost.group);

    this.rig = new CameraRig(this.camera, canvas, {
      onTap: (x, y) => {
        const tile = this.tileAt(x, y);
        if (tile) onTile(tile.x, tile.y);
        else onTile(null);
      },
      onGrab,
    });

    // Если кадры проседают, картинка рисуется чуть менее чётко.
    this.quality = 1;
    this.frames = 0;
    this.since = performance.now();
    this.warmup = 4;
    this.last = performance.now();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  resize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * this.quality);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // Смена размера стирает холст — сразу рисуем заново, чтобы не мигало.
    if (this.world) this.renderer.render(this.scene, this.camera);
  }

  setMap(map) {
    this.map = map;
    this.rig.size = map.size;
    if (!this.mist) {
      this.mist = createMist(map.size);
      const lambert = (flatShading) =>
        withMist(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading }), this.mist.uniforms);
      this.materials = {
        ground: lambert(false),
        models: lambert(true),
        water: createWaterMaterial(this.mist.uniforms),
        smoke: withMist(
          new THREE.MeshBasicMaterial({ color: 0xf4f2ee, transparent: true, opacity: 0.6, depthWrite: false }),
          this.mist.uniforms,
        ),
      };
    }
    this.mist.setExplored(map.explored);

    if (this.world) {
      this.scene.remove(this.world);
      this.world.traverse((object) => {
        if (object.isInstancedMesh) object.dispose();
        if (object.geometry && !object.geometry.userData.shared) object.geometry.dispose();
      });
    }
    const camp = buildCamp(map.start, this.materials.models);
    this.flame = camp.flame;
    this.terrain = createTerrain(map, this.materials.ground);
    this.scatter = createScatter(map, this.materials.models);
    this.city = createCity(map, this.materials);
    this.codes = snapshot(map);
    this.world = new THREE.Group();
    this.world.add(
      this.terrain.group,
      buildWater(map, this.materials.water),
      this.scatter.group,
      this.city.group,
      camp.group,
    );
    this.scene.add(this.world);
    this.ghost.hide();
    this.select(null);
  }

  /** Перерисовывает то, что изменилось после стройки или сноса. */
  refresh() {
    const { map } = this;
    const next = snapshot(map);
    const across = Math.ceil(map.size / CHUNK);
    const dirty = new Set();
    const fresh = new Set();
    for (let i = 0; i < next.length; i++) {
      if (next[i] === this.codes[i]) continue;
      const x = i % map.size;
      const y = (i - x) / map.size;
      // Соседние клетки тоже: дороги и стены тянутся друг к другу.
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < map.size && ny < map.size) {
            dirty.add(Math.floor(ny / CHUNK) * across + Math.floor(nx / CHUNK));
          }
        }
      }
      const id = next[i] >> 5;
      if (id && id !== this.codes[i] >> 5) fresh.add(id);
    }
    this.codes = next;
    for (const k of dirty) {
      this.terrain.rebuild(k);
      this.scatter.rebuild(k);
    }
    this.city.refresh(dirty);
    // Стены и заборы рисуются сплошной линией и из земли не растут.
    this.city.rise([...fresh], performance.now() / 1000);
  }

  home(animate) {
    const x = this.map.start.x + 0.5;
    const z = this.map.start.y + 0.5;
    if (animate) this.rig.flyTo(x, z, HOME_DISTANCE);
    else this.rig.jumpTo(x, z, HOME_DISTANCE);
  }

  setReveal(on) {
    this.mist.uniforms.uReveal.value = on ? 1 : 0;
  }

  /** Клетка под точкой экрана или null. */
  tileAt(x, y) {
    const point = this.rig.groundAt(x, y);
    const inside = point && point.x >= 0 && point.z >= 0 && point.x < this.map.size && point.z < this.map.size;
    return inside ? { x: Math.floor(point.x), y: Math.floor(point.z) } : null;
  }

  /** Клетка в середине экрана (чуть выше: снизу панель). */
  centerTile() {
    const rect = this.canvas.getBoundingClientRect();
    return (
      this.tileAt(rect.left + rect.width / 2, rect.top + rect.height * 0.45) ?? {
        x: this.map.start.x,
        y: this.map.start.y,
      }
    );
  }

  /** Видна ли постройка целиком (снизу место занято панелью). */
  shows(x, y, w, h) {
    const corner = new THREE.Vector3();
    this.camera.updateMatrixWorld();
    for (let n = 0; n < 8; n++) {
      corner.set(x + (n & 1 ? w : 0), n & 2 ? 2 : 0, y + (n & 4 ? h : 0)).project(this.camera);
      if (Math.abs(corner.x) > 0.95 || corner.y > 0.92 || corner.y < -0.5) return false;
    }
    return true;
  }

  /** Плавно переносит камеру к точке, не меняя масштаб. */
  focus(x, z) {
    this.rig.flyTo(x, z, this.rig.distance);
  }

  select(tile, w = 1, h = 1, color = 0xfff6b8) {
    this.marker.visible = !!tile;
    if (!tile) return;
    this.marker.userData.fit(w, h, color);
    this.marker.position.set(tile.x + w / 2, 0.08, tile.y + h / 2);
  }

  start() {
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const time = now / 1000;

    this.rig.update(dt);
    this.mist.uniforms.uTime.value = time;
    this.flame.scale.set(1.5, 1.5 * (1 + Math.sin(time * 11) * 0.12 + Math.sin(time * 17) * 0.08), 1.5);
    this.marker.scale.setScalar(1 + Math.sin(time * 4) * 0.02);
    this.city.update(time);
    this.ghost.update(time);
    this.renderer.render(this.scene, this.camera);
    this.measure(now);
  }

  measure(now) {
    this.frames++;
    const span = now - this.since;
    if (span < 1000) return;
    const fps = (this.frames * 1000) / span;
    this.frames = 0;
    this.since = now;
    this.onStats(Math.round(fps));
    // Первые секунды и пауза после сворачивания не показательны.
    if (this.warmup > 0) this.warmup--;
    else if (span < 1500) this.tune(fps);
  }

  tune(fps) {
    const before = this.quality;
    if (fps < 33 && this.quality > 0.55) this.quality -= 0.15;
    else if (fps > 55 && this.quality < 1) this.quality = Math.min(1, this.quality + 0.05);
    if (before !== this.quality) this.resize();
  }
}
