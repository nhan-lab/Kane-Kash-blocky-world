import * as THREE from 'three';
import { getMode, getOverlay } from './store';
import { getControlSpeedValue } from './sensitivity';

/**
 * Roblox-style controls.
 *  - Touch: left half of the screen = dynamic thumbstick (move), right half = camera orbit.
 *    Each finger is tracked by its own pointerId so both work at the same time.
 *  - Mouse: left/right drag orbits the camera, wheel zooms.
 *  - Keyboard: WASD / arrows (camera-relative), handled in input.ts.
 */
export const touch = {
  camera: null as THREE.Camera | null,
  canvas: null as HTMLCanvasElement | null,
  player: { x: 0, y: 0, z: 0 },
  hasPlayer: false,
};

export const stick = {
  pointerId: -1,
  active: false,
  baseX: 0,
  baseY: 0,
  knobX: 0,
  knobY: 0,
  x: 0, // -1..1, right positive
  y: 0, // -1..1, forward positive
};

export const camControl = {
  yawDelta: 0,
  pitchDelta: 0,
  zoom: 1, // distance multiplier
};

const STICK_RADIUS = 52;
const STICK_DEADZONE = 6;

type CamPointer = { id: number; x: number; y: number; mouse: boolean };
const camPointers = new Map<number, CamPointer>();
let pinchDist = 0;

export function is3DPlayMode() {
  const m = getMode();
  return m !== 'start' && m !== 'piano' && m !== 'defense' && m !== 'toddler' && m !== 'animals' && m !== 'diner' && m !== 'build' && m !== 'learn' && m !== 'trips' && m !== 'pups';
}

function controlsLive() {
  return is3DPlayMode() && getOverlay() === 'none';
}

function orbitSensitivity() {
  const s = getControlSpeedValue();
  // radians per pixel
  if (s === 'slow') return 0.0032;
  if (s === 'fast') return 0.0072;
  return 0.0048;
}

export function linkView(camera: THREE.Camera, body: { x: number; y: number; z: number }, canvas?: HTMLCanvasElement) {
  touch.camera = camera;
  if (canvas) touch.canvas = canvas;
  touch.player.x = body.x;
  touch.player.y = body.y;
  touch.player.z = body.z;
  touch.hasPlayer = true;
}

function resetStick() {
  stick.pointerId = -1;
  stick.active = false;
  stick.knobX = 0;
  stick.knobY = 0;
  stick.x = 0;
  stick.y = 0;
}

export function clearTouchTarget() {
  resetStick();
  camPointers.clear();
  pinchDist = 0;
}

function updateStick(cx: number, cy: number) {
  let dx = cx - stick.baseX;
  let dy = cy - stick.baseY;
  const len = Math.hypot(dx, dy);
  // Roblox dynamic thumbstick: if the thumb travels past the edge, the base follows
  if (len > STICK_RADIUS) {
    const extra = len - STICK_RADIUS;
    stick.baseX += (dx / len) * extra;
    stick.baseY += (dy / len) * extra;
    dx = (dx / len) * STICK_RADIUS;
    dy = (dy / len) * STICK_RADIUS;
  }
  stick.knobX = dx;
  stick.knobY = dy;
  const l = Math.hypot(dx, dy);
  if (l <= STICK_DEADZONE) {
    stick.x = 0;
    stick.y = 0;
    return;
  }
  const mag = Math.min(1, (l - STICK_DEADZONE) / (STICK_RADIUS - STICK_DEADZONE));
  stick.x = (dx / l) * mag;
  stick.y = (-dy / l) * mag;
}

function updatePinch() {
  const touchCams = [...camPointers.values()].filter((p) => !p.mouse);
  if (touchCams.length < 2) {
    pinchDist = 0;
    return;
  }
  const d = Math.hypot(touchCams[0].x - touchCams[1].x, touchCams[0].y - touchCams[1].y);
  if (pinchDist > 0 && d > 0) {
    camControl.zoom = clampZoom(camControl.zoom * (pinchDist / d));
  }
  pinchDist = d;
}

function clampZoom(z: number) {
  return Math.max(0.55, Math.min(1.8, z));
}

let installed = false;
function ensureListeners() {
  if (installed) return;
  installed = true;
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId === stick.pointerId) {
        updateStick(e.clientX, e.clientY);
        return;
      }
      const cp = camPointers.get(e.pointerId);
      if (!cp) return;
      const dx = e.clientX - cp.x;
      const dy = e.clientY - cp.y;
      cp.x = e.clientX;
      cp.y = e.clientY;
      const touchCams = [...camPointers.values()].filter((p) => !p.mouse);
      if (!cp.mouse && touchCams.length >= 2) {
        updatePinch();
        return;
      }
      const s = orbitSensitivity();
      camControl.yawDelta -= dx * s;
      camControl.pitchDelta += dy * s;
    },
    true,
  );
  const end = (e: PointerEvent) => {
    if (e.pointerId === stick.pointerId) resetStick();
    if (camPointers.delete(e.pointerId)) pinchDist = 0;
  };
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
  window.addEventListener(
    'wheel',
    (e) => {
      if (!controlsLive()) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('.sheet, .piano, .td, .tod, .din, .bts')) return;
      camControl.zoom = clampZoom(camControl.zoom * (e.deltaY > 0 ? 1.08 : 1 / 1.08));
      e.preventDefault();
    },
    { passive: false },
  );
  window.addEventListener('blur', () => clearTouchTarget());
}

export function onTouchDown(e: PointerEvent) {
  ensureListeners();
  if (!controlsLive()) return;
  const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
  if (isTouch) {
    if (e.clientX < window.innerWidth * 0.5) {
      if (stick.pointerId !== -1) return;
      stick.pointerId = e.pointerId;
      stick.active = true;
      stick.baseX = e.clientX;
      stick.baseY = e.clientY;
      stick.knobX = 0;
      stick.knobY = 0;
      stick.x = 0;
      stick.y = 0;
    } else {
      camPointers.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY, mouse: false });
      updatePinch();
    }
  } else {
    // mouse: left or right button drag orbits the camera
    camPointers.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY, mouse: true });
  }
}

export function onTouchMove(_e: PointerEvent) {
  /* handled by window listeners so multi-touch keeps working even if capture is lost */
}

export function onTouchUp(e: PointerEvent) {
  if (e.pointerId === stick.pointerId) resetStick();
  if (camPointers.delete(e.pointerId)) pinchDist = 0;
}

/** Thumbstick output for readStick(): x right, y forward. */
export function stickVector() {
  return { x: stick.x, y: stick.y, active: stick.active };
}

