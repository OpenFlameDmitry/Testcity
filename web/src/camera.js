// Камера сверху под углом. Палец или мышь тянут землю, щипок и колесо меняют
// масштаб, клавиши WASD и стрелки двигают карту.

import * as THREE from 'three';

const PITCH = THREE.MathUtils.degToRad(54);
export const MIN_DISTANCE = 9;
export const MAX_DISTANCE = 55;
export const HOME_DISTANCE = 23;

const TAP_SLOP = 10; // на сколько пикселей палец может дрогнуть при нажатии
const TAP_TIME = 500;

const clamp = THREE.MathUtils.clamp;

export class CameraRig {
  constructor(camera, element, { onTap, onGrab, heightAt }) {
    this.camera = camera;
    this.element = element;
    this.onTap = onTap;
    // Высота земли под пальцем: тянем карту именно за эту точку.
    this.heightAt = heightAt;
    // Можно «взять» заготовку пальцем: тогда двигается она, а не карта.
    this.onGrab = onGrab;
    this.size = 128;
    this.target = new THREE.Vector3();
    this.distance = HOME_DISTANCE;

    this.pointers = new Map();
    this.velocity = new THREE.Vector3();
    this.trail = [];
    this.keys = new Set();
    this.raycaster = new THREE.Raycaster();
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.listen();
  }

  apply() {
    this.target.x = clamp(this.target.x, 0, this.size);
    this.target.z = clamp(this.target.z, 0, this.size);
    this.distance = clamp(this.distance, MIN_DISTANCE, MAX_DISTANCE);
    const { x, z } = this.target;
    this.camera.position.set(x, Math.sin(PITCH) * this.distance, z + Math.cos(PITCH) * this.distance);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  /** Луч из камеры через точку экрана. */
  rayAt(x, y) {
    const rect = this.element.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.ray;
  }

  /** Точка под пальцем на уровне той земли, за которую взялись. */
  groundAt(x, y) {
    return this.rayAt(x, y).intersectPlane(this.ground, new THREE.Vector3());
  }

  /** Поднимает «плоскость перетаскивания» на высоту земли под точкой экрана. */
  grip(x, y) {
    this.ground.constant = -(this.heightAt?.(x, y) ?? 0);
  }

  /** Двигает камеру так, чтобы точка земли `anchor` оказалась под (x, y). */
  holdAt(anchor, x, y) {
    const now = this.groundAt(x, y);
    if (!anchor || !now) return;
    this.target.add(anchor).sub(now);
    this.apply();
  }

  jumpTo(x, z, distance = this.distance) {
    this.flight = null;
    this.velocity.set(0, 0, 0);
    this.target.set(x, 0, z);
    this.distance = distance;
    this.apply();
  }

  flyTo(x, z, distance) {
    this.velocity.set(0, 0, 0);
    this.flight = {
      from: this.target.clone(),
      to: new THREE.Vector3(x, 0, z),
      fromDistance: this.distance,
      toDistance: distance,
      t: 0,
    };
  }

  startPinch() {
    const [a, b] = this.pointers.values();
    this.pinch = {
      spread: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      distance: this.distance,
      anchor: this.groundAt((a.x + b.x) / 2, (a.y + b.y) / 2),
    };
  }

  listen() {
    const element = this.element;

    element.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      element.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.flight = null;
      this.velocity.set(0, 0, 0);
      this.trail = [];
      if (this.pointers.size === 1) {
        this.tap = { x: e.clientX, y: e.clientY, time: performance.now() };
        this.grip(e.clientX, e.clientY);
        this.anchor = this.groundAt(e.clientX, e.clientY);
        this.grab = this.onGrab?.(e.clientX, e.clientY) ?? null;
      } else {
        this.tap = null;
        this.grab = null;
        if (this.pointers.size === 2) this.startPinch();
      }
    });

    element.addEventListener('pointermove', (e) => {
      const pointer = this.pointers.get(e.pointerId);
      if (!pointer) return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;

      if (this.pointers.size === 1) {
        if (this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < TAP_SLOP) return;
        this.tap = null;
        if (this.grab) {
          this.grab(e.clientX, e.clientY);
          return;
        }
        const before = this.target.clone();
        this.holdAt(this.anchor, e.clientX, e.clientY);
        const now = performance.now();
        this.trail.push({ move: this.target.clone().sub(before), time: now });
        while (this.trail.length && now - this.trail[0].time > 100) this.trail.shift();
      } else if (this.pointers.size === 2 && this.pinch) {
        const [a, b] = this.pointers.values();
        const spread = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        this.distance = (this.pinch.distance * this.pinch.spread) / spread;
        this.apply();
        this.holdAt(this.pinch.anchor, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
    });

    const release = (e) => {
      if (!this.pointers.delete(e.pointerId)) return;
      if (this.pointers.size === 0) {
        if (this.tap && e.type === 'pointerup' && performance.now() - this.tap.time < TAP_TIME) {
          this.onTap(this.tap.x, this.tap.y);
        } else {
          this.glide();
        }
        this.tap = null;
        this.pinch = null;
        this.grab = null;
      } else if (this.pointers.size === 1) {
        // После щипка оставшийся палец тащит карту дальше без рывка.
        const [rest] = this.pointers.values();
        this.anchor = this.groundAt(rest.x, rest.y);
        this.pinch = null;
        this.trail = [];
      } else {
        this.startPinch();
      }
    };
    element.addEventListener('pointerup', release);
    element.addEventListener('pointercancel', release);

    element.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.grip(e.clientX, e.clientY);
        const anchor = this.groundAt(e.clientX, e.clientY);
        const step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        this.flight = null;
        this.distance *= Math.exp(step * (e.ctrlKey ? 0.01 : 0.0012));
        this.apply();
        this.holdAt(anchor, e.clientX, e.clientY);
      },
      { passive: false },
    );

    element.addEventListener('contextmenu', (e) => e.preventDefault());
    // Safari на iPhone иначе масштабирует всю страницу.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.keys.add(e.code));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** Инерция после быстрого смахивания. */
  glide() {
    const last = this.trail[this.trail.length - 1];
    if (!last || performance.now() - last.time > 60 || this.trail.length < 2) return;
    const seconds = Math.max(0.03, (performance.now() - this.trail[0].time) / 1000);
    this.velocity.set(0, 0, 0);
    for (const step of this.trail) this.velocity.add(step.move);
    this.velocity.divideScalar(seconds);
  }

  update(dt) {
    let moved = false;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / 0.7);
      const k = f.t * f.t * (3 - 2 * f.t);
      this.target.lerpVectors(f.from, f.to, k);
      this.distance = f.fromDistance + (f.toDistance - f.fromDistance) * k;
      if (f.t === 1) this.flight = null;
      moved = true;
    }
    if (this.velocity.lengthSq() > 0.04) {
      this.target.addScaledVector(this.velocity, dt);
      this.velocity.multiplyScalar(Math.exp(-5 * dt));
      moved = true;
    }

    const held = (...codes) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const right = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
    const down = held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp');
    const zoom = held('Minus', 'NumpadSubtract') - held('Equal', 'NumpadAdd');
    if (right || down || zoom) {
      this.flight = null;
      this.target.x += right * this.distance * dt;
      this.target.z += down * this.distance * dt;
      this.distance *= Math.exp(zoom * 1.4 * dt);
      moved = true;
    }
    if (moved) this.apply();
  }
}
