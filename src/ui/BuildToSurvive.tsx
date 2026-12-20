import { useEffect, useRef, useState } from 'react';
import { audioContext, holdMusic, isMuted, unlockAudio } from '../game/audio';
import { awardCoins, commitBuild, getDifficulty, getMode, getOverlay, useRun, useSave } from '../game/store';
import type { Difficulty } from '../game/difficulty';

type BlockKind = 'wood' | 'brick' | 'metal' | 'spike' | 'turret';
type Tool = BlockKind | 'sell';
type MonsterKind = 'slime' | 'runner' | 'bomber' | 'boss';
type Phase = 'build' | 'survive' | 'over';

type Block = { kind: BlockKind; hp: number; max: number; flash: number; cool: number; pop: number };
type Monster = {
  id: number; kind: MonsterKind; x: number; y: number; hp: number; max: number;
  speed: number; dmg: number; attackT: number; slow: number; hit: number; bob: number; zapCd: number;
};
type Shot = { x: number; y: number; tx: number; ty: number; target: Monster | null; life: number; zap: boolean };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type Pop = { x: number; y: number; text: string; life: number; color: string };

const TOOLS: { id: Tool; icon: string; name: string; cost: number; hp: number }[] = [
  { id: 'wood', icon: '🪵', name: 'Wood Wall', cost: 10, hp: 80 },
  { id: 'brick', icon: '🧱', name: 'Brick Wall', cost: 25, hp: 220 },
  { id: 'metal', icon: '🔩', name: 'Metal Wall', cost: 50, hp: 500 },
  { id: 'spike', icon: '⚡', name: 'Spike Trap', cost: 30, hp: 140 },
  { id: 'turret', icon: '🔫', name: 'Auto-Turret', cost: 65, hp: 180 },
  { id: 'sell', icon: '🔨', name: 'Sell', cost: 0, hp: 0 },
];
const COST: Record<BlockKind, number> = { wood: 10, brick: 25, metal: 50, spike: 30, turret: 65 };
const HP: Record<BlockKind, number> = { wood: 80, brick: 220, metal: 500, spike: 140, turret: 180 };
const BUILD_TIME = 22;
const BASE_HP = 100;

const MON: Record<MonsterKind, { hp: number; speed: number; dmg: number; bounty: number; size: number }> = {
  slime: { hp: 30, speed: 1.15, dmg: 9, bounty: 3, size: 0.62 },
  runner: { hp: 20, speed: 2.3, dmg: 6, bounty: 4, size: 0.5 },
  bomber: { hp: 60, speed: 0.95, dmg: 26, bounty: 7, size: 0.7 },
  boss: { hp: 420, speed: 0.7, dmg: 22, bounty: 40, size: 1.25 },
};

function diffTune(d: Difficulty) {
  if (d === 'turbo') return { hp: 1.45, speed: 1.25, count: 1.35 };
  if (d === 'hard') return { hp: 1.2, speed: 1.12, count: 1.15 };
  return { hp: 1, speed: 1, count: 1 };
}

type Game = {
  cols: number; rows: number;
  blocks: (Block | null)[];
  monsters: Monster[];
  shots: Shot[];
  parts: Particle[];
  pops: Pop[];
  phase: Phase;
  wave: number;
  timer: number;
  bucks: number;
  baseHp: number;
  baseFlash: number;
  spawnQueue: MonsterKind[];
  spawnT: number;
  kills: number;
  survived: number;
  coinsEarned: number;
  speedMul: number;
  diff: Difficulty;
  nextId: number;
  /** For each cell: the cell to step into next (toward core, through walkable cells), or -1. */
  next: Int32Array;
  flowDirty: boolean;
  night: number;
  banner: string;
  bannerT: number;
  shake: number;
  time: number;
  newBest: boolean;
  shotsFired: number;
  zaps: number;
};

function idx(g: { cols: number }, c: number, r: number) { return r * g.cols + c; }
function isWall(b: Block | null) { return !!b && b.kind !== 'spike'; }
function coreCell(g: Game) { return { c: Math.floor(g.cols / 2), r: Math.floor(g.rows / 2) }; }

function newGame(diff: Difficulty, portrait: boolean): Game {
  const cols = portrait ? 11 : 15;
  const rows = portrait ? 15 : 11;
  const g: Game = {
    cols, rows,
    blocks: new Array(cols * rows).fill(null),
    monsters: [], shots: [], parts: [], pops: [],
    phase: 'build', wave: 1, timer: BUILD_TIME, bucks: 140, baseHp: BASE_HP, baseFlash: 0,
    spawnQueue: [], spawnT: 0, kills: 0, survived: 0, coinsEarned: 0, speedMul: 1, diff,
    nextId: 1, next: new Int32Array(cols * rows).fill(-1), flowDirty: true, night: 0, banner: '', bannerT: 0, shake: 0, time: 0, newBest: false,
    shotsFired: 0, zaps: 0,
  };
  const cc = Math.floor(cols / 2), cr = Math.floor(rows / 2);
  for (const [dc, dr] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    g.blocks[idx(g, cc + dc, cr + dr)] = { kind: 'wood', hp: HP.wood, max: HP.wood, flash: 0, cool: 0, pop: 0.3 };
  }
  return g;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Flow field. Walkable cells (empty/spike) get BFS distance from core.
 * For each cell, next[cell] = walkable neighbour with smallest distance.
 * Walls: next[wall] points to the walkable neighbour that leads best toward the core, or another wall if boxed in.
 */
function computeFlow(g: Game) {
  const n = g.cols * g.rows;
  const dist = new Int32Array(n).fill(-1);
  const { c: cc, r: cr } = coreCell(g);
  const core = idx(g, cc, cr);
  const q: number[] = [core];
  dist[core] = 0;
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    const c = cur % g.cols, r = Math.floor(cur / g.cols);
    for (const [dc, dr] of DIRS) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
      const ni = idx(g, nc, nr);
      if (dist[ni] !== -1 || isWall(g.blocks[ni])) continue;
      dist[ni] = dist[cur] + 1;
      q.push(ni);
    }
  }
  const next = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (i === core) continue;
    const c = i % g.cols, r = Math.floor(i / g.cols);
    if (!isWall(g.blocks[i]) && dist[i] >= 0) {
      let best = -1, bd = dist[i];
      for (const [dc, dr] of DIRS) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
        const ni = idx(g, nc, nr);
        if (dist[ni] >= 0 && !isWall(g.blocks[ni]) && dist[ni] < bd) { bd = dist[ni]; best = ni; }
      }
      next[i] = best;
    } else if (!isWall(g.blocks[i])) {
      // unreachable open pocket: head toward core directly
      next[i] = -1;
    }
  }
  g.next = next;
  (g as Game & { dist?: Int32Array }).dist = dist;
  g.flowDirty = false;
}

