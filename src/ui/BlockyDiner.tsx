import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { audioContext, holdMusic, isMuted, unlockAudio } from '../game/audio';
import { awardCoins, commitDiner, getDifficulty, getMode, getOverlay, useRun, useSave } from '../game/store';
import type { Difficulty } from '../game/difficulty';

type Food = 'burger' | 'shake' | 'fries' | 'pizza' | 'icecream';
type TrayItem = { food: Food; burnt: boolean };
type SlotState = 'empty' | 'cooking' | 'ready' | 'burnt';
type Slot = { state: SlotState; t: number };
type Phase = 'intro' | 'play' | 'shop';

const FOOD: Record<Food, { icon: string; name: string; price: number }> = {
  burger: { icon: '🍔', name: 'Burger', price: 8 },
  shake: { icon: '🥤', name: 'Shake', price: 5 },
  fries: { icon: '🍟', name: 'Fries', price: 6 },
  pizza: { icon: '🍕', name: 'Pizza', price: 10 },
  icecream: { icon: '🍦', name: 'Ice Cream', price: 6 },
};

const SHIFT_LEN = 55;
const BURN_AFTER = 10;

const CUSTOMER_COLORS = ['#FF6B6B', '#4D96FF', '#6BCB77', '#FFD93D', '#C77DFF', '#FF9F45', '#4ECDC4', '#FF7EB6'];
const HATS = ['none', 'cap', 'bow', 'hair', 'beanie'];

type Customer = {
  id: number;
  seat: number;
  order: Food[];
  delivered: boolean[];
  patience: number;
  vip: boolean;
  color: string;
  hat: string;
  state: 'waiting' | 'happy' | 'leaving';
  leaveT: number;
};

type Pop = { id: number; seat: number; text: string; kind: 'tip' | 'sigh' | 'serve'; age: number };

type Upgrades = { turbo: number; tray: number; seats: number; tipjar: number };

type Game = {
  phase: Phase;
  day: number;
  time: number;
  tips: number;
  dayTips: number;
  served: number;
  dayServed: number;
  dayCoins: number;
  goal: number;
  combo: number;
  bestCombo: number;
  customers: Customer[];
  tray: (TrayItem | null)[];
  grill: Slot[];
  fryer: Slot;
  oven: Slot;
  shakeT: number;
  spawnIn: number;
  nextId: number;
  pops: Pop[];
  popId: number;
  upgrades: Upgrades;
  diff: Difficulty;
  seats: number;
  flash: string;
  flashT: number;
  ended: boolean;
  goalBonus: number;
};

function foodsForDay(day: number): Food[] {
  const f: Food[] = ['burger', 'shake'];
  if (day >= 2) f.push('fries');
  if (day >= 3) f.push('pizza');
  if (day >= 4) f.push('icecream');
  return f;
}

function diffTune(d: Difficulty) {
  if (d === 'turbo') return { arrive: 0.6, patience: 0.72, label: 'Turbo' };
  if (d === 'hard') return { arrive: 0.78, patience: 0.85, label: 'Hard' };
  return { arrive: 1, patience: 1, label: 'Normal' };
}
const coinMult = (d: Difficulty) => (d === 'turbo' ? 2 : d === 'hard' ? 1.5 : 1);

function traySize(u: Upgrades) {
  return Math.min(4, 3 + u.tray);
}

function newGame(diff: Difficulty): Game {
  const g: Game = {
    phase: 'intro',
    day: 1,
    time: SHIFT_LEN,
    tips: 0,
    dayTips: 0,
    served: 0,
    dayServed: 0,
    dayCoins: 0,
    goal: 5,
    combo: 0,
    bestCombo: 0,
    customers: [],
    tray: [],
    grill: [{ state: 'empty', t: 0 }, { state: 'empty', t: 0 }],
    fryer: { state: 'empty', t: 0 },
    oven: { state: 'empty', t: 0 },
    shakeT: 0,
    spawnIn: 0.6,
    nextId: 1,
    pops: [],
    popId: 1,
    upgrades: { turbo: 0, tray: 0, seats: 0, tipjar: 0 },
    diff,
    seats: 3,
    flash: '',
    flashT: 0,
    ended: false,
    goalBonus: 0,
  };
  g.tray = Array.from({ length: traySize(g.upgrades) }, () => null);
  return g;
}

