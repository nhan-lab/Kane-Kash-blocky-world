import { useCallback, useEffect, useRef, useState } from 'react';
import { MATH_LEVELS, TIER_NAMES, makeBossProblem, makeChoices, makeProblem, type MathLevel, type Problem } from '../game/mathProblems';
import { sfx, unlockAudio } from '../game/audio';
import { MATH_HAT, MATH_TRAIL } from '../game/catalog';
import { awardCoins, getDifficulty, getMode, getOverlay, getSave, recordMath, setOverlay, useSave } from '../game/store';

type Power = 'slow' | 'bomb' | 'shield';
type Block = { id: number; p: Problem; choices: number[]; lane: number; y: number; fall: number; hp: number; maxHp: number; frozen: number; hue: string };
type Bit = { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number };
type Beam = { x: number; y: number; life: number };
type Note = { x: number; y: number; life: number; text: string };

type Game = {
  level: MathLevel;
  phase: 'play' | 'over';
  wave: number;
  boss: boolean;
  toSpawn: number;
  spawnT: number;
  breakT: number;
  blocks: Block[];
  target: number;
  hearts: number;
  score: number;
  streak: number;
  bestStreak: number;
  correct: number;
  wrong: number;
  missed: number;
  tier: number;
  up: number;
  recent: boolean[];
  powers: Record<Power, number>;
  slowT: number;
  shield: boolean;
  lockT: number;
  msg: string;
  msgKind: '' | 'good' | 'bad' | 'info';
  msgT: number;
  typed: string;
  typedT: number;
  shake: number;
  time: number;
  coins: number;
  unlocked: string[];
  newBest: boolean;
  nextId: number;
  bits: Bit[];
  beams: Beam[];
  notes: Note[];
};

const HEARTS = 3;
const LEVEL_KEY = 'kk-sumstorm-level';
// Seconds a block takes to reach the base, by tier. Harder sums get more thinking time.
const FALL = [13, 13, 16, 20, 23, 24, 27];
const HUES = ['#FF2D8A', '#2F6BFF', '#B06BFF', '#19C6D8', '#FF7A32'];
const POWER_INFO: Record<Power, { icon: string; name: string; key: string }> = {
  slow: { icon: '🐢', name: 'Slow', key: 'Z' },
  bomb: { icon: '💣', name: 'Bomb', key: 'X' },
  shield: { icon: '🛡️', name: 'Shield', key: 'C' },
};

declare global {
  interface Window {
    __math?: () => unknown;
  }
}

function speedScale() {
  const d = getDifficulty();
  return d === 'turbo' ? 1.3 : d === 'hard' ? 1.15 : 1;
}

function savedLevel(): MathLevel {
  try {
    const v = localStorage.getItem(LEVEL_KEY);
    if (MATH_LEVELS.some((l) => l.id === v)) return v as MathLevel;
  } catch {
    /* storage can be blocked */
  }
  return 'mixed';
}

function newGame(level: MathLevel): Game {
  const info = MATH_LEVELS.find((l) => l.id === level)!;
  const g: Game = {
    level, phase: 'play', wave: 0, boss: false, toSpawn: 0, spawnT: 0, breakT: 0, blocks: [], target: 0,
    hearts: HEARTS, score: 0, streak: 0, bestStreak: 0, correct: 0, wrong: 0, missed: 0,
    tier: info.start, up: 0, recent: [], powers: { slow: 1, bomb: 1, shield: 0 }, slowT: 0, shield: false,
    lockT: 0, msg: '', msgKind: '', msgT: 0, typed: '', typedT: 0, shake: 0, time: 0, coins: 0, unlocked: [],
    newBest: false, nextId: 1, bits: [], beams: [], notes: [],
  };
  nextWave(g);
  return g;
}

function say(g: Game, msg: string, kind: Game['msgKind'], secs = 1.6) {
  g.msg = msg;
  g.msgKind = kind;
  g.msgT = secs;
}

function nextWave(g: Game) {
  g.wave += 1;
  g.boss = g.wave % 3 === 0;
  g.toSpawn = g.boss ? 1 : Math.min(9, 3 + g.wave);
  g.spawnT = 1.1;
  say(g, g.boss ? `👾 Boss wave ${g.wave}!` : `Wave ${g.wave}`, 'info', 1.6);
}

