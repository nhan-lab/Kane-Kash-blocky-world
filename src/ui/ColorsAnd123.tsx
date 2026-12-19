import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { audioContext, holdMusic, isMuted, unlockAudio } from '../game/audio';
import { addCoins, addToddlerStar, getOverlay, useSave } from '../game/store';

type Kind = 'colors' | 'numbers' | 'count' | 'train' | 'howmany' | 'feed';
type ColorDef = { id: string; name: string; hex: string; dark: string };

const COLORS: ColorDef[] = [
  { id: 'red', name: 'Red', hex: '#FF3B3B', dark: '#C41E1E' },
  { id: 'blue', name: 'Blue', hex: '#2F7BFF', dark: '#1B4FC4' },
  { id: 'yellow', name: 'Yellow', hex: '#FFD93B', dark: '#D9A400' },
  { id: 'green', name: 'Green', hex: '#3DDC64', dark: '#1E9E40' },
  { id: 'orange', name: 'Orange', hex: '#FF9A2E', dark: '#D96F0A' },
  { id: 'purple', name: 'Purple', hex: '#A55CFF', dark: '#7130C9' },
  { id: 'pink', name: 'Pink', hex: '#FF6BC1', dark: '#D63C98' },
];

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const ICONS = ['⭐', '❤️', '🚀', '🦆', '🍎', '🎈'];
const SHAPES = ['⭐', '🎈', '❤️', '🟦'] as const;
const SHAPE_CLASS: Record<string, string> = { '⭐': 'star', '🎈': 'balloon', '❤️': 'heart', '🟦': 'buddy' };
const SHAPE_WORD: Record<string, string> = { '⭐': 'star', '🎈': 'balloon', '❤️': 'heart', '🟦': 'buddy' };

const PRAISE = ['Yay', 'Great job', 'Awesome', 'Super', 'Woohoo', 'You did it'];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const colorById = (id: string) => COLORS.find((c) => c.id === id) ?? COLORS[0];

/* ---------------- speech ---------------- */

let speakSeq = 0;

function speak(text: string, delay = 0) {
  if (isMuted()) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const seq = ++speakSeq;
  const go = () => {
    if (seq !== speakSeq || isMuted()) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.95;
      u.pitch = 1.1;
      u.lang = 'en-US';
      window.speechSynthesis.speak(u);
    } catch {
      /* speech unavailable */
    }
  };
  if (delay > 0) window.setTimeout(go, delay);
  else go();
}

function stopSpeaking() {
  speakSeq += 1;
  try {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

/* ---------------- sounds ---------------- */

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function chime(note: number, at = 0, dur = 0.5, gain = 0.18) {
  if (isMuted()) return;
  try {
    const c = audioContext();
    if (c.state !== 'running') return;
    const t = c.currentTime + at;
    const f = midi(note);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const o2 = c.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = f * 3;
    const g2 = c.createGain();
    g2.gain.value = 0.18;
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(c.destination);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  } catch {
    /* audio unavailable */
  }
}

function sfxHappy() {
  [72, 76, 79, 84].forEach((n, i) => chime(n, i * 0.08, 0.5));
}
function sfxCount(step: number) {
  chime(67 + Math.min(step, 10) * 2, 0, 0.4, 0.2);
}
function sfxBoing() {
  if (isMuted()) return;
  try {
    const c = audioContext();
    if (c.state !== 'running') return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.12);
    o.frequency.exponentialRampToValueAtTime(180, t + 0.32);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + 0.4);
  } catch {
    /* ignore */
  }
}
function sfxFanfare() {
  [72, 72, 76, 79, 84, 79, 84].forEach((n, i) => chime(n, i * 0.11, 0.45, 0.2));
}
function sfxHorn() {
  if (isMuted()) return;
  try {
    const c = audioContext();
    if (c.state !== 'running') return;
    const t = c.currentTime;
    [0, 0.45].forEach((off, k) => {
      [220, 277, 330].forEach((f) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sawtooth';
        o.frequency.value = f * (k ? 1.0 : 1.0);
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        g.gain.setValueAtTime(0.0001, t + off);
        g.gain.exponentialRampToValueAtTime(0.05, t + off + 0.04);
        g.gain.setValueAtTime(0.05, t + off + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + off + (k ? 0.6 : 0.35));
        o.connect(lp);
        lp.connect(g);
        g.connect(c.destination);
        o.start(t + off);
        o.stop(t + off + 0.7);
      });
    });
  } catch {
    /* ignore */
  }
}
function sfxChomp(step: number) {
  if (isMuted()) return;
  try {
    const c = audioContext();
    if (c.state !== 'running') return;
    const t = c.currentTime;
    for (let k = 0; k < 2; k++) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      const base = 260 + Math.min(step, 8) * 25;
      o.frequency.setValueAtTime(base * 1.6, t + k * 0.13);
      o.frequency.exponentialRampToValueAtTime(base * 0.6, t + k * 0.13 + 0.1);
      g.gain.setValueAtTime(0.0001, t + k * 0.13);
      g.gain.exponentialRampToValueAtTime(0.16, t + k * 0.13 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.13 + 0.11);
      o.connect(g);
      g.connect(c.destination);
      o.start(t + k * 0.13);
      o.stop(t + k * 0.13 + 0.13);
    }
  } catch {
    /* ignore */
  }
}
function sfxPop() {
  chime(88, 0, 0.18, 0.1);
}

