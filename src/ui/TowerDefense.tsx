import { useEffect, useRef, useState } from 'react';
import { audioContext, holdMusic, isMuted, unlockAudio } from '../game/audio';
import {
  addCoins,
  commitDefense,
  coinMultiplier,
  getDifficulty,
  getMode,
  getOverlay,
  setMode,
  setOverlay,
  useRun,
  useSave,
} from '../game/store';

/* ------------------------------- constants ------------------------------- */

const MW = 1000;
const MH = 620;

type TowerKind = 'blaster' | 'frost' | 'boom' | 'laser';

const TOWERS: Record<TowerKind, {
  name: string;
  color: string;
  cost: number;
  desc: string;
  range: number[];
  dmg: number[];
  rate: number[]; // shots per second
  upCost: number[]; // cost to reach level 2, level 3
}> = {
  blaster: { name: 'Blaster', color: '#2F6BFF', cost: 50, desc: 'Fast bolts', range: [120, 135, 150], dmg: [9, 16, 27], rate: [2.2, 2.8, 3.4], upCost: [45, 80] },
  frost: { name: 'Frost', color: '#35D6FF', cost: 65, desc: 'Slows enemies', range: [105, 118, 130], dmg: [4, 7, 11], rate: [1.3, 1.5, 1.8], upCost: [55, 95] },
  boom: { name: 'Boom', color: '#FF2D8A', cost: 90, desc: 'Splash rockets', range: [115, 128, 142], dmg: [16, 27, 44], rate: [0.75, 0.85, 1.0], upCost: [75, 125] },
  laser: { name: 'Laser', color: '#FFC93C', cost: 120, desc: 'Long-range beam', range: [175, 200, 225], dmg: [30, 52, 88], rate: [0.85, 0.95, 1.1], upCost: [95, 160] },
};
const TOWER_ORDER: TowerKind[] = ['blaster', 'frost', 'boom', 'laser'];

const PATH: [number, number][] = [
  [-30, 110],
  [250, 110],
  [250, 300],
  [110, 300],
  [110, 500],
  [450, 500],
  [450, 200],
  [660, 200],
  [660, 420],
  [860, 420],
  [860, 140],
  [1030, 140],
];

const PADS: [number, number][] = [
  [150, 195],
  [345, 200],
  [180, 395],
  [330, 400],
  [30, 400],
  [210, 575],
  [360, 575],
  [545, 420],
  [545, 290],
  [555, 120],
  [760, 300],
  [760, 510],
  [945, 300],
  [945, 60],
];

type EnemyKind = 'slime' | 'speed' | 'armor' | 'splitter' | 'mini' | 'boss';

const ENEMY: Record<EnemyKind, { hp: number; speed: number; reward: number; r: number; armor: number; color: string; base: number }> = {
  slime: { hp: 32, speed: 52, reward: 6, r: 15, armor: 0, color: '#3DDC97', base: 1 },
  speed: { hp: 22, speed: 98, reward: 7, r: 12, armor: 0, color: '#FF9F1C', base: 1 },
  armor: { hp: 95, speed: 38, reward: 12, r: 18, armor: 0.45, color: '#8A93B8', base: 1 },
  splitter: { hp: 60, speed: 46, reward: 9, r: 19, armor: 0, color: '#B06BFF', base: 1 },
  mini: { hp: 16, speed: 66, reward: 2, r: 10, armor: 0, color: '#D3B3FF', base: 0 },
  boss: { hp: 650, speed: 27, reward: 80, r: 34, armor: 0.3, color: '#FF3B5C', base: 3 },
};

const SEG: { len: number; start: number }[] = [];
let PATH_LEN = 0;
for (let i = 0; i < PATH.length - 1; i++) {
  const len = Math.hypot(PATH[i + 1][0] - PATH[i][0], PATH[i + 1][1] - PATH[i][1]);
  SEG.push({ len, start: PATH_LEN });
  PATH_LEN += len;
}

function pathPos(d: number): { x: number; y: number } {
  const dd = Math.max(0, Math.min(PATH_LEN, d));
  for (let i = 0; i < SEG.length; i++) {
    if (dd <= SEG[i].start + SEG[i].len || i === SEG.length - 1) {
      const t = (dd - SEG[i].start) / SEG[i].len;
      return {
        x: PATH[i][0] + (PATH[i + 1][0] - PATH[i][0]) * t,
        y: PATH[i][1] + (PATH[i + 1][1] - PATH[i][1]) * t,
      };
    }
  }
  return { x: PATH[0][0], y: PATH[0][1] };
}

/* --------------------------------- types --------------------------------- */

type Enemy = {
  id: number;
  kind: EnemyKind;
  d: number;
  hp: number;
  maxHp: number;
  speed: number;
  slow: number;
  slowT: number;
  flash: number;
  wobble: number;
};

type Tower = { pad: number; kind: TowerKind; level: number; cd: number; angle: number; spent: number; recoil: number };

type Shot = {
  kind: TowerKind;
  x: number;
  y: number;
  tx: number;
  ty: number;
  target: number;
  speed: number;
  dmg: number;
  splash: number;
  slow: number;
  trail: { x: number; y: number }[];
};