function maxOnScreen(g: Game) {
  if (g.wave === 1) return 1;
  return g.tier >= 3 || g.wave < 5 ? 2 : 3;
}

function fallTime(g: Game) {
  const wave = Math.max(0.72, 1 - (g.wave - 1) * 0.025);
  return (FALL[g.tier] * wave) / speedScale();
}

function spawn(g: Game) {
  const p = g.boss ? makeBossProblem(g.level, g.tier) : makeProblem(g.level, g.tier);
  const used = g.blocks.map((b) => b.lane);
  const free = [0, 1, 2].filter((l) => !used.includes(l));
  const lane = g.boss ? 1 : free[Math.floor(Math.random() * free.length)] ?? 1;
  const hp = g.boss ? 3 : 1;
  g.blocks.push({
    id: g.nextId++, p, choices: makeChoices(p, g.level === 'warmup' ? 3 : 4), lane, y: 0,
    fall: fallTime(g) * (g.boss ? 2.4 : 1), hp, maxHp: hp, frozen: 0, hue: g.boss ? '#17171F' : HUES[g.nextId % HUES.length],
  });
}

function reproblem(g: Game, b: Block) {
  b.p = b.maxHp > 1 ? makeBossProblem(g.level, g.tier) : makeProblem(g.level, g.tier);
  b.choices = makeChoices(b.p, g.level === 'warmup' ? 3 : 4);
}

/** The block the answer buttons belong to: the one tapped, otherwise the lowest. */
function targetOf(g: Game): Block | undefined {
  return g.blocks.find((b) => b.id === g.target) ?? g.blocks.reduce<Block | undefined>((low, b) => (!low || b.y > low.y ? b : low), undefined);
}

function adapt(g: Game, ok: boolean) {
  const info = MATH_LEVELS.find((l) => l.id === g.level)!;
  g.recent = [...g.recent, ok].slice(-4);
  if (ok) {
    g.up += 1;
    if (g.up >= 4 && g.tier < info.max) {
      g.tier += 1;
      g.up = 0;
      g.recent = [];
      say(g, `⬆️ Level up: ${TIER_NAMES[g.tier]}`, 'good', 1.6);
    }
    return;
  }
  g.up = 0;
  if (g.recent.filter((r) => !r).length >= 2 && g.tier > info.min) {
    g.tier -= 1;
    g.recent = [];
  }
}

function burst(g: Game, x: number, y: number, color: string, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 0.08 + Math.random() * 0.4;
    g.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.15, life: 0.5 + Math.random() * 0.4, color: i % 3 === 0 ? '#FFC93C' : color, size: 4 + Math.random() * 7 });
  }
}

/** Horizontal position (0..1) of a lane. */
const laneX = (lane: number) => [0.19, 0.5, 0.81][lane];

function payCoins(g: Game) {
  if (g.coins > 0) awardCoins(g.coins);
  g.coins = 0;
}

function record(g: Game, correct: number) {
  const got = recordMath(correct, g.score, g.bestStreak);
  if (got.newBest) g.newBest = true;
  for (const name of got.unlocked) {
    g.unlocked.push(name);
    say(g, `🎉 Kane unlocked the ${name}!`, 'good', 2.6);
    sfx.fanfare();
  }
}

function waveCheck(g: Game) {
  if (g.toSpawn > 0 || g.blocks.length || g.breakT > 0 || g.phase !== 'play') return;
  g.coins += g.boss ? 5 : 2;
  g.score += g.wave * 20;
  payCoins(g);
  record(g, 0);
  g.breakT = 1.7;
  sfx.checkpoint();
}

function destroy(g: Game, b: Block) {
  burst(g, laneX(b.lane), b.y, b.hue === '#17171F' ? '#FF2D8A' : b.hue, b.maxHp > 1 ? 70 : 26);
  g.blocks = g.blocks.filter((o) => o !== b);
  if (g.target === b.id) g.target = 0;
}

