let ctx: AudioContext | null = null;
let muted = false;
let started = false;
let musicTimer: number | null = null;
let musicStep = 0;

const MELODY = [262, 330, 392, 523, 392, 330, 294, 392, 494, 392, 330, 262];

function getCtx() {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

export function setMuted(next: boolean) {
  muted = next;
  if (muted) stopMusic();
  else if (started) startMusic();
}

let musicHold = false;

/** Pause the background loop (used by the piano rhythm game). */
export function holdMusic(hold: boolean) {
  musicHold = hold;
  if (hold) stopMusic();
  else if (started && !muted) startMusic();
}

export function isMuted() {
  return muted;
}

export function audioContext() {
  return getCtx();
}

export function unlockAudio() {
  const c = getCtx();
  if (c.state === 'suspended') void c.resume();
  if (!started) {
    started = true;
    if (!muted) startMusic();
  }
}

function beep(freq: number, dur: number, type: OscillatorType, gain: number, freq2?: number) {
  if (muted) return;
  const c = getCtx();
  if (c.state !== 'running') return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime);
  if (freq2 && freq2 > 0) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq2), c.currentTime + dur);
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start();
  o.stop(c.currentTime + dur + 0.02);
}

function noise(dur: number, gain: number, freq = 900) {
  if (muted) return;
  const c = getCtx();
  if (c.state !== 'running') return;
  const length = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, length, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(c.destination);
  src.start();
}

function startMusic() {
  if (musicTimer !== null || muted || musicHold) return;
  const tick = () => {
    if (muted) {
      musicTimer = null;
      return;
    }
    beep(MELODY[musicStep % MELODY.length], 0.16, 'triangle', 0.016);
    musicStep += 1;
    musicTimer = window.setTimeout(tick, 420);
  };
  tick();
}

function stopMusic() {
  if (musicTimer !== null) window.clearTimeout(musicTimer);
  musicTimer = null;
}

export const sfx = {
  zap() {
    beep(1400, 0.12, 'sawtooth', 0.035, 260);
    beep(700, 0.08, 'square', 0.03, 1500);
  },
  boom() {
    noise(0.28, 0.14, 700);
    beep(130, 0.24, 'triangle', 0.07, 45);
  },
  jump() {
    beep(300, 0.12, 'sine', 0.07, 620);
  },
  coin() {
    beep(880, 0.07, 'square', 0.045);
    window.setTimeout(() => beep(1320, 0.09, 'square', 0.04), 70);
  },
  bonk() {
    noise(0.09, 0.12, 1200);
    beep(220, 0.1, 'triangle', 0.06, 90);
  },
  whoosh() {
    beep(540, 0.08, 'sine', 0.03, 180);
  },
  hurt() {
    beep(180, 0.16, 'sawtooth', 0.04, 70);
  },
  heal() {
    beep(520, 0.08, 'sine', 0.05, 780);
  },
  fanfare() {
    [523, 659, 784, 1046].forEach((n, i) => {
      window.setTimeout(() => beep(n, 0.18, 'triangle', 0.06), i * 120);
    });
  },
  click() {
    beep(660, 0.04, 'square', 0.03);
  },
  nope() {
    beep(140, 0.12, 'square', 0.04);
  },
  power() {
    beep(440, 0.1, 'square', 0.05, 880);
  },
  portal() {
    beep(392, 0.08, 'triangle', 0.05, 784);
  },
  checkpoint() {
    beep(698, 0.08, 'sine', 0.05, 880);
  },
  night() {
    beep(196, 0.22, 'triangle', 0.04, 130);
  },
  warn() {
    beep(740, 0.07, 'square', 0.03, 520);
  },
};
