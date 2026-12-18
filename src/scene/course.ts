export type PlatKind = 'solid' | 'bounce' | 'move' | 'checkpoint' | 'finish';

export type CoursePlat = {
  x: number;
  z: number;
  top: number;
  w: number;
  d: number;
  h: number;
  color: string;
  kind: PlatKind;
  axis: 'x' | 'z';
  amp: number;
  speed: number;
  phase: number;
  cp: number;
  liveX: number;
  liveZ: number;
  dx: number;
  dz: number;
  spin: boolean;
};

type Row = {
  gap: number;
  dh: number;
  x: number;
  w: number;
  d: number;
  color: string;
  kind: PlatKind;
  axis?: 'x' | 'z';
  amp?: number;
  speed?: number;
  phase?: number;
  cp?: number;
  spin?: boolean;
};

const ROWS: Row[] = [
  { gap: 0, dh: 0, x: 0, w: 8, d: 8, color: '#2F6BFF', kind: 'checkpoint', cp: 0 },
  { gap: 1.55, dh: 0, x: 0, w: 5, d: 4.2, color: '#FF2D8A', kind: 'solid' },
  { gap: 1.45, dh: 1.05, x: 0.4, w: 4.6, d: 4, color: '#17171F', kind: 'solid' },
  { gap: 1.35, dh: 0, x: 1.2, w: 4.2, d: 3.6, color: '#FFC93C', kind: 'bounce' },
  { gap: 1.45, dh: 2.7, x: 1.2, w: 5.4, d: 4.8, color: '#2F6BFF', kind: 'solid' },
  { gap: 1.7, dh: 0, x: -0.6, w: 3.6, d: 3.3, color: '#FF2D8A', kind: 'move', axis: 'x', amp: 2.3, speed: 1.05, phase: 0.2 },
  { gap: 1.55, dh: 0.35, x: -0.6, w: 5.2, d: 4.4, color: '#1FBE7A', kind: 'checkpoint', cp: 1 },
  { gap: 1.4, dh: 0, x: -0.6, w: 4.4, d: 7.2, color: '#2F6BFF', kind: 'solid', spin: true },
  { gap: 1.6, dh: 1, x: 1.6, w: 4.2, d: 3.6, color: '#FF2D8A', kind: 'solid' },
  { gap: 1.25, dh: 0, x: 1.6, w: 3.4, d: 3.1, color: '#FFC93C', kind: 'move', axis: 'z', amp: 1.35, speed: 1.2, phase: 0.6 },
  { gap: 1.5, dh: 0.4, x: 0.2, w: 5.4, d: 4.6, color: '#1FBE7A', kind: 'checkpoint', cp: 2 },
  { gap: 1.4, dh: 1, x: -1.8, w: 3.8, d: 3.3, color: '#17171F', kind: 'solid' },
  { gap: 1.3, dh: 1, x: -1.8, w: 3.8, d: 3.3, color: '#2F6BFF', kind: 'solid' },
  { gap: 1.3, dh: 0, x: 0.2, w: 4, d: 3.4, color: '#FFC93C', kind: 'bounce' },
  { gap: 1.5, dh: 2.55, x: 0.2, w: 5.6, d: 4.8, color: '#FF2D8A', kind: 'checkpoint', cp: 3 },
  { gap: 1.55, dh: 0, x: 2.4, w: 3.5, d: 3.2, color: '#2F6BFF', kind: 'move', axis: 'x', amp: 2.5, speed: 1.12, phase: 1 },
  { gap: 1.45, dh: 0.35, x: 2.4, w: 5.2, d: 6.6, color: '#17171F', kind: 'solid', spin: true },
  { gap: 1.4, dh: 0.45, x: 2.4, w: 6.4, d: 6.2, color: '#FFC93C', kind: 'finish' },
];

export function createCourse(): CoursePlat[] {
  let edge = -4;
  let top = 1;
  return ROWS.map((row, index) => {
    const z = edge + row.gap + row.d / 2;
    if (index > 0) top += row.dh;
    edge = z + row.d / 2;
    const amp = row.amp ?? 0;
    const offset = row.kind === 'move' ? Math.sin(row.phase ?? 0) * amp : 0;
    const axis = row.axis ?? 'x';
    return {
      x: row.x,
      z,
      top,
      w: row.w,
      d: row.d,
      h: 0.7,
      color: row.color,
      kind: row.kind,
      axis,
      amp,
      speed: row.speed ?? 1,
      phase: row.phase ?? 0,
      cp: row.cp ?? -1,
      liveX: row.x + (axis === 'x' ? offset : 0),
      liveZ: z + (axis === 'z' ? offset : 0),
      dx: 0,
      dz: 0,
      spin: Boolean(row.spin),
    };
  });
}

export function tickCourse(plats: CoursePlat[], time: number) {
  for (const p of plats) {
    if (p.kind !== 'move' || p.amp === 0) {
      p.dx = 0;
      p.dz = 0;
      p.liveX = p.x;
      p.liveZ = p.z;
      continue;
    }
    const prev = p.axis === 'x' ? p.liveX - p.x : p.liveZ - p.z;
    const next = Math.sin(time * p.speed + p.phase) * p.amp;
    const delta = next - prev;
    if (p.axis === 'x') {
      p.liveX = p.x + next;
      p.dx = delta;
      p.dz = 0;
    } else {
      p.liveZ = p.z + next;
      p.dz = delta;
      p.dx = 0;
    }
  }
}

export function platformUnder(plats: CoursePlat[], x: number, z: number, feetY: number, step: number) {
  let best: CoursePlat | null = null;
  for (const p of plats) {
    if (Math.abs(x - p.liveX) > p.w / 2) continue;
    if (Math.abs(z - p.liveZ) > p.d / 2) continue;
    if (p.top > feetY + step + 0.1) continue;
    if (!best || p.top > best.top) best = p;
  }
  return best;
}
