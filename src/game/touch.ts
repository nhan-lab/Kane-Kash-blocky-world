import * as THREE from 'three';
import { input } from './input';
import { getMode, getOverlay } from './store';

/** Shared state for direct on-screen touch / pointer movement. */
export const touch = {
  camera: null as THREE.Camera | null,
  canvas: null as HTMLCanvasElement | null,
  player: { x: 0, y: 0, z: 0 },
  hasPlayer: false,
  pointerId: -1,
  downX: 0,
  downY: 0,
  curX: 0,
  curY: 0,
  downAt: 0,
  dragging: false,
  down: false,
  targetActive: false,
  targetX: 0,
  targetZ: 0,
  ringSeq: 0,
  ringUntil: 0,
  dragRing: false,
};

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();

export function is3DPlayMode() {
  const m = getMode();
  return m !== 'start' && m !== 'piano';
}

export function screenToGround(cx: number, cy: number): { x: number; z: number } | null {
  const cam = touch.camera;
  const canvas = touch.canvas;
  if (!cam || !canvas || !touch.hasPlayer) return null;
  const r = canvas.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1));
  ray.setFromCamera(ndc, cam);
  plane.constant = -touch.player.y;
  const p = ray.ray.intersectPlane(plane, hit);
  if (!p) return null;
  // keep targets reasonably close so a near-horizon tap doesn't send the kid flying forever
  const dx = p.x - touch.player.x;
  const dz = p.z - touch.player.z;
  const d = Math.hypot(dx, dz);
  const max = 26;
  if (d > max) return { x: touch.player.x + (dx / d) * max, z: touch.player.z + (dz / d) * max };
  return { x: p.x, z: p.z };
}

export function projectToScreen(x: number, y: number, z: number): { x: number; y: number; ok: boolean } {
  const cam = touch.camera;
  const canvas = touch.canvas;
  if (!cam || !canvas) return { x: 0, y: 0, ok: false };
  const r = canvas.getBoundingClientRect();
  const v = new THREE.Vector3(x, y, z).project(cam);
  return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, ok: v.z < 1 };
}

export function linkView(camera: THREE.Camera, body: { x: number; y: number; z: number }, canvas?: HTMLCanvasElement) {
  touch.camera = camera;
  if (canvas) touch.canvas = canvas;
  touch.player.x = body.x;
  touch.player.y = body.y;
  touch.player.z = body.z;
  touch.hasPlayer = true;
}

export function clearTouchTarget() {
  touch.targetActive = false;
  touch.dragging = false;
  touch.down = false;
  touch.pointerId = -1;
  touch.dragRing = false;
}

export function onTouchDown(e: PointerEvent) {
  if (!is3DPlayMode() || getOverlay() !== 'none') return;
  if (touch.pointerId !== -1) return;
  touch.pointerId = e.pointerId;
  touch.downX = touch.curX = e.clientX;
  touch.downY = touch.curY = e.clientY;
  touch.downAt = performance.now();
  touch.dragging = false;
  touch.down = true;
  ensureWindowUp();
}

let windowUpInstalled = false;
function ensureWindowUp() {
  if (windowUpInstalled) return;
  windowUpInstalled = true;
  // Some browsers deliver pointerup to whatever is under the finger instead of the
  // captured element, so finish the gesture from a window-level listener too.
  window.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId === touch.pointerId) onTouchUp(e);
    },
    true,
  );
  window.addEventListener(
    'pointercancel',
    (e) => {
      if (e.pointerId === touch.pointerId) onTouchUp(e);
    },
    true,
  );
}

export function onTouchMove(e: PointerEvent) {
  if (e.pointerId !== touch.pointerId) return;
  touch.curX = e.clientX;
  touch.curY = e.clientY;
  const dx = e.clientX - touch.downX;
  const dy = e.clientY - touch.downY;
  if (!touch.dragging && dx * dx + dy * dy > 12 * 12) touch.dragging = true;
  if (touch.dragging) {
    // desktop: small drags still rotate? no — drag steers. Keep camera look only for mouse right button.
    const g = screenToGround(e.clientX, e.clientY);
    if (g) {
      touch.targetActive = true;
      touch.targetX = g.x;
      touch.targetZ = g.z;
      touch.dragRing = true;
    }
  }
}

export function onTouchUp(e: PointerEvent) {
  if (e.pointerId !== touch.pointerId) return;
  const wasDrag = touch.dragging;
  touch.pointerId = -1;
  touch.down = false;
  touch.dragging = false;
  touch.dragRing = false;
  if (wasDrag) {
    touch.targetActive = false;
    return;
  }
  if (e.type === 'pointercancel') return;
  if (!is3DPlayMode() || getOverlay() !== 'none') return;
  const g = screenToGround(e.clientX, e.clientY);
  if (!g) return;
  touch.targetActive = true;
  touch.targetX = g.x;
  touch.targetZ = g.z;
  touch.ringSeq += 1;
  touch.ringUntil = performance.now() + 1400;
}

/** Called by worlds: returns a world-space wish toward the touch target, if any. */
export function touchWish(body: { x: number; z: number }): { wishX: number; wishZ: number; moving: boolean } | null {
  if (!touch.targetActive) return null;
  if (getOverlay() !== 'none') {
    clearTouchTarget();
    return null;
  }
  const dx = touch.targetX - body.x;
  const dz = touch.targetZ - body.z;
  const d = Math.hypot(dx, dz);
  if (touch.dragging) {
    if (d < 0.35) return { wishX: 0, wishZ: 0, moving: false };
    const k = Math.min(1, d / 1.2);
    return { wishX: (dx / d) * k, wishZ: (dz / d) * k, moving: true };
  }
  if (d < 0.4) {
    touch.targetActive = false;
    return null;
  }
  const k = Math.min(1, Math.max(0.45, d / 1.0));
  return { wishX: (dx / d) * k, wishZ: (dz / d) * k, moving: true };
}

export function keyboardMoving() {
  return (
    input.keys.has('KeyA') ||
    input.keys.has('KeyD') ||
    input.keys.has('KeyW') ||
    input.keys.has('KeyS') ||
    input.keys.has('ArrowLeft') ||
    input.keys.has('ArrowRight') ||
    input.keys.has('ArrowUp') ||
    input.keys.has('ArrowDown')
  );
}
