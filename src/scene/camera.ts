import type { PerspectiveCamera } from 'three';
import { camControl } from '../game/touch';
import { TUNE } from '../game/physics';

export type Cam = { yaw: number; pitch: number; x: number; y: number; z: number; ready: boolean };

const PITCH_MIN = 0.06; // camera low, looking slightly upward
const PITCH_MAX = 1.22; // looking down from above

export function makeCam(yaw = 0): Cam {
  return { yaw, pitch: Math.atan2(TUNE.camHeight, TUNE.camDist), x: 0, y: 5, z: 8, ready: false };
}

export function updateFollowCamera(
  camera: PerspectiveCamera,
  focus: { x: number; y: number; z: number; vx: number; vz: number },
  cam: Cam,
  dt: number,
  _auto: boolean,
) {
  // Roblox-style orbit: the camera only turns when the player drags it.
  cam.yaw += camControl.yawDelta;
  cam.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, cam.pitch + camControl.pitchDelta));
  camControl.yawDelta = 0;
  camControl.pitchDelta = 0;
  if (cam.yaw > Math.PI) cam.yaw -= Math.PI * 2;
  if (cam.yaw < -Math.PI) cam.yaw += Math.PI * 2;

  const dist = Math.hypot(TUNE.camDist, TUNE.camHeight) * camControl.zoom;
  const horiz = Math.cos(cam.pitch) * dist;
  const tx = focus.x - Math.sin(cam.yaw) * horiz;
  const tz = focus.z - Math.cos(cam.yaw) * horiz;
  let ty = focus.y + TUNE.camLook * 0.4 + Math.sin(cam.pitch) * dist;
  ty = Math.max(focus.y + 0.6, ty);
  const k = cam.ready ? 1 - Math.exp(-14 * dt) : 1;
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  cam.z += (tz - cam.z) * k;
  cam.ready = true;
  camera.position.set(cam.x, cam.y, cam.z);
  camera.lookAt(focus.x, focus.y + TUNE.camLook, focus.z);
}
