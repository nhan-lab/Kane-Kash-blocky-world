import { useSyncExternalStore } from 'react';
import type { Difficulty } from './difficulty';
import { setControlSpeedValue, type ControlSpeed } from './sensitivity';
import { clearTouchTarget } from './touch';
import {
  type Brother,
  type HatId,
  type PetId,
  type Look,
  type TrailId,
  DEFAULT_LOOKS,
  HAT_PRICE,
  HATS,
  TRAIL_PRICE,
  PET_PRICE,
  MATH_HAT,
  MATH_HAT_CORRECT,
  MATH_TRAIL,
  MATH_TRAIL_SCORE,
  sanitizeLook,
} from './catalog';

export type Mode = 'start' | 'hub' | 'survival' | 'lava' | 'obby' | 'meteor' | 'piano' | 'laser' | 'color' | 'defense' | 'toddler' | 'animals' | 'diner' | 'build' | 'learn' | 'trips' | 'pups' | 'math';
export type Overlay = 'none' | 'quick' | 'locker' | 'results' | 'pause';

export type SaveData = {
  v: 1;
  active: Brother;
  looks: { kane: Look; kash: Look };
  coins: number;
  hats: HatId[];
  trails: TrailId[];
  pets: PetId[];
  bestNights: number;
  bestSurvival: number;
  bestLava: number;
  bestObby: number;
  bestMeteor: number;
  bestLaser: number;
  bestColor: number;
  bestPiano: { bounce: number; neon: number; turbo: number };
  difficulty: Difficulty;
  controlSpeed: ControlSpeed;
  bestDefense: number;
  toddlerStars: number;
  animalStars: number;
  learnStars: number;
  bestDiner: number;
  bestBuild: number;
  mathBest: number;
  mathStreak: number;
  mathCorrect: number;
  muted: boolean;
  welcomed: boolean;
};

export type Results = {
  title: string;
  score: string;
  best: string;
  detail: string;
  mode: Mode;
};

export type Runtime = {
  objective: string;
  hint: string;
  hearts: number;
  maxHearts: number;
  wood: number;
  stone: number;
  berries: number;
  fuel: number;
  sword: number;
  fort: number;
  isNight: boolean;
  nights: number;
  timerLabel: string;
  score: number;
  combo: number;
  pills: string;
  nearCamp: boolean;
  flash: '' | 'hurt' | 'yay';
  showHearts: boolean;
  showFuel: boolean;
  showScore: boolean;
  showCombo: boolean;
  showResources: boolean;
  swordCost: number;
  fortCost: number;
};

const KEY = 'kk-blocky-world-v1';

function freshSave(): SaveData {
  return {
    v: 1,
    active: 'kane',
    looks: { kane: { ...DEFAULT_LOOKS.kane }, kash: { ...DEFAULT_LOOKS.kash } },
    coins: 0,
    hats: [],
    trails: [],
    pets: [],
    bestNights: 0,
    bestSurvival: 0,
    bestLava: 0,
    bestObby: 0,
    bestMeteor: 0,
    bestLaser: 0,
    bestColor: 0,
    bestPiano: { bounce: 0, neon: 0, turbo: 0 },
    difficulty: 'normal',
    controlSpeed: 'normal',
    bestDefense: 0,
    toddlerStars: 0,
    animalStars: 0,
    learnStars: 0,
    bestDiner: 0,
    bestBuild: 0,
    mathBest: 0,
    mathStreak: 0,
    mathCorrect: 0,
    muted: false,
    welcomed: false,
  };
}