/* ---------------- rounds ---------------- */

type Choice = { key: string; color?: string; num?: number };
type Item = { key: string; color: string; shape: string; popped: boolean };

type Round = {
  id: number;
  kind: Kind;
  targetColor: string;
  targetNum: number;
  icon: string;
  choices: Choice[];
  items: Item[];
  shape: string;
  prompt: string;
  spoken: string;
  popped: number;
  done: boolean;
  // train
  trainLen: number;
  trainNext: number;
  trainCars: number[];
  // how many
  howCount: number;
  howIcon: string;
  howName: string;
  howPlural: string;
  howTapped: number[];
  howChoices: number[];
  // feed
  feedTarget: number;
  feedEaten: number;
  snack: string;
  snackOne: string;
  snackMany: string;
  monster: string;
};

const HOW_ITEMS = [
  { icon: '🐥', one: 'duck', many: 'ducks' },
  { icon: '🦕', one: 'dino', many: 'dinos' },
  { icon: '🚀', one: 'rocket', many: 'rockets' },
  { icon: '🐶', one: 'puppy', many: 'puppies' },
  { icon: '🍓', one: 'strawberry', many: 'strawberries' },
  { icon: '⭐', one: 'star', many: 'stars' },
];
const SNACKS = [
  { icon: '🍎', one: 'apple', many: 'apples' },
  { icon: '🧁', one: 'cupcake', many: 'cupcakes' },
  { icon: '🍪', one: 'cookie', many: 'cookies' },
  { icon: '🍓', one: 'strawberry', many: 'strawberries' },
  { icon: '🍌', one: 'banana', many: 'bananas' },
  { icon: '🍩', one: 'donut', many: 'donuts' },
];
const MONSTERS = ['#7ED957', '#B58CFF', '#5CC8FF', '#FF9F5A', '#FF7FB6'];

const EXTRA_DEFAULTS = {
  trainLen: 0, trainNext: 1, trainCars: [] as number[],
  howCount: 0, howIcon: '', howName: '', howPlural: '', howTapped: [] as number[], howChoices: [] as number[],
  feedTarget: 0, feedEaten: 0, snack: '', snackOne: '', snackMany: '', monster: MONSTERS[0],
};

let roundSeq = 1;

