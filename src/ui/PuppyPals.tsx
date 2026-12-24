import { useEffect, useRef, useState } from 'react';
import { sfx, unlockAudio } from '../game/audio';
import { useSave } from '../game/store';
import { CssBuddy } from './CssBuddy';
import { fresh, note, pick, shuffle, speak, useShake, WORDS, type Api } from './toddler';

/** Puppy Pals Pretend Play: an original family of blocky puppies and four backyard games. */

type PupId = 'biscuit' | 'pepper' | 'waffle' | 'noodle';

export const PUPS: Record<PupId, { name: string; fur: string; ear: string; muzzle: string; collar: string }> = {
  biscuit: { name: 'Biscuit', fur: '#FFEBC2', ear: '#D9A05B', muzzle: '#FFFDF5', collar: '#FF2D8A' },
  pepper: { name: 'Pepper', fur: '#FFFFFF', ear: '#3A3A46', muzzle: '#FFFFFF', collar: '#2F6BFF' },
  waffle: { name: 'Waffle', fur: '#E7A548', ear: '#B9732A', muzzle: '#FFE8BF', collar: '#1FBE7A' },
  noodle: { name: 'Noodle', fur: '#7A4A2C', ear: '#52301B', muzzle: '#C79A74', collar: '#FFC93C' },
};
const PUP_IDS = Object.keys(PUPS) as PupId[];
const INK = '#17171F';

export function Puppy({ id }: { id: PupId }) {
  const p = PUPS[id];
  return (
    <svg viewBox="0 0 100 112" className="pp-pup" aria-label={p.name} role="img" stroke={INK} strokeWidth="3.5" strokeLinejoin="round">
      <rect className="pp-tail" x="72" y="68" width="22" height="10" rx="3" fill={p.ear} />
      <rect x="26" y="62" width="48" height="36" rx="5" fill={p.fur} />
      <rect x="28" y="94" width="16" height="14" rx="3" fill={p.fur} />
      <rect x="56" y="94" width="16" height="14" rx="3" fill={p.fur} />
      <rect x="22" y="12" width="56" height="50" rx="7" fill={p.fur} />
      <rect x="8" y="14" width="18" height="34" rx="5" fill={p.ear} />
      <rect x="74" y="14" width="18" height="34" rx="5" fill={p.ear} />
      {id === 'waffle' && <path d="M40 12 V4 H47 V9 H54 V3 H61 V12" fill={p.fur} />}
      {id === 'biscuit' && <rect x="28" y="66" width="44" height="6" fill={p.ear} stroke="none" opacity="0.5" />}
      {id === 'pepper' && (
        <g fill="#3A3A46" stroke="none">
          <rect x="54" y="18" width="14" height="13" rx="4" />
          <rect x="30" y="76" width="9" height="9" rx="2" />
          <rect x="60" y="84" width="10" height="9" rx="2" />
          <rect x="30" y="17" width="7" height="6" rx="2" />
        </g>
      )}
      <rect x="35" y="39" width="30" height="21" rx="6" fill={p.muzzle} />
      <rect x="33" y="28" width="7" height="9" rx="2" fill={INK} stroke="none" />
      <rect x="60" y="28" width="7" height="9" rx="2" fill={INK} stroke="none" />
      <rect x="43" y="40" width="14" height="8" rx="3" fill={INK} />
      <path d="M50 48 V52 M43 53 Q50 58 57 53" fill="none" />
      <rect x="28" y="61" width="44" height="7" rx="3" fill={p.collar} />
    </svg>
  );
}

/* ---------- 1. Balloon Bop ---------- */

