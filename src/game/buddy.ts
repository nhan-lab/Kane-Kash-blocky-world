import type { Body } from './physics';
import { dampAngle } from './physics';

export type BuddySim = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  wave: boolean;
  moving: boolean;
  cheer: string;
  cheerT: number;
};

export function makeBuddy(x: number, y: number, z: number): BuddySim {
  return { x, y, z, yaw: 0, wave: true, moving: false, cheer: '', cheerT: 0 };
}

export function cheerBuddy(b: BuddySim, text: string) {
  b.cheer = text;
  b.cheerT = 1.35;
}

const LINES = ['Yay!', 'Woo!', 'Nice!', 'Go!', 'Wow!', 'Yes!'];

export function randomCheer(b: BuddySim) {
  cheerBuddy(b, LINES[Math.floor(Math.random() * LINES.length)]);
}

export function stepBuddy(
  b: BuddySim,
  player: Body,
  dt: number,
  ground: (x: number, z: number) => number | null,
  seek: { x: number; z: number } | null,
) {
  let tx = player.x - Math.sin(player.yaw) * 1.7;
  let tz = player.z - Math.cos(player.yaw) * 1.7;
  if (seek) {
    tx = seek.x;
    tz = seek.z;
  }
  const dx = tx - b.x;
  const dz = tz - b.z;
  const dist = Math.hypot(dx, dz);
  const distPlayer = Math.hypot(player.x - b.x, player.z - b.z);
  if (distPlayer > 14) {
    b.x = tx;
    b.z = tz;
    b.moving = false;
  } else if (dist > 0.4) {
    const sp = distPlayer > 6.5 ? 8.6 : seek ? 5.5 : 4.7;
    const step = Math.min(sp * dt, dist);
    b.x += (dx / dist) * step;
    b.z += (dz / dist) * step;
    b.yaw = dampAngle(b.yaw, Math.atan2(dx, dz), 10, dt);
    b.moving = true;
    b.wave = false;
  } else {
    b.moving = false;
    b.wave = !seek;
    b.yaw = dampAngle(b.yaw, Math.atan2(player.x - b.x, player.z - b.z), 8, dt);
  }
  const h = ground(b.x, b.z);
  const gy = h === null ? player.y : h;
  b.y += (gy - b.y) * Math.min(1, dt * 12);
  if (b.cheerT > 0) b.cheerT -= dt;
}