function startDay(g: Game, day: number, wide: boolean) {
  g.day = day;
  g.phase = 'play';
  g.time = SHIFT_LEN;
  g.dayTips = 0;
  g.dayServed = 0;
  g.dayCoins = 0;
  g.goalBonus = 0;
  g.goal = 4 + day;
  g.combo = 0;
  g.customers = [];
  g.pops = [];
  g.grill = [{ state: 'empty', t: 0 }, { state: 'empty', t: 0 }];
  g.fryer = { state: 'empty', t: 0 };
  g.oven = { state: 'empty', t: 0 };
  g.shakeT = 0;
  g.spawnIn = 0.5;
  g.seats = day >= 3 || wide ? 4 : 3;
  const size = traySize(g.upgrades);
  const keep = g.tray.filter((x): x is TrayItem => !!x && !x.burnt).slice(0, size);
  g.tray = Array.from({ length: size }, (_, i) => keep[i] ?? null);
  g.ended = false;
  g.flashT = 0;
}

/* ---------------- sounds ---------------- */

function tone(freq: number, dur: number, type: OscillatorType, gain: number, at = 0, freq2?: number) {
  if (isMuted()) return;
  try {
    const c = audioContext();
    if (c.state !== 'running') return;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freq2) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  } catch {
    /* ignore */
  }
}
function noiseBurst(dur: number, gain: number, freq: number) {
  if (isMuted()) return;
  try {
    const c = audioContext();
    if (c.state !== 'running') return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(f);
    f.connect(g);
    g.connect(c.destination);
    src.start();
  } catch {
    /* ignore */
  }
}
const sfxSizzle = () => noiseBurst(0.35, 0.06, 3800);
const sfxDing = () => { tone(1318, 0.5, 'sine', 0.12); tone(1760, 0.6, 'sine', 0.08, 0.02); };
const sfxCash = () => { tone(1568, 0.08, 'square', 0.05); tone(2093, 0.25, 'square', 0.05, 0.07); tone(2637, 0.3, 'triangle', 0.06, 0.14); };
const sfxServe = () => tone(660, 0.1, 'triangle', 0.07, 0, 990);
const sfxWhoosh = () => noiseBurst(0.22, 0.07, 900);
const sfxNope = () => tone(200, 0.15, 'square', 0.04, 0, 140);
const sfxSigh = () => tone(420, 0.4, 'sine', 0.05, 0, 220);
const sfxFanfare = () => [523, 659, 784, 1046, 1318].forEach((n, i) => tone(n, 0.25, 'triangle', 0.07, i * 0.11));
const sfxBuy = () => { tone(880, 0.08, 'triangle', 0.06); tone(1320, 0.15, 'triangle', 0.06, 0.08); };

/* ---------------- component ---------------- */

