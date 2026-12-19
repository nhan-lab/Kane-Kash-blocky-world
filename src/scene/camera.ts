import type { PerspectiveCamera } from 'three';
import { input } from '../game/input';
import { TUNE, dampAngle } from '../game/physics';

export type Cam = { yaw: number; x: number; y: number; z: number; ready: boolean };

export function makeCam(yaw = 0): Cam {
  return { yaw, x: 0, y: 5, z: 8, ready: false };
}

export function updateFollowCamera(
  camera: PerspectiveCamera,
  focus: { x: number; y: number; z: number; vx: number; vz: number },
  cam: Cam,
  dt: number,
  auto: boolean,
) {
  cam.yaw += input.lookDX;
  input.lookDX = 0;
  const speed = Math.hypot(focus.vx, focus.vz);
  const user = performance.now() < input.userLookingUntil;
  if (auto && !user && speed > 0.85) {
    cam.yaw = dampAngle(cam.yaw, Math.atan2(focus.vx, focus.vz), TUNE.camFollow * 0.6, dt);
  }
  const tx = focus.x - Math.sin(cam.yaw) * TUNE.camDist;
  const tz = focus.z - Math.cos(cam.yaw) * TUNE.camDist;
  const ty = focus.y + TUNE.camHeight;
  const k = cam.ready ? 1 - Math.exp(-4.2 * dt) : 1;
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  cam.z += (tz - cam.z) * k;
  cam.ready = true;
  camera.position.set(cam.x, cam.y, cam.z);
  camera.lookAt(focus.x, focus.y + TUNE.camLook, focus.z);
}