function hit(g: Game, b: Block) {
  g.correct += 1;
  g.streak += 1;
  g.bestStreak = Math.max(g.bestStreak, g.streak);
  const combo = Math.min(5, 1 + Math.floor(g.streak / 3));
  const points = (10 + g.tier * 5 + Math.round((1 - b.y) * 10)) * combo;
  g.score += points;
  g.coins += 1;
  g.beams.push({ x: laneX(b.lane), y: b.y, life: 0.22 });
  g.notes.push({ x: laneX(b.lane), y: b.y, life: 0.9, text: combo > 1 ? `+${points}  x${combo}` : `+${points}` });
  sfx.zap();
  adapt(g, true);
  b.hp -= 1;
  if (b.hp <= 0) {
    if (b.maxHp > 1) {
      g.score += 100;
      sfx.fanfare();
      say(g, '💥 Boss down! +100', 'good', 1.8);
    } else {
      sfx.boom();
    }
    destroy(g, b);
  } else {
    burst(g, laneX(b.lane), b.y, '#FF2D8A', 18);
    reproblem(g, b);
    b.y = Math.max(0, b.y - 0.14);
  }
  if (g.streak % 5 === 0) {
    const kinds: Power[] = ['slow', 'bomb', 'shield'];
    const k = kinds[(g.streak / 5 - 1 + g.wave) % 3];
    g.powers[k] = Math.min(3, g.powers[k] + 1);
    sfx.power();
    say(g, `🔥 ${g.streak} in a row! You got a ${POWER_INFO[k].name}`, 'good', 1.8);
  }
  record(g, 1);
  waveCheck(g);
}

// A wrong answer never costs a heart: show the right one, freeze the block and give a fresh sum.
function miss(g: Game, b: Block) {
  g.wrong += 1;
  g.streak = 0;
  g.shake = 0.25;
  g.lockT = 1.1;
  say(g, `Almost! ${b.p.full}`, 'bad', 2.6);
  sfx.nope();
  adapt(g, false);
  b.frozen = 2.6;
  b.y = Math.max(0, b.y - 0.1);
  reproblem(g, b);
}

function answer(g: Game, value: number, typed: boolean) {
  if (g.phase !== 'play' || g.lockT > 0) return;
  let b = targetOf(g);
  if (!b) return;
  // Typed answers can zap any block on screen that they solve.
  if (typed && b.p.answer !== value) b = g.blocks.find((o) => o.p.answer === value) ?? b;
  if (b.p.answer === value) hit(g, b);
  else miss(g, b);
}

function usePower(g: Game, k: Power) {
  if (g.phase !== 'play' || g.powers[k] <= 0) return;
  if (k === 'slow') {
    if (g.slowT > 0) return;
    g.slowT = 8;
    say(g, '🐢 Slow time!', 'info');
    sfx.whoosh();
  } else if (k === 'shield') {
    if (g.shield) return;
    g.shield = true;
    say(g, '🛡️ Shield up!', 'info');
    sfx.power();
  } else {
    if (!g.blocks.length) return;
    say(g, '💣 Boom!', 'info');
    sfx.boom();
    g.shake = 0.4;
    for (const b of [...g.blocks]) {
      if (b.maxHp > 1) {
        // A bomb knocks the boss back and takes one hit off, but you still have to finish it.
        b.y = 0;
        if (b.hp > 1) {
          b.hp -= 1;
          reproblem(g, b);
        }
        burst(g, laneX(b.lane), 0.15, '#FF2D8A', 30);
      } else destroy(g, b);
    }
  }
  g.powers[k] -= 1;
  waveCheck(g);
}