function load(): SaveData {
  const base = freshSave();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const data = JSON.parse(raw) as Partial<SaveData>;
    const bp = data.bestPiano ?? { bounce: 0, neon: 0, turbo: 0 };
    const looksIn = data.looks ?? { kane: undefined, kash: undefined };
    return {
      ...base,
      active: data.active === 'kash' ? 'kash' : 'kane',
      looks: {
        kane: sanitizeLook(looksIn.kane, DEFAULT_LOOKS.kane),
        kash: sanitizeLook(looksIn.kash, DEFAULT_LOOKS.kash),
      },
      coins: clampNum(data.coins, 0, 99999),
      hats: Array.isArray(data.hats) ? data.hats.filter((h): h is HatId => typeof h === 'string' && h in HAT_PRICE) : [],
      trails: Array.isArray(data.trails) ? data.trails.filter((t): t is TrailId => typeof t === 'string' && t in TRAIL_PRICE) : [],
      pets: Array.isArray((data as { pets?: unknown }).pets) ? ((data as { pets?: unknown[] }).pets ?? []).filter((t): t is PetId => typeof t === 'string' && t in PET_PRICE) : [],
      bestNights: clampNum(data.bestNights, 0, 9999),
      bestSurvival: clampNum(data.bestSurvival, 0, 999999),
      bestLava: clampNum(data.bestLava, 0, 999999),
      bestObby: clampNum(data.bestObby, 0, 99999, false),
      bestMeteor: clampNum(data.bestMeteor, 0, 999999),
      bestLaser: clampNum(data.bestLaser, 0, 999999),
      bestColor: clampNum(data.bestColor, 0, 999999),
      bestPiano: {
        bounce: clampNum(bp.bounce, 0, 999999),
        neon: clampNum(bp.neon, 0, 999999),
        turbo: clampNum(bp.turbo, 0, 999999),
      },
      difficulty: data.difficulty === 'hard' || data.difficulty === 'turbo' ? data.difficulty : 'normal',
      controlSpeed: data.controlSpeed === 'slow' || data.controlSpeed === 'fast' ? data.controlSpeed : 'normal',
      bestDefense: clampNum(data.bestDefense, 0, 99999),
      toddlerStars: clampNum(data.toddlerStars, 0, 999999),
      animalStars: clampNum(data.animalStars, 0, 999999),
      learnStars: clampNum(data.learnStars, 0, 999999),
      bestDiner: clampNum(data.bestDiner, 0, 9999),
      mathBest: clampNum(data.mathBest, 0, 9999999),
      mathStreak: clampNum(data.mathStreak, 0, 99999),
      mathCorrect: clampNum(data.mathCorrect, 0, 9999999),
      bestBuild: clampNum(data.bestBuild, 0, 9999),
      muted: Boolean(data.muted),
      welcomed: Boolean(data.welcomed),
    };
  } catch {
    return base;
  }
}

function clampNum(v: unknown, min: number, max: number, floor = true) {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : min;
  const x = floor ? Math.floor(n) : n;
  return Math.max(min, Math.min(max, x));
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* private mode */
  }
}

export function freshRuntime(): Runtime {
  return {
    objective: '',
    hint: '',
    hearts: 0,
    maxHearts: 0,
    wood: 0,
    stone: 0,
    berries: 0,
    fuel: 0,
    sword: 1,
    fort: 1,
    isNight: false,
    nights: 0,
    timerLabel: '',
    score: 0,
    combo: 1,
    pills: '',
    nearCamp: false,
    flash: '',
    showHearts: false,
    showFuel: false,
    showScore: false,
    showCombo: false,
    showResources: false,
    swordCost: 3,
    fortCost: 4,
  };
}

let save = load();
setControlSpeedValue(save.controlSpeed);
let welcomeToast = '';
if (!save.welcomed) {
  save = { ...save, welcomed: true, coins: save.coins + 20 };
  persist();
  welcomeToast = '20 free coins!';
}

let mode: Mode = 'start';
let overlay: Overlay = 'none';
let run = 1;
let lockerWho: Brother = save.active;
let results: Results | null = null;
let toast = { text: welcomeToast, id: welcomeToast ? 1 : 0 };
let pending: 'sword' | 'fort' | null = null;

let runtimePending = freshRuntime();
let runtime = runtimePending;

const listeners = new Set<() => void>();
const rtListeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function subscribeRuntime(fn: () => void) {
  rtListeners.add(fn);
  return () => rtListeners.delete(fn);
}

export const getSave = () => save;
export const getMode = () => mode;
export const getOverlay = () => overlay;
export const getRun = () => run;
export const getLockerWho = () => lockerWho;
export const getResults = () => results;
export const getToast = () => toast;
export const getRuntime = () => runtime;

let lastRt = 0;
export function setRuntime(partial: Partial<Runtime>, immediate = false) {
  runtimePending = { ...runtimePending, ...partial };
  const now = performance.now();
  if (immediate || now - lastRt > 140) {
    lastRt = now;
    runtime = runtimePending;
    rtListeners.forEach((fn) => fn());
  }
}

export function setMode(next: Mode) {
  mode = next;
  overlay = 'none';
  results = null;
  run += 1;
  pending = null;
  runtimePending = freshRuntime();
  runtime = runtimePending;
  clearTouchTarget();
  emit();
  rtListeners.forEach((fn) => fn());
}

export function setOverlay(next: Overlay) {
  overlay = next;
  if (next === 'locker') lockerWho = save.active;
  if (next === 'none') results = null;
  clearTouchTarget();
  emit();
}

export function setLockerWho(who: Brother) {
  lockerWho = who;
  emit();
}

export function onEscape() {
  if (overlay === 'results') return;
  if (overlay === 'none') {
    if (mode !== 'start') overlay = 'pause';
  } else {
    overlay = 'none';
  }
  emit();
}

export function toggleMute() {
  save = { ...save, muted: !save.muted };
  persist();
  emit();
}

export function switchBrother() {
  const active: Brother = save.active === 'kane' ? 'kash' : 'kane';
  save = { ...save, active };
  lockerWho = active;
  persist();
  emit();
}