type Beam = { x1: number; y1: number; x2: number; y2: number; t: number };
type Pop = { x: number; y: number; t: number; max: number; color: string; size: number };
type FloatText = { x: number; y: number; t: number; text: string; color: string };
type SpawnItem = { kind: EnemyKind; at: number };

type Game = {
  gold: number;
  hearts: number;
  maxHearts: number;
  wave: number; // last completed wave
  activeWave: number;
  inWave: boolean;
  queue: SpawnItem[];
  spawnClock: number;
  enemies: Enemy[];
  towers: Tower[];
  shots: Shot[];
  beams: Beam[];
  pops: Pop[];
  texts: FloatText[];
  auto: boolean;
  speed: 1 | 2;
  between: number;
  over: boolean;
  won15: boolean;
  time: number;
  idSeq: number;
  coinsEarned: number;
  kills: number;
  banner: string;
  bannerT: number;
  shake: number;
  diff: 'normal' | 'hard' | 'turbo';
};

/* --------------------------------- audio ---------------------------------- */

function tone(freq: number, dur: number, type: OscillatorType, gain: number, slide?: number) {
  if (isMuted()) return;
  const c = audioContext();
  if (c.state !== 'running') return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const tdSfx = {
  shoot(kind: TowerKind) {
    if (kind === 'blaster') tone(720, 0.06, 'square', 0.025, 480);
    else if (kind === 'frost') tone(1200, 0.1, 'sine', 0.025, 1700);
    else if (kind === 'boom') tone(220, 0.14, 'sawtooth', 0.03, 120);
    else tone(1500, 0.12, 'sawtooth', 0.022, 600);
  },
  pop() {
    tone(380, 0.08, 'triangle', 0.04, 160);
  },
  build() {
    tone(440, 0.08, 'square', 0.04);
    window.setTimeout(() => tone(660, 0.1, 'square', 0.04), 70);
  },
  coin() {
    tone(980, 0.06, 'square', 0.03);
  },
  hurt() {
    tone(160, 0.2, 'sawtooth', 0.05, 70);
  },
  wave() {
    [523, 659, 784].forEach((n, i) => window.setTimeout(() => tone(n, 0.14, 'triangle', 0.05), i * 90));
  },
  win() {
    [523, 659, 784, 1046, 1318].forEach((n, i) => window.setTimeout(() => tone(n, 0.2, 'triangle', 0.06), i * 120));
  },
  nope() {
    tone(140, 0.12, 'square', 0.04);
  },
};

/* --------------------------------- waves ---------------------------------- */

function diffScale(diff: Game['diff']) {
  if (diff === 'turbo') return { hp: 1.7, speed: 1.28, count: 1.3 };
  if (diff === 'hard') return { hp: 1.35, speed: 1.14, count: 1.15 };
  return { hp: 1, speed: 1, count: 1 };
}

function buildWave(wave: number, diff: Game['diff']): SpawnItem[] {
  const s = diffScale(diff);
  const items: EnemyKind[] = [];
  const bossWave = wave % 5 === 0;
  const count = Math.round((6 + wave * 1.5) * s.count);
  for (let i = 0; i < count; i++) {
    let kind: EnemyKind = 'slime';
    const roll = Math.random();
    if (wave >= 7 && roll < 0.22) kind = 'splitter';
    else if (wave >= 4 && roll < 0.42) kind = 'armor';
    else if (wave >= 2 && roll < 0.68) kind = 'speed';
    items.push(kind);
  }
  if (bossWave) {
    const bosses = wave >= 15 ? 2 : 1;
    for (let b = 0; b < bosses; b++) items.push('boss');
    // bosses come with escorts
    for (let i = 0; i < 4; i++) items.push(wave >= 10 ? 'armor' : 'slime');
  }
  if (wave > 15) {
    // endless: extra crowds
    const extra = Math.min(18, (wave - 15) * 2);
    for (let i = 0; i < extra; i++) items.push(Math.random() < 0.5 ? 'speed' : 'armor');
  }
  const gap = Math.max(0.38, 0.95 - wave * 0.03) / (s.count > 1 ? 1.1 : 1);
  return items.map((kind, i) => ({ kind, at: i * gap }));
}

function newGame(): Game {
  const diff = getDifficulty();
  const hearts = diff === 'turbo' ? 15 : diff === 'hard' ? 18 : 20;
  return {
    gold: 140,
    hearts,
    maxHearts: hearts,
    wave: 0,
    activeWave: 0,
    inWave: false,
    queue: [],
    spawnClock: 0,
    enemies: [],
    towers: [],
    shots: [],
    beams: [],
    pops: [],
    texts: [],
    auto: false,
    speed: 1,
    between: 0,
    over: false,
    won15: false,
    time: 0,
    idSeq: 1,
    coinsEarned: 0,
    kills: 0,
    banner: '',
    bannerT: 0,
    shake: 0,
    diff,
  };
}

/* -------------------------------- component ------------------------------- */

type Sel = { kind: 'pad'; pad: number } | { kind: 'tower'; pad: number } | null;

type Hud = {
  gold: number;
  hearts: number;
  maxHearts: number;
  wave: number;
  activeWave: number;
  inWave: boolean;
  auto: boolean;
  speed: 1 | 2;
  over: boolean;
  banner: string;
  coinsEarned: number;
  won15: boolean;
};

function hudOf(g: Game): Hud {
  return {
    gold: g.gold,
    hearts: g.hearts,
    maxHearts: g.maxHearts,
    wave: g.wave,
    activeWave: g.activeWave,
    inWave: g.inWave,
    auto: g.auto,
    speed: g.speed,
    over: g.over,
    banner: g.bannerT > 0 ? g.banner : '',
    coinsEarned: g.coinsEarned,
    won15: g.won15,
  };
}

export function TowerDefense() {
  const run = useRun();
  const save = useSave();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const game = useRef<Game>(newGame());
  const view = useRef({ scale: 1, ox: 0, oy: 0 });
  const [sel, setSel] = useState<Sel>(null);
  const selRef = useRef<Sel>(null);
  selRef.current = sel;
  const [hud, setHud] = useState<Hud>(() => hudOf(game.current));
  const [intro, setIntro] = useState(true);
  const introRef = useRef(true);
  introRef.current = intro;
  const [, force] = useState(0);

  useEffect(() => {
    holdMusic(true);
    return () => holdMusic(false);
  }, []);

  useEffect(() => {
    game.current = newGame();
    setSel(null);
    setIntro(true);
    setHud(hudOf(game.current));
  }, [run]);

  const syncHud = () => setHud(hudOf(game.current));

  const startWave = () => {
    const g = game.current;
    if (g.over || g.inWave) return;
    unlockAudio();
    g.activeWave = g.wave + 1;
    g.queue = buildWave(g.activeWave, g.diff);
    g.spawnClock = 0;
    g.inWave = true;
    g.between = 0;
    g.banner = g.activeWave % 5 === 0 ? 'BOSS WAVE ' + g.activeWave + '!' : 'Wave ' + g.activeWave;
    g.bannerT = 1.6;
    tdSfx.wave();
    syncHud();
  };

  const build = (kind: TowerKind) => {
    const g = game.current;
    if (!sel || sel.kind !== 'pad' || g.over) return;
    const spec = TOWERS[kind];
    if (g.gold < spec.cost) {
      tdSfx.nope();
      return;
    }
    unlockAudio();
    g.gold -= spec.cost;
    g.towers.push({ pad: sel.pad, kind, level: 1, cd: 0, angle: -Math.PI / 2, spent: spec.cost, recoil: 0 });
    const [x, y] = PADS[sel.pad];
    g.pops.push({ x, y, t: 0.4, max: 0.4, color: spec.color, size: 40 });
    tdSfx.build();
    setSel({ kind: 'tower', pad: sel.pad });
    syncHud();
  };

  const upgrade = () => {
    const g = game.current;
    if (!sel || sel.kind !== 'tower') return;
    const t = g.towers.find((q) => q.pad === sel.pad);
    if (!t || t.level >= 3) return;
    const cost = TOWERS[t.kind].upCost[t.level - 1];
    if (g.gold < cost) {
      tdSfx.nope();
      return;
    }
    g.gold -= cost;
    t.spent += cost;
    t.level += 1;
    const [x, y] = PADS[t.pad];
    g.pops.push({ x, y, t: 0.45, max: 0.45, color: '#FFC93C', size: 48 });
    g.texts.push({ x, y: y - 30, t: 0.9, text: 'Level ' + t.level + '!', color: '#FFC93C' });
    tdSfx.build();
    force((n) => n + 1);
    syncHud();
  };

  const sell = () => {
    const g = game.current;
    if (!sel || sel.kind !== 'tower') return;
    const idx = g.towers.findIndex((q) => q.pad === sel.pad);
    if (idx < 0) return;
    const t = g.towers[idx];
    const refund = Math.floor(t.spent * 0.6);
    g.gold += refund;
    g.towers.splice(idx, 1);
    const [x, y] = PADS[t.pad];
    g.texts.push({ x, y: y - 20, t: 0.9, text: '+' + refund + ' gold', color: '#FFC93C' });
    tdSfx.coin();
    setSel(null);
    syncHud();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let hudClock = 0;

    const layout = () => {
      const W = wrap.clientWidth;
      const H = wrap.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
        canvas.width = Math.floor(W * dpr);
        canvas.height = Math.floor(H * dpr);
      }
      const scale = Math.min(W / MW, H / MH);
      view.current = { scale, ox: (W - MW * scale) / 2, oy: (H - MH * scale) / 2 };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { W, H, dpr };
    };

    const toMap = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      const v = view.current;
      return { x: (cx - r.left - v.ox) / v.scale, y: (cy - r.top - v.oy) / v.scale };
    };

    const onPointer = (e: PointerEvent) => {
      if (introRef.current) return;
      const g = game.current;
      if (g.over || getOverlay() !== 'none') return;
      unlockAudio();
      const p = toMap(e.clientX, e.clientY);
      let best = -1;
      let bestD = 46;
      PADS.forEach(([x, y], i) => {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      if (best < 0) {
        setSel(null);
        return;
      }
      const t = g.towers.find((q) => q.pad === best);
      setSel(t ? { kind: 'tower', pad: best } : { kind: 'pad', pad: best });
      tone(600, 0.04, 'square', 0.02);
    };
    canvas.addEventListener('pointerdown', onPointer);

    const spawn = (g: Game, kind: EnemyKind, d: number) => {
      const s = diffScale(g.diff);
      const spec = ENEMY[kind];
      const w = Math.max(1, g.activeWave);
      const hpMul = (1 + (w - 1) * 0.17 + Math.max(0, w - 15) * 0.12) * s.hp * (kind === 'boss' ? 1 + (w / 5 - 1) * 0.35 : 1);
      const hp = Math.round(spec.hp * hpMul);
      g.enemies.push({
        id: g.idSeq++,
        kind,
        d,
        hp,
        maxHp: hp,
        speed: spec.speed * s.speed * (1 + Math.min(0.35, w * 0.012)),
        slow: 1,
        slowT: 0,
        flash: 0,
        wobble: Math.random() * 6,
      });
    };

    const kill = (g: Game, e: Enemy) => {
      const spec = ENEMY[e.kind];
      g.kills += 1;
      g.gold += spec.reward;
      const p = pathPos(e.d);
      g.pops.push({ x: p.x, y: p.y, t: 0.35, max: 0.35, color: spec.color, size: spec.r * 2.4 });
      g.texts.push({ x: p.x, y: p.y - spec.r - 6, t: 0.8, text: '+' + spec.reward, color: '#FFC93C' });
      tdSfx.pop();
      if (e.kind === 'splitter') {
        for (let i = 0; i < 2; i++) spawn(g, 'mini', Math.max(0, e.d - 8 + i * 16));
      }
      if (e.kind === 'boss') {
        const coins = 3;
        addCoins(Math.round(coins * coinMultiplier()));
        g.coinsEarned += Math.round(coins * coinMultiplier());
      }
    };

    const damage = (_g: Game, e: Enemy, dmg: number, kind: TowerKind) => {
      let mult = 1;
      const armor = ENEMY[e.kind].armor;
      if (armor > 0) mult = kind === 'laser' ? 1.35 : 1 - armor;
      e.hp -= dmg * mult;
      e.flash = 0.1;
    };

    const endGame = (g: Game) => {
      if (g.over) return;
      g.over = true;
      const reached = g.wave;
      const prev = getBest();
      setBest(reached);
      void prev;
      window.setTimeout(() => {
        syncHud();
        force((n) => n + 1);
      }, 400);
    };

    const update = (g: Game, dt: number) => {
      g.time += dt;
      if (g.bannerT > 0) g.bannerT -= dt;
      if (g.shake > 0) g.shake = Math.max(0, g.shake - dt);

      if (g.inWave) {
        g.spawnClock += dt;
        while (g.queue.length && g.queue[0].at <= g.spawnClock) {
          const item = g.queue.shift()!;
          spawn(g, item.kind, 0);
        }
      }

      // enemies
      for (const e of g.enemies) {
        if (e.slowT > 0) {
          e.slowT -= dt;
          if (e.slowT <= 0) e.slow = 1;
        }
        if (e.flash > 0) e.flash -= dt;
        e.wobble += dt * 8;
        e.d += e.speed * e.slow * dt;
      }
      const escaped = g.enemies.filter((e) => e.d >= PATH_LEN);
      for (const e of escaped) {
        g.hearts -= ENEMY[e.kind].base;
        g.shake = 0.3;
        tdSfx.hurt();
      }
      g.enemies = g.enemies.filter((e) => e.d < PATH_LEN && e.hp > 0);
      if (g.hearts <= 0) {
        g.hearts = 0;
        endGame(g);
        return;
      }

      // towers
      for (const t of g.towers) {
        const spec = TOWERS[t.kind];
        const [px, py] = PADS[t.pad];
        const range = spec.range[t.level - 1];
        if (t.recoil > 0) t.recoil -= dt;
        t.cd -= dt;
        // target: enemy furthest along the path within range
        let target: Enemy | null = null;
        for (const e of g.enemies) {
          const p = pathPos(e.d);
          if (Math.hypot(p.x - px, p.y - py) <= range + ENEMY[e.kind].r * 0.5) {
            if (!target || e.d > target.d) target = e;
          }
        }
        if (target) {
          const p = pathPos(target.d);
          t.angle = Math.atan2(p.y - py, p.x - px);
          if (t.cd <= 0) {
            t.cd = 1 / spec.rate[t.level - 1];
            t.recoil = 0.12;
            const dmg = spec.dmg[t.level - 1];
            tdSfx.shoot(t.kind);
            if (t.kind === 'laser') {
              damage(g, target, dmg, 'laser');
              g.beams.push({ x1: px, y1: py - 14, x2: p.x, y2: p.y, t: 0.14 });
              g.pops.push({ x: p.x, y: p.y, t: 0.2, max: 0.2, color: '#FFC93C', size: 22 });
            } else {
              g.shots.push({
                kind: t.kind,
                x: px,
                y: py - 14,
                tx: p.x,
                ty: p.y,
                target: target.id,
                speed: t.kind === 'boom' ? 330 : t.kind === 'frost' ? 420 : 560,
                dmg,
                splash: t.kind === 'boom' ? 52 + t.level * 8 : 0,
                slow: t.kind === 'frost' ? 0.55 - t.level * 0.07 : 1,
                trail: [],
              });
            }
          }
        }
      }

      // shots
      for (const s of g.shots) {
        const tgt = g.enemies.find((e) => e.id === s.target);
        if (tgt) {
          const p = pathPos(tgt.d);
          s.tx = p.x;
          s.ty = p.y;
        }
        const dx = s.tx - s.x;
        const dy = s.ty - s.y;
        const dist = Math.hypot(dx, dy);
        const step = s.speed * dt;
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 6) s.trail.shift();
        if (dist <= step + 6) {
          s.x = s.tx;
          s.y = s.ty;
          (s as Shot & { done?: boolean }).done = true;
          if (s.kind === 'boom') {
            for (const e of g.enemies) {
              const p = pathPos(e.d);
              if (Math.hypot(p.x - s.x, p.y - s.y) <= s.splash + ENEMY[e.kind].r * 0.5) damage(g, e, s.dmg, 'boom');
            }
            g.pops.push({ x: s.x, y: s.y, t: 0.35, max: 0.35, color: '#FF2D8A', size: s.splash * 2 });
          } else if (tgt) {
            damage(g, tgt, s.dmg, s.kind);
            if (s.kind === 'frost') {
              tgt.slow = Math.min(tgt.slow, s.slow);
              tgt.slowT = 1.8;
              // frost chills nearby enemies a little too
              for (const e of g.enemies) {
                const p = pathPos(e.d);
                if (e !== tgt && Math.hypot(p.x - s.x, p.y - s.y) < 42) {
                  e.slow = Math.min(e.slow, Math.min(0.85, s.slow + 0.2));
                  e.slowT = Math.max(e.slowT, 1.2);
                }
              }
            }
            g.pops.push({ x: s.x, y: s.y, t: 0.18, max: 0.18, color: s.kind === 'frost' ? '#9BEAFF' : '#8FB4FF', size: 16 });
          }
        } else {
          s.x += (dx / dist) * step;
          s.y += (dy / dist) * step;
        }
      }
      g.shots = g.shots.filter((s) => !(s as Shot & { done?: boolean }).done);

      // deaths
      const dead = g.enemies.filter((e) => e.hp <= 0);
      for (const e of dead) kill(g, e);
      g.enemies = g.enemies.filter((e) => e.hp > 0);

      for (const b of g.beams) b.t -= dt;
      g.beams = g.beams.filter((b) => b.t > 0);
      for (const p of g.pops) p.t -= dt;
      g.pops = g.pops.filter((p) => p.t > 0);
      for (const t of g.texts) {
        t.t -= dt;
        t.y -= dt * 30;
      }
      g.texts = g.texts.filter((t) => t.t > 0);

      // wave end
      if (g.inWave && g.queue.length === 0 && g.enemies.length === 0) {
        g.inWave = false;
        g.wave = g.activeWave;
        const bonus = 20 + g.wave * 3;
        g.gold += bonus;
        const coins = Math.round((2 + Math.floor(g.wave / 3)) * coinMultiplier());
        addCoins(coins);
        g.coinsEarned += coins;
        setBest(g.wave);
        g.banner = 'Wave ' + g.wave + ' cleared! +' + bonus + ' gold';
        g.bannerT = 2;
        tdSfx.wave();
        if (g.wave === 15 && !g.won15) {
          g.won15 = true;
          const prize = Math.round(15 * coinMultiplier());
          addCoins(prize);
          g.coinsEarned += prize;
          tdSfx.win();
          g.banner = 'You beat wave 15! Endless mode!';
          g.bannerT = 3;
        }
        if (g.auto) g.between = 3;
      }
      if (!g.inWave && g.auto && g.between > 0 && !introRef.current) {
        g.between -= dt;
        if (g.between <= 0) startWave();
      }
    };

    const draw = () => {
      const { W, H } = layout();
      const g = game.current;
      const v = view.current;
      ctx.fillStyle = '#090d1a';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      if (g.shake > 0) ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
      ctx.translate(v.ox, v.oy);
      ctx.scale(v.scale, v.scale);

      // grass tiles
      const tile = 50;
      for (let i = 0; i < MW / tile; i++) {
        for (let j = 0; j < MH / tile; j++) {
          ctx.fillStyle = (i + j) % 2 === 0 ? '#15301f' : '#183826';
          ctx.fillRect(i * tile, j * tile, tile, tile);
        }
      }
      // decorations
      ctx.fillStyle = '#1f4a30';
      for (let i = 0; i < 26; i++) {
        const x = ((i * 173) % 960) + 20;
        const y = ((i * 97) % 580) + 20;
        ctx.fillRect(x, y, 8, 8);
      }

      // path
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#05070f';
      ctx.lineWidth = 70;
      strokePath(ctx);
      ctx.strokeStyle = '#3a3326';
      ctx.lineWidth = 62;
      strokePath(ctx);
      ctx.strokeStyle = '#c9a36a';
      ctx.lineWidth = 54;
      strokePath(ctx);
      ctx.setLineDash([18, 22]);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 4;
      strokePath(ctx);
      ctx.setLineDash([]);

      // start & base markers
      const start = pathPos(6);
      ctx.fillStyle = '#2F6BFF';
      block(ctx, start.x - 6, start.y - 44, 44, 30, '#2F6BFF');
      label(ctx, 'START', start.x + 16, start.y - 29, 15);
      const end = pathPos(PATH_LEN - 8);
      // base castle
      block(ctx, 936, 96, 62, 88, '#1b1b2a');
      block(ctx, 946, 70, 16, 30, '#FF2D8A');
      block(ctx, 972, 70, 16, 30, '#2F6BFF');
      ctx.fillStyle = '#FFC93C';
      ctx.fillRect(958, 140, 18, 44);
      label(ctx, 'BASE', 967, 122, 15);
      void end;

      // range preview
      const s = selRef.current;
      if (s) {
        const [px, py] = PADS[s.pad];
        let range = 0;
        let color = '#ffffff';
        if (s.kind === 'tower') {
          const t = g.towers.find((q) => q.pad === s.pad);
          if (t) {
            range = TOWERS[t.kind].range[t.level - 1];
            color = TOWERS[t.kind].color;
          }
        } else {
          range = 120;
          color = '#F7F8FF';
        }
        if (range > 0) {
          ctx.beginPath();
          ctx.arc(px, py, range, 0, Math.PI * 2);
          ctx.fillStyle = hexA(color, 0.16);
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = hexA(color, 0.85);
          ctx.setLineDash([10, 8]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // pads & towers
      PADS.forEach(([x, y], i) => {
        const t = g.towers.find((q) => q.pad === i);
        const selected = s && s.pad === i;
        if (!t) {
          block(ctx, x - 26, y - 18, 52, 36, selected ? '#4a4a66' : '#2c2c40');
          ctx.strokeStyle = selected ? '#FFC93C' : 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 3;
          ctx.strokeRect(x - 26, y - 18, 52, 36);
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x - 10, y);
          ctx.lineTo(x + 10, y);
          ctx.moveTo(x, y - 10);
          ctx.lineTo(x, y + 10);
          ctx.stroke();
        } else {
          drawTower(ctx, t, x, y, Boolean(selected), g.time);
        }
      });

      // enemies
      for (const e of g.enemies) drawEnemy(ctx, e);

      // shots
      for (const sh of g.shots) {
        const col = sh.kind === 'frost' ? '#9BEAFF' : sh.kind === 'boom' ? '#FF2D8A' : '#8FB4FF';
        sh.trail.forEach((p, i) => {
          ctx.globalAlpha = (i / sh.trail.length) * 0.6;
          ctx.fillStyle = col;
          const sz = 3 + (i / sh.trail.length) * 5;
          ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
        });
        ctx.globalAlpha = 1;
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 12;
        const sz = sh.kind === 'boom' ? 14 : 9;
        ctx.fillRect(sh.x - sz / 2, sh.y - sz / 2, sz, sz);
        ctx.shadowBlur = 0;
      }
      for (const b of g.beams) {
        ctx.globalAlpha = Math.min(1, b.t / 0.14);
        ctx.strokeStyle = '#FFC93C';
        ctx.shadowColor = '#FFC93C';
        ctx.shadowBlur = 16;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }
      for (const p of g.pops) {
        const k = 1 - p.t / p.max;
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 5 * (1 - k) + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.3 + k * 0.7), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.textAlign = 'center';
      for (const t of g.texts) {
        ctx.globalAlpha = Math.min(1, t.t / 0.3);
        ctx.font = '900 20px "Trebuchet MS", sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#05070f';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      let dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = game.current;
      const paused = getOverlay() !== 'none' || getMode() !== 'defense' || introRef.current;
      if (!paused && !g.over) {
        const steps = g.speed;
        for (let i = 0; i < steps; i++) update(g, dt);
      }
      draw();
      hudClock += dt;
      if (hudClock > 0.12) {
        hudClock = 0;
        setHud(hudOf(g));
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onPointer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const selTower = sel?.kind === 'tower' ? game.current.towers.find((t) => t.pad === sel.pad) ?? null : null;
  const diffName = game.current.diff === 'turbo' ? 'Turbo' : game.current.diff === 'hard' ? 'Hard' : 'Normal';

  return (
    <div className="td" data-testid="td" data-wave={hud.wave} data-active={hud.activeWave} data-towers={game.current.towers.length} data-enemies={game.current.enemies.length} data-shots={game.current.shots.length + game.current.beams.length} data-over={hud.over ? 'yes' : 'no'}>
      <div className="td-stage" ref={wrapRef}>
        <canvas ref={canvasRef} className="td-canvas" data-testid="td-canvas" />
      </div>

      <div className="td-stats" data-testid="td-stats">
        <span className="td-chip hearts">❤ {hud.hearts}</span>
        <span className="td-chip gold">● {hud.gold}</span>
        <span className="td-chip">Wave {hud.inWave ? hud.activeWave : hud.wave}{hud.wave >= 15 ? ' · Endless' : '/15'}</span>
        <span className="td-chip diff">{diffName}</span>
      </div>

      <div className="td-actions">
        <button className="td-btn blue" data-testid="td-start" disabled={hud.inWave || hud.over} onClick={startWave}>
          {hud.inWave ? 'Wave ' + hud.activeWave : hud.wave === 0 ? 'Start Wave' : 'Next Wave'}
        </button>
        <button
          className={hud.auto ? 'td-btn on' : 'td-btn'}
          data-testid="td-auto"
          onClick={() => {
            const g = game.current;
            g.auto = !g.auto;
            if (g.auto && !g.inWave && g.wave > 0) g.between = 1.5;
            if (g.auto && !g.inWave && g.wave === 0) startWave();
            syncHud();
          }}
        >
          Auto: {hud.auto ? 'ON' : 'OFF'}
        </button>
        <button
          className="td-btn"
          data-testid="td-speed"
          onClick={() => {
            const g = game.current;
            g.speed = g.speed === 1 ? 2 : 1;
            syncHud();
          }}
        >
          {hud.speed}x Speed
        </button>
      </div>

      {hud.banner && !hud.over && <div className="td-banner">{hud.banner}</div>}

      {sel && !hud.over && !intro && (
        <div className="td-panel" data-testid="td-panel">
          {sel.kind === 'pad' && (
            <>
              <div className="td-panel-title">
                Build a tower
                <button className="td-close" aria-label="Close" onClick={() => setSel(null)}>✕</button>
              </div>
              <div className="td-build">
                {TOWER_ORDER.map((k) => {
                  const spec = TOWERS[k];
                  const afford = hud.gold >= spec.cost;
                  return (
                    <button key={k} className={afford ? 'td-card' : 'td-card poor'} style={{ ['--tc' as string]: spec.color }} data-testid={'td-build-' + k} onClick={() => build(k)}>
                      <i style={{ background: spec.color }} />
                      <b>{spec.name}</b>
                      <small>{spec.desc}</small>
                      <em>{spec.cost} gold</em>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {sel.kind === 'tower' && selTower && (
            <>
              <div className="td-panel-title">
                <i className="dot" style={{ background: TOWERS[selTower.kind].color }} />
                {TOWERS[selTower.kind].name} · Level {selTower.level}
                <button className="td-close" aria-label="Close" onClick={() => setSel(null)}>✕</button>
              </div>
              <div className="td-manage">
                {selTower.level < 3 ? (
                  <button className="td-btn blue" data-testid="td-upgrade" onClick={upgrade}>
                    Upgrade · {TOWERS[selTower.kind].upCost[selTower.level - 1]} gold
                  </button>
                ) : (
                  <button className="td-btn" disabled>Max Level</button>
                )}
                <button className="td-btn pink" data-testid="td-sell" onClick={sell}>
                  Sell · +{Math.floor(selTower.spent * 0.6)} gold
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {intro && (
        <div className="td-modal" data-testid="td-intro">
          <p className="td-kicker">Tower Defense</p>
          <h2>Blocky Defense</h2>
          <p>
            Tap the square pads to build towers. Stop the blocky baddies before they reach the base!
            Beat 15 waves to unlock Endless mode.
          </p>
          <p className="td-best">Best wave {save.bestDefense} · Difficulty {diffName}</p>
          <div className="td-legend">
            {TOWER_ORDER.map((k) => (
              <span key={k}><i style={{ background: TOWERS[k].color }} />{TOWERS[k].name}</span>
            ))}
          </div>
          <button className="td-btn blue big" data-testid="td-play" onClick={() => { unlockAudio(); setIntro(false); }}>Play</button>
          <button className="td-btn big" onClick={() => setMode('hub')}>Back to Hub</button>
        </div>
      )}

      {hud.over && (
        <div className="td-modal" data-testid="td-over">
          <p className="td-kicker">The base was overrun!</p>
          <h2>Wave {hud.wave}</h2>
          <p className="td-best">Best wave {Math.max(save.bestDefense, hud.wave)} · +{hud.coinsEarned} Locker coins</p>
          <button className="td-btn blue big" data-testid="td-again" onClick={() => { game.current = newGame(); setSel(null); setHud(hudOf(game.current)); }}>Play Again</button>
          <button className="td-btn pink big" onClick={() => setOverlay('quick')}>Games</button>
          <button className="td-btn big" onClick={() => setMode('hub')}>Hub</button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------- best wave -------------------------------- */

const BEST_KEY = 'kk-blocky-defense-best';

function getBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function setBest(wave: number) {
  try {
    if (wave > getBest()) localStorage.setItem(BEST_KEY, String(wave));
  } catch {
    /* private mode */
  }
  commitDefense(wave);
}



/* -------------------------------- drawing --------------------------------- */

function strokePath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(PATH[0][0], PATH[0][1]);
  for (let i = 1; i < PATH.length; i++) ctx.lineTo(PATH[i][0], PATH[i][1]);
  ctx.stroke();
}

function block(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#05070f';
  ctx.strokeRect(x, y, w, h);
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  ctx.font = '900 ' + size + 'px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#05070f';
  ctx.strokeText(text, x, y + size / 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y + size / 3);
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function drawTower(ctx: CanvasRenderingContext2D, t: Tower, x: number, y: number, selected: boolean, time: number) {
  const spec = TOWERS[t.kind];
  block(ctx, x - 26, y - 16, 52, 34, '#2c2c40');
  const grow = t.level;
  block(ctx, x - 18, y - 26 - grow * 3, 36, 30 + grow * 3, spec.color);
  ctx.save();
  ctx.translate(x, y - 26 - grow * 3);
  ctx.rotate(t.angle);
  const rec = t.recoil > 0 ? -4 : 0;
  if (t.kind === 'laser') {
    block(ctx, 4 + rec, -5, 34, 10, '#FFF1B8');
  } else if (t.kind === 'boom') {
    block(ctx, 2 + rec, -8, 28, 16, '#2a2a38');
  } else if (t.kind === 'frost') {
    block(ctx, 4 + rec, -6, 26, 12, '#C9F4FF');
  } else {
    block(ctx, 4 + rec, -5, 28, 10, '#1b2c66');
  }
  ctx.restore();
  // level pips
  for (let i = 0; i < t.level; i++) {
    ctx.fillStyle = '#FFC93C';
    ctx.fillRect(x - 15 + i * 11, y + 8, 8, 6);
  }
  if (t.kind === 'frost') {
    ctx.globalAlpha = 0.6 + Math.sin(time * 4) * 0.2;
    ctx.fillStyle = '#E6FBFF';
    ctx.fillRect(x - 4, y - 40 - grow * 3, 8, 8);
    ctx.globalAlpha = 1;
  }
  if (selected) {
    ctx.strokeStyle = '#FFC93C';
    ctx.lineWidth = 4;
    ctx.strokeRect(x - 30, y - 46 - grow * 3, 60, 68 + grow * 3);
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy) {
  const spec = ENEMY[e.kind];
  const p = pathPos(e.d);
  const bob = Math.sin(e.wobble) * (e.kind === 'speed' ? 3 : 2);
  const r = spec.r;
  const x = p.x;
  const y = p.y + bob;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x - r, p.y + r * 0.7, r * 2, 6);
  const color = e.flash > 0 ? '#ffffff' : e.slowT > 0 ? mixIce(spec.color) : spec.color;
  block(ctx, x - r, y - r, r * 2, r * 2, color);
  if (e.kind === 'armor' || e.kind === 'boss') {
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x - r + 4, y - r + 4, r * 2 - 8, 5);
  }
  if (e.kind === 'speed') {
    ctx.fillStyle = '#FFC93C';
    ctx.beginPath();
    ctx.moveTo(x - 5, y - r - 8);
    ctx.lineTo(x + 2, y - r);
    ctx.lineTo(x - 3, y - r);
    ctx.lineTo(x + 5, y - r - 10);
    ctx.closePath();
    ctx.fill();
  }
  if (e.kind === 'boss') {
    ctx.fillStyle = '#FFC93C';
    ctx.beginPath();
    ctx.moveTo(x - r, y - r);
    ctx.lineTo(x - r, y - r - 16);
    ctx.lineTo(x - r / 2, y - r - 6);
    ctx.lineTo(x, y - r - 20);
    ctx.lineTo(x + r / 2, y - r - 6);
    ctx.lineTo(x + r, y - r - 16);
    ctx.lineTo(x + r, y - r);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#05070f';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // eyes
  ctx.fillStyle = '#F7F8FF';
  const es = Math.max(3, r * 0.32);
  ctx.fillRect(x - r * 0.55, y - r * 0.35, es, es);
  ctx.fillRect(x + r * 0.2, y - r * 0.35, es, es);
  ctx.fillStyle = '#05070f';
  ctx.fillRect(x - r * 0.45, y - r * 0.3, es * 0.5, es * 0.6);
  ctx.fillRect(x + r * 0.3, y - r * 0.3, es * 0.5, es * 0.6);
  // hp bar
  if (e.hp < e.maxHp) {
    const w = r * 2.2;
    ctx.fillStyle = '#05070f';
    ctx.fillRect(x - w / 2, y - r - (e.kind === 'boss' ? 28 : 10), w, 6);
    ctx.fillStyle = e.hp / e.maxHp > 0.4 ? '#3DDC97' : '#FF3B5C';
    ctx.fillRect(x - w / 2 + 1, y - r - (e.kind === 'boss' ? 27 : 9), (w - 2) * Math.max(0, e.hp / e.maxHp), 4);
  }
}

function mixIce(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * 0.5 + 120);
  const g = Math.round(((n >> 8) & 255) * 0.5 + 120);
  const b = Math.round((n & 255) * 0.5 + 127);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
