import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { holdMusic, isMuted, sfx, unlockAudio } from '../game/audio';
import { HATS } from '../game/catalog';
import { addLearnStar, setMode, toggleMute, useSave } from '../game/store';
import { CssBuddy } from './CssBuddy';
import { IconHome, IconMute } from './icons';

/** Kash's Learning Corner: tap-only games for a 3 year old. No timers, no lives, no way to lose. */

type GameId = 'shapes' | 'abc' | 'memory' | 'tower' | 'size' | 'sort';

const GAMES: { id: GameId; name: string; icon: string; color: string }[] = [
  { id: 'shapes', name: 'Shapes', icon: '🔺', color: '#8FB4FF' },
  { id: 'abc', name: 'ABC', icon: '🔤', color: '#FFD0E6' },
  { id: 'memory', name: 'Match', icon: '🃏', color: '#C9B6FF' },
  { id: 'tower', name: 'Count', icon: '🧱', color: '#FFE58A' },
  { id: 'size', name: 'Big & Small', icon: '🐘', color: '#B9F2D0' },
  { id: 'sort', name: 'Toy Boxes', icon: '🧺', color: '#FFC9A3' },
];

const PRAISE = ['Yay', 'Great job', 'Awesome', 'Super', 'Woohoo', 'You did it'];
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}
function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Pick a random item that is not the previous one. */
function fresh<T>(list: readonly T[], last?: T): T {
  return pick(list.filter((x) => x !== last));
}

/* ---------- speech ---------- */

let seq = 0;

function hush() {
  seq += 1;
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* speech unavailable */
  }
}

function speak(text: string, delay = 0) {
  if (!('speechSynthesis' in window)) return;
  const mine = ++seq;
  const go = () => {
    if (mine !== seq || isMuted()) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 0.9;
      u.pitch = 1.15;
      window.speechSynthesis.speak(u);
    } catch {
      /* speech unavailable: the pictures still show what to do */
    }
  };
  if (delay > 0) window.setTimeout(go, delay);
  else go();
}

/* ---------- shared game helpers ---------- */

type Api = {
  /** Correct answer: star, coin, cheer. */
  win: (say?: string) => void;
  /** Gentle miss. */
  miss: (say?: string) => void;
  /** 0 = easiest. Goes up after every few stars in this game. */
  level: () => number;
  later: (fn: () => void, ms: number) => void;
  setPrompt: (node: ReactNode, spoken: string) => void;
};

function useShake() {
  const [shake, setShake] = useState<{ key: string; n: number }>({ key: '', n: 0 });
  const cls = (key: string) => (shake.key === key ? ` lc-wiggle${shake.n % 2}` : '');
  return { cls, bump: (key: string) => setShake((s) => ({ key, n: s.n + 1 })) };
}

/* ---------- 1. Shapes ---------- */

type ShapeId = 'circle' | 'square' | 'triangle' | 'star' | 'heart';
const SHAPES: ShapeId[] = ['circle', 'square', 'triangle', 'star', 'heart'];
const SHAPE_COLOR: Record<ShapeId, string> = { circle: '#2F6BFF', square: '#FF2D8A', triangle: '#1FBE7A', star: '#FFC93C', heart: '#FF4D4D' };

function Shape({ id, hole = false }: { id: ShapeId; hole?: boolean }) {
  const props = { fill: hole ? '#17171F' : SHAPE_COLOR[id], stroke: hole ? '#fff' : '#17171F', strokeWidth: 6, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 100 100" className="lc-shape" aria-hidden="true">
      {id === 'circle' && <circle cx="50" cy="50" r="43" {...props} />}
      {id === 'square' && <rect x="10" y="10" width="80" height="80" rx="6" {...props} />}
      {id === 'triangle' && <path d="M50 8 L94 88 L6 88 Z" {...props} />}
      {id === 'star' && <path d="M50 5 L62 36 L95 38 L69 59 L78 92 L50 73 L22 92 L31 59 L5 38 L38 36 Z" {...props} />}
      {id === 'heart' && <path d="M50 90 C10 62 4 44 8 30 C14 8 42 8 50 28 C58 8 86 8 92 30 C96 44 90 62 50 90 Z" {...props} />}
    </svg>
  );
}

