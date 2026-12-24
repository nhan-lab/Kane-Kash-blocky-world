/** Shared helpers for Kash's tap-only toddler games: speech, little sounds and the game API. */
import { useState, type ReactNode } from 'react';
import { audioContext, isMuted } from '../game/audio';

export type GameId =
  | 'shapes' | 'abc' | 'memory' | 'tower' | 'size' | 'sort'
  | 'fire' | 'farm' | 'construction' | 'playground' | 'grocery'
  | 'balloon' | 'hide' | 'shop' | 'dance';

export type Api = {
  /** Correct answer: star, coin, cheer. */
  win: (say?: string) => void;
  /** Gentle miss. */
  miss: (say?: string) => void;
  /** 0 = easiest. Goes up after every few stars in this game. */
  level: () => number;
  later: (fn: () => void, ms: number) => void;
  setPrompt: (node: ReactNode, spoken: string) => void;
  /** Jump straight to another game. */
  go: (id: GameId) => void;
};

export const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}
export function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Pick a random item that is not the previous one. */
export function fresh<T>(list: readonly T[], last?: T): T {
  return pick(list.filter((x) => x !== last));
}

let seq = 0;

export function hush() {
  seq += 1;
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* speech unavailable */
  }
}

export function speak(text: string, delay = 0) {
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

/** One soft synth note, `at` seconds from now. Silent when muted. */
export function note(freq: number, at = 0, dur = 0.18, type: OscillatorType = 'triangle', gain = 0.06, slideTo?: number) {
  if (isMuted()) return;
  const c = audioContext();
  if (c.state !== 'running') return;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.linearRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function useShake() {
  const [shake, setShake] = useState<{ key: string; n: number }>({ key: '', n: 0 });
  const cls = (key: string) => (shake.key === key ? ` lc-wiggle${shake.n % 2}` : '');
  return { cls, bump: (key: string) => setShake((s) => ({ key, n: s.n + 1 })) };
}
