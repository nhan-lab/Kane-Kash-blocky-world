import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { audioContext, holdMusic, isMuted, unlockAudio } from '../game/audio';
import { addCoins, addAnimalStar, getOverlay, useSave } from '../game/store';

type Kind = 'sounds' | 'homes' | 'peek' | 'babies';

const PRAISE = ['Yay', 'Great job', 'Awesome', 'Super', 'Woohoo', 'You did it'];
const CONFETTI_COLORS = ['#FF3B3B', '#2F7BFF', '#FFD93B', '#3DDC64', '#FF9A2E', '#A55CFF', '#FF6BC1', '#FFC93C', '#FFFFFF'];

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
const article = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a');

/* ---------------- data ---------------- */

type Animal = { id: string; name: string; emoji: string; sound: string; color: string };
const ANIMALS: Animal[] = [
  { id: 'cow', name: 'cow', emoji: '🐮', sound: 'MOO!', color: '#FFF1C9' },
  { id: 'dog', name: 'dog', emoji: '🐶', sound: 'WOOF WOOF!', color: '#FFDDB8' },
  { id: 'cat', name: 'cat', emoji: '🐱', sound: 'MEOW!', color: '#FFE3A3' },
  { id: 'duck', name: 'duck', emoji: '🦆', sound: 'QUACK QUACK!', color: '#CDEFFF' },
  { id: 'pig', name: 'pig', emoji: '🐷', sound: 'OINK OINK!', color: '#FFD6E8' },
  { id: 'lion', name: 'lion', emoji: '🦁', sound: 'ROAR!', color: '#FFE08A' },
  { id: 'frog', name: 'frog', emoji: '🐸', sound: 'RIBBIT!', color: '#CFF5C4' },
  { id: 'sheep', name: 'sheep', emoji: '🐑', sound: 'BAA!', color: '#F1F1F6' },
  { id: 'elephant', name: 'elephant', emoji: '🐘', sound: 'TOOT TOOT!', color: '#DCDCF5' },
  { id: 'owl', name: 'owl', emoji: '🦉', sound: 'HOOT HOOT!', color: '#E8D5BE' },
  { id: 'rooster', name: 'rooster', emoji: '🐓', sound: 'COCK-A-DOODLE-DOO!', color: '#FFD0B0' },
  { id: 'horse', name: 'horse', emoji: '🐴', sound: 'NEIGH!', color: '#E6CDB6' },
];
const animalById = (id: string) => ANIMALS.find((a) => a.id === id) ?? ANIMALS[0];

type Habitat = { id: string; name: string; emoji: string; bg: string; decor: string[]; animals: { name: string; emoji: string }[] };
const HABITATS: Habitat[] = [
  { id: 'ocean', name: 'Ocean', emoji: '🌊', bg: 'linear-gradient(180deg, #7FD3FF 0%, #2F8FE0 55%, #1C5FB8 100%)', decor: ['🫧', '🐠'], animals: [{ name: 'fish', emoji: '🐟' }, { name: 'whale', emoji: '🐳' }, { name: 'octopus', emoji: '🐙' }] },
  { id: 'farm', name: 'Farm', emoji: '🚜', bg: 'linear-gradient(180deg, #BFE9FF 0%, #BFE9FF 45%, #8ED36B 46%, #5FB347 100%)', decor: ['🏠', '🌻'], animals: [{ name: 'cow', emoji: '🐮' }, { name: 'pig', emoji: '🐷' }, { name: 'chicken', emoji: '🐔' }] },
  { id: 'jungle', name: 'Jungle', emoji: '🌴', bg: 'linear-gradient(180deg, #A8EC8A 0%, #4FBF5A 55%, #2C8C3C 100%)', decor: ['🌿', '🍃'], animals: [{ name: 'monkey', emoji: '🐒' }, { name: 'lion', emoji: '🦁' }, { name: 'elephant', emoji: '🐘' }] },
  { id: 'snow', name: 'Snow', emoji: '❄️', bg: 'linear-gradient(180deg, #EAF6FF 0%, #CFE9FF 50%, #FFFFFF 100%)', decor: ['⛄', '🌨️'], animals: [{ name: 'penguin', emoji: '🐧' }, { name: 'polar bear', emoji: '🐻‍❄️' }] },
  { id: 'pond', name: 'Pond', emoji: '🪷', bg: 'linear-gradient(180deg, #C9F0C2 0%, #7FD1C4 50%, #4FA9B8 100%)', decor: ['🌱', '💧'], animals: [{ name: 'frog', emoji: '🐸' }, { name: 'duck', emoji: '🦆' }] },
  { id: 'forest', name: 'Forest', emoji: '🌲', bg: 'linear-gradient(180deg, #B7E4A0 0%, #5FAE5A 50%, #7A5A3A 100%)', decor: ['🌳', '🍄'], animals: [{ name: 'owl', emoji: '🦉' }, { name: 'fox', emoji: '🦊' }, { name: 'bear', emoji: '🐻' }] },
];
const habitatById = (id: string) => HABITATS.find((h) => h.id === id) ?? HABITATS[0];