function step(g: Game, dt: number) {
  g.time += dt;
  g.msgT = Math.max(0, g.msgT - dt);
  g.lockT = Math.max(0, g.lockT - dt);
  g.shake = Math.max(0, g.shake - dt);
  g.slowT = Math.max(0, g.slowT - dt);
  if (g.typed && (g.typedT -= dt) <= 0) g.typed = '';
  for (const b of g.bits) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vy += 0.6 * dt;
    b.life -= dt;
  }
  g.bits = g.bits.filter((b) => b.life > 0);
  g.beams = g.beams.filter((b) => (b.life -= dt) > 0);
  g.notes = g.notes.filter((n) => (n.life -= dt) > 0);
  if (g.phase !== 'play') return;

  if (g.breakT > 0) {
    g.breakT -= dt;
    if (g.breakT <= 0) nextWave(g);
    return;
  }
  const slow = g.slowT > 0 ? 0.4 : 1;
  if (g.toSpawn > 0) {
    g.spawnT -= dt * slow;
    // Never leave the sky empty for long.
    if (!g.blocks.length) g.spawnT = Math.min(g.spawnT, 0.6);
    if (g.spawnT <= 0 && g.blocks.length < maxOnScreen(g)) {
      spawn(g);
      g.toSpawn -= 1;
      g.spawnT = fallTime(g) / maxOnScreen(g);
    }
  }
  for (const b of [...g.blocks]) {
    if (b.frozen > 0) {
      b.frozen -= dt;
      continue;
    }
    b.y += (dt * slow) / b.fall;
    if (b.y < 1) continue;
    if (g.shield) {
      g.shield = false;
      say(g, `🛡️ Shield saved you! ${b.p.full}`, 'info', 2.6);
      sfx.bonk();
    } else {
      g.hearts -= 1;
      g.missed += 1;
      g.streak = 0;
      g.shake = 0.4;
      say(g, `💔 It was ${b.p.full}`, 'bad', 2.8);
      sfx.hurt();
      adapt(g, false);
    }
    if (b.maxHp > 1 && g.hearts > 0) {
      b.y = 0;
      reproblem(g, b);
    } else {
      burst(g, laneX(b.lane), 0.98, '#FF4D1A', 30);
      destroy(g, b);
    }
    // Give a moment to recover: push everything else back up.
    for (const o of g.blocks) o.y = Math.min(o.y, 0.6);
    if (g.hearts <= 0) {
      g.phase = 'over';
      g.blocks = [];
      payCoins(g);
      record(g, 0);
      return;
    }
  }
  waveCheck(g);
}

/* ---------- drawing ---------- */

function box(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, line = 3) {
  c.fillStyle = fill;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = '#101018';
    c.strokeRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
}

function drawKane(c: CanvasRenderingContext2D, x: number, floor: number, u: number) {
  const look = getSave().looks.kane;
  box(c, x - 0.34 * u, floor - 0.55 * u, 0.28 * u, 0.55 * u, look.pants, 2);
  box(c, x + 0.06 * u, floor - 0.55 * u, 0.28 * u, 0.55 * u, look.pants, 2);
  box(c, x - 0.42 * u, floor - 1.2 * u, 0.84 * u, 0.66 * u, look.shirt, 2);
  box(c, x - 0.1 * u, floor - 1.2 * u, 0.2 * u, 0.66 * u, look.accent, 0);
  const head = floor - 1.86 * u;
  box(c, x - 0.33 * u, head, 0.66 * u, 0.66 * u, look.skin, 2);
  box(c, x - 0.2 * u, head + 0.24 * u, 0.1 * u, 0.12 * u, '#101018', 0);
  box(c, x + 0.1 * u, head + 0.24 * u, 0.1 * u, 0.12 * u, '#101018', 0);
  box(c, x - 0.14 * u, head + 0.48 * u, 0.28 * u, 0.06 * u, '#101018', 0);
  if (look.hat === MATH_HAT) {
    box(c, x - 0.4 * u, head + 0.16 * u, 0.8 * u, 0.24 * u, '#19E6FF', 2);
    box(c, x - 0.4 * u, head - 0.12 * u, 0.8 * u, 0.16 * u, '#FF2D8A', 2);
  } else if (look.hat === 'crown') {
    box(c, x - 0.33 * u, head - 0.14 * u, 0.66 * u, 0.16 * u, '#FFC93C', 2);
    for (const k of [-0.3, -0.06, 0.18]) box(c, x + k * u, head - 0.3 * u, 0.12 * u, 0.18 * u, '#FFC93C', 2);
  } else if (look.hat !== 'none') {
    box(c, x - 0.36 * u, head - 0.14 * u, 0.72 * u, 0.2 * u, look.accent, 2);
  } else {
    box(c, x - 0.33 * u, head, 0.66 * u, 0.14 * u, '#4A2E1A', 0);
  }
  // blaster
  box(c, x + 0.4 * u, floor - 1.12 * u, 0.22 * u, 0.5 * u, '#FF2D8A', 2);
  box(c, x + 0.45 * u, floor - 1.34 * u, 0.12 * u, 0.24 * u, '#19E6FF', 2);
}

