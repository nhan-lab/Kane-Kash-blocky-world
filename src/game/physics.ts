export const TUNE = {
  gravity: 18,
  maxFall: 22,
  jumpV: 9.55,
  bounceV: 13.3,
  accelGround: 120,
  accelAir: 38,
  friction: 120,
  airFriction: 6,
  maxSpeed: 6.55,
  stepIsland: 1.08,
  stepAir: 0.18,
  coyote: 0.14,
  jumpLock: 0.2,
  camDist: 8.1,
  camHeight: 4.35,
  camLook: 1.2,
  camFollow: 3.4,
};

export type Body = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  coyote: number;
  jumpLock: number;
};

export function makeBody(x: number, y: number, z: number, yaw = 0): Body {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, grounded: true, coyote: TUNE.coyote, jumpLock: 0 };
}

export function approach(cur: number, target: number, delta: number) {
  if (cur < target) return Math.min(cur + delta, target);
  return Math.max(cur - delta, target);
}

export function dampAngle(current: number, target: number, lambda: number, dt: number) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export function worldWish(stickX: number, stickY: number, yaw: number) {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  return {
    x: stickX * rx + stickY * fx,
    z: stickX * rz + stickY * fz,
  };
}

export type Circle = { x: number; z: number; r: number };

export function pushCircles(x: number, z: number, radius: number, circles: Circle[]) {
  let px = x;
  let pz = z;
  for (const c of circles) {
    let dx = px - c.x;
    let dz = pz - c.z;
    const min = radius + c.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) continue;
    if (d2 < 1e-6) {
      px += min;
      continue;
    }
    const d = Math.sqrt(d2);
    const push = (min - d) / d;
    px += dx * push;
    pz += dz * push;
  }
  return { x: px, z: pz };
}

export function stepBody(
  b: Body,
  dtIn: number,
  opts: {
    wishX: number;
    wishZ: number;
    moving: boolean;
    jump: boolean;
    speed: number;
    jumpV: number;
    ground: (x: number, z: number, feetY: number) => number | null;
    blockers?: Circle[];
    step: number;
  },
): { jumped: boolean; landed: boolean } {
  const dt = Math.min(Math.max(dtIn, 0), 0.033);
  const rate = (b.grounded ? TUNE.accelGround : TUNE.accelAir) * dt;
  if (opts.moving) {
    b.vx = approach(b.vx, opts.wishX * opts.speed, rate);
    b.vz = approach(b.vz, opts.wishZ * opts.speed, rate);
  } else {
    const fr = (b.grounded ? TUNE.friction : TUNE.airFriction) * dt;
    b.vx = approach(b.vx, 0, fr);
    b.vz = approach(b.vz, 0, fr);
  }

  const ox = b.x;
  const oz = b.z;
  let nx = b.x + b.vx * dt;
  let nz = b.z + b.vz * dt;
  if (opts.blockers && opts.blockers.length) {
    const pushed = pushCircles(nx, nz, 0.34, opts.blockers);
    nx = pushed.x;
    nz = pushed.z;
  }

  const destH = opts.ground(nx, nz, b.y);
  const hereH = opts.ground(b.x, b.z, b.y);
  if (destH !== null && hereH !== null && destH > b.y + opts.step && b.vy <= 0.2) {
    const hx = opts.ground(nx, b.z, b.y);
    const hz = opts.ground(b.x, nz, b.y);
    if (hx !== null && hx <= b.y + opts.step) nz = b.z;
    else if (hz !== null && hz <= b.y + opts.step) nx = b.x;
    else {
      nx = ox;
      nz = oz;
      b.vx = 0;
      b.vz = 0;
    }
  }

  b.vy -= TUNE.gravity * dt;
  if (b.vy < -TUNE.maxFall) b.vy = -TUNE.maxFall;
  let ny = b.y + b.vy * dt;
  const h = opts.ground(nx, nz, Math.max(b.y, ny));
  const prevGround = b.grounded;
  b.grounded = false;

  if (h !== null && b.vy <= 0.55) {
    const stair = h > b.y && h - b.y <= opts.step;
    const fallingOnto = ny <= h + 0.001 && b.y + 0.08 >= h;
    const stairDown = opts.step >= 1 && b.y > h && b.y - h <= opts.step;
    if (fallingOnto || stair || stairDown) {
      ny = h;
      if (b.vy < 0) b.vy = 0;
      b.grounded = true;
    }
  }

  b.x = nx;
  b.y = ny;
  b.z = nz;

  if (opts.moving) {
    const face = Math.atan2(opts.wishX, opts.wishZ);
    b.yaw = dampAngle(b.yaw, face, 14, dt);
  }

  if (b.grounded) b.coyote = TUNE.coyote;
  else b.coyote = Math.max(0, b.coyote - dt);
  if (b.jumpLock > 0) b.jumpLock -= dt;

  if (opts.jump && b.coyote > 0 && b.jumpLock <= 0) {
    b.vy = opts.jumpV;
    b.grounded = false;
    b.coyote = 0;
    b.jumpLock = TUNE.jumpLock;
    return { jumped: true, landed: false };
  }

  return { jumped: false, landed: !prevGround && b.grounded };
}