const HIDES = [
  { id: 'bush', name: 'bush', emoji: '🌿' },
  { id: 'barn', name: 'barn', emoji: '🏠' },
  { id: 'cloud', name: 'cloud', emoji: '☁️' },
  { id: 'log', name: 'log', emoji: '🪵' },
  { id: 'tent', name: 'tent', emoji: '⛺' },
  { id: 'gift', name: 'gift box', emoji: '🎁' },
];
const PEEK_ANIMALS = [
  { name: 'elephant', emoji: '🐘' }, { name: 'frog', emoji: '🐸' }, { name: 'puppy', emoji: '🐶' }, { name: 'kitten', emoji: '🐱' },
  { name: 'lion', emoji: '🦁' }, { name: 'monkey', emoji: '🐒' }, { name: 'penguin', emoji: '🐧' }, { name: 'bunny', emoji: '🐰' },
  { name: 'panda', emoji: '🐼' }, { name: 'owl', emoji: '🦉' }, { name: 'fox', emoji: '🦊' }, { name: 'pig', emoji: '🐷' },
];

type Pair = { id: string; baby: string; babyEmoji: string; mama: string; mamaEmoji: string };
const PAIRS: Pair[] = [
  { id: 'chick', baby: 'baby chick', babyEmoji: '🐤', mama: 'Mama Chicken', mamaEmoji: '🐔' },
  { id: 'puppy', baby: 'baby puppy', babyEmoji: '🐶', mama: 'Mama Dog', mamaEmoji: '🐕' },
  { id: 'kitten', baby: 'baby kitten', babyEmoji: '🐱', mama: 'Mama Cat', mamaEmoji: '🐈' },
  { id: 'duckling', baby: 'baby duckling', babyEmoji: '🐥', mama: 'Mama Duck', mamaEmoji: '🦆' },
  { id: 'piglet', baby: 'baby piglet', babyEmoji: '🐷', mama: 'Mama Pig', mamaEmoji: '🐖' },
  { id: 'calf', baby: 'baby calf', babyEmoji: '🐮', mama: 'Mama Cow', mamaEmoji: '🐄' },
  { id: 'lamb', baby: 'baby lamb', babyEmoji: '🐑', mama: 'Mama Sheep', mamaEmoji: '🐏' },
  { id: 'cub', baby: 'baby bear cub', babyEmoji: '🧸', mama: 'Mama Bear', mamaEmoji: '🐻' },
  { id: 'elephant', baby: 'baby elephant', babyEmoji: '🐘', mama: 'Mama Elephant', mamaEmoji: '🐘' },
  { id: 'bunny', baby: 'baby bunny', babyEmoji: '🐰', mama: 'Mama Bunny', mamaEmoji: '🐇' },
];
const pairById = (id: string) => PAIRS.find((p) => p.id === id) ?? PAIRS[0];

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
function sfxPop() {
  chime(88, 0, 0.18, 0.1);
}
function sfxReveal() {
  chime(79, 0, 0.25, 0.14);
  chime(86, 0.1, 0.3, 0.12);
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

/* ---------------- rounds ---------------- */

type Spot = { key: string; hide: string; animal: number; revealed: boolean };
type Round = {
  id: number;
  kind: Kind;
  spoken: string;
  prompt: string;
  done: boolean;
  // sounds
  soundTarget: string;
  soundChoices: string[];
  // homes
  homeAnimal: { name: string; emoji: string };
  homeTarget: string;
  homeChoices: string[];
  // peek
  peekTarget: number;
  spots: Spot[];
  // babies
  babyTarget: string;
  babyChoices: string[];
};

let roundSeq = 1;

function makeRound(kind: Kind, stars: number): Round {
  const id = roundSeq++;
  const base: Round = {
    id, kind, spoken: '', prompt: '', done: false,
    soundTarget: '', soundChoices: [],
    homeAnimal: { name: '', emoji: '' }, homeTarget: '', homeChoices: [],
    peekTarget: 0, spots: [],
    babyTarget: '', babyChoices: [],
  };
  if (kind === 'sounds') {
    const n = stars < 3 ? 3 : stars < 7 ? 4 : stars < 12 ? 5 : 6;
    const target = pick(ANIMALS);
    const others = shuffle(ANIMALS.filter((a) => a.id !== target.id)).slice(0, n - 1);
    return { ...base, soundTarget: target.id, soundChoices: shuffle([target, ...others]).map((a) => a.id), prompt: 'Who says ' + target.sound, spoken: 'Who says ' + target.sound };
  }
  if (kind === 'homes') {
    const hab = pick(HABITATS);
    const animal = pick(hab.animals);
    const others = shuffle(HABITATS.filter((h) => h.id !== hab.id)).slice(0, 2);
    const q = 'Where does the ' + animal.name + ' live?';
    return { ...base, homeAnimal: animal, homeTarget: hab.id, homeChoices: shuffle([hab, ...others]).map((h) => h.id), prompt: q, spoken: q };
  }
  if (kind === 'peek') {
    const n = stars < 4 ? 3 : 4;
    const hides = shuffle(HIDES).slice(0, n);
    const animals = shuffle(PEEK_ANIMALS.map((_, i) => i)).slice(0, n);
    const spots = hides.map((h, i) => ({ key: h.id, hide: h.id, animal: animals[i], revealed: false }));
    const t = Math.floor(Math.random() * n);
    const name = PEEK_ANIMALS[animals[t]].name;
    const q = Math.random() < 0.5 ? 'Find the ' + name + '!' : "Peek-a-boo! Where's the " + name + '?';
    return { ...base, peekTarget: animals[t], spots, prompt: q, spoken: q };
  }
  const n = stars < 4 ? 3 : 4;
  const target = pick(PAIRS);
  const others = shuffle(PAIRS.filter((p) => p.id !== target.id)).slice(0, n - 1);
  const q = 'Help the ' + target.baby + ' find Mama!';
  return { ...base, babyTarget: target.id, babyChoices: shuffle([target, ...others]).map((p) => p.id), prompt: q, spoken: q };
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
        color: pick(CONFETTI_COLORS),
        shape: Math.random() < 0.6 ? 0 : 1,
      });
    }
    if (parts.current.length > 600) parts.current.splice(0, parts.current.length - 600);
  }, [burst]);

  return <canvas ref={ref} className="tod-confetti" aria-hidden="true" />;
}

