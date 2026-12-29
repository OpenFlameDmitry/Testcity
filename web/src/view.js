// Сцена three.js: свет, карта, камера и цикл отрисовки.

import * as THREE from 'three';
import { CameraRig, HOME_DISTANCE } from './camera.js';
import { createMist, withMist } from './render/mist.js';
import { buildTerrain } from './render/terrain.js';
import { buildWater, createWaterMaterial } from './render/water.js';
import { buildScatter } from './render/scatter.js';
import { buildCamp } from './render/camp.js';
import { createMarker } from './render/marker.js';

export class GameView {
  constructor(canvas, { onTile, onStats }) {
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
    this.scene.add(this.marker);

    this.rig = new CameraRig(this.camera, canvas, {
      onTap: (x, y) => {
        const point = this.rig.groundAt(x, y);
        const inside = point && point.x >= 0 && point.z >= 0 && point.x < this.map.size && point.z < this.map.size;
        if (inside) onTile(Math.floor(point.x), Math.floor(point.z));
        else onTile(null);
      },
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
    this.world = new THREE.Group();
    this.world.add(
      buildTerrain(map, this.materials.ground),
      buildWater(map, this.materials.water),
      buildScatter(map, this.materials.models),
      camp.group,
    );
    this.scene.add(this.world);
    this.select(null);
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

  select(tile) {
    this.marker.visible = !!tile;
    if (tile) this.marker.position.set(tile.x + 0.5, 0.05, tile.y + 0.5);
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
    this.marker.scale.setScalar(1 + Math.sin(time * 4) * 0.04);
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
