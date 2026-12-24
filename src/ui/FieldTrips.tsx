import { useEffect, useRef, useState, type ReactNode } from 'react';
import { sfx } from '../game/audio';
import { useSave } from '../game/store';
import { CssBuddy } from './CssBuddy';
import { note, shuffle, speak, useShake, WORDS, type Api, type GameId } from './toddler';

/** Kash's Field Trips: drive somewhere, tap things to learn them, then help with one small job. */

export type StopId = 'fire' | 'farm' | 'construction' | 'playground' | 'grocery';

/* ---------- blocky pictures ---------- */

const INK = '#17171F';

function Art({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 100 100" className="tp-art" aria-hidden="true" stroke={INK} strokeWidth="4" strokeLinejoin="round">
      {children}
    </svg>
  );
}
const wheel = (x: number, y = 80, r = 11) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={INK} />
    <circle cx={x} cy={y} r={r / 3} fill="#fff" stroke="none" />
  </g>
);

const PICS = {
  truck: <Art><rect x="6" y="40" width="60" height="34" fill="#FF3B3B" /><rect x="66" y="30" width="28" height="44" fill="#FF3B3B" /><rect x="72" y="37" width="17" height="16" fill="#BFE3FF" /><path d="M10 30 H60 M10 22 H60 M18 22 V30 M30 22 V30 M42 22 V30 M54 22 V30" fill="none" /><rect x="72" y="20" width="14" height="10" fill="#2F6BFF" />{wheel(22)}{wheel(76)}</Art>,
  helmet: <Art><path d="M18 62 V44 Q20 16 50 16 Q80 16 82 44 V62 Z" fill="#FF3B3B" /><rect x="8" y="62" width="84" height="14" rx="5" fill="#FF3B3B" /><path d="M50 30 L63 40 L58 56 H42 L37 40 Z" fill="#FFC93C" /></Art>,
  ladder: <Art><path d="M28 8 V92 M72 8 V92" stroke={INK} strokeWidth="13" fill="none" /><path d="M28 8 V92 M72 8 V92" stroke="#FFC93C" strokeWidth="6" fill="none" />{[20, 38, 56, 74].map((y) => <rect key={y} x="30" y={y} width="40" height="8" fill="#FFC93C" />)}</Art>,
  hose: <Art><circle cx="42" cy="56" r="30" fill="none" strokeWidth="16" /><circle cx="42" cy="56" r="30" fill="none" stroke="#FFC93C" strokeWidth="9" /><circle cx="42" cy="56" r="13" fill="none" stroke="#FFC93C" strokeWidth="7" /><rect x="68" y="20" width="24" height="14" fill="#9AA4B8" /><path d="M94 18 L99 12 M95 28 H99" stroke="#2F6BFF" fill="none" /></Art>,
  siren: <Art><path d="M28 66 V44 Q30 22 50 22 Q70 22 72 44 V66 Z" fill="#FF3B3B" /><rect x="18" y="66" width="64" height="18" fill="#2F6BFF" /><path d="M50 14 V4 M22 24 L13 15 M78 24 L87 15 M16 46 H4 M84 46 H96" fill="none" stroke="#FFC93C" strokeWidth="7" /></Art>,
  digger: <Art><rect x="8" y="72" width="62" height="18" rx="9" fill={INK} /><rect x="14" y="46" width="48" height="28" fill="#FFC93C" /><rect x="20" y="24" width="24" height="24" fill="#FFC93C" /><rect x="25" y="29" width="14" height="14" fill="#BFE3FF" /><path d="M60 56 L80 24 L90 58" fill="none" strokeWidth="12" /><path d="M60 56 L80 24 L90 58" fill="none" stroke="#FFC93C" strokeWidth="5" /><path d="M78 54 H98 L94 74 H80 Z" fill="#9AA4B8" /></Art>,
  dumptruck: <Art><path d="M6 28 L62 28 L56 68 L14 68 Z" fill="#FF7A32" /><rect x="64" y="42" width="30" height="30" fill="#2F6BFF" /><rect x="72" y="48" width="16" height="12" fill="#BFE3FF" /><rect x="6" y="66" width="88" height="10" fill="#9AA4B8" />{wheel(24)}{wheel(46)}{wheel(78)}</Art>,
  crane: <Art><rect x="24" y="14" width="14" height="76" fill="#FFC93C" /><rect x="10" y="14" width="86" height="12" fill="#FFC93C" /><rect x="6" y="26" width="16" height="16" fill="#9AA4B8" /><path d="M80 26 V56" fill="none" /><rect x="68" y="56" width="24" height="18" fill="#FF2D8A" /><rect x="10" y="88" width="44" height="8" fill={INK} /></Art>,
  mixer: <Art><path d="M10 50 L26 20 L60 28 L64 54 L34 68 Z" fill="#2F6BFF" /><path d="M24 26 L44 62 M42 24 L58 54" fill="none" stroke="#fff" strokeWidth="6" /><rect x="66" y="42" width="28" height="30" fill="#FF2D8A" /><rect x="73" y="48" width="15" height="12" fill="#BFE3FF" /><rect x="8" y="66" width="86" height="10" fill="#9AA4B8" />{wheel(24)}{wheel(46)}{wheel(78)}</Art>,
  slide: <Art><path d="M20 90 V24 M40 90 V24" fill="none" strokeWidth="7" />{[42, 58, 74].map((y) => <path key={y} d={`M20 ${y} H40`} fill="none" />)}<rect x="14" y="20" width="32" height="10" fill="#2F6BFF" /><path d="M44 22 Q62 30 68 56 Q74 80 96 82 V92 Q64 94 56 66 Q52 40 40 34 Z" fill="#FF2D8A" /></Art>,
  swing: <Art><path d="M10 92 L24 12 H76 L90 92" fill="none" strokeWidth="9" /><path d="M38 14 V66 M62 14 V66" fill="none" /><rect x="30" y="64" width="40" height="11" fill="#FF2D8A" /></Art>,
  seesaw: <Art><path d="M50 56 L66 88 H34 Z" fill="#2F6BFF" /><path d="M6 40 L94 70" fill="none" strokeWidth="14" /><path d="M6 40 L94 70" fill="none" stroke="#FFC93C" strokeWidth="7" /><rect x="6" y="20" width="18" height="18" fill="#FF2D8A" /><rect x="76" y="46" width="18" height="18" fill="#1FBE7A" /></Art>,
};