export function setActive(who: Brother) {
  if (save.active === who) return;
  save = { ...save, active: who };
  lockerWho = who;
  persist();
  emit();
}

export function setLook(who: Brother, patch: Partial<Look>) {
  const looks = { ...save.looks, [who]: { ...save.looks[who], ...patch } };
  save = { ...save, looks };
  persist();
  emit();
}

export function addCoins(n: number) {
  if (!Number.isFinite(n) || n === 0) return;
  save = { ...save, coins: Math.max(0, Math.min(99999, save.coins + Math.floor(n))) };
  persist();
  emit();
}

export function equipHat(who: Brother, id: HatId): 'equipped' | 'bought' | 'need' {
  const price = HAT_PRICE[id] ?? 0;
  const owned = price === 0 || save.hats.includes(id);
  // Star hats and math hats are only earned by playing, never bought.
  if (!owned && (HATS.some((h) => h.id === id && (h.stars || h.math)) || save.coins < price)) return 'need';
  save = {
    ...save,
    coins: owned ? save.coins : save.coins - price,
    hats: owned || save.hats.includes(id) ? save.hats : [...save.hats, id],
    looks: { ...save.looks, [who]: { ...save.looks[who], hat: id } },
  };
  persist();
  emit();
  return owned ? 'equipped' : 'bought';
}

export function equipTrail(who: Brother, id: TrailId): 'equipped' | 'bought' | 'need' {
  const price = TRAIL_PRICE[id] ?? 0;
  const owned = price === 0 || save.trails.includes(id);
  if (!owned && (id === MATH_TRAIL || save.coins < price)) return 'need';
  save = {
    ...save,
    coins: owned ? save.coins : save.coins - price,
    trails: owned || save.trails.includes(id) ? save.trails : [...save.trails, id],
    looks: { ...save.looks, [who]: { ...save.looks[who], trail: id } },
  };
  persist();
  emit();
  return owned ? 'equipped' : 'bought';
}

export function equipPet(who: Brother, id: PetId): 'equipped' | 'bought' | 'need' {
  const price = PET_PRICE[id] ?? 0;
  const owned = price === 0 || save.pets.includes(id);
  if (!owned && save.coins < price) return 'need';
  save = {
    ...save,
    coins: owned ? save.coins : save.coins - price,
    pets: owned || save.pets.includes(id) ? save.pets : [...save.pets, id],
    looks: { ...save.looks, [who]: { ...save.looks[who], pet: id } },
  };
  persist();
  emit();
  return owned ? 'equipped' : 'bought';
}

export function commitSurvival(nights: number, score: number) {
  const bestNights = Math.max(save.bestNights, nights);
  const bestSurvival = Math.max(save.bestSurvival, score);
  if (bestNights === save.bestNights && bestSurvival === save.bestSurvival) return;
  save = { ...save, bestNights, bestSurvival };
  persist();
  emit();
}

export function commitLava(score: number) {
  if (score <= save.bestLava) return;
  save = { ...save, bestLava: score };
  persist();
  emit();
}

export function commitMeteor(score: number) {
  if (score <= save.bestMeteor) return;
  save = { ...save, bestMeteor: score };
  persist();
  emit();
}

export function getDifficulty(): Difficulty {
  return save.difficulty;
}

export function difficultyLabel() {
  const d = save.difficulty;
  return d === 'turbo' ? 'Turbo' : d === 'hard' ? 'Hard' : 'Normal';
}

export function coinMultiplier() {
  return save.difficulty === 'turbo' ? 2 : save.difficulty === 'hard' ? 1.5 : 1;
}

/** Coins earned in games scale with difficulty. */
export function awardCoins(n: number) {
  if (!Number.isFinite(n) || n <= 0) return;
  addCoins(Math.max(1, Math.round(n * coinMultiplier())));
}

export function getControlSpeed(): ControlSpeed {
  return save.controlSpeed;
}

export function setControlSpeed(next: ControlSpeed) {
  if (save.controlSpeed === next) return;
  save = { ...save, controlSpeed: next };
  setControlSpeedValue(next);
  persist();
  emit();
}

export function setDifficulty(next: Difficulty) {
  if (save.difficulty === next) return;
  save = { ...save, difficulty: next };
  persist();
  // restart the current game so the new difficulty applies from the start
  if (mode !== 'start' && mode !== 'hub') {
    run += 1;
    overlay = 'none';
    results = null;
    runtimePending = freshRuntime();
    runtime = runtimePending;
    rtListeners.forEach((fn) => fn());
  }
  emit();
}

export function addAnimalStar() {
  save = { ...save, animalStars: Math.min(999999, save.animalStars + 1) };
  persist();
  emit();
  return save.animalStars;
}

export function commitDiner(day: number) {
  if (day <= save.bestDiner) return;
  save = { ...save, bestDiner: Math.min(9999, day) };
  persist();
  emit();
}