function draw(c: CanvasRenderingContext2D, g: Game, w: number, h: number) {
  const narrow = w < 560;
  const u = Math.max(22, Math.min(46, h * 0.11));
  const floor = h - Math.max(14, h * 0.06);
  c.save();
  if (g.shake > 0) c.translate((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0B0B1E');
  sky.addColorStop(1, g.boss ? '#6B1450' : '#1A3FCC');
  c.fillStyle = sky;
  c.fillRect(-10, -10, w + 20, h + 20);
  for (let i = 0; i < 46; i++) {
    const sx = (i * 137.5) % w;
    const sy = (i * 71.3 + g.time * (6 + (i % 3) * 5)) % h;
    c.fillStyle = i % 5 === 0 ? '#FF9CCF' : 'rgba(247,248,255,0.55)';
    c.fillRect(sx, sy, 3, 3);
  }
  // base: a row of blocks
  const bw = w / 14;
  for (let i = 0; i < 14; i++) box(c, i * bw, floor, bw, h - floor + 6, i % 2 ? '#2F6BFF' : '#FF2D8A', 2);
  if (g.shield) {
    c.fillStyle = 'rgba(25,230,255,0.28)';
    c.fillRect(0, floor - 14, w, 14);
    c.fillStyle = '#19E6FF';
    c.fillRect(0, floor - 16, w, 4);
  }
  const kx = w / 2;
  drawKane(c, kx, floor, u);

  const target = targetOf(g);
  const top = 6;
  const travel = floor - u * 2.3 - top;
  const fontSize = Math.round(Math.max(16, Math.min(30, narrow ? w / 19 : h * 0.075)));
  for (const beam of g.beams) {
    c.strokeStyle = '#19E6FF';
    c.lineWidth = 4 + beam.life * 40;
    c.beginPath();
    c.moveTo(kx + u * 0.5, floor - u * 1.3);
    c.lineTo(beam.x * w, top + beam.y * travel + u);
    c.stroke();
  }
  // draw the target last so its sum is never covered
  const order = [...g.blocks].sort((a) => (a === target ? 1 : -1));
  for (const b of order) {
    const boss = b.maxHp > 1;
    const size = Math.min(u * (boss ? 2 : 1.2), w / 5);
    const cx = laneX(b.lane) * w;
    const y = top + b.y * travel;
    box(c, cx - size / 2, y, size, size, b.hue);
    box(c, cx - size / 2 - size * 0.14, y + size * 0.3, size * 0.14, size * 0.3, b.hue, 2);
    box(c, cx + size / 2, y + size * 0.3, size * 0.14, size * 0.3, b.hue, 2);
    for (const side of [-1, 1]) {
      box(c, cx + side * size * 0.22 - size * 0.11, y + size * 0.2, size * 0.22, size * 0.22, '#F7F8FF', 2);
      box(c, cx + side * size * 0.22 - size * 0.04, y + size * 0.27, size * 0.09, size * 0.1, '#101018', 0);
    }
    box(c, cx - size * 0.24, y + size * 0.66, size * 0.48, size * 0.12, '#101018', 0);
    if (b.frozen > 0) box(c, cx - size / 2, y, size, size, 'rgba(160,230,255,0.45)', 2);
    if (boss) for (let i = 0; i < b.maxHp; i++) box(c, cx - size / 2 + (i * size) / b.maxHp, y - 9, size / b.maxHp - 3, 7, i < b.hp ? '#3ECF6E' : '#444', 2);
    c.font = `800 ${boss ? fontSize + 3 : fontSize}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const tw = c.measureText(b.p.text).width + 16;
    const lx = Math.max(tw / 2 + 3, Math.min(w - tw / 2 - 3, cx));
    const ly = y + size + fontSize * 0.75;
    box(c, lx - tw / 2, ly - fontSize * 0.72, tw, fontSize * 1.44, b === target ? '#FFC93C' : '#F7F8FF');
    c.fillStyle = '#101018';
    c.fillText(b.p.text, lx, ly + 1);
  }
  for (const bit of g.bits) box(c, bit.x * w, top + bit.y * travel, bit.size, bit.size, bit.color, 0);
  c.font = `900 ${fontSize}px system-ui, sans-serif`;
  c.textAlign = 'center';
  for (const n of g.notes) {
    c.fillStyle = '#FFC93C';
    c.fillText(n.text, n.x * w, top + n.y * travel - (0.9 - n.life) * 40);
  }
  c.restore();
}

/* ---------- component ---------- */

export function SumStorm() {
  const save = useSave();
  const [level, setLevel] = useState<MathLevel>(savedLevel);
  const [playing, setPlaying] = useState(false);
  const [, setFrame] = useState(0);
  const game = useRef<Game | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const refresh = useCallback(() => setFrame((n) => n + 1), []);
  const paused = () => getOverlay() !== 'none' || getMode() !== 'math';

  const start = (next: MathLevel) => {
    unlockAudio();
    sfx.click();
    setLevel(next);
    try {
      localStorage.setItem(LEVEL_KEY, next);
    } catch {
      /* storage can be blocked */
    }
    if (game.current) payCoins(game.current);
    game.current = newGame(next);
    setPlaying(true);
    refresh();
  };

  const act = useCallback((fn: (g: Game) => void) => {
    const g = game.current;
    if (!g || paused()) return;
    unlockAudio();
    fn(g);
    refresh();
  }, [refresh]);

  useEffect(() => {
    window.__math = () => {
      const g = game.current;
      if (!g) return null;
      const t = targetOf(g);
      return { ...g, bits: g.bits.length, target: t ? { id: t.id, text: t.p.text, answer: t.p.answer, choices: t.choices } : null };
    };
    return () => {
      // Leaving mid-game still pays the coins already earned.
      if (game.current) payCoins(game.current);
      delete window.__math;
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let ui = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = game.current;
      const el = canvas.current;
      if (!g || !el) return;
      if (!paused()) step(g, dt);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      const c = el.getContext('2d');
      if (!c || !w || !h) return;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(c, g, w, h);
      if (now - ui > 90) {
        ui = now;
        refresh();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, refresh]);

  // Desktop: type the number and press Enter. Z, X, C use power-ups.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const g = game.current;
      if (!g || g.phase !== 'play' || paused() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        act((s) => {
          s.typed = (s.typed + e.key).slice(0, 4);
          s.typedT = 6;
        });
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        act((s) => (s.typed = s.typed.slice(0, -1)));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        act((s) => {
          if (!s.typed || s.lockT > 0) return;
          const value = Number(s.typed);
          s.typed = '';
          answer(s, value, true);
        });
      } else {
        const power = (Object.keys(POWER_INFO) as Power[]).find((k) => POWER_INFO[k].key === e.key.toUpperCase());
        if (power) act((s) => usePower(s, power));
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [act]);

  const tapField = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    act((g) => {
      // tap a falling block to aim at it
      const near = g.blocks
        .map((b) => ({ b, d: Math.hypot(laneX(b.lane) - x, (b.y * 0.72 + 0.1 - y) * 0.8) }))
        .sort((p, q) => p.d - q.d)[0];
      if (near && near.d < 0.2) g.target = near.b.id;
    });
  };

  const g = game.current;

  if (!playing || !g) {
    return (
      <div className="storm storm-menu storm-scroll" data-testid="storm-menu">
        <div className="storm-card">
          <p className="storm-kicker">Kane's</p>
          <h2>⚡ Sum Storm ⚡</h2>
          <p>Zap the falling blocks before they hit your base. Pick the answer, or type it and press Enter.</p>
          <div className="storm-levels">
            {MATH_LEVELS.map((l) => (
              <button key={l.id} className={level === l.id ? 'storm-level on' : 'storm-level'} onClick={() => start(l.id)} data-testid={`storm-level-${l.id}`}>
                <b>{l.name}</b>
                <small>{l.hint}</small>
              </button>
            ))}
          </div>
          <p className="storm-small">🏆 Best {save.mathBest} · 🔥 Best streak {save.mathStreak} · ✅ {save.mathCorrect} solved</p>
          <p className="storm-small">
            {save.hats.includes(MATH_HAT) ? '🥽 Zap Visor unlocked!' : `🥽 Zap Visor: ${Math.min(50, save.mathCorrect)}/50 solved`}
            {' · '}
            {save.trails.includes(MATH_TRAIL) ? '⚡ Lightning Trail unlocked!' : '⚡ Lightning Trail: score 2000 in one game'}
          </p>
        </div>
      </div>
    );
  }

  const t = targetOf(g);
  const attempts = g.correct + g.wrong + g.missed;
  const combo = Math.min(5, 1 + Math.floor(g.streak / 3));

  return (
    <div className="storm" data-testid="storm">
      <div className="storm-top">
        <span className="storm-stat" aria-label={`${g.hearts} hearts`} data-testid="storm-hearts">{'❤️'.repeat(Math.max(0, g.hearts))}{'🖤'.repeat(HEARTS - Math.max(0, g.hearts))}</span>
        <span className="storm-stat">⭐ {g.score}</span>
        <span className="storm-stat">🌊 {g.wave}</span>
        <span className={g.streak >= 3 ? 'storm-stat hot' : 'storm-stat'}>🔥 {g.streak}{combo > 1 ? ` x${combo}` : ''}</span>
      </div>
      <div className="storm-field">
        <canvas ref={canvas} onPointerDown={tapField} />
        {g.msgT > 0 && g.phase === 'play' && <div className={`storm-msg ${g.msgKind}`} data-testid="storm-msg">{g.msg}</div>}
      </div>
      <div className="storm-ask" data-testid="storm-ask">
        {t ? <b>{t.p.missing ? t.p.text : `${t.p.text} = ?`}</b> : <b>Get ready…</b>}
        <span>{g.typed ? `Typing: ${g.typed} ⏎` : TIER_NAMES[g.tier]}</span>
      </div>
      <div className={t && t.choices.length === 3 ? 'storm-answers three' : 'storm-answers'}>
        {(t ? t.choices : ['', '', '', '']).map((n, i) => (
          <button key={`${t?.id}-${i}-${n}`} disabled={!t || g.lockT > 0} onPointerDown={(e) => { e.preventDefault(); if (t) act((s) => { if (targetOf(s)?.id === t.id) answer(s, n as number, false); }); }} data-testid="storm-answer">
            {n}
          </button>
        ))}
      </div>
      <div className="storm-powers">
        {(Object.keys(POWER_INFO) as Power[]).map((k) => (
          <button key={k} disabled={g.powers[k] <= 0} className={(k === 'slow' && g.slowT > 0) || (k === 'shield' && g.shield) ? 'on' : ''} onPointerDown={(e) => { e.preventDefault(); act((s) => usePower(s, k)); }} data-testid={`power-${k}`}>
            {POWER_INFO[k].icon} {POWER_INFO[k].name} <i>{g.powers[k]}</i>
          </button>
        ))}
      </div>
      {g.phase === 'over' && (
        <div className="storm-over storm-scroll" data-testid="storm-over">
          <div className="storm-card">
            <h2>{g.newBest ? '🏆 New best score!' : 'Great fight, Kane!'}</h2>
            <p className="storm-score">{g.score}</p>
            <div className="storm-facts">
              <span><b>{g.correct}</b>correct</span>
              <span><b>{g.bestStreak}</b>best streak</span>
              <span><b>{attempts ? Math.round((g.correct / attempts) * 100) : 0}%</b>accuracy</span>
              <span><b>{g.wave}</b>wave</span>
            </div>
            {g.unlocked.map((n) => <p key={n} className="storm-small">🎉 Unlocked: {n}! Kane is wearing it.</p>)}
            <div className="storm-actions">
            <button className="btn xl blue" onClick={() => start(level)} data-testid="storm-again">Try again</button>
            <button className="btn xl pink" onClick={() => { sfx.click(); setPlaying(false); game.current = null; }} data-testid="storm-change">Change level</button>
            <button className="btn xl" onClick={() => { sfx.click(); setOverlay('quick'); }}>Games</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
