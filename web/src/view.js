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
import { createRelief } from './render/relief.js';
import { createShade, withShade } from './render/ao.js';

// three.js (0.188) берёт на каждую точку пять выборок из карты теней — для телефона дорого.
// Одна выборка с аппаратным сглаживанием даёт почти такой же край.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  /shadow = \(\s*texture\( shadowMap[\s\S]*?\) \* 0\.2;/,
  'shadow = texture( shadowMap, shadowCoord.xyz );',
);

/** Откуда светит солнце: слева и чуть спереди, тени ложатся вправо и назад. */
const SUN = new THREE.Vector3(-0.55, 0.8, 0.38).normalize();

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

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Солнце неподвижно, поэтому тени пересчитываются только когда что-то меняется.
    this.renderer.shadowMap.autoUpdate = false;

    // Общий мягкий свет неба и тёплое солнце с тенями.
    // Свет неба тёплый, чтобы теневые стороны не выглядели серыми.
    const sky = new THREE.HemisphereLight(0xeaeffb, 0xc2a57e, 1.85);
    const sun = new THREE.DirectionalLight(0xffe6bc, 1.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 220;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.intensity = 0.78;
    this.sun = sun;
    this.scene.add(sky, sun, sun.target);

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
      heightAt: (x, y) => this.pointAt(x, y)?.y,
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
    this.relief = createRelief(map);
    this.ghost.setRelief(this.relief);
    if (!this.mist) {
      this.mist = createMist(map.size);
      const lambert = (flatShading) =>
        withMist(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading }), this.mist.uniforms);
      this.shade = createShade(map.size);
      this.materials = {
        ground: withShade(lambert(false), this.shade.texture),
        models: lambert(true),
        water: createWaterMaterial(this.mist.uniforms),
        smoke: withMist(
          new THREE.MeshBasicMaterial({ color: 0xf4f2ee, transparent: true, opacity: 0.6, depthWrite: false }),
          this.mist.uniforms,
        ),
      };
    }
    this.mist.setExplored(map.explored);
    this.shade.setMap(map);

    if (this.world) {
      this.scene.remove(this.world);
      this.world.traverse((object) => {
        if (object.isInstancedMesh) object.dispose();
        if (object.geometry && !object.geometry.userData.shared) object.geometry.dispose();
      });
    }
    const camp = buildCamp(map.start, this.materials.models);
    this.flame = camp.flame;
    this.terrain = createTerrain(map, this.materials.ground, this.relief);
    this.scatter = createScatter(map, this.materials.models, this.relief);
    this.city = createCity(map, this.materials, this.relief);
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
    this.renderer.shadowMap.needsUpdate = true;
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
    this.shade.rebuild(dirty);
    this.renderer.shadowMap.needsUpdate = true;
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

  /** Точка земли (с учётом холмов) под точкой экрана или null. */
  pointAt(x, y) {
    return this.relief ? this.relief.pick(this.rig.rayAt(x, y)) : null;
  }

  /** Клетка под точкой экрана или null. */
  tileAt(x, y) {
    const point = this.pointAt(x, y);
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
    const base = this.relief.range(x, y, w, h).high;
    this.camera.updateMatrixWorld();
    for (let n = 0; n < 8; n++) {
      corner.set(x + (n & 1 ? w : 0), base + (n & 2 ? 2 : 0), y + (n & 4 ? h : 0)).project(this.camera);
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
    this.marker.userData.fit(this.relief, tile.x, tile.y, w, h, color);
  }

  /** Тени рисуются для куска карты вокруг камеры; когда она уходит, свет переезжает следом. */
  aimSun() {
    const { target, distance } = this.rig;
    const half = Math.ceil((distance * 0.85 + 8) / 6) * 6;
    const x = Math.round(target.x / 6) * 6;
    const z = Math.round((target.z - distance * 0.08) / 6) * 6;
    const box = `${x}:${z}:${half}`;
    if (box === this.sunBox) return;
    this.sunBox = box;
    const camera = this.sun.shadow.camera;
    camera.left = camera.bottom = -half;
    camera.right = camera.top = half;
    camera.updateProjectionMatrix();
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x, 0, z).addScaledVector(SUN, 100);
    this.renderer.shadowMap.needsUpdate = true;
  }

  start() {
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const time = now / 1000;

    this.rig.update(dt);
    this.aimSun();
    this.mist.uniforms.uTime.value = time;
    this.flame.scale.set(1.5, 1.5 * (1 + Math.sin(time * 11) * 0.12 + Math.sin(time * 17) * 0.08), 1.5);
    const pulse = 1 + Math.sin(time * 4) * 0.02;
    this.marker.scale.set(pulse, 1, pulse);
    if (this.city.update(time)) this.renderer.shadowMap.needsUpdate = true;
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
    // Держим плавность около 60 кадров: при просадке рисуем чуть менее чётко.
    if (fps < 50 && this.quality > 0.55) this.quality -= 0.1;
    else if (fps > 57 && this.quality < 1) this.quality = Math.min(1, this.quality + 0.05);
    if (before !== this.quality) this.resize();
  }
}