export function BlockyDiner() {
  const run = useRun();
  const save = useSave();
  const game = useRef<Game>(newGame(getDifficulty()));
  const [, setTick] = useState(0);
  const wideRef = useRef(typeof window !== 'undefined' ? window.innerWidth >= 760 : true);

  useEffect(() => {
    holdMusic(true);
    return () => holdMusic(false);
  }, []);

  useEffect(() => {
    game.current = newGame(getDifficulty());
    setTick((t) => t + 1);
  }, [run]);

  useEffect(() => {
    const onResize = () => { wideRef.current = window.innerWidth >= 760; };
    window.addEventListener('resize', onResize);
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const g = game.current;
      const paused = getOverlay() !== 'none' || getMode() !== 'diner';
      if (g.phase === 'play' && !paused) {
        step(g, dt);
        acc += dt;
        if (acc > 0.05) {
          acc = 0;
          setTick((t) => t + 1);
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const refresh = () => setTick((t) => t + 1);
  const g = game.current;

  const begin = () => {
    unlockAudio();
    startDay(g, g.phase === 'shop' ? g.day + 1 : 1, wideRef.current);
    sfxDing();
    refresh();
  };

  const flash = (text: string) => {
    g.flash = text;
    g.flashT = 1.2;
  };

  const addToTray = (food: Food) => {
    const i = g.tray.findIndex((x) => !x);
    if (i < 0) {
      flash('Tray is full! Tap a tray item or 🗑️ to clear');
      sfxNope();
      return false;
    }
    g.tray[i] = { food, burnt: false };
    return true;
  };

  const cookTime = (base: number) => base * Math.pow(0.82, g.upgrades.turbo);

  const tapSlot = (slot: Slot, food: Food) => {
    unlockAudio();
    if (g.phase !== 'play') return;
    if (slot.state === 'empty') {
      slot.state = 'cooking';
      slot.t = 0;
      sfxSizzle();
    } else if (slot.state === 'cooking') {
      flash('Still cooking…');
    } else if (slot.state === 'ready') {
      if (addToTray(food)) {
        slot.state = 'empty';
        slot.t = 0;
        sfxServe();
      }
    } else if (slot.state === 'burnt') {
      slot.state = 'empty';
      slot.t = 0;
      sfxWhoosh();
      flash('Tossed the burnt food!');
    }
    refresh();
  };

  const tapShake = () => {
    unlockAudio();
    if (g.phase !== 'play' || g.shakeT > 0) return;
    if (g.tray.every((x) => !!x)) {
      flash('Tray is full! Tap a tray item or 🗑️ to clear');
      sfxNope();
      return;
    }
    g.shakeT = 0.6;
    tone(520, 0.5, 'sawtooth', 0.025, 0, 300);
    refresh();
  };

  const tapIce = () => {
    unlockAudio();
    if (g.phase !== 'play') return;
    if (addToTray('icecream')) sfxServe();
    refresh();
  };

  const trashBurntOrAll = () => {
    unlockAudio();
    if (g.phase !== 'play') return;
    let cleared = false;
    for (const s of g.grill) if (s.state === 'burnt') { s.state = 'empty'; s.t = 0; cleared = true; }
    if (g.fryer.state === 'burnt') { g.fryer.state = 'empty'; g.fryer.t = 0; cleared = true; }
    if (g.oven.state === 'burnt') { g.oven.state = 'empty'; g.oven.t = 0; cleared = true; }
    for (let i = 0; i < g.tray.length; i++) if (g.tray[i]?.burnt) { g.tray[i] = null; cleared = true; }
    if (!cleared && g.tray.some((x) => !!x)) {
      g.tray = g.tray.map(() => null);
      cleared = true;
    }
    if (cleared) sfxWhoosh();
    else sfxNope();
    refresh();
  };

  const tapTrayItem = (i: number) => {
    unlockAudio();
    const it = g.tray[i];
    if (!it || g.phase !== 'play') return;
    g.tray[i] = null;
    sfxWhoosh();
    refresh();
  };

  const serveCustomer = (c: Customer) => {
    unlockAudio();
    if (g.phase !== 'play' || c.state !== 'waiting') return;
    let servedAny = false;
    for (let k = 0; k < c.order.length; k++) {
      if (c.delivered[k]) continue;
      const ti = g.tray.findIndex((x) => x && !x.burnt && x.food === c.order[k]);
      if (ti >= 0) {
        g.tray[ti] = null;
        c.delivered[k] = true;
        servedAny = true;
      }
    }
    if (!servedAny) {
      flash(g.tray.some((x) => !!x) ? "They didn't order that!" : 'Tray is empty — cook something!');
      sfxNope();
      refresh();
      return;
    }
    sfxServe();
    if (c.delivered.every((d) => d)) {
      c.state = 'happy';
      c.leaveT = 0.9;
      g.combo += 1;
      g.bestCombo = Math.max(g.bestCombo, g.combo);
      const base = c.order.reduce((s, f) => s + FOOD[f].price, 0);
      const patienceBonus = Math.round(c.patience * 6);
      const comboBonus = Math.min(10, Math.max(0, g.combo - 1) * 2);
      let tip = base + patienceBonus + comboBonus;
      tip = Math.round(tip * (1 + 0.25 * g.upgrades.tipjar) * (c.vip ? 2 : 1));
      g.tips += tip;
      g.dayTips += tip;
      g.served += 1;
      g.dayServed += 1;
      const raw = 1 + Math.floor(g.combo / 3);
      awardCoins(raw);
      g.dayCoins += Math.max(1, Math.round(raw * coinMult(g.diff)));
      g.pops.push({ id: g.popId++, seat: c.seat, text: '+$' + tip + (c.vip ? ' 👑' : '') + (g.combo >= 2 ? ' 🔥x' + g.combo : ''), kind: 'tip', age: 0 });
      sfxCash();
    }
    refresh();
  };

  const buy = (key: keyof Upgrades, cost: number, max: number) => {
    unlockAudio();
    if (g.upgrades[key] >= max || g.tips < cost) {
      sfxNope();
      return;
    }
    g.tips -= cost;
    g.upgrades[key] += 1;
    if (key === 'tray') {
      const size = traySize(g.upgrades);
      while (g.tray.length < size) g.tray.push(null);
    }
    sfxBuy();
    refresh();
  };

  const foods = foodsForDay(g.day);
  const tune = diffTune(g.diff);
  const trayFoods = new Set(g.tray.filter((x) => x && !x.burnt).map((x) => x!.food));

  const upgradeList: { key: keyof Upgrades; icon: string; name: string; desc: string; max: number; cost: (lv: number) => number }[] = [
    { key: 'turbo', icon: '🔥', name: 'Turbo Stoves', desc: 'Cook faster', max: 3, cost: (lv) => 30 + lv * 30 },
    { key: 'tray', icon: '🍽️', name: 'Bigger Tray', desc: '+1 tray slot', max: 1, cost: () => 40 },
    { key: 'seats', icon: '💺', name: 'Comfy Seats', desc: 'More patience', max: 3, cost: (lv) => 25 + lv * 25 },
    { key: 'tipjar', icon: '💰', name: 'Tip Jar', desc: '+25% tips', max: 3, cost: (lv) => 35 + lv * 35 },
  ];

  return (
    <div className={'din phase-' + g.phase} data-testid="din" data-phase={g.phase} data-day={g.day} data-time={Math.ceil(g.time)} data-tips={g.tips} data-served={g.dayServed} data-goal={g.goal} data-combo={g.combo} data-seats={g.seats} data-customers={g.customers.filter((c) => c.state === 'waiting').length} data-tray={g.tray.map((x) => (x ? (x.burnt ? 'burnt' : x.food) : '-')).join(',')} data-grill={g.grill.map((s) => s.state).join(',')} data-coins={save.coins}>
      <div className="din-top" data-testid="din-top">
        <span className="din-stat">📅 Day <b>{g.day}</b></span>
        <span className={'din-stat timer' + (g.time < 10 && g.phase === 'play' ? ' low' : '')}>⏱️ <b>{Math.max(0, Math.ceil(g.time))}</b>s</span>
        <span className="din-stat">💵 $<b data-testid="din-tips">{g.tips}</b></span>
        <span className="din-stat">🍽️ <b data-testid="din-served">{g.dayServed}</b> / {g.goal}</span>
        <span className={'din-stat combo' + (g.combo >= 2 ? ' hot' : '')}>🔥 x<b>{g.combo}</b></span>
        <span className="din-stat diff">{tune.label}</span>
      </div>

      <div className="din-floor">
        <div className="din-wall" aria-hidden="true"><span>🍔 BLOCKY DINER 🥤</span></div>
        <div className={'din-seats s' + g.seats}>
          {Array.from({ length: g.seats }, (_, seat) => {
            const c = g.customers.find((x) => x.seat === seat);
            const wants = c && c.state === 'waiting' && c.order.some((f, k) => !c.delivered[k] && trayFoods.has(f));
            return (
              <div key={seat} className="din-seat">
                {c && (
                  <button
                    className={'din-customer ' + c.state + (c.vip ? ' vip' : '') + (wants ? ' wants' : '')}
                    data-testid="din-customer"
                    data-seat={seat}
                    data-order={c.order.join(',')}
                    data-delivered={c.delivered.map((d) => (d ? 1 : 0)).join(',')}
                    data-state={c.state}
                    data-vip={c.vip ? 'yes' : 'no'}
                    style={{ ['--cc' as string]: c.color } as CSSProperties}
                    onPointerDown={() => serveCustomer(c)}
                    aria-label="Customer"
                  >
                    <span className="din-bubble">
                      {c.order.map((f, k) => (
                        <span key={k} className={'din-order' + (c.delivered[k] ? ' done' : '')}>{FOOD[f].icon}{c.delivered[k] && <i>✔️</i>}</span>
                      ))}
                    </span>
                    <span className="din-patience"><i style={{ width: Math.max(0, c.patience * 100) + '%', background: c.patience > 0.5 ? '#3DDC64' : c.patience > 0.25 ? '#FFD93B' : '#FF4D4D' }} /></span>
                    <span className={'din-body dhat-' + c.hat}>
                      {c.vip && <span className="din-crown">👑</span>}
                      <span className="din-head"><i /><i /><b className={c.state === 'happy' ? 'smile big' : c.patience < 0.25 ? 'sad' : 'smile'} /></span>
                      <span className="din-torso" />
                    </span>
                  </button>
                )}
                <div className="din-stool" aria-hidden="true" />
                {g.pops.filter((p) => p.seat === seat).map((p) => (
                  <span key={p.id} className={'din-pop ' + p.kind}>{p.text}</span>
                ))}
              </div>
            );
          })}
        </div>
        <div className="din-counter" aria-hidden="true" />
      </div>

      <div className="din-tray" data-testid="din-tray">
        <span className="din-tray-label">🍽️ Tray</span>
        <div className="din-tray-slots">
          {g.tray.map((it, i) => (
            <button key={i} className={'din-tray-slot' + (it ? ' full' : '') + (it?.burnt ? ' burnt' : '')} data-testid="din-tray-slot" data-food={it ? (it.burnt ? 'burnt' : it.food) : ''} onPointerDown={() => tapTrayItem(i)} aria-label={it ? FOOD[it.food].name : 'Empty tray slot'}>
              {it ? (it.burnt ? '💨' : FOOD[it.food].icon) : ''}
            </button>
          ))}
        </div>
        <button className="din-trash" data-testid="din-trash" onPointerDown={trashBurntOrAll} aria-label="Trash">🗑️<span>Trash</span></button>
      </div>

      <div className="din-kitchen">
        <div className="din-station grill">
          <b className="din-station-name">🔥 Grill</b>
          <div className="din-grill-slots">
            {g.grill.map((s, i) => (
              <button key={i} className={'din-cook burger ' + s.state} data-testid={'din-grill-' + i} data-state={s.state} onPointerDown={() => tapSlot(s, 'burger')} aria-label="Grill burger">
                <CookView slot={s} food="burger" total={cookTime(2.5)} />
              </button>
            ))}
          </div>
        </div>
        <Station enabled={foods.includes('fries')} lockDay={2} name="🍟 Fryer">
          <button className={'din-cook fries ' + g.fryer.state} data-testid="din-fryer" data-state={g.fryer.state} onPointerDown={() => foods.includes('fries') && tapSlot(g.fryer, 'fries')} aria-label="Fryer fries">
            <CookView slot={g.fryer} food="fries" total={cookTime(2)} />
          </button>
        </Station>
        <Station enabled={foods.includes('pizza')} lockDay={3} name="🍕 Oven">
          <button className={'din-cook pizza ' + g.oven.state} data-testid="din-oven" data-state={g.oven.state} onPointerDown={() => foods.includes('pizza') && tapSlot(g.oven, 'pizza')} aria-label="Oven pizza">
            <CookView slot={g.oven} food="pizza" total={cookTime(3)} />
          </button>
        </Station>
        <div className="din-station shake">
          <b className="din-station-name">🥤 Shakes</b>
          <button className={'din-cook shake' + (g.shakeT > 0 ? ' pouring' : '')} data-testid="din-shake" onPointerDown={tapShake} aria-label="Pour shake">
            <span className="din-food">🥤</span>
            <small>{g.shakeT > 0 ? 'Pouring…' : 'Tap!'}</small>
          </button>
        </div>
        <Station enabled={foods.includes('icecream')} lockDay={4} name="🍦 Ice Cream">
          <button className="din-cook icecream" data-testid="din-ice" onPointerDown={() => foods.includes('icecream') && tapIce()} aria-label="Scoop ice cream">
            <span className="din-food">🍦</span>
            <small>Tap!</small>
          </button>
        </Station>
      </div>

      {g.flashT > 0 && g.phase === 'play' && <div className="din-flash" data-testid="din-flash">{g.flash}</div>}

      {g.phase === 'intro' && (
        <div className="din-modal-back">
          <section className="din-modal" data-testid="din-intro">
            <p className="din-kicker">Welcome to</p>
            <h2>🍔 Blocky Diner</h2>
            <p className="din-how">Cook food in the kitchen 👇 · It goes to your tray · Tap a customer to serve!</p>
            <p className="din-how small">Day 1: 🍔 Burgers + 🥤 Shakes · Difficulty: <b>{tune.label}</b></p>
            {save.bestDiner > 0 && <p className="din-how small">Best: Day {save.bestDiner}</p>}
            <button className="btn xl din-go" data-testid="din-start" onClick={begin}>Start Day 1</button>
          </section>
        </div>
      )}

      {g.phase === 'shop' && (
        <div className="din-modal-back">
          <section className="din-modal shop" data-testid="din-shop">
            <h2>🎉 Day {g.day} Complete!</h2>
            <div className="din-summary">
              <span>🍽️ Served <b>{g.dayServed}</b>{g.dayServed >= g.goal ? ' ✅ Goal!' : ''}</span>
              <span>💵 Tips <b>${g.dayTips}</b>{g.goalBonus > 0 ? ' (goal +$' + g.goalBonus + ')' : ''}</span>
              <span>🪙 Coins <b>+{g.dayCoins}</b></span>
              <span>🔥 Best combo <b>x{g.bestCombo}</b></span>
            </div>
            <p className="din-bank">Tips to spend: <b>${g.tips}</b></p>
            <div className="din-upgrades">
              {upgradeList.map((u) => {
                const lv = g.upgrades[u.key];
                const maxed = lv >= u.max;
                const cost = u.cost(lv);
                return (
                  <button key={u.key} className={'din-upgrade' + (maxed ? ' maxed' : g.tips < cost ? ' poor' : '')} data-testid={'din-up-' + u.key} data-level={lv} onClick={() => buy(u.key, cost, u.max)}>
                    <span className="din-up-icon">{u.icon}</span>
                    <b>{u.name}</b>
                    <small>{u.desc}</small>
                    <span className="din-up-lv">{'●'.repeat(lv)}{'○'.repeat(u.max - lv)}</span>
                    <span className="din-up-cost">{maxed ? 'MAX' : '$' + cost}</span>
                  </button>
                );
              })}
            </div>
            <button className="btn xl din-go" data-testid="din-next" onClick={begin}>Start Day {g.day + 1}</button>
          </section>
        </div>
      )}
    </div>
  );
}

function Station({ enabled, lockDay, name, children }: { enabled: boolean; lockDay: number; name: string; children: React.ReactNode }) {
  return (
    <div className={'din-station' + (enabled ? '' : ' locked')}>
      <b className="din-station-name">{name}</b>
      {enabled ? children : <div className="din-locked">🔒<small>Day {lockDay}</small></div>}
    </div>
  );
}

function CookView({ slot, food, total }: { slot: Slot; food: Food; total: number }) {
  if (slot.state === 'empty') return (<><span className="din-food ghost">{FOOD[food].icon}</span><small>Tap to cook</small></>);
  if (slot.state === 'cooking') {
    const p = Math.min(1, slot.t / total);
    return (
      <>
        <span className="din-ring" style={{ ['--p' as string]: p } as CSSProperties} />
        <span className="din-food cooking">{FOOD[food].icon}</span>
        <small>Cooking…</small>
      </>
    );
  }
  if (slot.state === 'ready') return (<><span className="din-food">{FOOD[food].icon}</span><small>Ready! Tap</small></>);
  return (<><span className="din-food burnt">💨</span><small>Burnt · tap</small></>);
}

/* ---------------- simulation ---------------- */

function step(g: Game, dt: number) {
  const tune = diffTune(g.diff);
  g.time -= dt;
  if (g.flashT > 0) g.flashT -= dt;

  const tick = (s: Slot, base: number) => {
    if (s.state === 'cooking') {
      s.t += dt;
      if (s.t >= base * Math.pow(0.82, g.upgrades.turbo)) {
        s.state = 'ready';
        s.t = 0;
        sfxDing();
      }
    } else if (s.state === 'ready') {
      s.t += dt;
      if (s.t >= BURN_AFTER) s.state = 'burnt';
    }
  };
  g.grill.forEach((s) => tick(s, 2.5));
  tick(g.fryer, 2);
  tick(g.oven, 3);
  if (g.shakeT > 0) {
    g.shakeT -= dt;
    if (g.shakeT <= 0) {
      g.shakeT = 0;
      const i = g.tray.findIndex((x) => !x);
      if (i >= 0) {
        g.tray[i] = { food: 'shake', burnt: false };
        sfxServe();
      }
    }
  }

  const patienceTime = (20 + 2.5 * g.upgrades.seats + Math.min(6, g.day)) * tune.patience * (g.day === 1 ? 1.25 : 1);
  for (const c of g.customers) {
    if (c.state === 'waiting') {
      c.patience -= dt / patienceTime;
      if (c.patience <= 0) {
        c.state = 'leaving';
        c.leaveT = 0.7;
        g.combo = 0;
        g.pops.push({ id: g.popId++, seat: c.seat, text: 'sigh… 💨', kind: 'sigh', age: 0 });
        sfxSigh();
      }
    } else {
      c.leaveT -= dt;
    }
  }
  g.customers = g.customers.filter((c) => c.state === 'waiting' || c.leaveT > 0);
  for (const p of g.pops) p.age += dt;
  g.pops = g.pops.filter((p) => p.age < 1.4);

  if (g.time > 4) {
    g.spawnIn -= dt;
    if (g.spawnIn <= 0) {
      const occupied = new Set(g.customers.map((c) => c.seat));
      const free: number[] = [];
      for (let s = 0; s < g.seats; s++) if (!occupied.has(s)) free.push(s);
      if (free.length) {
        const seat = free[Math.floor(Math.random() * free.length)];
        const foods = foodsForDay(g.day);
        const maxItems = g.day === 1 ? 2 : 3;
        const roll = Math.random();
        const n = roll < 0.5 ? 1 : roll < 0.85 ? 2 : maxItems;
        const order: Food[] = [];
        for (let i = 0; i < n; i++) order.push(foods[Math.floor(Math.random() * foods.length)]);
        const vip = g.day >= 4 && Math.random() < 0.18;
        g.customers.push({
          id: g.nextId++,
          seat,
          order,
          delivered: order.map(() => false),
          patience: 1,
          vip,
          color: CUSTOMER_COLORS[Math.floor(Math.random() * CUSTOMER_COLORS.length)],
          hat: HATS[Math.floor(Math.random() * HATS.length)],
          state: 'waiting',
          leaveT: 0,
        });
        const rush = g.day >= 4 ? 0.8 : 1;
        g.spawnIn = (2.2 + Math.random() * 2.2) * tune.arrive * rush;
      } else {
        g.spawnIn = 0.5;
      }
    }
  }

  if (g.time <= 0 && !g.ended) {
    g.time = 0;
    g.ended = true;
    g.phase = 'shop';
    if (g.dayServed >= g.goal) {
      const bonus = 10 + g.day * 5;
      g.tips += bonus;
      g.dayTips += bonus;
      g.goalBonus = bonus;
    }
    const raw = 2 + g.day;
    awardCoins(raw);
    g.dayCoins += Math.max(1, Math.round(raw * coinMult(g.diff)));
    commitDiner(g.day);
    sfxFanfare();
  }
}