export function commitBuild(wave: number) {
  if (wave <= save.bestBuild) return;
  save = { ...save, bestBuild: Math.min(9999, wave) };
  persist();
  emit();
}

/** Sum Storm progress: saves bests and unlocks Kane's math rewards (worn right away). */
export function recordMath(correct: number, score: number, streak: number) {
  const newBest = score > save.mathBest && score > 0;
  const mathCorrect = save.mathCorrect + correct;
  const hat = mathCorrect >= MATH_HAT_CORRECT && !save.hats.includes(MATH_HAT);
  const trail = score >= MATH_TRAIL_SCORE && !save.trails.includes(MATH_TRAIL);
  save = {
    ...save,
    mathCorrect,
    mathBest: Math.max(save.mathBest, score),
    mathStreak: Math.max(save.mathStreak, streak),
    hats: hat ? [...save.hats, MATH_HAT] : save.hats,
    trails: trail ? [...save.trails, MATH_TRAIL] : save.trails,
    looks:
      hat || trail
        ? { ...save.looks, kane: { ...save.looks.kane, ...(hat ? { hat: MATH_HAT } : {}), ...(trail ? { trail: MATH_TRAIL } : {}) } }
        : save.looks,
  };
  persist();
  emit();
  return { newBest, unlocked: [...(hat ? ['Zap Visor'] : []), ...(trail ? ['Lightning Trail'] : [])] };
}

export function commitDefense(wave: number) {
  if (wave <= save.bestDefense) return;
  save = { ...save, bestDefense: wave };
  persist();
  emit();
}

export function addToddlerStar() {
  save = { ...save, toddlerStars: Math.min(999999, save.toddlerStars + 1) };
  persist();
  emit();
  return save.toddlerStars;
}

/** One Learning Corner star: also pays a coin, and unlocks star hats (worn by Kash right away). */
export function addLearnStar() {
  const learnStars = Math.min(999999, save.learnStars + 1);
  const got = HATS.find((h) => h.stars && learnStars >= h.stars && !save.hats.includes(h.id));
  save = {
    ...save,
    learnStars,
    coins: Math.min(99999, save.coins + 1),
    hats: got ? [...save.hats, got.id] : save.hats,
    looks: got ? { ...save.looks, kash: { ...save.looks.kash, hat: got.id } } : save.looks,
  };
  persist();
  emit();
  return got ?? null;
}

export function commitLaser(score: number) {
  if (score <= save.bestLaser) return;
  save = { ...save, bestLaser: score };
  persist();
  emit();
}

export function commitColor(score: number) {
  if (score <= save.bestColor) return;
  save = { ...save, bestColor: score };
  persist();
  emit();
}

export function commitPiano(track: 'bounce' | 'neon' | 'turbo', score: number) {
  if (score <= save.bestPiano[track]) return;
  save = { ...save, bestPiano: { ...save.bestPiano, [track]: score } };
  persist();
  emit();
}

export function commitObby(seconds: number) {
  if (seconds <= 0) return;
  if (save.bestObby !== 0 && seconds >= save.bestObby) return;
  save = { ...save, bestObby: Number(seconds.toFixed(2)) };
  persist();
  emit();
}

export function showResults(next: Results) {
  results = next;
  overlay = 'results';
  emit();
}

export function replay() {
  const keep = mode;
  mode = keep;
  overlay = 'none';
  results = null;
  run += 1;
  pending = null;
  runtimePending = freshRuntime();
  runtime = runtimePending;
  emit();
  rtListeners.forEach((fn) => fn());
}

export function pushToast(text: string) {
  toast = { text, id: toast.id + 1 };
  emit();
}

export function queueUpgrade(kind: 'sword' | 'fort') {
  pending = kind;
}

export function takeUpgrade() {
  const value = pending;
  pending = null;
  return value;
}

export function useSave() {
  return useSyncExternalStore(subscribe, getSave, getSave);
}
export function useMode() {
  return useSyncExternalStore(subscribe, getMode, getMode);
}
export function useRun() {
  return useSyncExternalStore(subscribe, getRun, getRun);
}
export function useOverlay() {
  return useSyncExternalStore(subscribe, getOverlay, getOverlay);
}
export function useLockerWho() {
  return useSyncExternalStore(subscribe, getLockerWho, getLockerWho);
}
export function useResults() {
  return useSyncExternalStore(subscribe, getResults, getResults);
}
export function useToast() {
  return useSyncExternalStore(subscribe, getToast, getToast);
}
export function useRuntime() {
  return useSyncExternalStore(subscribeRuntime, getRuntime, getRuntime);
}

export function installDebug() {
  window.__blocky = {
    get: () => ({
      mode,
      run,
      overlay,
      save,
      runtime,
    }),
  };
}