/* ---------------- component ---------------- */

const MODES: { id: Kind; icon: string; label: string }[] = [
  { id: 'sounds', icon: '🔊', label: 'Sounds' },
  { id: 'homes', icon: '🏡', label: 'Homes' },
  { id: 'peek', icon: '🫣', label: 'Peek!' },
  { id: 'babies', icon: '🐾', label: 'Babies' },
];

export function AnimalsGame() {
  const save = useSave();
  const [kind, setKind] = useState<Kind>('sounds');
  const kindRef = useRef(kind);
  kindRef.current = kind;
  const starsRef = useRef(save.animalStars);
  const [round, setRound] = useState<Round>(() => makeRound('sounds', save.animalStars));
  const roundRef = useRef(round);
  roundRef.current = round;
  const [wobble, setWobble] = useState<{ key: string; n: number } | null>(null);
  const [cheerKey, setCheerKey] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [cheer, setCheer] = useState('');
  const [party, setParty] = useState(false);
  const [hearts, setHearts] = useState(false);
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
    setCheerKey(null);
    setWobble(null);
    setHearts(false);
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
    const total = addAnimalStar();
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
      speak(praise + '! ' + total + ' stars!', 1400);
      later(() => { setCheer(''); nextRound(kindRef.current); }, 3300);
    } else {
      later(() => { setCheer(''); nextRound(kindRef.current); }, 1900);
    }
  };

  const wrong = (key: string, text: string) => {
    sfxBoing();
    setWobble((w) => ({ key, n: (w?.n ?? 0) + 1 }));
    speak(text);
    armHint();
  };

  const onSound = (id: string, el: HTMLElement) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.done || getOverlay() !== 'none') return;
    greet();
    const a = animalById(id);
    const t = animalById(r.soundTarget);
    if (id === r.soundTarget) {
      sfxHappy();
      sfxPop();
      setCheerKey(id);
      speak(pick(PRAISE) + '! ' + cap(a.name) + ' says ' + a.sound);
      win(el);
    } else {
      wrong('s' + id, "That's the " + a.name + '! ' + a.sound + ' Try the ' + t.name + '!');
    }
  };

  const onHome = (id: string, el: HTMLElement) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.done || getOverlay() !== 'none') return;
    greet();
    if (id === r.homeTarget) {
      sfxHappy();
      sfxPop();
      setCheerKey(id);
      speak(pick(PRAISE) + '! ' + cap(r.homeAnimal.name) + ' lives in the ' + habitatById(id).name.toLowerCase() + '!');
      win(el);
    } else {
      wrong('h' + id, "That's the " + habitatById(id).name.toLowerCase() + '! Where does the ' + r.homeAnimal.name + ' live?');
    }
  };

  const onSpot = (spot: Spot, el: HTMLElement) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.done || getOverlay() !== 'none') return;
    greet();
    const target = PEEK_ANIMALS[r.peekTarget];
    if (spot.animal === r.peekTarget) {
      spot.revealed = true;
      setRound({ ...r, spots: r.spots.map((s) => ({ ...s })) });
      sfxHappy();
      speak('Peek-a-boo! You found the ' + target.name + '!');
      win(el);
      return;
    }
    if (spot.revealed) {
      sfxPop();
      return;
    }
    spot.revealed = true;
    setRound({ ...r, spots: r.spots.map((s) => ({ ...s })) });
    sfxReveal();
    const a = PEEK_ANIMALS[spot.animal];
    speak('Peek-a-boo! ' + cap(article(a.name)) + ' ' + a.name + '! Keep looking for the ' + target.name + '!');
    armHint();
  };

  const onMama = (id: string, el: HTMLElement) => {
    unlockAudio();
    const r = roundRef.current;
    if (r.done || getOverlay() !== 'none') return;
    greet();
    if (id === r.babyTarget) {
      sfxHappy();
      sfxPop();
      setCheerKey(id);
      setHearts(true);
      speak(pick(PRAISE) + '! Mama and baby together!');
      win(el);
    } else {
      wrong('b' + id, "That's " + pairById(id).mama + '! Find ' + pairById(r.babyTarget).mama + '!');
    }
  };

  const repeat = () => {
    unlockAudio();
    greeted.current = true;
    chime(84, 0, 0.25, 0.1);
    speak(roundRef.current.spoken);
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

  const wobbleKey = (k: string) => (wobble && wobble.key === k ? ' wobble' + (wobble.n % 2) : '');
  const hintFor = (isTarget: boolean) => (hint && isTarget && !round.done ? ' hint' : '');
  const soundTarget = round.kind === 'sounds' ? animalById(round.soundTarget) : null;
  const baby = round.kind === 'babies' ? pairById(round.babyTarget) : null;
  const peekTarget = round.kind === 'peek' ? PEEK_ANIMALS[round.peekTarget] : null;

  return (
    <div className="tod ani" data-testid="ani" data-kind={kind} data-round={round.id} data-done={round.done ? 'yes' : 'no'} data-stars={save.animalStars} data-hint={hint ? 'yes' : 'no'} data-target={round.kind === 'sounds' ? round.soundTarget : round.kind === 'homes' ? round.homeTarget : round.kind === 'babies' ? round.babyTarget : String(round.peekTarget)}>
      <div className="tod-tabs ani-tabs" role="tablist">
        <div className="tod-tablist">
          {MODES.map((m) => (
            <button key={m.id} className={kind === m.id ? 'tod-tab on ani-tab-' + m.id : 'tod-tab ani-tab-' + m.id} data-testid={'ani-tab-' + m.id} onClick={() => switchKind(m.id)} aria-pressed={kind === m.id}>
              <span className="tod-tab-icon" aria-hidden="true">{m.icon}</span>
              <b>{m.label}</b>
            </button>
          ))}
        </div>
        <div className="tod-stars" data-testid="ani-stars" aria-label={save.animalStars + ' stars'}>⭐ <b>{save.animalStars}</b></div>
      </div>

      <div className="tod-prompt ani-prompt" data-testid="ani-prompt">
        {round.kind === 'sounds' && soundTarget && (
          <>
            <span className="ani-bubble" data-testid="ani-bubble">{soundTarget.sound}</span>
          </>
        )}
        {round.kind === 'homes' && (
          <>
            <span className="tod-prompt-emoji ani-big-emoji" aria-hidden="true">{round.homeAnimal.emoji}</span>
            <b className="tod-word small">{round.prompt}</b>
          </>
        )}
        {round.kind === 'peek' && peekTarget && (
          <>
            <span className="tod-prompt-emoji ani-big-emoji" aria-hidden="true">{peekTarget.emoji}</span>
            <b className="tod-word small">{round.prompt}</b>
          </>
        )}
        {round.kind === 'babies' && baby && (
          <>
            <span className="ani-baby-prompt" aria-hidden="true">
              <span className="ani-baby-emoji">{baby.babyEmoji}</span>
              <span className="ani-baby-badge">💖</span>
            </span>
            <b className="tod-word small">{round.prompt}</b>
          </>
        )}
        <button className="tod-speaker" data-testid="ani-speaker" aria-label="Hear it again" onClick={repeat}>🔊</button>
      </div>

      <div className="tod-stage">
        {round.kind === 'sounds' && (
          <div className={'tod-grid ani-grid n' + round.soundChoices.length} key={round.id}>
            {round.soundChoices.map((id) => {
              const a = animalById(id);
              const isT = id === round.soundTarget;
              return (
                <button
                  key={id}
                  className={'tod-card ani-animal' + (cheerKey === id ? ' cheer' : '') + wobbleKey('s' + id) + hintFor(isT)}
                  style={{ background: a.color } as CSSProperties}
                  data-testid="ani-choice"
                  data-id={id}
                  data-correct={isT ? 'yes' : 'no'}
                  aria-label={a.name}
                  onPointerDown={(e) => onSound(id, e.currentTarget)}
                >
                  <span className="ani-emoji">{a.emoji}</span>
                </button>
              );
            })}
          </div>
        )}

        {round.kind === 'homes' && (
          <div className="ani-homes" key={round.id}>
            {round.homeChoices.map((id) => {
              const h = habitatById(id);
              const isT = id === round.homeTarget;
              return (
                <button
                  key={id}
                  className={'ani-home' + (cheerKey === id ? ' cheer' : '') + wobbleKey('h' + id) + hintFor(isT)}
                  style={{ background: h.bg } as CSSProperties}
                  data-testid="ani-choice"
                  data-id={id}
                  data-correct={isT ? 'yes' : 'no'}
                  aria-label={h.name}
                  onPointerDown={(e) => onHome(id, e.currentTarget)}
                >
                  <span className="ani-home-decor" aria-hidden="true">{h.decor.join(' ')}</span>
                  <span className="ani-home-emoji">{cheerKey === id ? round.homeAnimal.emoji : h.emoji}</span>
                  <b className="ani-home-label">{h.name}</b>
                </button>
              );
            })}
          </div>
        )}

        {round.kind === 'peek' && (
          <div className={'ani-peek n' + round.spots.length} key={round.id}>
            {round.spots.map((s) => {
              const h = HIDES.find((x) => x.id === s.hide)!;
              const a = PEEK_ANIMALS[s.animal];
              const isT = s.animal === round.peekTarget;
              const found = s.revealed && isT && round.done;
              return (
                <button
                  key={s.key}
                  className={'ani-spot' + (s.revealed ? ' open' : '') + (found ? ' found' : '') + hintFor(isT && !s.revealed)}
                  data-testid="ani-spot"
                  data-animal={a.name}
                  data-correct={isT ? 'yes' : 'no'}
                  data-revealed={s.revealed ? 'yes' : 'no'}
                  aria-label={h.name}
                  onPointerDown={(e) => onSpot(s, e.currentTarget)}
                >
                  {s.revealed ? (
                    <span className="ani-reveal">
                      <span className="ani-reveal-emoji">{a.emoji}</span>
                      <span className="ani-reveal-hide" aria-hidden="true">{h.emoji}</span>
                    </span>
                  ) : (
                    <>
                      {hint && isT && <span className="ani-peeking" aria-hidden="true">{a.emoji}</span>}
                      <span className="ani-hide-emoji">{h.emoji}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {round.kind === 'babies' && baby && (
          <div className={'ani-mamas n' + round.babyChoices.length} key={round.id}>
            {round.babyChoices.map((id) => {
              const p = pairById(id);
              const isT = id === round.babyTarget;
              return (
                <button
                  key={id}
                  className={'tod-card ani-mama' + (cheerKey === id ? ' cheer' : '') + wobbleKey('b' + id) + hintFor(isT)}
                  data-testid="ani-choice"
                  data-id={id}
                  data-correct={isT ? 'yes' : 'no'}
                  aria-label={p.mama}
                  onPointerDown={(e) => onMama(id, e.currentTarget)}
                >
                  {cheerKey === id && <span className="ani-mama-baby" aria-hidden="true">{baby.babyEmoji}</span>}
                  <span className="ani-mama-emoji">{p.mamaEmoji}</span>
                  <b className="ani-mama-label">{p.mama}</b>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {hearts && <div className="ani-hearts" aria-hidden="true"><i>❤️</i><i>💖</i><i>💕</i><i>❤️</i></div>}
      {cheer && <div className="tod-cheer" data-testid="ani-cheer">{cheer}</div>}
      {party && (
        <div className="tod-party" data-testid="ani-party">
          <div className="tod-rainbow" aria-hidden="true">🌈</div>
          <b>{save.animalStars} ⭐</b>
        </div>
      )}
      <Confetti burst={burst} />
    </div>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