function distArr(g: Game): Int32Array {
  return (g as Game & { dist?: Int32Array }).dist ?? new Int32Array(g.cols * g.rows).fill(-1);
}

// ---------- audio ----------
function tone(freq: number, dur: number, type: OscillatorType, gain: number, freq2?: number, delay = 0) {
  if (isMuted()) return;
  try {
    const c = audioContext();
    if (c.state !== 'running') return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const gn = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (freq2) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq2), t0 + dur);
    gn.gain.setValueAtTime(gain, t0);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(gn); gn.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  } catch { /* audio optional */ }
}
function noise(dur: number, gain: number) {
  if (isMuted()) return;
  try {
    const c = audioContext();
    if (c.state !== 'running') return;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource();
    src.buffer = buf;
    const gn = c.createGain();
    gn.gain.value = gain;
    src.connect(gn); gn.connect(c.destination);
    src.start();
  } catch { /* audio optional */ }
}
const sfxPlace = () => { tone(520, 0.07, 'square', 0.05, 380); noise(0.04, 0.05); };
const sfxNope = () => tone(180, 0.15, 'sawtooth', 0.04, 120);
const sfxSell = () => { tone(1200, 0.08, 'square', 0.04); tone(1700, 0.12, 'square', 0.04, undefined, 0.07); };
const sfxSmash = () => { noise(0.1, 0.07); tone(140, 0.1, 'triangle', 0.05, 80); };
const sfxPew = () => tone(900, 0.09, 'sawtooth', 0.02, 300);
const sfxZap = () => { tone(1500, 0.08, 'square', 0.035, 400); noise(0.06, 0.04); };
const sfxPop = () => tone(300, 0.12, 'triangle', 0.06, 90);
const sfxWave = () => { tone(220, 0.3, 'sawtooth', 0.04, 440); };
const sfxFanfare = () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.06, undefined, i * 0.11)); };
const sfxRepair = () => { tone(600, 0.08, 'square', 0.04, 900); tone(900, 0.1, 'square', 0.04, 1200, 0.08); };
const sfxLose = () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.06, undefined, i * 0.18)); };

function burst(g: Game, x: number, y: number, color: string, n = 10, spd = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = spd * (0.3 + Math.random() * 0.7);
    g.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.3, max: 0.8, color, size: 0.08 + Math.random() * 0.12 });
  }
}
function pop(g: Game, x: number, y: number, text: string, color = '#fff') {
  g.pops.push({ x, y, text, life: 1.0, color });
}

function waveList(g: Game): MonsterKind[] {
  const w = g.wave;
  const tune = diffTune(g.diff);
  const count = Math.round((5 + w * 2) * tune.count);
  const list: MonsterKind[] = [];
  for (let i = 0; i < count; i++) {
    const r = Math.random();
    if (w >= 4 && r < 0.2) list.push('bomber');
    else if (w >= 2 && r < 0.45) list.push('runner');
    else list.push('slime');
  }
  if (w % 3 === 0) list.push('boss');
  return list;
}

function startWave(g: Game) {
  if (g.phase !== 'build') return;
  g.phase = 'survive';
  g.spawnQueue = waveList(g);
  g.spawnT = 0.4;
  g.banner = g.wave % 3 === 0 ? `👾 Boss Wave ${g.wave}!` : `👾 Wave ${g.wave}!`;
  g.bannerT = 1.8;
  sfxWave();
}

function spawnMonster(g: Game, kind: MonsterKind) {
  const tune = diffTune(g.diff);
  const side = Math.floor(Math.random() * 4);
  let c = 0, r = 0;
  if (side === 0) { c = Math.floor(Math.random() * g.cols); r = 0; }
  else if (side === 1) { c = Math.floor(Math.random() * g.cols); r = g.rows - 1; }
  else if (side === 2) { c = 0; r = Math.floor(Math.random() * g.rows); }
  else { c = g.cols - 1; r = Math.floor(Math.random() * g.rows); }
  // if spawn cell is a wall, just spawn on it and chew
  const m = MON[kind];
  const scale = 1 + (g.wave - 1) * 0.14;
  const hp = Math.round(m.hp * scale * tune.hp);
  g.monsters.push({
    id: g.nextId++, kind, x: c + 0.5, y: r + 0.5, hp, max: hp,
    speed: m.speed * tune.speed * (1 + Math.min(0.3, g.wave * 0.015)),
    dmg: m.dmg * (1 + (g.wave - 1) * 0.06), attackT: 0.3, slow: 0, hit: 0, bob: Math.random() * 6, zapCd: 0,
  });
}

function cellAt(g: Game, x: number, y: number) {
  const c = Math.floor(x), r = Math.floor(y);
  if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return -1;
  return idx(g, c, r);
}

function damageBlock(g: Game, i: number, dmg: number) {
  const b = g.blocks[i];
  if (!b) return;
  b.hp -= dmg;
  b.flash = 0.18;
  if (b.hp <= 0) {
    const c = i % g.cols, r = Math.floor(i / g.cols);
    burst(g, c + 0.5, r + 0.5, b.kind === 'wood' ? '#B5793B' : b.kind === 'brick' ? '#C8503C' : b.kind === 'spike' ? '#9AA5B5' : '#9AA5B5', 12);
    g.blocks[i] = null;
    g.flowDirty = true;
  }
}

