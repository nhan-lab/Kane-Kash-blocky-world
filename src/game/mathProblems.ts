// Problem generator for Sum Storm (adding and subtracting, about Grade 3 to 4). Pure functions so they can be unit checked.
export type MathLevel = 'warmup' | 'add' | 'sub' | 'mixed' | 'hard';
export type Op = '+' | '-';
export type Problem = { text: string; full: string; answer: number; tier: number; missing: boolean };
type Rng = () => number;

export const MATH_LEVELS: { id: MathLevel; name: string; hint: string; start: number; min: number; max: number }[] = [
  { id: 'warmup', name: 'Warm-up', hint: 'Add & subtract up to 20', start: 0, min: 0, max: 1 },
  { id: 'add', name: 'Add only', hint: 'Up to 3 digits', start: 1, min: 1, max: 5 },
  { id: 'sub', name: 'Subtract only', hint: 'Up to 3 digits', start: 1, min: 1, max: 5 },
  { id: 'mixed', name: 'Mixed', hint: 'Starts easy, grows', start: 1, min: 1, max: 6 },
  { id: 'hard', name: 'Hard', hint: 'Carry, borrow, missing', start: 3, min: 3, max: 6 },
];

/** Tier names shown in game. */
export const TIER_NAMES = ['Up to 10', 'Up to 20', '2-digit', 'Carry & borrow', '3-digit', 'Missing number', 'Master mix'];

const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const show = (op: Op) => (op === '+' ? '+' : '−');

function opFor(level: MathLevel, rng: Rng): Op {
  if (level === 'add') return '+';
  if (level === 'sub') return '-';
  return rng() < 0.5 ? '+' : '-';
}

/** True when column addition carries, or column subtraction borrows. */
export function regroups(a: number, b: number, op: Op): boolean {
  while (a > 0 || b > 0) {
    const x = a % 10;
    const y = b % 10;
    if (op === '+' ? x + y > 9 : x < y) return true;
    a = Math.floor(a / 10);
    b = Math.floor(b / 10);
  }
  return false;
}

/** Returns [a, b] for "a op b"; subtraction never goes below zero. */
function pair(tier: number, op: Op, rng: Rng): [number, number] {
  if (tier <= 1) {
    const top = tier <= 0 ? 10 : 20;
    if (op === '+') {
      const a = int(rng, 1, top - 1);
      return [a, int(rng, 1, Math.min(10, top - a))];
    }
    const a = int(rng, tier <= 0 ? 2 : 6, top);
    return [a, int(rng, 1, Math.min(10, a))];
  }
  const digits3 = tier === 4 || tier >= 6;
  const wantRegroup = tier === 3 || tier >= 6 ? true : tier === 4 ? rng() < 0.6 : false;
  for (let i = 0; i < 400; i++) {
    const a = digits3 ? int(rng, 100, 899) : int(rng, 11, 89);
    const b = digits3 ? int(rng, tier >= 6 ? 100 : 12, 699) : int(rng, 11, 79);
    if (op === '-' && b >= a) continue;
    if (op === '+' && a + b > (digits3 ? 999 : tier === 3 ? 160 : 99)) continue;
    if (regroups(a, b, op) !== wantRegroup) continue;
    return [a, b];
  }
  // Safe fallbacks that match each shape.
  if (digits3) return op === '+' ? [248, 175] : [524, 168];
  if (wantRegroup) return op === '+' ? [47, 35] : [62, 28];
  return op === '+' ? [42, 35] : [68, 25];
}

export function makeProblem(level: MathLevel, tier: number, rng: Rng = Math.random): Problem {
  const op = opFor(level, rng);
  const missing = tier === 5 || (tier >= 6 && rng() < 0.45);
  const base = tier === 5 ? 3 : tier >= 6 && missing ? (rng() < 0.5 ? 3 : 4) : tier;
  const [a, b] = pair(base, op, rng);
  const c = op === '+' ? a + b : a - b;
  const s = show(op);
  if (!missing) return { text: `${a} ${s} ${b}`, full: `${a} ${s} ${b} = ${c}`, answer: c, tier, missing };
  const hideFirst = rng() < 0.3;
  const full = `${a} ${s} ${b} = ${c}`;
  return hideFirst
    ? { text: `? ${s} ${b} = ${c}`, full, answer: a, tier, missing }
    : { text: `${a} ${s} ? = ${c}`, full, answer: b, tier, missing };
}

/** Boss blocks get a bigger, three-number problem. */
export function makeBossProblem(level: MathLevel, tier: number, rng: Rng = Math.random): Problem {
  const big = tier <= 1 ? 9 : tier <= 2 ? 30 : tier <= 4 ? 60 : 250;
  const small = tier <= 1 ? 2 : tier <= 4 ? 11 : 100;
  const ops: [Op, Op] = level === 'add' ? ['+', '+'] : level === 'sub' ? ['-', '-'] : rng() < 0.5 ? ['+', '-'] : ['-', '+'];
  const b = int(rng, small, big);
  const c = int(rng, small, big);
  let a = int(rng, small, big);
  // Make sure no step of the sum ever drops below zero.
  if (ops[0] === '-' && ops[1] === '-') a = b + c + int(rng, 0, big);
  else if (ops[0] === '-') a = b + int(rng, 0, big);
  else if (ops[1] === '-' && a + b < c) a = c + int(rng, 0, small);
  const mid = ops[0] === '+' ? a + b : a - b;
  const answer = ops[1] === '+' ? mid + c : mid - c;
  const text = `${a} ${show(ops[0])} ${b} ${show(ops[1])} ${c}`;
  return { text, full: `${text} = ${answer}`, answer, tier, missing: false };
}

/** The right answer plus near-miss wrong answers, shuffled. Never negative, never repeated. */
export function makeChoices(p: Problem, count: number, rng: Rng = Math.random): number[] {
  const a = p.answer;
  // Typical slips: off by one or two, a forgotten carry or borrow (10 or 100).
  const near = [a + 1, a - 1, a + 10, a - 10, a + 2, a - 2];
  if (a >= 100) near.push(a + 100, a - 100, a + 11, a - 9);
  if (a < 20) near.push(a + 3, a - 3);
  const pool = [...new Set(near)].filter((n) => n >= 0 && n !== a);
  const out = [a];
  while (out.length < count && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  for (let n = a + 3; out.length < count; n++) if (!out.includes(n)) out.push(n);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
