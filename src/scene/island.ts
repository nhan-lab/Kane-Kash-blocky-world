export type BlockInst = { x: number; y: number; z: number; tint: number };
export type Prop = { x: number; z: number; h: number; kind: number };
export type Spot = { kind: 'wood' | 'stone' | 'berry' | 'coin'; x: number; z: number; y: number };

export type IslandData = {
  grass: BlockInst[];
  dirt: BlockInst[];
  flowers: BlockInst[];
  trees: Prop[];
  bushes: Prop[];
  rocks: Prop[];
  spots: Spot[];
  heights: Map<string, number>;
  blockers: { x: number; z: number; r: number }[];
};

function hash(x: number, z: number) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function far(list: { x: number; z: number }[], x: number, z: number, min: number) {
  const m2 = min * min;
  return list.every((p) => {
    const dx = p.x - x;
    const dz = p.z - z;
    return dx * dx + dz * dz >= m2;
  });
}

export function buildIsland(): IslandData {
  const R = 13;
  const heights = new Map<string, number>();
  const key = (x: number, z: number) => `${x},${z}`;
  for (let x = -R; x <= R; x++) {
    for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z);
      if (d > R + 0.15) continue;
      const edge = d / R;
      const n = Math.sin(x * 0.45) * 0.55 + Math.cos(z * 0.42) * 0.4 + Math.sin((x + z) * 0.33) * 0.35;
      let h = 2 + Math.round((1 - edge) * 1.35 + n * 0.85);
      if (edge > 0.84) h = 1;
      if (d < 3.5) h = 3;
      heights.set(key(x, z), Math.max(1, Math.min(4, h)));
    }
  }
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let pass = 0; pass < 6; pass++) {
    const next = new Map(heights);
    for (const [k, h] of heights) {
      const [xs, zs] = k.split(',').map(Number);
      let nh = h;
      for (const [dx, dz] of dirs) {
        const other = heights.get(key(xs + dx, zs + dz));
        if (other !== undefined && other < nh - 1) nh = other + 1;
      }
      if (Math.hypot(xs, zs) < 3.5) nh = 3;
      next.set(k, nh);
    }
    for (const [k, h] of next) heights.set(k, h);
  }

  const grass: BlockInst[] = [];
  const dirt: BlockInst[] = [];
  const flowers: BlockInst[] = [];
  for (const [k, h] of heights) {
    const [x, z] = k.split(',').map(Number);
    for (let y = 0; y < h; y++) {
      const tint = (Math.abs(x * 3 + z * 5 + y) % 4) / 3;
      if (y === h - 1) grass.push({ x, y: y + 0.5, z, tint: h === 1 ? -1 : tint });
      else dirt.push({ x, y: y + 0.5, z, tint });
    }
    if (h > 1 && hash(x + 9, z - 4) > 0.86 && Math.hypot(x, z) > 3.8) {
      flowers.push({ x: x + (hash(x, z) - 0.5) * 0.4, y: h + 0.12, z: z + (hash(z, x) - 0.5) * 0.4, tint: hash(x + 2, z) > 0.5 ? 0 : 1 });
    }
  }

  const trees: Prop[] = [];
  const bushes: Prop[] = [];
  const rocks: Prop[] = [];
  for (let x = -R + 1; x <= R - 1; x++) {
    for (let z = -R + 1; z <= R - 1; z++) {
      const h = heights.get(key(x, z));
      if (h === undefined || h < 2) continue;
      const d = Math.hypot(x, z);
      if (d < 4.1 || d > R - 1.4) continue;
      const n = hash(x, z);
      if (n > 0.78 && trees.length < 16 && far(trees, x, z, 2.5)) trees.push({ x, z, h, kind: n > 0.92 ? 2 : n > 0.85 ? 1 : 0 });
      else if (n > 0.62 && n < 0.7 && bushes.length < 10 && far(bushes, x, z, 2.2) && far(trees, x, z, 1.6)) bushes.push({ x, z, h, kind: n > 0.66 ? 1 : 0 });
      else if (n < 0.08 && rocks.length < 8 && far(rocks, x, z, 2.4) && far(trees, x, z, 1.5)) rocks.push({ x, z, h, kind: 0 });
    }
  }

  const spots: Spot[] = [
    ...trees.map((t) => ({ kind: 'wood' as const, x: t.x + 0.75, z: t.z + 0.15, y: t.h })),
    ...bushes.map((t) => ({ kind: 'berry' as const, x: t.x, z: t.z, y: t.h })),
    ...rocks.map((t) => ({ kind: 'stone' as const, x: t.x, z: t.z, y: t.h })),
  ];
  const coinCells = [
    [5, 2],
    [-5, 3],
    [2, -6],
    [-3, -5],
    [7, -2],
    [-6, 6],
  ];
  for (const [x, z] of coinCells) {
    const h = heights.get(key(x, z));
    if (h !== undefined) spots.push({ kind: 'coin', x, z, y: h });
  }

  const blockers = [
    { x: 0, z: 0, r: 0.55 },
    ...trees.map((t) => ({ x: t.x, z: t.z, r: 0.48 })),
    ...rocks.map((t) => ({ x: t.x, z: t.z, r: 0.46 })),
  ];

  return { grass, dirt, flowers, trees, bushes, rocks, spots, heights, blockers };
}

export const ISLAND = buildIsland();

export function islandTop(x: number, z: number): number | null {
  const h = ISLAND.heights.get(`${Math.floor(x + 0.5)},${Math.floor(z + 0.5)}`);
  return h === undefined ? null : h;
}