function killMonster(g: Game, m: Monster) {
  if (m.hp > 0) return;
  g.kills++;
  const bounty = MON[m.kind].bounty + Math.floor(g.wave / 2);
  g.bucks += bounty;
  pop(g, m.x, m.y - 0.3, '+$' + bounty, '#FFE45C');
  burst(g, m.x, m.y, m.kind === 'slime' ? '#5BD65B' : m.kind === 'runner' ? '#FF5A5A' : m.kind === 'bomber' ? '#FF9A2E' : '#A75BFF', m.kind === 'boss' ? 30 : 12, m.kind === 'boss' ? 5 : 3);
  if (m.kind === 'boss') { g.shake = 0.4; sfxFanfare(); } else sfxPop();
}

function hitMonster(g: Game, m: Monster, dmg: number) {
  if (m.hp <= 0) return;
  m.hp -= dmg;
  m.hit = 0.12;
  if (m.hp <= 0) killMonster(g, m);
}

function neighbours(g: Game, i: number) {
  const c = i % g.cols, r = Math.floor(i / g.cols);
  const out: number[] = [];
  for (const [dc, dr] of DIRS) {
    const nc = c + dc, nr = r + dr;
    if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
    out.push(idx(g, nc, nr));
  }
  return out;
}

function step(g: Game, dt: number, saveBest: number) {
  g.time += dt;
  if (g.bannerT > 0) g.bannerT -= dt;
  if (g.shake > 0) g.shake -= dt;
  if (g.baseFlash > 0) g.baseFlash -= dt;
  const targetNight = g.phase === 'survive' ? 1 : 0;
  g.night += (targetNight - g.night) * Math.min(1, dt * 1.5);

  for (const b of g.blocks) { if (b) { if (b.flash > 0) b.flash -= dt; if (b.cool > 0) b.cool -= dt; if (b.pop > 0) b.pop -= dt; } }
  for (const p of g.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 4 * dt; }
  g.parts = g.parts.filter((p) => p.life > 0);
  for (const p of g.pops) { p.life -= dt; p.y -= dt * 0.8; }
  g.pops = g.pops.filter((p) => p.life > 0);

  if (g.phase === 'build') {
    g.timer -= dt;
    if (g.timer <= 0) startWave(g);
    return;
  }
  if (g.phase !== 'survive') return;

  if (g.flowDirty) computeFlow(g);
  const dist = distArr(g);

  if (g.spawnQueue.length) {
    g.spawnT -= dt;
    if (g.spawnT <= 0) {
      spawnMonster(g, g.spawnQueue.shift() as MonsterKind);
      g.spawnT = Math.max(0.35, 1.1 - g.wave * 0.04);
    }
  }

  const { c: cc, r: cr } = coreCell(g);

  for (const m of g.monsters) {
    if (m.hp <= 0) continue;
    if (m.hit > 0) m.hit -= dt;
    m.bob += dt * 6;
    const ci = cellAt(g, m.x, m.y);
    if (ci < 0) continue;
    const here = g.blocks[ci];

    // standing inside a wall cell (spawned on edge wall or wall placed?) -> chew it
    let slowMul = 1;
    if (here && here.kind === 'spike') {
      hitMonster(g, m, 22 * dt);
      m.slow = 0.1;
      here.hp -= 2 * dt;
      if (here.hp <= 0) g.blocks[ci] = null;
      if (Math.random() < dt * 6) burst(g, m.x, m.y + 0.2, '#FFE45C', 1, 1.5);
      if (m.hp <= 0) continue;
    }
    if (m.slow > 0) { m.slow -= dt; slowMul = 0.55; }

    const c = ci % g.cols, r = Math.floor(ci / g.cols);
    const adjCore = Math.abs(c - cc) + Math.abs(r - cr) === 1;

    const chew = (ti: number) => {
      m.attackT -= dt;
      // face the wall: drift to cell centre
      const cx = c + 0.5, cy = r + 0.5;
      m.x += (cx - m.x) * Math.min(1, dt * 6);
      m.y += (cy - m.y) * Math.min(1, dt * 6);
      if (m.attackT <= 0) {
        m.attackT = 0.7;
        damageBlock(g, ti, m.dmg);
        const tc = ti % g.cols, tr = Math.floor(ti / g.cols);
        burst(g, (tc + 0.5 + cx) / 2, (tr + 0.5 + cy) / 2, '#FFFFFF', 3, 2);
        if (m.kind === 'bomber') {
          for (const ni of neighbours(g, ti)) if (g.blocks[ni]) damageBlock(g, ni, m.dmg * 0.4);
          burst(g, tc + 0.5, tr + 0.5, '#FF9A2E', 8, 3);
        }
        sfxSmash();
      }
    };

    if (isWall(here)) { chew(ci); continue; }

    if (adjCore) {
      m.attackT -= dt;
      const cx = c + 0.5, cy = r + 0.5;
      m.x += (cx - m.x) * Math.min(1, dt * 6);
      m.y += (cy - m.y) * Math.min(1, dt * 6);
      if (m.attackT <= 0) {
        m.attackT = 0.8;
        g.baseHp = Math.max(0, g.baseHp - m.dmg * (m.kind === 'boss' ? 1.3 : 1));
        g.baseFlash = 0.2;
        g.shake = 0.15;
        burst(g, cc + 0.5, cr + 0.5, '#FF5A7A', 5, 2);
        sfxSmash();
      }
      continue;
    }

    const reachable = dist[ci] >= 0;
    if (reachable) {
      const nx = g.next[ci];
      let tx: number, ty: number;
      if (nx >= 0) { tx = (nx % g.cols) + 0.5; ty = Math.floor(nx / g.cols) + 0.5; }
      else { tx = cc + 0.5; ty = cr + 0.5; }
      // move toward centre of current cell laterally then onward: simple steering to next cell centre
      const dx = tx - m.x, dy = ty - m.y;
      const d = Math.hypot(dx, dy);
      const sp = m.speed * slowMul * dt;
      if (d > 0.001) { const k = Math.min(1, sp / d); m.x += dx * k; m.y += dy * k; }
    } else {
      // fully walled off: chew the adjacent wall that is closest to the core
      let wall = -1, wd = Infinity;
      for (const ni of neighbours(g, ci)) {
        if (!isWall(g.blocks[ni])) continue;
        const d = Math.abs((ni % g.cols) - cc) + Math.abs(Math.floor(ni / g.cols) - cr);
        if (d < wd) { wd = d; wall = ni; }
      }
      if (wall >= 0) chew(wall);
      else {
        // nowhere to go: drift toward core
        const dx = cc + 0.5 - m.x, dy = cr + 0.5 - m.y;
        const d = Math.hypot(dx, dy) || 1;
        m.x += (dx / d) * m.speed * dt; m.y += (dy / d) * m.speed * dt;
      }
    }
  }
  g.monsters = g.monsters.filter((m) => m.hp > 0);

  // turrets
  for (let i = 0; i < g.blocks.length; i++) {
    const b = g.blocks[i];
    if (!b || b.kind !== 'turret' || b.cool > 0) continue;
    const tx = (i % g.cols) + 0.5, ty = Math.floor(i / g.cols) + 0.5;
    let bestM: Monster | null = null, bd = 4.2;
    for (const m of g.monsters) {
      const d = Math.hypot(m.x - tx, m.y - ty);
      if (d < bd) { bd = d; bestM = m; }
    }
    if (bestM) {
      b.cool = 0.55;
      g.shots.push({ x: tx, y: ty - 0.2, tx: bestM.x, ty: bestM.y, target: bestM, life: 1.2, zap: false });
      g.shotsFired++;
      sfxPew();
    }
  }
  for (const s of g.shots) {
    if (s.zap) { s.life -= dt; continue; }
    const t = s.target;
    if (t && t.hp > 0) { s.tx = t.x; s.ty = t.y; }
    const dx = s.tx - s.x, dy = s.ty - s.y;
    const d = Math.hypot(dx, dy);
    const sp = 11 * dt;
    if (d <= sp + 0.15) {
      s.life = 0;
      if (t && t.hp > 0) {
        hitMonster(g, t, 12 + g.wave);
        burst(g, s.tx, s.ty, '#FF4FD8', 4, 2);
      }
    } else {
      s.x += (dx / d) * sp; s.y += (dy / d) * sp;
      s.life -= dt;
    }
  }
  g.shots = g.shots.filter((s) => s.life > 0);
  g.monsters = g.monsters.filter((m) => m.hp > 0);

  if (g.baseHp <= 0) {
    g.phase = 'over';
    g.survived = g.wave - 1;
    g.newBest = g.survived > saveBest;
    commitBuild(g.survived);
    const coins = Math.max(1, g.survived * 2 + Math.floor(g.kills / 4));
    awardCoins(coins);
    g.coinsEarned += coins;
    sfxLose();
    return;
  }

  if (!g.spawnQueue.length && !g.monsters.length) {
    g.survived = g.wave;
    commitBuild(g.survived);
    const bucks = 40 + g.wave * 12;
    g.bucks += bucks;
    const coins = 2 + Math.floor(g.wave / 2);
    awardCoins(coins);
    g.coinsEarned += coins;
    const { c, r } = coreCell(g);
    for (const col of ['#FFE45C', '#FF4FD8', '#7DF9FF', '#7CFF6B']) burst(g, c + 0.5, r + 0.5, col, 14, 5);
    pop(g, c + 0.5, r - 0.4, '+$' + bucks, '#FFE45C');
    sfxFanfare();
    g.wave++;
    g.phase = 'build';
    g.timer = BUILD_TIME;
    g.banner = `🎉 Wave ${g.survived} cleared!`;
    g.bannerT = 2.2;
    g.baseHp = Math.min(BASE_HP, g.baseHp + 10);
  }
}