function shapeRound(level: number, last?: ShapeId) {
  const pool = SHAPES.slice(0, [2, 3, 5][Math.min(level, 2)]);
  const count = [2, 3, 4][Math.min(level, 2)];
  const target = fresh(pool, last);
  const holes = shuffle([target, ...shuffle(pool.filter((s) => s !== target)).slice(0, count - 1)]);
  return { n: Math.random(), target, holes, done: false };
}

function Shapes({ api }: { api: Api }) {
  const [r, setR] = useState(() => shapeRound(api.level()));
  const { cls, bump } = useShake();
  useEffect(() => {
    api.setPrompt(<><span className="lc-mini"><Shape id={r.target} /></span> {r.target}</>, `Put the ${r.target} in the ${r.target} hole!`);
  }, [r.n]);
  const tap = (s: ShapeId) => {
    if (r.done) return;
    if (s !== r.target) {
      bump(s);
      api.miss(`That is the ${s}. Try again! Find the ${r.target}.`);
      return;
    }
    setR({ ...r, done: true });
    api.win(`${r.target}!`);
    api.later(() => setR(shapeRound(api.level(), r.target)), 2200);
  };
  return (
    <div className="lc-col">
      <div className={`lc-piece${r.done ? ' gone' : ''}`}><Shape id={r.target} /></div>
      <div className="lc-row">
        {r.holes.map((s) => (
          <button key={r.n + s} className={`lc-tile lc-wood${cls(s)}${r.done && s === r.target ? ' won' : ''}`} onClick={() => tap(s)} aria-label={s + ' hole'} data-testid="lc-choice" data-correct={s === r.target ? 'yes' : 'no'}>
            <Shape id={s} hole={!(r.done && s === r.target)} />
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- 2. ABC ---------- */

const ABC: [string, string, string][] = [
  ['A', 'Apple', '🍎'], ['B', 'Ball', '⚽'], ['C', 'Cat', '🐱'], ['D', 'Dog', '🐶'], ['E', 'Egg', '🥚'], ['F', 'Fish', '🐟'], ['G', 'Grapes', '🍇'],
  ['H', 'Hat', '🎩'], ['I', 'Ice cream', '🍦'], ['J', 'Juice', '🧃'], ['K', 'Kite', '🪁'], ['L', 'Lion', '🦁'], ['M', 'Moon', '🌙'], ['N', 'Nose', '👃'],
  ['O', 'Orange', '🍊'], ['P', 'Pig', '🐷'], ['Q', 'Queen', '👸'], ['R', 'Rocket', '🚀'], ['S', 'Sun', '☀️'], ['T', 'Train', '🚂'], ['U', 'Umbrella', '☂️'],
  ['V', 'Violin', '🎻'], ['W', 'Whale', '🐳'], ['X', 'Xylophone', '🎼'], ['Y', 'Yo-yo', '🪀'], ['Z', 'Zebra', '🦓'],
];

function abcRound(index: number, level: number) {
  const i = index % ABC.length;
  const count = [2, 3, 4][Math.min(level, 2)];
  // Distractors come from letters already met, plus the next few, so early rounds stay familiar.
  const near = ABC.map((_, k) => k).filter((k) => k !== i && k <= Math.max(i, 4));
  return { index, i, choices: shuffle([i, ...shuffle(near).slice(0, count - 1)]), find: false, done: false };
}

let abcNext = 0;

function Letters({ api }: { api: Api }) {
  const [r, setR] = useState(() => abcRound(abcNext, api.level()));
  const { cls, bump } = useShake();
  const [letter, word, pic] = ABC[r.i];
  const line = `${letter}. ${letter} is for ${word}.`;
  useEffect(() => {
    if (r.find) api.setPrompt(<>Find <b>{letter}</b> {pic}</>, `Find the letter ${letter}! ${letter} is for ${word}.`);
    else api.setPrompt(<>Tap the block!</>, `${line} Tap the block!`);
  }, [r.index, r.find]);
  if (!r.find) {
    return (
      <div className="lc-col">
        <button className="lc-tile lc-teach" onClick={() => { sfx.coin(); speak(line); api.later(() => setR((x) => (x.index === r.index ? { ...x, find: true } : x)), 2400); }} data-testid="lc-teach">
          <b>{letter}</b>
          <i>{pic}</i>
          <small>{letter} is for {word}</small>
        </button>
      </div>
    );
  }
  const tap = (k: number) => {
    if (r.done) return;
    if (k !== r.i) {
      bump(String(k));
      api.miss(`That is ${ABC[k][0]}. Try again! Find ${letter}.`);
      return;
    }
    setR({ ...r, done: true });
    abcNext = r.index + 1;
    api.win(line);
    api.later(() => setR(abcRound(r.index + 1, api.level())), 2900);
  };
  return (
    <div className="lc-row">
      {r.choices.map((k) => (
        <button key={r.index + '-' + k} className={`lc-tile lc-letter${cls(String(k))}${r.done && k === r.i ? ' won' : ''}`} onClick={() => tap(k)} data-testid="lc-choice" data-correct={k === r.i ? 'yes' : 'no'}>
          {ABC[k][0]}
          {r.done && k === r.i && <i>{pic}</i>}
        </button>
      ))}
    </div>
  );
}

/* ---------- 3. Memory match ---------- */

const PICS: [string, string][] = [['🐶', 'puppy'], ['🐱', 'kitty'], ['🚀', 'rocket'], ['🍎', 'apple'], ['🦖', 'dinosaur'], ['🚗', 'car'], ['🐸', 'frog'], ['🎈', 'balloon'], ['🐟', 'fish'], ['⭐', 'star']];

function deal(level: number) {
  const pairs = [2, 3, 4, 6][Math.min(level, 3)];
  const chosen = shuffle(PICS).slice(0, pairs);
  return {
    n: Math.random(),
    cards: shuffle([...chosen, ...chosen]).map(([pic, name]) => ({ pic, name })),
    open: [] as number[],
    found: [] as string[],
  };
}

function Memory({ api }: { api: Api }) {
  const [r, setR] = useState(() => deal(api.level()));
  useEffect(() => {
    api.setPrompt(<>Find two the same!</>, 'Find two pictures that are the same!');
  }, [r.n]);
  const tap = (i: number) => {
    const card = r.cards[i];
    if (r.open.length >= 2 || r.open.includes(i) || r.found.includes(card.name)) return;
    sfx.click();
    const open = [...r.open, i];
    if (open.length < 2) {
      speak(card.name);
      setR({ ...r, open });
      return;
    }
    if (r.cards[open[0]].name === card.name) {
      const found = [...r.found, card.name];
      setR({ ...r, open: [], found });
      const all = found.length * 2 === r.cards.length;
      api.win(all ? `Two ${card.name}s! You found them all!` : `Two ${card.name}s!`);
      if (all) api.later(() => setR(deal(api.level())), 2800);
    } else {
      setR({ ...r, open });
      api.miss(`${card.name}. Try again!`);
      api.later(() => setR((x) => ({ ...x, open: [] })), 1500);
    }
  };
  return (
    <div className={`lc-cards n${r.cards.length}`}>
      {r.cards.map((c, i) => {
        const up = r.open.includes(i) || r.found.includes(c.name);
        return (
          <button key={r.n + '-' + i} className={`lc-card${up ? ' up' : ''}${r.found.includes(c.name) ? ' won' : ''}`} onClick={() => tap(i)} data-testid="lc-card" data-pic={c.name} data-up={up ? 'yes' : 'no'} aria-label={up ? c.name : 'hidden card'}>
            {up ? c.pic : '❔'}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- 4. Count the tower ---------- */

const BLOCKS = ['#2F6BFF', '#FF2D8A', '#FFC93C', '#1FBE7A', '#7A5CFF'];

function towerRound(level: number, last?: number) {
  const [min, max] = [[1, 3], [2, 5], [3, 7], [5, 10]][Math.min(level, 3)];
  const all = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const total = fresh(all, last);
  const others = Array.from({ length: max }, (_, i) => i + 1).filter((x) => x !== total);
  const choices = [total, ...shuffle(others).slice(0, level === 0 ? 1 : 2)].sort((a, b) => a - b);
  return { n: Math.random(), total, placed: 0, choices, done: false };
}

function Tower({ api }: { api: Api }) {
  const [r, setR] = useState(() => towerRound(api.level()));
  const { cls, bump } = useShake();
  const asking = r.placed === r.total;
  useEffect(() => {
    if (asking) api.setPrompt(<>How many? 🧱</>, 'How many blocks did you stack?');
    else api.setPrompt(<>Tap to build!</>, 'Tap the blocks to build a tower!');
  }, [r.n]);
  const place = () => {
    if (asking) return;
    const placed = r.placed + 1;
    setR({ ...r, placed });
    sfx.jump();
    speak(WORDS[placed] + '!');
    if (placed === r.total) api.later(() => api.setPrompt(<>How many? 🧱</>, 'How many blocks did you stack?'), 1000);
  };
  const answer = (k: number) => {
    if (r.done) return;
    if (k !== r.total) {
      bump(String(k));
      api.miss(`That is ${WORDS[k]}. Try again! Count the tower.`);
      return;
    }
    setR({ ...r, done: true });
    api.win(`${WORDS[k]} blocks!`);
    api.later(() => setR(towerRound(api.level(), r.total)), 2400);
  };
  return (
    <div className="lc-build">
      <div className="lc-tower" aria-label={r.placed + ' blocks in the tower'}>
        {Array.from({ length: r.placed }, (_, i) => (
          <span key={i} style={{ background: BLOCKS[i % BLOCKS.length] }}>{i + 1}</span>
        ))}
      </div>
      <div className="lc-side">
        {!asking ? (
          <div className="lc-pile">
            {Array.from({ length: r.total - r.placed }, (_, i) => (
              <button key={r.n + '-' + i} className="lc-block" style={{ background: BLOCKS[(r.placed + i) % BLOCKS.length] }} onClick={place} data-testid="lc-block" aria-label="block" />
            ))}
          </div>
        ) : (
          <div className="lc-row">
            {r.choices.map((k) => (
              <button key={k} className={`lc-tile lc-num${cls(String(k))}${r.done && k === r.total ? ' won' : ''}`} onClick={() => answer(k)} data-testid="lc-choice" data-correct={k === r.total ? 'yes' : 'no'}>{k}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- 5. Big and small ---------- */

const THINGS: [string, string][] = [['🐘', 'elephant'], ['🐻', 'bear'], ['🚗', 'car'], ['🍎', 'apple'], ['🦖', 'dinosaur'], ['⚽', 'ball'], ['🌳', 'tree'], ['🐟', 'fish']];

function sizeRound(level: number, last?: string) {
  const thing = pick(THINGS.filter(([, name]) => name !== last));
  const sizes = level === 0 ? [1, 0.42] : level === 1 ? [1, 0.55] : [1, 0.68, 0.42];
  const want: 'big' | 'small' = level === 0 && !last ? 'big' : pick(['big', 'small'] as const);
  return { n: Math.random(), thing, sizes: shuffle(sizes), want, answer: want === 'big' ? Math.max(...sizes) : Math.min(...sizes), done: false };
}

function BigSmall({ api }: { api: Api }) {
  const [r, setR] = useState(() => sizeRound(api.level()));
  const { cls, bump } = useShake();
  const [pic, name] = r.thing;
  const word = r.sizes.length > 2 ? (r.want === 'big' ? 'biggest' : 'smallest') : r.want;
  useEffect(() => {
    api.setPrompt(<><span className={r.want === 'big' ? 'lc-big' : 'lc-small'}>{pic}</span> {word}</>, `Tap the ${word} ${name}!`);
  }, [r.n]);
  const tap = (s: number) => {
    if (r.done) return;
    if (s !== r.answer) {
      bump(String(s));
      api.miss(`Try again! Find the ${word} ${name}.`);
      return;
    }
    setR({ ...r, done: true });
    api.win(`The ${word} ${name}!`);
    api.later(() => setR(sizeRound(api.level(), name)), 2200);
  };
  return (
    <div className="lc-row">
      {r.sizes.map((s) => (
        <button key={r.n + '-' + s} className={`lc-tile lc-sized${cls(String(s))}${r.done && s === r.answer ? ' won' : ''}`} onClick={() => tap(s)} data-testid="lc-choice" data-correct={s === r.answer ? 'yes' : 'no'} aria-label={name}>
          <span style={{ fontSize: `calc(var(--lc-tile) * ${0.74 * s})` }}>{pic}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- 6. Toy boxes (sort by color) ---------- */

const BOXES: [string, string][] = [['red', '#FF3B3B'], ['blue', '#2F6BFF'], ['yellow', '#FFD93B'], ['green', '#3DDC64']];
const TOYS = ['🧸', '🚗', '⚽', '🦆', '🚀', '🦖'];

function sortRound(level: number, last?: string) {
  const count = [2, 3, 4][Math.min(level, 2)];
  // The first two boxes are red and blue; more colors join as Kash gets going.
  const boxes = shuffle(BOXES.slice(0, count));
  const color = pick(boxes.filter(([n]) => n !== last));
  return { n: Math.random(), boxes, color, toy: pick(TOYS), done: false };
}

function Sort({ api }: { api: Api }) {
  const [r, setR] = useState(() => sortRound(api.level()));
  const { cls, bump } = useShake();
  const [name, hex] = r.color;
  useEffect(() => {
    api.setPrompt(<><span className="lc-dot" style={{ background: hex }} /> {name}</>, `Put the ${name} toy in the ${name} box!`);
  }, [r.n]);
  const tap = (n: string) => {
    if (r.done) return;
    if (n !== name) {
      bump(n);
      api.miss(`That is the ${n} box. Try again! Find ${name}.`);
      return;
    }
    setR({ ...r, done: true });
    api.win(`${name}!`);
    api.later(() => setR(sortRound(api.level(), name)), 2200);
  };
  return (
    <div className="lc-col">
      <div className={`lc-toy${r.done ? ' gone' : ''}`} style={{ background: hex }}>{r.toy}</div>
      <div className="lc-row">
        {r.boxes.map(([n, c]) => (
          <button key={n} className={`lc-tile lc-box${cls(n)}${r.done && n === name ? ' won' : ''}`} style={{ background: c }} onClick={() => tap(n)} data-testid="lc-choice" data-correct={n === name ? 'yes' : 'no'} aria-label={n + ' box'}>
            {r.done && n === name ? r.toy : ''}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- corner ---------- */

function Confetti({ burst }: { burst: number }) {
  if (!burst) return null;
  return (
    <div className="lc-confetti" key={burst} aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37 + burst * 11) % 100}%`, background: BLOCKS[i % BLOCKS.length], animationDelay: `${(i % 9) * 0.04}s` }} />
      ))}
      <b>⭐</b>
    </div>
  );
}

const starWins: Record<GameId, number> = { shapes: 0, abc: 0, memory: 0, tower: 0, size: 0, sort: 0 };

export function LearningCorner() {
  const save = useSave();
  const [game, setGame] = useState<GameId | null>(null);
  const [prompt, setPromptState] = useState<{ node: ReactNode; spoken: string }>({ node: null, spoken: '' });
  const [burst, setBurst] = useState(0);
  const [unlock, setUnlock] = useState<{ name: string; id: string } | null>(null);
  const timers = useRef<number[]>([]);
  const active = useRef<GameId | null>(null);
  active.current = game;
  const stars = save.learnStars;
  const next = HATS.find((h) => h.stars && !save.hats.includes(h.id));

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }, []);

  useEffect(() => {
    holdMusic(true);
    speak("Kash's Learning Corner! Pick a game.", 300);
    return () => {
      clearTimers();
      hush();
      holdMusic(false);
    };
  }, [clearTimers]);

  const api: Api = {
    level: () => (active.current ? Math.floor(starWins[active.current] / 3) : 0),
    later: (fn, ms) => {
      timers.current.push(window.setTimeout(fn, ms));
    },
    setPrompt: (node, spoken) => {
      setPromptState({ node, spoken });
      speak(spoken, 350);
    },
    win: (say) => {
      if (active.current) starWins[active.current] += 1;
      const got = addLearnStar();
      sfx.fanfare();
      setBurst((b) => b + 1);
      speak(`${pick(PRAISE)}! ${say ?? ''}`);
      if (got) {
        setUnlock({ name: got.name, id: got.id });
        timers.current.push(window.setTimeout(() => speak(`You got a new hat! The ${got.name}!`), 1500));
        timers.current.push(window.setTimeout(() => setUnlock(null), 4200));
      }
    },
    miss: (say) => {
      sfx.whoosh();
      speak(say ?? 'Try again!');
    },
  };

  const open = (id: GameId | null) => {
    unlockAudio();
    sfx.click();
    clearTimers();
    setUnlock(null);
    setBurst(0);
    setPromptState({ node: null, spoken: '' });
    setGame(id);
    speak(id ? GAMES.find((g) => g.id === id)!.name : 'Pick a game!');
  };

  const Current = game && { shapes: Shapes, abc: Letters, memory: Memory, tower: Tower, size: BigSmall, sort: Sort }[game];

  return (
    <div className="lc" data-testid="learning-corner" data-game={game ?? 'menu'}>
      <div className="lc-top">
        <button className="lc-round" aria-label={game ? 'Back to Learning Corner' : 'Home'} data-testid="lc-home" onClick={() => (game ? open(null) : setMode('start'))}>
          <IconHome size={36} />
        </button>
        <div className="lc-stars" data-testid="lc-stars" aria-label={stars + ' stars'}>⭐ {stars}</div>
        <span className="lc-spacer" />
        {game && (
          <button className="lc-round lc-say" aria-label="Say it again" data-testid="lc-say" onClick={() => { unlockAudio(); speak(prompt.spoken); }}>🗣️</button>
        )}
        <button className="lc-round" aria-label={save.muted ? 'Unmute' : 'Mute'} onClick={() => { unlockAudio(); if (!save.muted) hush(); toggleMute(); }}>
          <IconMute on={save.muted} />
        </button>
      </div>

      {!Current ? (
        <div className="lc-menu sheet">
          <div className="lc-title">
            <CssBuddy who="kash" look={save.looks.kash} />
            <h2>Kash's Learning Corner</h2>
          </div>
          <div className="lc-grid">
            {GAMES.map((g) => (
              <button key={g.id} className="lc-door" style={{ background: g.color }} onClick={() => open(g.id)} data-testid={'lc-game-' + g.id}>
                <i>{g.icon}</i>
                <b>{g.name}</b>
              </button>
            ))}
            <button className="lc-door" style={{ background: '#FF9CCF' }} onClick={() => { sfx.click(); setMode('toddler'); }} data-testid="lc-game-colors">
              <i>🎨</i>
              <b>Colors & 123</b>
            </button>
            <button className="lc-door" style={{ background: '#9BE28F' }} onClick={() => { sfx.click(); setMode('animals'); }} data-testid="lc-game-animals">
              <i>🦁</i>
              <b>Animals</b>
            </button>
          </div>
          {next && <p className="lc-next">⭐ {Math.min(stars, next.stars!)} / {next.stars} → 🎁 {next.name}</p>}
        </div>
      ) : (
        <>
          <div className="lc-prompt" data-testid="lc-prompt">{prompt.node}</div>
          <div className="lc-stage">
            <Current key={game} api={api} />
          </div>
        </>
      )}

      <Confetti burst={burst} />
      {unlock && (
        <div className="lc-unlock" data-testid="lc-unlock">
          <CssBuddy who="kash" look={{ ...save.looks.kash, hat: unlock.id as typeof save.looks.kash.hat }} />
          <b>New hat!</b>
          <span>{unlock.name}</span>
        </div>
      )}
    </div>
  );
}