function makeRound(kind: Kind, stars: number): Round {
  const id = roundSeq++;
  if (kind === 'colors') {
    const n = stars < 3 ? 3 : stars < 7 ? 4 : stars < 12 ? 5 : 6;
    const target = pick(COLORS);
    const others = shuffle(COLORS.filter((c) => c.id !== target.id)).slice(0, n - 1);
    const choices = shuffle([target, ...others]).map((c) => ({ key: c.id, color: c.id }));
    const say = Math.random() < 0.5 ? 'Tap' : 'Find';
    return {
      ...EXTRA_DEFAULTS,
      id, kind, targetColor: target.id, targetNum: 0, icon: '', choices, items: [], shape: pick(SHAPES),
      prompt: say + ' ' + target.name.toUpperCase() + '!', spoken: say + ' ' + target.name + '!', popped: 0, done: false,
    };
  }
  if (kind === 'numbers') {
    const max = stars < 4 ? 5 : 10;
    const n = max === 5 ? 3 : 4;
    const target = 1 + Math.floor(Math.random() * max);
    const pool = shuffle(Array.from({ length: max }, (_, i) => i + 1).filter((x) => x !== target)).slice(0, n - 1);
    const choices = shuffle([target, ...pool]).map((x) => ({ key: String(x), num: x }));
    return {
      ...EXTRA_DEFAULTS,
      id, kind, targetColor: '', targetNum: target, icon: pick(ICONS), choices, items: [], shape: '',
      prompt: 'Find number ' + target + '!', spoken: 'Find number ' + target + '!', popped: 0, done: false,
    };
  }
  if (kind === 'train') {
    const len = stars < 2 ? 3 : stars < 5 ? 4 : stars < 9 ? 5 : stars < 14 ? 6 : stars < 20 ? 7 : 8;
    const nums = Array.from({ length: len }, (_, i) => i + 1);
    let cars = shuffle(nums);
    if (cars.every((v, i) => v === i + 1)) cars = shuffle(nums);
    const seq = nums.join(', ');
    return {
      ...EXTRA_DEFAULTS,
      id, kind, targetColor: '', targetNum: len, icon: '', choices: [], items: [], shape: '',
      prompt: 'Tap ' + seq + ' in order!', spoken: 'Tap ' + nums.map((n) => WORDS[n]).join(', ') + ', in order!',
      popped: 0, done: false, trainLen: len, trainNext: 1, trainCars: cars,
    };
  }
  if (kind === 'howmany') {
    const max = stars < 4 ? 5 : stars < 10 ? 7 : 10;
    const count = 1 + Math.floor(Math.random() * max);
    const it = pick(HOW_ITEMS);
    const nChoices = max === 5 ? 3 : 4;
    const pool = shuffle(Array.from({ length: max }, (_, i) => i + 1).filter((x) => x !== count)).slice(0, nChoices - 1);
    const name = count === 1 ? it.one : it.many;
    const say = Math.random() < 0.5 ? 'How many ' + it.many + '?' : 'Count the ' + it.many + '!';
    return {
      ...EXTRA_DEFAULTS,
      id, kind, targetColor: '', targetNum: count, icon: it.icon, choices: [], items: [], shape: '',
      prompt: say, spoken: say, popped: 0, done: false,
      howCount: count, howIcon: it.icon, howName: name, howPlural: it.many, howTapped: [], howChoices: shuffle([count, ...pool]),
    };
  }
  if (kind === 'feed') {
    const max = stars < 3 ? 4 : stars < 8 ? 5 : 7;
    const target = 1 + Math.floor(Math.random() * max);
    const sn = pick(SNACKS);
    const name = target === 1 ? sn.one : sn.many;
    const say = Math.random() < 0.5 ? 'Feed me ' + target + ' ' + name + '!' : 'I want ' + target + ' ' + name + '!';
    return {
      ...EXTRA_DEFAULTS,
      id, kind, targetColor: '', targetNum: target, icon: sn.icon, choices: [], items: [], shape: '',
      prompt: say, spoken: say, popped: 0, done: false,
      feedTarget: target, feedEaten: 0, snack: sn.icon, snackOne: sn.one, snackMany: sn.many, monster: pick(MONSTERS),
    };
  }
  const target = pick(COLORS);
  const count = 1 + Math.floor(Math.random() * Math.min(5, 3 + Math.floor(stars / 3)));
  const total = Math.min(9, count + 2 + Math.floor(Math.random() * 3));
  const shape = pick(SHAPES);
  const others = COLORS.filter((c) => c.id !== target.id);
  const items: Item[] = [];
  for (let i = 0; i < count; i++) items.push({ key: 't' + i, color: target.id, shape, popped: false });
  for (let i = count; i < total; i++) items.push({ key: 'd' + i, color: pick(others).id, shape: pick(SHAPES), popped: false });
  const noun = SHAPE_WORD[shape];
  const plural = count === 1 ? '' : noun === 'buddy' ? 'dies' : 's';
  const stem = count === 1 || noun !== 'buddy' ? noun : 'bud';
  const text = 'Pop ' + count + ' ' + target.name.toUpperCase() + ' ' + stem + plural + '!';
  return {
    ...EXTRA_DEFAULTS,
    id, kind, targetColor: target.id, targetNum: count, icon: '', choices: [], items: shuffle(items), shape,
    prompt: text, spoken: 'Pop ' + count + ' ' + target.name + ' ' + stem + plural + '!', popped: 0, done: false,
  };
}

/* ---------------- confetti ---------------- */

type Particle = { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; life: number; max: number; color: string; shape: number };