export function BalloonBop({ api }: { api: Api }) {
  const save = useSave();
  const field = useRef<HTMLDivElement>(null);
  const balloon = useRef<HTMLButtonElement>(null);
  const body = useRef({ y: 0.25, x: 0.5, vy: 0, vx: 0.05 });
  const bops = useRef(0);
  const [count, setCount] = useState(0);
  const [color, setColor] = useState('#FF2D8A');
  const [pups] = useState(() => shuffle(PUP_IDS).slice(0, 2));
  const level = useRef(api.level());

  useEffect(() => {
    api.setPrompt(<>Bop the balloon! 🎈</>, 'Tap the balloon to keep it up in the air!');
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const b = body.current;
      const fall = 0.09 + Math.min(level.current, 3) * 0.015;
      b.vy += (fall - b.vy) * Math.min(1, dt * 1.8);
      b.y += b.vy * dt;
      b.x += b.vx * dt;
      if (b.x < 0.02 || b.x > 0.98) { b.vx = -b.vx; b.x = Math.max(0.02, Math.min(0.98, b.x)); }
      if (b.y < 0) { b.y = 0; b.vy = 0.02; }
      if (b.y > 1) {
        // Never a loss: it boings back up and we happily count again.
        b.y = 1;
        b.vy = -0.55;
        bops.current = 0;
        setCount(0);
        note(160, 0, 0.3, 'sine', 0.08, 640);
        speak('Boing! Up it goes. Let’s count again!');
      }
      const f = field.current;
      const el = balloon.current;
      if (f && el) el.style.transform = `translate(${b.x * (f.clientWidth - el.offsetWidth)}px, ${b.y * (f.clientHeight - el.offsetHeight)}px)`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const bop = () => {
    unlockAudio();
    const b = body.current;
    b.vy = -0.42;
    b.vx = (Math.random() - 0.5) * 0.22;
    bops.current += 1;
    setCount(bops.current);
    note(420 + Math.min(bops.current, 10) * 40, 0, 0.16, 'sine', 0.09, 900);
    if (bops.current % 5 === 0) {
      api.win(`${WORDS[bops.current] ?? bops.current} bops!`);
      setColor((c) => fresh(['#FF2D8A', '#2F6BFF', '#FFC93C', '#7A5CFF', '#1FBE7A'], c));
    } else speak(`${WORDS[bops.current % 100] ?? bops.current}!`);
  };

  return (
    <div className="tp-scene pp-yard">
      <div className="pp-count" data-testid="pp-count">{count}</div>
      <div className="pp-field" ref={field}>
        <button ref={balloon} className="pp-balloon" data-testid="pp-balloon" aria-label="balloon" onPointerDown={bop} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') bop(); }}>
          <span style={{ background: color }} />
        </button>
      </div>
      <div className="pp-floor">
        <Puppy id={pups[0]} />
        <CssBuddy who="kash" look={save.looks.kash} />
        <Puppy id={pups[1]} />
      </div>
    </div>
  );
}

/* ---------- 2. Hide and Seek ---------- */

const SPOTS: { id: string; name: string; pic: string }[] = [
  { id: 'bush', name: 'bush', pic: '🌳' },
  { id: 'box', name: 'box', pic: '📦' },
  { id: 'house', name: 'house', pic: '🏠' },
  { id: 'basket', name: 'basket', pic: '🧺' },
  { id: 'tent', name: 'tent', pic: '⛺' },
];

let hideRounds = 0;

function hideRound(last?: PupId) {
  const count = Math.min(3 + Math.floor(hideRounds / 2), 5);
  const spots = shuffle(SPOTS.slice(0, count));
  return { n: Math.random(), pup: fresh(PUP_IDS, last), spots, at: pick(spots).id, found: false, misses: 0 };
}

export function HideSeek({ api }: { api: Api }) {
  const [r, setR] = useState(() => hideRound());
  const { cls, bump } = useShake();
  const name = PUPS[r.pup].name;
  useEffect(() => {
    api.setPrompt(<>Where is {name}?</>, `${name} is hiding! Where is ${name}?`);
  }, [r.n]);
  const tap = (id: string) => {
    if (r.found) return;
    if (id !== r.at) {
      bump(id);
      setR({ ...r, misses: r.misses + 1 });
      api.miss(`Not behind the ${id}. Keep looking!`);
      return;
    }
    setR({ ...r, found: true });
    hideRounds += 1;
    [660, 880, 990].forEach((f, i) => note(f, i * 0.09, 0.15, 'square', 0.035));
    api.win(`You found ${name}! Woof woof!`);
    api.later(() => setR(hideRound(r.pup)), 2800);
  };
  return (
    <div className="tp-scene pp-yard pp-center">
      <div className={`pp-spots n${r.spots.length}`}>
        {r.spots.map((s) => {
          const here = s.id === r.at;
          return (
            <button key={r.n + s.id} className={`pp-spot${cls(s.id)}${here && r.found ? ' found' : ''}${here && r.misses >= 2 ? ' hint' : ''}`} onClick={() => tap(s.id)} data-testid="pp-spot" data-correct={here ? 'yes' : 'no'} aria-label={s.name}>
              {here && <span className="pp-hider"><Puppy id={r.pup} /></span>}
              <span className="pp-cover">{s.pic}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- 3. Pretend Shop ---------- */

const GOODS: { id: string; name: string; pic: string; color: string; hex: string }[] = [
  { id: 'apple', name: 'apple', pic: '🍎', color: 'red', hex: '#FF6B6B' },
  { id: 'banana', name: 'banana', pic: '🍌', color: 'yellow', hex: '#FFE14D' },
  { id: 'ball', name: 'ball', pic: '🔵', color: 'blue', hex: '#7FA6FF' },
  { id: 'cupcake', name: 'cupcake', pic: '🧁', color: 'pink', hex: '#FF9CCF' },
  { id: 'carrot', name: 'carrot', pic: '🥕', color: 'orange', hex: '#FFB26B' },
  { id: 'leaf', name: 'leaf', pic: '🍀', color: 'green', hex: '#8FE08F' },
];

let shopRounds = 0;

function shopRound(lastPup?: PupId, lastItem?: string) {
  const count = Math.min(2 + Math.floor(shopRounds / 2), 4);
  const item = pick(GOODS.filter((g) => g.id !== lastItem));
  const shelf = shuffle([item, ...shuffle(GOODS.filter((g) => g !== item)).slice(0, count - 1)]);
  const byColor = shopRounds % 3 === 2;
  return { n: Math.random(), pup: fresh(PUP_IDS, lastPup), item, shelf, byColor, served: false, misses: 0 };
}

export function PretendShop({ api }: { api: Api }) {
  const [r, setR] = useState(() => shopRound());
  const { cls, bump } = useShake();
  const name = PUPS[r.pup].name;
  const ask = r.byColor ? `something ${r.item.color}` : `the ${r.item.name}`;
  useEffect(() => {
    api.setPrompt(
      r.byColor ? <><span className="lc-dot" style={{ background: r.item.hex }} /> {r.item.color}</> : <>{r.item.name} {r.item.pic}</>,
      `${name} says: Hi Kash! Can I have ${ask}, please?`,
    );
  }, [r.n]);
  const tap = (id: string) => {
    if (r.served) return;
    if (id !== r.item.id) {
      const g = GOODS.find((x) => x.id === id)!;
      bump(id);
      setR({ ...r, misses: r.misses + 1 });
      api.miss(`That one is the ${g.color} ${g.name}. ${name} wants ${ask}.`);
      return;
    }
    setR({ ...r, served: true });
    shopRounds += 1;
    api.win(`Thank you, Kash! I love my ${r.item.name}.`);
    api.later(() => setR(shopRound(r.pup, r.item.id)), 3200);
  };
  return (
    <div className="tp-scene pp-shop pp-center">
      <div className="pp-awning" />
      <div key={r.n} className={`pp-customer${r.served ? ' happy' : ''}`}>
        <Puppy id={r.pup} />
        <div className="pp-bubble"><b>{name}</b><span>{r.served ? '💗' : r.byColor ? <i className="pp-swatch" style={{ background: r.item.hex }} /> : r.item.pic}</span></div>
      </div>
      <div className="pp-shelf">
        {r.shelf.map((g) => (
          <button key={r.n + g.id} className={`tp-thing${cls(g.id)}${r.misses >= 2 && g.id === r.item.id ? ' hint' : ''}${r.served && g.id === r.item.id ? ' gone' : ''}`} style={{ background: g.hex }} onClick={() => tap(g.id)} data-testid="pp-good" data-correct={g.id === r.item.id ? 'yes' : 'no'} aria-label={g.color + ' ' + g.name}>
            <span className="tp-emoji">{g.pic}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- 4. Freeze Dance ---------- */

// An original little tune, written for this game.
const TUNE = [392, 523, 494, 392, 440, 587, 523, 440, 349, 440, 523, 659, 587, 494, 392, 0];
const POSES = [
  { id: 'flip', say: 'Upside down puppy!' },
  { id: 'lean', say: 'Wobbly lean!' },
  { id: 'squish', say: 'Squishy pancake!' },
  { id: 'tall', say: 'Stretchy giraffe!' },
];

export function FreezeDance({ api }: { api: Api }) {
  const save = useSave();
  const [phase, setPhase] = useState<'ready' | 'dance' | 'stop' | 'froze'>('ready');
  const [poses, setPoses] = useState<string[]>([]);
  const [pups] = useState(() => shuffle(PUP_IDS).slice(0, 3));
  const music = useRef(0);
  const busy = useRef(false);
  const stopMusic = () => window.clearInterval(music.current);

  useEffect(() => {
    api.setPrompt(<>Freeze Dance! 🎵</>, 'Tap dance! When the music stops, tap freeze!');
    return stopMusic;
  }, []);

  const dance = () => {
    unlockAudio();
    stopMusic();
    busy.current = false;
    setPhase('dance');
    setPoses([]);
    api.setPrompt(<>Dance! 💃</>, 'Dance, dance, dance!');
    let step = 0;
    music.current = window.setInterval(() => {
      const f = TUNE[step % TUNE.length];
      if (f) note(f, 0, 0.24, 'triangle', 0.08);
      if (step % 4 === 0) note(f ? f / 4 : 98, 0, 0.3, 'sine', 0.09);
      step += 1;
    }, 240);
    api.later(() => {
      stopMusic();
      setPhase('stop');
      api.setPrompt(<>Freeze! 🧊</>, 'The music stopped! Tap freeze!');
    }, 5000 + Math.random() * 3000);
  };

  const freeze = () => {
    if (busy.current) return;
    busy.current = true;
    sfx.power();
    const chosen = shuffle(POSES);
    setPoses(chosen.map((p) => p.id));
    setPhase('froze');
    api.win(`Frozen! ${chosen[0].say}`);
    api.setPrompt(<>So silly! 😝</>, '');
  };

  return (
    <div className="tp-scene pp-party pp-center" data-testid="pp-dance" data-phase={phase}>
      <div className={`pp-floor dance ${phase}`}>
        {pups.map((p, i) => (
          <span key={p} className={`pp-dancer ${poses[i] ?? ''}`}><Puppy id={p} /><b>{PUPS[p].name}</b></span>
        ))}
        <span className={`pp-dancer ${poses[3] ?? ''}`}><CssBuddy who="kash" look={save.looks.kash} /><b>Kash</b></span>
      </div>
      {phase === 'stop' && <button className="tp-big pp-freeze" onClick={freeze} data-testid="pp-freeze">🧊 FREEZE!</button>}
      {(phase === 'ready' || phase === 'froze') && <button className="tp-big" onClick={dance} data-testid="pp-start">🎵 {phase === 'ready' ? 'Dance!' : 'Again!'}</button>}
      {phase === 'dance' && <div className="pp-notes">🎵 🎶 🎵</div>}
    </div>
  );
}