// ---------- drawing ----------
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hpBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, f: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = f > 0.5 ? '#4BE36A' : f > 0.25 ? '#FFD23C' : '#FF4B4B';
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * f), h - 2);
}

function drawBlock(ctx: CanvasRenderingContext2D, b: Block, x: number, y: number, s: number) {
  const pad = s * 0.06;
  const sc = b.pop > 0 ? 1 + Math.sin((b.pop / 0.3) * Math.PI) * 0.18 : 1;
  ctx.save();
  ctx.translate(x + s / 2, y + s / 2);
  ctx.scale(sc, sc);
  ctx.translate(-s / 2, -s / 2);
  const X = pad, Y = pad, W = s - pad * 2;
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.strokeStyle = '#17171F';
  if (b.kind === 'wood') {
    ctx.fillStyle = '#B5793B'; rr(ctx, X, Y, W, W, s * 0.08); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8A5524'; ctx.lineWidth = Math.max(1, s * 0.035);
    for (let k = 1; k < 3; k++) { ctx.beginPath(); ctx.moveTo(X + 2, Y + (W * k) / 3); ctx.lineTo(X + W - 2, Y + (W * k) / 3); ctx.stroke(); }
    ctx.fillStyle = '#5a3717';
    for (const [px, py] of [[0.2, 0.18], [0.8, 0.18], [0.2, 0.82], [0.8, 0.82]]) { ctx.beginPath(); ctx.arc(X + W * px, Y + W * py, s * 0.035, 0, 7); ctx.fill(); }
  } else if (b.kind === 'brick') {
    ctx.fillStyle = '#C8503C'; rr(ctx, X, Y, W, W, s * 0.06); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#F2C9B8'; ctx.lineWidth = Math.max(1, s * 0.035);
    for (let k = 1; k < 3; k++) { ctx.beginPath(); ctx.moveTo(X + 1, Y + (W * k) / 3); ctx.lineTo(X + W - 1, Y + (W * k) / 3); ctx.stroke(); }
    for (let k = 0; k < 3; k++) {
      const yy = Y + (W * k) / 3;
      const offs = k % 2 ? [0.5] : [0.25, 0.75];
      for (const o of offs) { ctx.beginPath(); ctx.moveTo(X + W * o, yy); ctx.lineTo(X + W * o, yy + W / 3); ctx.stroke(); }
    }
  } else if (b.kind === 'metal') {
    ctx.fillStyle = '#9AA5B5'; rr(ctx, X, Y, W, W, s * 0.06); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#C9D2DE'; ctx.fillRect(X + W * 0.1, Y + W * 0.1, W * 0.8, W * 0.18);
    ctx.fillStyle = '#4B5563';
    for (const [px, py] of [[0.2, 0.5], [0.8, 0.5], [0.2, 0.82], [0.8, 0.82]]) { ctx.beginPath(); ctx.arc(X + W * px, Y + W * py, s * 0.05, 0, 7); ctx.fill(); }
  } else if (b.kind === 'spike') {
    ctx.fillStyle = '#4B5563'; rr(ctx, X, Y, W, W, s * 0.06); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#E6ECF5'; ctx.strokeStyle = '#17171F'; ctx.lineWidth = Math.max(1, s * 0.03);
    for (let ix = 0; ix < 3; ix++) for (let iy = 0; iy < 3; iy++) {
      const cx = X + W * (0.2 + ix * 0.3), cy = Y + W * (0.25 + iy * 0.28);
      ctx.beginPath(); ctx.moveTo(cx - W * 0.1, cy + W * 0.1); ctx.lineTo(cx, cy - W * 0.12); ctx.lineTo(cx + W * 0.1, cy + W * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else if (b.kind === 'turret') {
    ctx.fillStyle = '#5B6475'; rr(ctx, X, Y, W, W, s * 0.1); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2F6BFF'; ctx.beginPath(); ctx.arc(s / 2, s / 2, W * 0.32, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7DF9FF'; ctx.shadowColor = '#7DF9FF'; ctx.shadowBlur = s * 0.25;
    ctx.fillRect(s / 2 - W * 0.08, Y + W * 0.02, W * 0.16, W * 0.42);
    ctx.shadowBlur = 0;
  }
  if (b.flash > 0) {
    ctx.globalAlpha = Math.min(0.7, b.flash * 4);
    ctx.fillStyle = '#fff'; rr(ctx, X, Y, W, W, s * 0.08); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (b.hp < b.max) hpBar(ctx, X, Y + W - s * 0.1, W, s * 0.09, Math.max(0, b.hp / b.max));
  ctx.restore();
}

function drawMonster(ctx: CanvasRenderingContext2D, m: Monster, ox: number, oy: number, s: number) {
  const size = MON[m.kind].size * s;
  const cx = ox + m.x * s, cy = oy + m.y * s + Math.sin(m.bob) * s * 0.04;
  const col = m.kind === 'slime' ? '#4CCB5A' : m.kind === 'runner' ? '#F04444' : m.kind === 'bomber' ? '#FF9A2E' : '#8B4DFF';
  ctx.save();
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.strokeStyle = '#17171F';
  ctx.fillStyle = col;
  if (m.kind === 'slime') {
    rr(ctx, cx - size / 2, cy - size * 0.35, size, size * 0.8, size * 0.3); ctx.fill(); ctx.stroke();
  } else {
    rr(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.12); ctx.fill(); ctx.stroke();
  }
  if (m.kind === 'bomber') {
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(cx + size * 0.3, cy - size * 0.55, size * 0.12, 0, 7); ctx.fill();
    ctx.strokeStyle = '#FFE45C'; ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath(); ctx.moveTo(cx + size * 0.3, cy - size * 0.62); ctx.quadraticCurveTo(cx + size * 0.5, cy - size * 0.9, cx + size * 0.35, cy - size * 0.95); ctx.stroke();
    ctx.strokeStyle = '#17171F'; ctx.lineWidth = Math.max(1.5, s * 0.05);
  }
  if (m.kind === 'boss') {
    ctx.fillStyle = '#FFC93C'; ctx.strokeStyle = '#17171F';
    ctx.beginPath();
    const top = cy - size / 2;
    ctx.moveTo(cx - size * 0.35, top); ctx.lineTo(cx - size * 0.35, top - size * 0.28); ctx.lineTo(cx - size * 0.17, top - size * 0.1); ctx.lineTo(cx, top - size * 0.34); ctx.lineTo(cx + size * 0.17, top - size * 0.1); ctx.lineTo(cx + size * 0.35, top - size * 0.28); ctx.lineTo(cx + size * 0.35, top); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  const es = size * 0.16;
  ctx.fillStyle = '#fff';
  ctx.fillRect(cx - size * 0.28, cy - size * 0.18, es * 1.2, es * 1.3);
  ctx.fillRect(cx + size * 0.28 - es * 1.2, cy - size * 0.18, es * 1.2, es * 1.3);
  ctx.fillStyle = '#14141c';
  ctx.fillRect(cx - size * 0.24, cy - size * 0.12, es * 0.6, es * 0.7);
  ctx.fillRect(cx + size * 0.2 - es * 0.5, cy - size * 0.12, es * 0.6, es * 0.7);
  ctx.strokeStyle = '#14141c'; ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.beginPath(); ctx.moveTo(cx - size * 0.32, cy - size * 0.24); ctx.lineTo(cx - size * 0.1, cy - size * 0.17); ctx.moveTo(cx + size * 0.32, cy - size * 0.24); ctx.lineTo(cx + size * 0.1, cy - size * 0.17); ctx.stroke();
  // little feet
  ctx.fillStyle = '#17171F';
  ctx.fillRect(cx - size * 0.32, cy + size * 0.42, size * 0.2, size * 0.1);
  ctx.fillRect(cx + size * 0.12, cy + size * 0.42, size * 0.2, size * 0.1);
  if (m.hit > 0) {
    ctx.globalAlpha = 0.6; ctx.fillStyle = '#fff';
    ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
    ctx.globalAlpha = 1;
  }
  if (m.hp < m.max) hpBar(ctx, cx - size / 2, cy - size / 2 - s * 0.14 - (m.kind === 'boss' ? s * 0.3 : 0), size, s * 0.09, m.hp / m.max);
  ctx.restore();
}

function draw(ctx: CanvasRenderingContext2D, g: Game, W: number, H: number, s: number, ox: number, oy: number, tool: Tool, hover: number) {
  const n = g.night;
  const mix = (a: number[], b: number[]) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * n)).join(',') + ')';
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, mix([135, 206, 250], [28, 26, 70]));
  grad.addColorStop(1, mix([190, 230, 255], [60, 40, 100]));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  if (n > 0.05) {
    ctx.fillStyle = 'rgba(255,255,255,' + 0.8 * n + ')';
    for (let i = 0; i < 30; i++) { const x = ((i * 97) % 100) / 100 * W, y = ((i * 53) % 100) / 100 * H; ctx.fillRect(x, y, 2, 2); }
  }
  ctx.save();
  if (g.shake > 0) ctx.translate((Math.random() - 0.5) * 6 * g.shake * 4, (Math.random() - 0.5) * 6 * g.shake * 4);
  ctx.fillStyle = '#8A5A3A';
  rr(ctx, ox - s * 0.18, oy - s * 0.18, g.cols * s + s * 0.36, g.rows * s + s * 0.36, s * 0.3); ctx.fill();
  const { c: cc, r: cr } = coreCell(g);
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    const x = ox + c * s, y = oy + r * s;
    const light = (c + r) % 2 === 0;
    ctx.fillStyle = mix(light ? [92, 205, 110] : [76, 190, 98], light ? [52, 120, 90] : [44, 104, 80]);
    ctx.fillRect(x, y, s + 0.5, s + 0.5);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 1;
  for (let c = 0; c <= g.cols; c++) { ctx.beginPath(); ctx.moveTo(ox + c * s, oy); ctx.lineTo(ox + c * s, oy + g.rows * s); ctx.stroke(); }
  for (let r = 0; r <= g.rows; r++) { ctx.beginPath(); ctx.moveTo(ox, oy + r * s); ctx.lineTo(ox + g.cols * s, oy + r * s); ctx.stroke(); }

  if (g.phase === 'build' && g.wave === 1) {
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 + 0.25 * Math.sin(g.time * 4)) + ')';
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.setLineDash([s * 0.18, s * 0.12]);
    ctx.strokeRect(ox + (cc - 1) * s + 2, oy + (cr - 1) * s + 2, s * 3 - 4, s * 3 - 4);
    ctx.setLineDash([]);
  }

  if (hover >= 0 && g.phase !== 'over') {
    const hc = hover % g.cols, hr = Math.floor(hover / g.cols);
    ctx.fillStyle = tool === 'sell' ? 'rgba(255,80,80,0.35)' : 'rgba(255,255,255,0.3)';
    ctx.fillRect(ox + hc * s, oy + hr * s, s, s);
  }

  for (let i = 0; i < g.blocks.length; i++) { const b = g.blocks[i]; if (b && b.kind === 'spike') drawBlock(ctx, b, ox + (i % g.cols) * s, oy + Math.floor(i / g.cols) * s, s); }

  // core
  {
    const x = ox + cc * s, y = oy + cr * s;
    const pulse = 0.5 + 0.5 * Math.sin(g.time * 3);
    ctx.save();
    ctx.shadowColor = '#7DF9FF'; ctx.shadowBlur = s * (0.3 + 0.3 * pulse);
    ctx.fillStyle = '#2B3A67'; rr(ctx, x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9, s * 0.12); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(2, s * 0.06); ctx.strokeStyle = '#17171F'; ctx.stroke();
    ctx.fillStyle = g.baseFlash > 0 ? '#FFFFFF' : '#5CF2FF';
    ctx.beginPath(); ctx.moveTo(x + s * 0.5, y + s * 0.16); ctx.lineTo(x + s * 0.74, y + s * 0.48); ctx.lineTo(x + s * 0.5, y + s * 0.84); ctx.lineTo(x + s * 0.26, y + s * 0.48); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.moveTo(x + s * 0.5, y + s * 0.16); ctx.lineTo(x + s * 0.6, y + s * 0.48); ctx.lineTo(x + s * 0.5, y + s * 0.84); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#17171F'; ctx.lineWidth = Math.max(1.5, s * 0.04);
    ctx.beginPath(); ctx.moveTo(x + s * 0.2, y + s * 0.1); ctx.lineTo(x + s * 0.2, y + s * 0.5); ctx.stroke();
    ctx.fillStyle = '#FF2D8A'; ctx.beginPath(); ctx.moveTo(x + s * 0.2, y + s * 0.1); ctx.lineTo(x + s * 0.44, y + s * 0.19); ctx.lineTo(x + s * 0.2, y + s * 0.28); ctx.closePath(); ctx.fill();
    ctx.restore();
    hpBar(ctx, x - s * 0.1, y - s * 0.2, s * 1.2, s * 0.13, g.baseHp / BASE_HP);
  }

  for (const m of g.monsters) drawMonster(ctx, m, ox, oy, s);

  for (let i = 0; i < g.blocks.length; i++) { const b = g.blocks[i]; if (b && b.kind !== 'spike') drawBlock(ctx, b, ox + (i % g.cols) * s, oy + Math.floor(i / g.cols) * s, s); }

  for (const sh of g.shots) {
    ctx.fillStyle = sh.zap ? '#7DF9FF' : '#FF4FD8';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = s * 0.3;
    if (sh.zap) {
      ctx.strokeStyle = '#CFFEFF'; ctx.lineWidth = Math.max(2, s * 0.08);
      ctx.beginPath();
      ctx.moveTo(ox + sh.x * s, oy + (sh.y - 0.2) * s - s * 1.2);
      ctx.lineTo(ox + sh.x * s + s * 0.15, oy + sh.y * s - s * 0.5);
      ctx.lineTo(ox + sh.x * s - s * 0.1, oy + sh.y * s - s * 0.45);
      ctx.lineTo(ox + sh.x * s, oy + sh.y * s);
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(ox + sh.x * s, oy + sh.y * s, s * 0.1, 0, 7); ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  for (const p of g.parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(ox + p.x * s - p.size * s / 2, oy + p.y * s - p.size * s / 2, p.size * s, p.size * s);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const p of g.pops) {
    ctx.globalAlpha = Math.min(1, p.life * 1.5);
    ctx.font = '900 ' + Math.round(s * 0.38) + 'px sans-serif';
    ctx.lineWidth = 3; ctx.strokeStyle = '#17171F';
    ctx.strokeText(p.text, ox + p.x * s, oy + p.y * s);
    ctx.fillStyle = p.color; ctx.fillText(p.text, ox + p.x * s, oy + p.y * s);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (g.bannerT > 0 && g.phase !== 'over') {
    ctx.globalAlpha = Math.min(1, g.bannerT * 2);
    ctx.font = '900 ' + Math.round(Math.min(W * 0.07, 44)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 6; ctx.strokeStyle = '#17171F';
    ctx.strokeText(g.banner, W / 2, oy + s * 1.2);
    ctx.fillStyle = '#FFE45C'; ctx.fillText(g.banner, W / 2, oy + s * 1.2);
    ctx.globalAlpha = 1;
  }
}

declare global {
  interface Window {
    __bts?: () => { monsters: { x: number; y: number; kind: string; hp: number }[]; s: number; ox: number; oy: number; blocks: (string | null)[]; cols: number; rows: number };
  }
}

export function BuildToSurvive() {
  const save = useSave();
  const run = useRun();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const game = useRef<Game>(newGame(getDifficulty(), typeof window !== 'undefined' && window.innerHeight > window.innerWidth));
  const tool = useRef<Tool>('wood');
  const view = useRef({ s: 20, ox: 0, oy: 0, W: 0, H: 0 });
  const hover = useRef(-1);
  const [, setTick] = useState(0);
  const [sel, setSel] = useState<Tool>('wood');
  const force = () => setTick((t) => t + 1);
  const bestAtStart = useRef(save.bestBuild);

  useEffect(() => {
    holdMusic(true);
    window.__bts = () => {
      const g = game.current;
      const v = view.current;
      return { monsters: g.monsters.map((m) => ({ x: m.x, y: m.y, kind: m.kind, hp: m.hp })), s: v.s, ox: v.ox, oy: v.oy, blocks: g.blocks.map((b) => (b ? b.kind : null)), cols: g.cols, rows: g.rows };
    };
    return () => { holdMusic(false); delete window.__bts; };
  }, []);

  useEffect(() => {
    game.current = newGame(getDifficulty(), window.innerHeight > window.innerWidth);
    bestAtStart.current = save.bestBuild;
    tool.current = 'wood';
    setSel('wood');
    force();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dtReal = Math.min(0.1, (now - last) / 1000);
      last = now;
      const g = game.current;
      const paused = getOverlay() !== 'none' || getMode() !== 'build';
      if (!paused) {
        const total = dtReal * g.speedMul;
        const steps = Math.max(1, Math.ceil(total / 0.034));
        for (let i = 0; i < steps; i++) step(g, total / steps, bestAtStart.current);
      }
      const cv = canvasRef.current;
      const wrap = wrapRef.current;
      if (cv && wrap) {
        const W = wrap.clientWidth, H = wrap.clientHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        if (ctx && W > 0 && H > 0) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const s = Math.floor(Math.min((W - 12) / (g.cols + 0.4), (H - 12) / (g.rows + 0.4)));
          const ox = Math.round((W - s * g.cols) / 2), oy = Math.round((H - s * g.rows) / 2);
          view.current = { s, ox, oy, W, H };
          draw(ctx, g, W, H, s, ox, oy, tool.current, hover.current);
        }
      }
      if (now - lastUi > 100) { lastUi = now; force(); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const cellFromEvent = (e: React.PointerEvent) => {
    const cv = canvasRef.current;
    if (!cv) return -1;
    const rect = cv.getBoundingClientRect();
    const v = view.current;
    const x = e.clientX - rect.left - v.ox, y = e.clientY - rect.top - v.oy;
    const g = game.current;
    const c = Math.floor(x / v.s), r = Math.floor(y / v.s);
    if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return -1;
    return idx(g, c, r);
  };

  const monsterAt = (e: React.PointerEvent) => {
    const cv = canvasRef.current;
    if (!cv) return null;
    const rect = cv.getBoundingClientRect();
    const v = view.current;
    const x = (e.clientX - rect.left - v.ox) / v.s, y = (e.clientY - rect.top - v.oy) / v.s;
    let best: Monster | null = null, bd = 0.75;
    for (const m of game.current.monsters) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  };

  const applyTool = (i: number, silent = false) => {
    const g = game.current;
    if (i < 0 || g.phase === 'over') return;
    const { c: cc, r: cr } = coreCell(g);
    if (i === idx(g, cc, cr)) return;
    const b = g.blocks[i];
    const c = i % g.cols, r = Math.floor(i / g.cols);
    const t = tool.current;
    if (t === 'sell') {
      if (!b) return;
      const refund = Math.round(COST[b.kind] * 0.7);
      g.bucks += refund;
      g.blocks[i] = null;
      g.flowDirty = true;
      pop(g, c + 0.5, r + 0.3, '+$' + refund, '#9CFF9C');
      burst(g, c + 0.5, r + 0.5, '#FFFFFF', 6, 2);
      sfxSell();
      return;
    }
    if (b) return;
    if (g.monsters.some((m) => cellAt(g, m.x, m.y) === i)) { if (!silent) sfxNope(); return; }
    const cost = COST[t];
    if (g.bucks < cost) {
      if (!silent) { pop(g, c + 0.5, r + 0.3, 'Need $' + cost, '#FF8A8A'); sfxNope(); }
      return;
    }
    g.bucks -= cost;
    g.blocks[i] = { kind: t, hp: HP[t], max: HP[t], flash: 0, cool: 0, pop: 0.3 };
    if (t !== 'spike') g.flowDirty = true;
    pop(g, c + 0.5, r + 0.2, '-$' + cost, '#FFD1D1');
    sfxPlace();
  };

  const painting = useRef<{ on: boolean; last: number }>({ on: false, last: -1 });

  const onDown = (e: React.PointerEvent) => {
    unlockAudio();
    const g = game.current;
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (g.phase === 'survive') {
      const m = monsterAt(e);
      if (m) {
        g.zaps++;
        g.shots.push({ x: m.x, y: m.y, tx: m.x, ty: m.y, target: m, life: 0.15, zap: true });
        burst(g, m.x, m.y, '#7DF9FF', 8, 3);
        sfxZap();
        hitMonster(g, m, 14 + g.wave * 1.5);
        g.monsters = g.monsters.filter((q) => q.hp > 0);
        painting.current = { on: false, last: -1 };
        force();
        return;
      }
    }
    const i = cellFromEvent(e);
    hover.current = i;
    painting.current = { on: true, last: i };
    applyTool(i);
    force();
  };
  const onMove = (e: React.PointerEvent) => {
    const i = cellFromEvent(e);
    hover.current = i;
    const p = painting.current;
    if (!p.on || i === p.last) return;
    p.last = i;
    applyTool(i, true);
    force();
  };
  const onUp = () => { painting.current.on = false; hover.current = -1; };

  const g = game.current;
  const blockCount = g.blocks.filter(Boolean).length;
  const damaged = g.blocks.some((b) => b && b.hp < b.max) || g.baseHp < BASE_HP;
  const missing = g.blocks.reduce((a, b) => a + (b ? b.max - b.hp : 0), 0) + (BASE_HP - g.baseHp) * 3;
  const repairCost = Math.max(5, Math.ceil(missing / 12));
  const monstersLeft = g.monsters.length + g.spawnQueue.length;
  const boss = g.monsters.find((m) => m.kind === 'boss');
  const diffName = g.diff === 'turbo' ? 'Turbo' : g.diff === 'hard' ? 'Hard' : 'Normal';

  const repairAll = () => {
    unlockAudio();
    if (!damaged || g.bucks < repairCost) { sfxNope(); return; }
    g.bucks -= repairCost;
    for (const b of g.blocks) if (b) b.hp = b.max;
    g.baseHp = BASE_HP;
    sfxRepair();
    force();
  };

  return (
    <div
      className={'bts phase-' + g.phase}
      data-testid="bts"
      data-phase={g.phase}
      data-wave={g.wave}
      data-bucks={g.bucks}
      data-base={Math.ceil(g.baseHp)}
      data-blocks={blockCount}
      data-monsters={g.monsters.length}
      data-left={monstersLeft}
      data-kills={g.kills}
      data-fired={g.shotsFired}
      data-zaps={g.zaps}
      data-tool={sel}
      data-cols={g.cols}
      data-rows={g.rows}
      data-speed={g.speedMul}
      data-survived={g.survived}
    >
      <div className="bts-top">
        <span className="bts-stat" data-testid="bts-base">❤️ {Math.ceil(g.baseHp)}</span>
        <span className="bts-stat" data-testid="bts-bucks">💰 {g.bucks}</span>
        <span className="bts-stat">Wave {g.phase === 'over' ? g.survived + 1 : g.wave}</span>
        <span className={'bts-stat status ' + g.phase} data-testid="bts-status">
          {g.phase === 'build' ? '🔨 Build ' + Math.ceil(Math.max(0, g.timer)) + 's' : g.phase === 'survive' ? '👾 Survive! ' + monstersLeft + ' left' : '💥 Base fallen'}
        </span>
        <button className="bts-btn small" data-testid="bts-speed" onClick={() => { unlockAudio(); g.speedMul = g.speedMul === 1 ? 2 : 1; force(); }}>{g.speedMul}×</button>
        {damaged && g.phase !== 'over' && (
          <button className="bts-btn small repair" data-testid="bts-repair" onClick={repairAll}>🔧 ${repairCost}</button>
        )}
        {g.phase === 'build' && (
          <button className="bts-btn go" data-testid="bts-start" onClick={() => { unlockAudio(); startWave(g); force(); }}>Start Wave!</button>
        )}
      </div>
      {boss && (
        <div className="bts-boss" data-testid="bts-boss">
          <span>👑 BOSS</span>
          <div><i style={{ width: Math.max(0, (boss.hp / boss.max) * 100) + '%' }} /></div>
        </div>
      )}
      <div className="bts-stage" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          data-testid="bts-canvas"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={() => { hover.current = -1; }}
        />
        <span className="bts-diff">{diffName}</span>
      </div>
      <div className="bts-palette" data-testid="bts-palette">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            className={'bts-tool' + (sel === t.id ? ' on' : '') + (t.id !== 'sell' && g.bucks < t.cost ? ' poor' : '')}
            data-testid={'bts-tool-' + t.id}
            onClick={() => { unlockAudio(); tool.current = t.id; setSel(t.id); force(); }}
          >
            <span className="bts-tool-icon">{t.icon}</span>
            <span className="bts-tool-name">{t.name}</span>
            <small>{t.id === 'sell' ? 'refund 70%' : '$' + t.cost + ' · ' + t.hp + ' HP'}</small>
          </button>
        ))}
      </div>
      {g.phase === 'over' && (
        <div className="bts-modal-back">
          <div className="bts-modal" data-testid="bts-over">
            <div className="bts-kicker">💥 Oh no!</div>
            <h2>Base Fallen!</h2>
            <div className="bts-summary">
              <span>🌊 Waves survived: <b>{g.survived}</b></span>
              <span>👾 Monsters defeated: <b>{g.kills}</b></span>
              <span>🏆 Best wave: <b>{Math.max(save.bestBuild, g.survived)}</b>{g.newBest ? ' ✨ NEW!' : ''}</span>
              <span>🪙 Locker coins earned: <b>{g.coinsEarned}</b></span>
            </div>
            <button className="bts-btn go big" data-testid="bts-again" onClick={() => { unlockAudio(); game.current = newGame(getDifficulty(), window.innerHeight > window.innerWidth); bestAtStart.current = save.bestBuild; force(); }}>🔨 Build Again</button>
          </div>
        </div>
      )}
    </div>
  );
}