const emoji = (e: string) => <span className="tp-emoji">{e}</span>;

/* ---------- stops ---------- */

type Thing = { id: string; name: string; say: string; art: ReactNode; sound: () => void };

const beeps = (...f: number[]) => () => f.forEach((n, i) => note(n, i * 0.16, 0.18, 'square', 0.035));
const low = (a: number, b: number) => () => note(a, 0, 0.55, 'sawtooth', 0.05, b);
const siren = () => [0, 1, 2].forEach((i) => { note(620, i * 0.6, 0.3, 'sine', 0.06, 900); note(900, i * 0.6 + 0.3, 0.3, 'sine', 0.06, 620); });
const chime = () => [523, 659, 784].forEach((n, i) => note(n, i * 0.1, 0.22));

const t = (id: string, name: string, say: string, art: ReactNode, sound: () => void = chime): Thing => ({ id, name, say, art, sound });

export const STOPS: { id: StopId; name: string; icon: string; color: string; hello: string; things: Thing[] }[] = [
  {
    id: 'fire', name: 'Fire Station', icon: '🚒', color: '#FF8A8A', hello: 'The fire station!',
    things: [
      t('truck', 'Fire truck', 'Fire truck! Honk honk!', PICS.truck, beeps(330, 262, 330, 262)),
      t('helmet', 'Helmet', 'Helmet! It keeps your head safe.', PICS.helmet),
      t('ladder', 'Ladder', 'Ladder! Up, up, up!', PICS.ladder, beeps(392, 494, 587, 784)),
      t('hose', 'Hose', 'Hose! Whoosh goes the water.', PICS.hose, () => note(900, 0, 0.6, 'sawtooth', 0.025, 200)),
      t('siren', 'Siren', 'Siren! Wee-oo, wee-oo!', PICS.siren, siren),
    ],
  },
  {
    id: 'farm', name: 'Farm', icon: '🚜', color: '#B9F2A0', hello: 'The farm!',
    things: [
      t('cow', 'Cow', 'Cow! Moo, moo!', emoji('🐮'), low(170, 130)),
      t('pig', 'Pig', 'Pig! Oink, oink!', emoji('🐷'), beeps(220, 180)),
      t('hen', 'Chicken', 'Chicken! Cluck, cluck!', emoji('🐔'), beeps(700, 700, 880)),
      t('sheep', 'Sheep', 'Sheep! Baa, baa!', emoji('🐑'), low(330, 300)),
      t('horse', 'Horse', 'Horse! Neigh!', emoji('🐴'), low(600, 250)),
    ],
  },
  {
    id: 'construction', name: 'Construction', icon: '🏗️', color: '#FFE58A', hello: 'The construction site!',
    things: [
      t('digger', 'Digger', 'Digger! It scoops the dirt.', PICS.digger, low(90, 140)),
      t('dumptruck', 'Dump truck', 'Dump truck! It carries big loads.', PICS.dumptruck, beeps(330, 330)),
      t('crane', 'Crane', 'Crane! It lifts things way up high.', PICS.crane, beeps(262, 392, 523)),
      t('mixer', 'Cement mixer', 'Cement mixer! Round and round it goes.', PICS.mixer, low(120, 90)),
    ],
  },
  {
    id: 'playground', name: 'Playground', icon: '🛝', color: '#8FD0FF', hello: 'The playground!',
    things: [
      t('slide', 'Slide', 'Slide! Wheee!', PICS.slide, () => note(880, 0, 0.6, 'sine', 0.06, 220)),
      t('swing', 'Swing', 'Swing! Back and forth.', PICS.swing, beeps(440, 554, 440, 554)),
      t('seesaw', 'Seesaw', 'Seesaw! Up and down.', PICS.seesaw, beeps(523, 330, 523, 330)),
    ],
  },
  {
    id: 'grocery', name: 'Grocery Store', icon: '🛒', color: '#FFC9E3', hello: 'The grocery store!',
    things: [
      t('apple', 'Apple', 'Apple! The apple is red.', emoji('🍎')),
      t('banana', 'Banana', 'Banana! The banana is yellow.', emoji('🍌')),
      t('carrot', 'Carrot', 'Carrot! The carrot is orange.', emoji('🥕')),
      t('broccoli', 'Broccoli', 'Broccoli! The broccoli is green.', emoji('🥦')),
      t('grapes', 'Grapes', 'Grapes! The grapes are purple.', emoji('🍇')),
    ],
  },
];