function Confetti({ burst }: { burst: { id: number; x: number; y: number; big: boolean } | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const parts = useRef<Particle[]>([]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
        canvas.width = Math.floor(W * dpr);
        canvas.height = Math.floor(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const arr = parts.current;
      for (let i = arr.length - 1; i >= 0; i--) {
        const p = arr[i];
        p.life += dt;
        if (p.life >= p.max) {
          arr.splice(i, 1);
          continue;
        }
        p.vy += 520 * dt;
        p.vx *= 1 - 1.2 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 0) ctx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
        else {
          ctx.beginPath();
          ctx.arc(0, 0, p.r * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!burst) return;
    const n = burst.big ? 220 : 46;
    const palette = COLORS.map((c) => c.hex).concat(['#FFC93C', '#FFFFFF']);
    for (let i = 0; i < n; i++) {
      const a = burst.big ? -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6 : Math.random() * Math.PI * 2;
      const sp = burst.big ? 380 + Math.random() * 520 : 180 + Math.random() * 320;
      parts.current.push({
        x: burst.big ? window.innerWidth / 2 + (Math.random() - 0.5) * window.innerWidth * 0.6 : burst.x,
        y: burst.big ? window.innerHeight * 0.75 : burst.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (burst.big ? 200 : 120),
        r: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 12,
        life: 0,
        max: burst.big ? 2.4 + Math.random() : 1.1 + Math.random() * 0.5,
        color: pick(palette),
        shape: Math.random() < 0.6 ? 0 : 1,
      });
    }
    if (parts.current.length > 600) parts.current.splice(0, parts.current.length - 600);
  }, [burst]);

  return <canvas ref={ref} className="tod-confetti" aria-hidden="true" />;
}

/* ---------------- component ---------------- */

const MODES: { id: Kind; icon: string; label: string }[] = [
  { id: 'colors', icon: '🎨', label: 'Colors' },
  { id: 'numbers', icon: '🔢', label: '1–10' },
  { id: 'count', icon: '⭐', label: 'Count!' },
  { id: 'train', icon: '🚂', label: 'Train' },
  { id: 'howmany', icon: '🐥', label: 'How Many?' },
  { id: 'feed', icon: '🍪', label: 'Feed Me!' },
];

export function ColorsAnd123() {
  const save = useSave();
  const [kind, setKind] = useState<Kind>('colors');
  const kindRef = useRef(kind);
  kindRef.current = kind;
  const starsRef = useRef(save.toddlerStars);
  const [round, setRound] = useState<Round>(() => makeRound('colors', save.toddlerStars));
  const roundRef = useRef(round);
  roundRef.current = round;
  const [wobble, setWobble] = useState<{ key: string; n: number } | null>(null);
  const [poppedChoice, setPoppedChoice] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [cheer, setCheer] = useState('');
  const [party, setParty] = useState(false);
  const [burst, setBurst] = useState<{ id: number; x: number; y: number; big: boolean } | null>(null);
  const timers = useRef<number[]>([]);
  const hintTimer = useRef<number | null>(null);
  const burstId = useRef(1);

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timers.current.push(id);
    return id;
  };

  const armHint = useCallback(() => {
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    setHint(false);
    hintTimer.current = window.setTimeout(() => {
      if (!roundRef.current.done) setHint(true);
    }, 6000);
  }, []);

  useEffect(() => {
    if (save.muted) stopSpeaking();
  }, [save.muted]);

  useEffect(() => {
    holdMusic(true);
    armHint();
    return () => {
      holdMusic(false);
      stopSpeaking();
      timers.current.forEach((t) => window.clearTimeout(t));
      if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    };
  }, [armHint]);

  // speak the first prompt after the opening tap unlocked audio
  const greeted = useRef(false);
  const greet = () => {
    if (greeted.current) return;
    greeted.current = true;
    speak(roundRef.current.spoken, 250);
  };

  const fireBurst = (x: number, y: number, big = false) => setBurst({ id: burstId.current++, x, y, big });

  const centerOf = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  const nextRound = useCallback((k: Kind) => {
    const r = makeRound(k, starsRef.current);
    setRound(r);
    roundRef.current = r;
    setPoppedChoice(null);
    setWobble(null);
    setFlying(null);
    setHopItem(null);
    armHint();
    speak(r.spoken, 350);
  }, [armHint]);

  const win = (el: HTMLElement | null) => {
    const r = roundRef.current;
    r.done = true;
    setRound((prev) => ({ ...prev, done: true }));
    if (el) {
      const c = centerOf(el);
      fireBurst(c.x, c.y);
    }
    const total = addToddlerStar();
    starsRef.current = total;
    addCoins(2);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    setHint(false);
    const praise = pick(PRAISE);
    setCheer(praise + '! ⭐');
    if (total % 5 === 0) {
      later(() => {
        sfxFanfare();
        fireBurst(window.innerWidth / 2, window.innerHeight * 0.7, true);
        setParty(true);
      }, 500);
      later(() => setParty(false), 3200);
      speak(praise + '! ' + total + ' stars!', 400);
      later(() => { setCheer(''); nextRound(kindRef.current); }, 3300);
    } else {
      later(() => { setCheer(''); nextRound(kindRef.current); }, 1700);
    }
  };

  const wrong = (key: string, text: string) => {
    sfxBoing();
    setWobble((w) => ({ key, n: (w?.n ?? 0) + 1 }));
    speak(text);
    armHint();
  };

  const onChoice = (ch: Choice, el: HTMLElement) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.done || getOverlay() !== 'none') return;
    greet();
    if (r.kind === 'colors') {
      const c = colorById(ch.color!);
      if (c.id === r.targetColor) {
        sfxHappy();
        sfxPop();
        setPoppedChoice(ch.key);
        speak(pick(PRAISE) + '! ' + c.name + '!');
        win(el);
      } else {
        wrong(ch.key, "That's " + c.name + '! Try ' + colorById(r.targetColor).name + '!');
      }
      return;
    }
    if (r.kind === 'numbers') {
      const n = ch.num!;
      if (n === r.targetNum) {
        const seq = WORDS.slice(1, n + 1).join('! ') + '!';
        for (let i = 0; i < n; i++) later(() => sfxCount(i + 1), i * 380);
        speak(seq);
        setPoppedChoice(ch.key);
        const c = centerOf(el);
        fireBurst(c.x, c.y);
        win(null);
        later(() => sfxHappy(), n * 380 + 100);
      } else {
        wrong(ch.key, "That's " + n + '! Try ' + r.targetNum + '!');
      }
    }
  };

  const onItem = (it: Item, el: HTMLElement) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.done || it.popped || getOverlay() !== 'none') return;
    greet();
    if (it.color === r.targetColor) {
      it.popped = true;
      r.popped += 1;
      sfxPop();
      sfxCount(r.popped);
      const c = centerOf(el);
      fireBurst(c.x, c.y);
      setRound({ ...r, items: r.items.map((x) => ({ ...x })) });
      if (r.popped >= r.targetNum) {
        speak(WORDS[r.popped] + '! ' + pick(PRAISE) + '!');
        later(() => sfxHappy(), 300);
        win(null);
      } else {
        speak(WORDS[r.popped] + '!');
        armHint();
      }
    } else {
      wrong(it.key, "That's " + colorById(it.color).name + '! Find ' + colorById(r.targetColor).name + '!');
    }
  };

  // ----- 1-2-3 Train -----
  const [trainHop, setTrainHop] = useState(0);
  const onTrainCar = (n: number, el: HTMLElement) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.kind !== 'train' || r.done || getOverlay() !== 'none') return;
    greet();
    if (n < r.trainNext) return; // already on the train
    if (n === r.trainNext) {
      const c = centerOf(el);
      fireBurst(c.x, c.y);
      sfxCount(n);
      r.trainNext = n + 1;
      setTrainHop((h) => h + 1);
      if (n >= r.trainLen) {
        setRound({ ...r });
        later(() => sfxHorn(), 150);
        later(() => { fireBurst(window.innerWidth / 2, window.innerHeight * 0.45); }, 200);
        speak(WORDS[n] + '! Choo-choo!');
        win(null);
      } else {
        setRound({ ...r });
        speak(WORDS[n] + '!');
        armHint();
      }
    } else {
      wrong('train' + n, "That's " + n + '! Look for ' + r.trainNext + '!');
    }
  };

  // ----- How Many? -----
  const [hopItem, setHopItem] = useState<{ i: number; n: number } | null>(null);
  const onHowItem = (i: number) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.kind !== 'howmany' || r.done || getOverlay() !== 'none') return;
    greet();
    let badge: number;
    if (r.howTapped.includes(i)) {
      badge = r.howTapped.indexOf(i) + 1;
      sfxPop();
    } else {
      r.howTapped = [...r.howTapped, i];
      badge = r.howTapped.length;
      sfxCount(badge);
      speak(WORDS[badge] + '!');
      setRound({ ...r });
    }
    setHopItem((h) => ({ i, n: (h?.n ?? 0) + 1 }));
    armHint();
  };
  const onHowChoice = (n: number, el: HTMLElement) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.kind !== 'howmany' || r.done || getOverlay() !== 'none') return;
    greet();
    if (n === r.howCount) {
      const c = centerOf(el);
      fireBurst(c.x, c.y);
      sfxHappy();
      setPoppedChoice('how' + n);
      speak(pick(PRAISE) + '! ' + n + ' ' + r.howName + '!');
      win(null);
    } else {
      wrong('how' + n, "That's " + n + '! Count again!');
    }
  };

  // ----- Feed Me! -----
  const [eating, setEating] = useState(0);
  const [flying, setFlying] = useState<{ id: number; icon: string; x: number; y: number; dx: number; dy: number } | null>(null);
  const flyId = useRef(1);
  const mouthRef = useRef<HTMLDivElement>(null);
  const onSnack = (el: HTMLElement) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.kind !== 'feed' || r.done || getOverlay() !== 'none') return;
    greet();
    if (r.feedEaten >= r.feedTarget) return;
    r.feedEaten += 1;
    const eaten = r.feedEaten;
    const from = centerOf(el);
    const mouth = mouthRef.current ? centerOf(mouthRef.current) : { x: window.innerWidth / 2, y: window.innerHeight * 0.35 };
    setFlying({ id: flyId.current++, icon: r.snack, x: from.x, y: from.y, dx: mouth.x - from.x, dy: mouth.y - from.y });
    later(() => {
      sfxChomp(eaten);
      setEating((e) => e + 1);
    }, 380);
    setRound({ ...r });
    if (eaten >= r.feedTarget) {
      speak(WORDS[eaten] + '! All full!');
      later(() => {
        sfxHappy();
        const m = mouthRef.current ? centerOf(mouthRef.current) : mouth;
        fireBurst(m.x, m.y);
      }, 450);
      later(() => win(null), 500);
    } else {
      speak(WORDS[eaten] + '!' + (eaten === 1 ? ' Yum!' : ''));
      armHint();
    }
  };

  const repeat = () => {
    unlockAudio();
    greeted.current = true;
    chime(84, 0, 0.25, 0.1);
    const r = roundRef.current;
    if (r.kind === 'count' && r.popped > 0 && !r.done) speak(r.spoken + ' ' + (r.targetNum - r.popped) + ' more!');
    else if (r.kind === 'train' && !r.done) speak(r.spoken + ' Next is ' + WORDS[r.trainNext] + '!');
    else if (r.kind === 'feed' && r.feedEaten > 0 && !r.done) speak(r.spoken + ' ' + (r.feedTarget - r.feedEaten) + ' more!');
    else speak(r.spoken);
  };

  const switchKind = (k: Kind) => {
    unlockAudio();
    greeted.current = true;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setCheer('');
    setParty(false);
    kindRef.current = k;
    setKind(k);
    nextRound(k);
  };

  const target = round.targetColor ? colorById(round.targetColor) : null;
  const wobbleKey = (k: string) => (wobble && wobble.key === k ? ' wobble' + (wobble.n % 2) : '');
  const hintFor = (isTarget: boolean) => (hint && isTarget ? ' hint' : '');

  return (
    <div className="tod" data-testid="tod" data-kind={kind} data-round={round.id} data-done={round.done ? 'yes' : 'no'} data-target-color={round.targetColor} data-target-num={round.targetNum} data-popped={round.popped} data-stars={save.toddlerStars} data-hint={hint ? 'yes' : 'no'}>
      <div className="tod-tabs" role="tablist">
        <div className="tod-tablist">
        {MODES.map((m) => (
          <button key={m.id} className={kind === m.id ? 'tod-tab on tod-tab-' + m.id : 'tod-tab tod-tab-' + m.id} data-testid={'tod-tab-' + m.id} onClick={() => switchKind(m.id)} aria-pressed={kind === m.id}>
            <span className="tod-tab-icon" aria-hidden="true">{m.icon}</span>
            <b>{m.label}</b>
          </button>
        ))}
        </div>
        <div className="tod-stars" data-testid="tod-stars" aria-label={save.toddlerStars + ' stars'}>⭐ <b>{save.toddlerStars}</b></div>
      </div>

      <div className="tod-prompt" data-testid="tod-prompt">
        {round.kind === 'colors' && target && (
          <>
            <span className="tod-swatch" style={{ background: target.hex, ['--sw' as string]: target.dark }} data-testid="tod-swatch" />
            <b className="tod-word" style={{ color: target.dark }}>{round.prompt}</b>
          </>
        )}
        {round.kind === 'numbers' && (
          <>
            <b className="tod-bignum">{round.targetNum}</b>
            <span className="tod-icons" data-testid="tod-icons">
              {Array.from({ length: round.targetNum }, (_, i) => <i key={i}>{round.icon}</i>)}
            </span>
          </>
        )}
        {round.kind === 'count' && target && (
          <>
            <b className="tod-bignum" style={{ color: target.dark }}>{round.targetNum}</b>
            <span className="tod-swatch small" style={{ background: target.hex, ['--sw' as string]: target.dark }} />
            <span className="tod-count-icons">
              {Array.from({ length: round.targetNum }, (_, i) => (
                <i key={i} className={i < round.popped ? 'got' : ''} style={{ color: target.hex }}>{i < round.popped ? '✔️' : '★'}</i>
              ))}
            </span>
            <b className="tod-word small" style={{ color: target.dark }}>{target.name.toUpperCase()}</b>
          </>
        )}
        {round.kind === 'train' && (
          <>
            <span className="tod-prompt-emoji" aria-hidden="true">🚂</span>
            <b className="tod-word small">{round.prompt}</b>
            {!round.done && <span className="tod-next" data-testid="tod-next">Next: <b>{round.trainNext}</b></span>}
          </>
        )}
        {round.kind === 'howmany' && (
          <>
            <span className="tod-prompt-emoji" aria-hidden="true">{round.howIcon}</span>
            <b className="tod-word small">{round.prompt}</b>
          </>
        )}
        {round.kind === 'feed' && (
          <>
            <span className="tod-prompt-emoji" aria-hidden="true">🍪</span>
            <b className="tod-word small">{round.prompt}</b>
          </>
        )}
        <button className="tod-speaker" data-testid="tod-speaker" aria-label="Hear it again" onClick={repeat}>🔊</button>
      </div>

      <div className="tod-stage">
        {(round.kind === 'colors' || round.kind === 'numbers') && (
          <div className={'tod-grid n' + round.choices.length} key={round.id}>
            {round.choices.map((ch) => {
              if (round.kind === 'colors') {
                const c = colorById(ch.color!);
                const isT = c.id === round.targetColor;
                return (
                  <button
                    key={ch.key}
                    className={'tod-card tod-color shape-' + round.shape + (poppedChoice === ch.key ? ' popped' : '') + wobbleKey(ch.key) + hintFor(isT)}
                    style={{ background: c.hex, ['--cd' as string]: c.dark } as CSSProperties}
                    data-testid="tod-choice"
                    data-color={c.id}
                    data-correct={isT ? 'yes' : 'no'}
                    aria-label={c.name}
                    onPointerDown={(e) => onChoice(ch, e.currentTarget)}
                  >
                    <span className="tod-shine" aria-hidden="true" />
                  </button>
                );
              }
              const n = ch.num!;
              const isT = n === round.targetNum;
              const col = COLORS[(n * 3) % COLORS.length];
              return (
                <button
                  key={ch.key}
                  className={'tod-card tod-num' + (poppedChoice === ch.key ? ' popped' : '') + wobbleKey(ch.key) + hintFor(isT)}
                  style={{ ['--nc' as string]: col.hex, ['--cd' as string]: col.dark } as CSSProperties}
                  data-testid="tod-choice"
                  data-num={n}
                  data-correct={isT ? 'yes' : 'no'}
                  aria-label={'Number ' + n}
                  onPointerDown={(e) => onChoice(ch, e.currentTarget)}
                >
                  <b style={{ color: col.dark }}>{n}</b>
                  <span className="tod-dots" aria-hidden="true">
                    {Array.from({ length: n }, (_, i) => <i key={i}>{round.icon}</i>)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {round.kind === 'count' && (
          <div className={'tod-items k' + round.items.length} key={round.id}>
            {round.items.map((it) => {
              const c = colorById(it.color);
              const isT = it.color === round.targetColor && !it.popped;
              return (
                <button
                  key={it.key}
                  className={'tod-item' + (it.popped ? ' popped' : '') + wobbleKey(it.key) + hintFor(isT)}
                  data-testid="tod-item"
                  data-color={it.color}
                  data-correct={it.color === round.targetColor ? 'yes' : 'no'}
                  data-popped={it.popped ? 'yes' : 'no'}
                  aria-label={c.name + ' shape'}
                  onPointerDown={(e) => onItem(it, e.currentTarget)}
                >
                  {it.popped ? (
                    <span className="tod-emoji">💥</span>
                  ) : (
                    <span className={'tod-shape sh-' + SHAPE_CLASS[it.shape]} style={{ ['--sc' as string]: c.hex, ['--sd' as string]: c.dark } as CSSProperties}>
                      {it.shape === '🟦' && <><i /><i /></>}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {round.kind === 'train' && (
          <div className={'tod-train len' + round.trainLen + (round.done ? ' done' : '')} key={round.id} data-testid="tod-train" data-next={round.trainNext}>
            <div className="tod-track">
              <div className={'tod-engine' + (round.done ? ' dance' : '')} key={'e' + trainHop} aria-hidden="true">
                <span className="tod-engine-cab" />
                <span className="tod-engine-body" />
                <span className="tod-engine-stack" />
                <span className="tod-engine-face"><i /><i /></span>
                <span className="tod-wheel w1" /><span className="tod-wheel w2" />
                {round.done && <span className="tod-smoke">💨</span>}
              </div>
              {Array.from({ length: round.trainLen }, (_, i) => {
                const n = i + 1;
                const filled = n < round.trainNext;
                const col = COLORS[(n * 2) % COLORS.length];
                return (
                  <div key={n} className={'tod-slot' + (filled ? ' filled' : '') + (n === round.trainNext && !round.done ? ' waiting' : '')} data-testid="tod-slot" data-filled={filled ? 'yes' : 'no'} style={{ ['--cc' as string]: col.hex } as CSSProperties}>
                    {filled ? <b>{n}</b> : <b className="ghost">{n}</b>}
                    <span className="tod-slot-wheels" aria-hidden="true"><i /><i /></span>
                  </div>
                );
              })}
            </div>
            <div className="tod-rails" aria-hidden="true" />
            <div className={'tod-cars n' + round.trainLen}>
              {round.trainCars.map((n) => {
                const used = n < round.trainNext;
                const col = COLORS[(n * 2) % COLORS.length];
                return (
                  <button
                    key={n}
                    className={'tod-car' + (used ? ' used' : '') + wobbleKey('train' + n) + hintFor(n === round.trainNext && !round.done)}
                    style={{ background: col.hex, ['--cd' as string]: col.dark } as CSSProperties}
                    data-testid="tod-car"
                    data-num={n}
                    data-used={used ? 'yes' : 'no'}
                    data-correct={n === round.trainNext ? 'yes' : 'no'}
                    aria-label={'Train car ' + n}
                    onPointerDown={(e) => onTrainCar(n, e.currentTarget)}
                  >
                    <b>{n}</b>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {round.kind === 'howmany' && (
          <div className="tod-how" key={round.id} data-testid="tod-how" data-count={round.howCount}>
            <div className={'tod-how-field c' + round.howCount}>
              {Array.from({ length: round.howCount }, (_, i) => {
                const idx = round.howTapped.indexOf(i);
                const counted = idx >= 0;
                const hop = hopItem && hopItem.i === i ? ' hop' + (hopItem.n % 2) : '';
                return (
                  <button key={i} className={'tod-how-item' + (counted ? ' counted' : '') + hop} data-testid="tod-how-item" data-counted={counted ? 'yes' : 'no'} aria-label={round.howPlural} onPointerDown={() => onHowItem(i)}>
                    <span className="tod-how-emoji">{round.howIcon}</span>
                    {counted && <span className="tod-badge">{idx + 1}</span>}
                  </button>
                );
              })}
            </div>
            <div className={'tod-how-choices n' + round.howChoices.length}>
              {round.howChoices.map((n) => {
                const col = COLORS[(n * 3) % COLORS.length];
                return (
                  <button
                    key={n}
                    className={'tod-card tod-num tod-how-choice' + (poppedChoice === 'how' + n ? ' popped' : '') + wobbleKey('how' + n) + hintFor(n === round.howCount && !round.done)}
                    style={{ ['--nc' as string]: col.hex, ['--cd' as string]: col.dark } as CSSProperties}
                    data-testid="tod-how-choice"
                    data-num={n}
                    data-correct={n === round.howCount ? 'yes' : 'no'}
                    aria-label={'Number ' + n}
                    onPointerDown={(e) => onHowChoice(n, e.currentTarget)}
                  >
                    <b style={{ color: col.dark }}>{n}</b>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {round.kind === 'feed' && (
          <div className={'tod-feed' + (round.done ? ' full' : '')} key={round.id} data-testid="tod-feed" data-target={round.feedTarget} data-eaten={round.feedEaten}>
            <div className="tod-monster-wrap">
              <div className={'tod-monster' + (round.done ? ' dance' : '') + (eating ? ' chomp' + (eating % 2) : '')} style={{ ['--mc' as string]: round.monster } as CSSProperties} data-testid="tod-monster">
                <span className="tod-horn h1" /><span className="tod-horn h2" />
                <span className="tod-eye e1"><i /></span><span className="tod-eye e2"><i /></span>
                <span className="tod-cheek c1" /><span className="tod-cheek c2" />
                <div className="tod-mouth" ref={mouthRef}><span className="tod-tongue" /></div>
                <span className="tod-foot f1" /><span className="tod-foot f2" />
              </div>
              <div className="tod-plate" data-testid="tod-plate">
                <b>{round.feedTarget}</b> <span>{round.snack}</span>
                <small data-testid="tod-feed-counter">{round.feedEaten} / {round.feedTarget}</small>
              </div>
              {round.done && <div className="tod-hearts" aria-hidden="true"><i>❤️</i><i>💖</i><i>❤️</i></div>}
            </div>
            <div className="tod-tray" aria-label="Snacks">
              {Array.from({ length: 6 }, (_, i) => (
                <button key={i} className={'tod-snack' + (round.done ? ' locked' : '')} data-testid="tod-snack" aria-label={round.snackMany} onPointerDown={(e) => onSnack(e.currentTarget)}>
                  <span>{round.snack}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {flying && (
        <span key={flying.id} className="tod-flying" aria-hidden="true" style={{ left: flying.x, top: flying.y, ['--dx' as string]: flying.dx + 'px', ['--dy' as string]: flying.dy + 'px' } as CSSProperties}>{flying.icon}</span>
      )}

      {cheer && <div className="tod-cheer" data-testid="tod-cheer">{cheer}</div>}
      {party && (
        <div className="tod-party" data-testid="tod-party">
          <div className="tod-rainbow" aria-hidden="true">🌈</div>
          <b>{save.toddlerStars} ⭐</b>
        </div>
      )}
      <Confetti burst={burst} />
    </div>
  );
}
