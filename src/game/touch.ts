import * as THREE from 'three';
import { input } from './input';
import { getMode, getOverlay } from './store';
import { sensTune } from './sensitivity';
import { worldWish } from './physics';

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
  // drag steering is a floating stick: direction/strength come from finger travel away from where the drag began
  anchorX: 0,
  anchorY: 0,
  smoothX: 0,
  smoothZ: 0,
  lastWishAt: 0,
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
  // a deliberate drag is needed before steering starts, so a slightly wobbly tap stays a tap
  if (!touch.dragging && dx * dx + dy * dy > 18 * 18) {
    touch.dragging = true;
    touch.anchorX = touch.downX;
    touch.anchorY = touch.downY;
  }
  if (touch.dragging) {
    touch.targetActive = true;
    touch.dragRing = true;
    // show the ring under the finger
    const g = screenToGround(e.clientX, e.clientY);
    if (g) {
      touch.targetX = g.x;
      touch.targetZ = g.z;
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

function cameraYaw() {
  const cam = touch.camera;
  if (!cam) return 0;
  const d = new THREE.Vector3();
  cam.getWorldDirection(d);
  return Math.atan2(d.x, d.z);
}

/** Called by worlds: returns a world-space wish from drag steering or a tapped spot, if any. */
export function touchWish(body: { x: number; z: number }): { wishX: number; wishZ: number; moving: boolean } | null {
  if (!touch.targetActive) {
    touch.smoothX = 0;
    touch.smoothZ = 0;
    return null;
  }
  if (getOverlay() !== 'none') {
    clearTouchTarget();
    touch.smoothX = 0;
    touch.smoothZ = 0;
    return null;
  }
  const tune = sensTune();
  const now = performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - (touch.lastWishAt || now - 16)) / 1000));
  touch.lastWishAt = now;
  const k = 1 - Math.exp(-tune.ease * dt);

  let wantX = 0;
  let wantZ = 0;
  let arrived = false;

  if (touch.dragging && touch.down) {
    const sx = touch.curX - touch.anchorX;
    const sy = touch.curY - touch.anchorY;
    const len = Math.hypot(sx, sy);
    if (len > tune.deadzone) {
      const span = Math.max(1, tune.fullDist - tune.deadzone);
      const mag = Math.min(1, (len - tune.deadzone) / span) * tune.dragSpeed;
      const w = worldWish(sx / len, -sy / len, cameraYaw());
      wantX = w.x * mag;
      wantZ = w.z * mag;
    } else {
      // inside the deadzone: let the anchor drift with the finger so steering stays centred
      touch.anchorX += (touch.curX - touch.anchorX) * 0.05;
      touch.anchorY += (touch.curY - touch.anchorY) * 0.05;
    }
  } else {
    const dx = touch.targetX - body.x;
    const dz = touch.targetZ - body.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.45) {
      arrived = true;
    } else {
      // ease off when getting close so the character stops on the spot instead of overshooting
      const mag = Math.min(1, d / 2.2) * tune.tapSpeed;
      wantX = (dx / d) * Math.max(mag, 0.12 * tune.tapSpeed);
      wantZ = (dz / d) * Math.max(mag, 0.12 * tune.tapSpeed);
    }
  }

  touch.smoothX += (wantX - touch.smoothX) * k;
  touch.smoothZ += (wantZ - touch.smoothZ) * k;

  if (arrived) {
    touch.targetActive = false;
    const out = { wishX: touch.smoothX, wishZ: touch.smoothZ, moving: Math.hypot(touch.smoothX, touch.smoothZ) > 0.05 };
    return out;
  }
  const m = Math.hypot(touch.smoothX, touch.smoothZ);
  return { wishX: touch.smoothX, wishZ: touch.smoothZ, moving: m > 0.04 };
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