/* ---------- jobs ---------- */

type JobProps = { api: Api; done: () => void };

function Fire({ api, done }: JobProps) {
  const [fires, setFires] = useState<number[]>(() => Array(Math.min(3 + api.level(), 5)).fill(3));
  const [splash, setSplash] = useState(0);
  const hold = useRef<number>(0);
  const stop = () => window.clearInterval(hold.current);
  const finished = fires.every((f) => f === 0);
  useEffect(() => {
    api.setPrompt(<>Spray the fire! 💧</>, 'Pretend fire! Tap the flames to spray water!');
    return stop;
  }, []);
  useEffect(() => {
    if (!finished) return;
    stop();
    done();
  }, [finished]);
  const spray = (i: number) => {
    setSplash((s) => s + 1);
    note(1100, 0, 0.2, 'sawtooth', 0.02, 300);
    setFires((f) => f.map((v, k) => (k === i ? Math.max(0, v - 1) : v)));
  };
  const down = (i: number) => {
    stop();
    spray(i);
    hold.current = window.setInterval(() => spray(i), 380);
  };
  return (
    <div className="tp-house">
      {fires.map((v, i) => (
        <button key={i} className={`tp-window${v ? '' : ' out'}`} data-testid="tp-flame" data-size={v} aria-label={v ? 'flame' : 'all wet'}
          onPointerDown={() => v && down(i)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
          onKeyDown={(e) => { if (v && (e.key === 'Enter' || e.key === ' ')) spray(i); }}>
          {v ? <span className="tp-flame" style={{ fontSize: `calc(var(--tp) * ${0.28 + v * 0.14})` }}>🔥</span> : <span className="tp-emoji">💦</span>}
          {v > 0 && splash > 0 && <i key={splash} className="tp-drop">💧</i>}
        </button>
      ))}
    </div>
  );
}

const FEED: { animal: string; pic: string; food: string; word: string; yum: string }[] = [
  { animal: 'cow', pic: '🐮', food: '🌾', word: 'hay', yum: 'Moo! Yummy hay.' },
  { animal: 'bunny', pic: '🐰', food: '🥕', word: 'carrot', yum: 'Crunch! Yummy carrot.' },
  { animal: 'chicken', pic: '🐔', food: '🌽', word: 'corn', yum: 'Cluck! Yummy corn.' },
  { animal: 'horse', pic: '🐴', food: '🍎', word: 'apple', yum: 'Neigh! Yummy apple.' },
  { animal: 'monkey', pic: '🐵', food: '🍌', word: 'banana', yum: 'Ooh ooh! Yummy banana.' },
];

function Feed({ api, done }: JobProps) {
  const [list] = useState(() => shuffle(FEED).slice(0, Math.min(3 + api.level(), 5)));
  const [i, setI] = useState(0);
  const [fed, setFed] = useState(false);
  const { cls, bump } = useShake();
  const now = list[i];
  const [choices, setChoices] = useState<typeof FEED>([]);
  useEffect(() => {
    const others = shuffle(FEED.filter((f) => f.food !== now.food)).slice(0, api.level() > 0 ? 2 : 1);
    setChoices(shuffle([now, ...others]));
    setFed(false);
    api.setPrompt(<>Feed the {now.animal} {now.food}</>, `The ${now.animal} is hungry. Give the ${now.animal} the ${now.word}!`);
  }, [i]);
  const tap = (f: (typeof FEED)[number]) => {
    if (fed) return;
    if (f.food !== now.food) {
      bump(f.food);
      api.miss(`That is the ${f.word}. Find the ${now.word}!`);
      return;
    }
    setFed(true);
    sfx.coin();
    speak(now.yum);
    api.later(() => (i + 1 < list.length ? setI(i + 1) : done()), 1800);
  };
  return (
    <div className="lc-col">
      <div className={`tp-hungry${fed ? ' fed' : ''}`}><span className="tp-emoji">{now.pic}</span>{fed && <i>💗</i>}</div>
      <div className="tp-items">
        {choices.map((f) => (
          <button key={f.food} className={`tp-thing${cls(f.food)}`} onClick={() => tap(f)} data-testid="tp-choice" data-correct={f.food === now.food ? 'yes' : 'no'} aria-label={f.word}>
            <span className="tp-emoji">{f.food}</span>
            <b>{f.word}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

function Scoop({ api, done }: JobProps) {
  const [total] = useState(() => Math.min(3 + api.level(), 6));
  const [n, setN] = useState(0);
  const count = useRef(0);
  useEffect(() => {
    api.setPrompt(<>Scoop the dirt!</>, 'Tap the big scoop button to fill the dump truck!');
  }, []);
  const scoop = () => {
    if (count.current >= total) return;
    const next = ++count.current;
    setN(next);
    note(110, 0, 0.25, 'sawtooth', 0.06, 70);
    speak(WORDS[next] + '!');
    if (next === total) api.later(done, 1100);
  };
  return (
    <div className="lc-col">
      <div className="tp-site">
        <div className="tp-pile" style={{ transform: `scale(${1 - (n / total) * 0.7})` }} />
        {n > 0 && <i key={n} className="tp-clod" />}
        <div className={`tp-load${n === total ? ' away' : ''}`}>
          <div className="tp-dirt" style={{ height: `${(n / total) * 34}%` }} />
          {PICS.dumptruck}
        </div>
      </div>
      <button className="tp-big" onClick={scoop} data-testid="tp-scoop">
        <span className="tp-mini-art">{PICS.digger}</span> Scoop! {n}/{total}
      </button>
    </div>
  );
}

const KID_SHIRTS = ['#2F6BFF', '#FF2D8A', '#FFC93C', '#1FBE7A', '#7A5CFF'];

function CountKids({ api, done }: JobProps) {
  const [total] = useState(() => 2 + Math.floor(Math.random() * (api.level() > 0 ? 4 : 2)));
  const [tapped, setTapped] = useState<number[]>([]);
  const [asking, setAsking] = useState(false);
  const [won, setWon] = useState(false);
  const { cls, bump } = useShake();
  const [choices] = useState(() => shuffle([total, total === 2 ? 3 : total - 1]));
  useEffect(() => {
    api.setPrompt(<>Count the kids!</>, 'Who is on the slide? Tap each kid to count!');
  }, []);
  const tapKid = (i: number) => {
    if (asking || tapped.includes(i)) return;
    const next = [...tapped, i];
    setTapped(next);
    sfx.jump();
    speak(WORDS[next.length] + '!');
    if (next.length === total) {
      api.later(() => {
        setAsking(true);
        api.setPrompt(<>How many?</>, 'How many kids are on the slide?');
      }, 1100);
    }
  };
  const answer = (k: number) => {
    if (won) return;
    if (k !== total) {
      bump(String(k));
      api.miss(`Try again! Count the kids. Find ${WORDS[total]}.`);
      return;
    }
    setWon(true);
    speak(`${WORDS[total]} kids!`);
    api.later(done, 900);
  };
  return (
    <div className="lc-col">
      <div className="tp-slide">
        <span className="tp-slide-art">{PICS.slide}</span>
        <div className="tp-kids">
          {Array.from({ length: total }, (_, i) => (
            <button key={i} className={`tp-kid${tapped.includes(i) ? ' on' : ''}`} onClick={() => tapKid(i)} data-testid="tp-kid" aria-label="kid">
              <span style={{ background: '#F3C39A' }} />
              <span style={{ background: KID_SHIRTS[i] }} />
              {tapped.includes(i) && <b>{tapped.indexOf(i) + 1}</b>}
            </button>
          ))}
        </div>
      </div>
      {asking && (
        <div className="tp-items">
          {choices.map((k) => (
            <button key={k} className={`tp-thing tp-num${cls(String(k))}`} onClick={() => answer(k)} data-testid="tp-choice" data-correct={k === total ? 'yes' : 'no'}>{k}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function Shopping({ api, done }: JobProps) {
  const things = STOPS[4].things;
  const [list] = useState(() => shuffle(things).slice(0, 3));
  const [shelf] = useState(() => shuffle(things));
  const [cart, setCart] = useState<string[]>([]);
  const { cls, bump } = useShake();
  const want = list[cart.length];
  const count = useRef(0);
  useEffect(() => {
    if (want) api.setPrompt(<>Find the {want.name}</>, `Put the ${want.name} in the cart!`);
  }, [cart.length]);
  const tap = (x: Thing) => {
    const target = list[count.current];
    if (!target || cart.includes(x.id)) return;
    if (x.id !== target.id) {
      bump(x.id);
      api.miss(`That is the ${x.name}. Find the ${target.name}!`);
      return;
    }
    count.current += 1;
    setCart([...cart, x.id]);
    sfx.coin();
    speak(`${x.name}! In the cart.`);
    if (count.current === list.length) api.later(done, 1500);
  };
  return (
    <div className="lc-col">
      <div className="tp-items">
        {shelf.map((x) => (
          <button key={x.id} className={`tp-thing${cls(x.id)}${cart.includes(x.id) ? ' gone' : ''}`} onClick={() => tap(x)} data-testid="tp-choice" data-correct={want?.id === x.id ? 'yes' : 'no'} aria-label={x.name}>
            {x.art}
          </button>
        ))}
      </div>
      <div className="tp-cart" data-testid="tp-cart" data-count={cart.length}>
        🛒 {list.map((x) => <span key={x.id} className={cart.includes(x.id) ? 'in' : ''}>{x.art}</span>)}
      </div>
    </div>
  );
}

const JOBS: Record<StopId, (p: JobProps) => ReactNode> = { fire: Fire, farm: Feed, construction: Scoop, playground: CountKids, grocery: Shopping };
const CHEER: Record<StopId, string> = {
  fire: 'The fire is out! Great firefighting!',
  farm: 'All the animals are full!',
  construction: 'The truck is full! Beep beep!',
  playground: 'You counted them all!',
  grocery: 'You got everything on the list!',
};

/* ---------- the trip ---------- */

export function FieldTrip({ stop, api }: { stop: StopId; api: Api }) {
  const save = useSave();
  const index = STOPS.findIndex((s) => s.id === stop);
  const place = STOPS[index];
  const nextPlace = STOPS[(index + 1) % STOPS.length];
  const [phase, setPhase] = useState<'drive' | 'look' | 'job' | 'done'>('drive');
  const [seen, setSeen] = useState<string[]>([]);
  const seenRef = useRef(new Set<string>());
  const moved = useRef(false);
  const Job = JOBS[stop];

  useEffect(() => {
    api.setPrompt(<>Let's go! {place.icon}</>, `Let's go! We're driving to ${place.hello}`);
    [0, 0.22].forEach((at) => note(392, at + 0.1, 0.16, 'square', 0.04));
    api.later(() => {
      setPhase('look');
      api.setPrompt(<>Tap and learn!</>, `${place.hello} Tap everything to hear its name!`);
    }, 2600);
  }, []);

  const toJob = () => {
    if (moved.current) return;
    moved.current = true;
    sfx.click();
    setPhase('job');
  };

  const look = (x: Thing) => {
    x.sound();
    speak(x.say);
    if (seenRef.current.has(x.id)) return;
    seenRef.current.add(x.id);
    setSeen([...seenRef.current]);
    if (seenRef.current.size === place.things.length) {
      api.later(() => {
        api.win('You found everything!');
        api.later(toJob, 2600);
      }, 1800);
    }
  };

  const finish = () => {
    setPhase('done');
    api.win(CHEER[stop]);
    api.setPrompt(<>Hooray! 🎉</>, '');
  };

  return (
    <div className={`tp-scene tp-${stop}`} data-testid="tp-scene" data-phase={phase}>
      {phase === 'drive' && (
        <div className="tp-drive" aria-label="driving">
          <b>Let's go!</b>
          <div className="tp-car">
            <span className="tp-driver"><CssBuddy who="kash" look={save.looks.kash} /></span>
            <span className="tp-body" />
            <i />
            <i />
          </div>
          <div className="tp-road" />
        </div>
      )}
      {phase === 'look' && (
        <div className="lc-col">
          <div className="tp-items">
            {place.things.map((x) => (
              <button key={x.id} className={`tp-thing${seen.includes(x.id) ? ' seen' : ''}`} onClick={() => look(x)} data-testid="tp-thing">
                {x.art}
                <b>{x.name}</b>
              </button>
            ))}
          </div>
          <button className="tp-big" onClick={toJob} data-testid="tp-job">Let's help! ▶</button>
        </div>
      )}
      {phase === 'job' && <Job api={api} done={finish} />}
      {phase === 'done' && (
        <div className="lc-col">
          <span className="tp-trophy">{place.icon}⭐</span>
          <button className="tp-big" onClick={() => api.go(nextPlace.id as GameId)} data-testid="tp-next">Next trip: {nextPlace.icon} ▶</button>
        </div>
      )}
    </div>
  );
}
