import { useEffect, useRef, useState } from 'react';
import { audioContext, holdMusic, isMuted, unlockAudio } from '../game/audio';
import { addCoins, commitPiano, getMode, getOverlay, setMode, setOverlay, useRun, useSave } from '../game/store';

type TrackId = 'bounce' | 'neon' | 'turbo';

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// Original kid-friendly melodies, written as MIDI note numbers.
const TRACKS: Record<TrackId, { name: string; hint: string; notes: number[]; beat: number; color: string }> = {
  bounce: {
    name: 'Arcade Bounce',
    hint: 'Bouncy & easy',
    beat: 0.46,
    color: '#2F6BFF',
    notes: [60, 64, 67, 72, 67, 64, 65, 69, 72, 77, 72, 69, 67, 71, 74, 79, 74, 71, 72, 67, 64, 60, 62, 65, 69, 74, 72, 67, 64, 60],
  },
  neon: {
    name: 'Neon Rush',
    hint: 'Faster groove',
    beat: 0.36,
    color: '#FF2D8A',
    notes: [69, 72, 76, 72, 69, 67, 69, 72, 74, 77, 81, 77, 74, 72, 74, 77, 76, 79, 83, 79, 76, 74, 76, 79, 81, 79, 76, 72, 69, 72, 76, 81],
  },
  turbo: {
    name: 'Turbo Pro',
    hint: 'For pros only',
    beat: 0.29,
    color: '#FFC93C',
    notes: [64, 67, 71, 76, 74, 71, 67, 64, 65, 69, 72, 77, 76, 72, 69, 65, 67, 71, 74, 79, 77, 74, 71, 67, 72, 76, 79, 84, 83, 79, 76, 72, 71, 67, 64, 60],
  },
};

const LANE_COLORS = ['#2F6BFF', '#FF2D8A', '#2F6BFF', '#FF2D8A'];
const KEYS: Record<string, number> = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
const KEY_LABELS = ['D', 'F', 'J', 'K'];

type Tile = { id: number; lane: number; note: number; y: number; hit: boolean; missed: boolean };
type Burst = { lane: number; y: number; t: number; good: boolean };

type Game = {
  tiles: Tile[];
  bursts: Burst[];
  nextSpawn: number;
  seq: number;
  speed: number; // fraction of height per second
  score: number;
  combo: number;
  bestCombo: number;
  hits: number;
  state: 'ready' | 'play' | 'over';
  last: number;
  laneFlash: number[];
  shake: number;
  idSeq: number;
  started: boolean;
};

const TILE_H = 0.2; // fraction of play height
const HIT_LINE = 0.8;

function laneFor(note: number, prev: number) {
  let lane = ((note % 12) * 7 + Math.floor(note / 12)) % 4;
  if (lane === prev && Math.random() < 0.6) lane = (lane + 1 + Math.floor(Math.random() * 3)) % 4;
  return lane;
}

function pianoNote(note: number) {
  if (isMuted()) return;
  const c = audioContext();
  if (c.state !== 'running') return;
  const f = midi(note);
  const t = c.currentTime;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  const o1 = c.createOscillator();
  o1.type = 'triangle';
  o1.frequency.value = f;
  const o2 = c.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = f * 2;
  const g2 = c.createGain();
  g2.gain.value = 0.35;
  o1.connect(g);
  o2.connect(g2);
  g2.connect(g);
  g.connect(c.destination);
  o1.start(t);
  o2.start(t);
  o1.stop(t + 0.6);
  o2.stop(t + 0.6);
}

function badSound() {
  if (isMuted()) return;
  const c = audioContext();
  if (c.state !== 'running') return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(160, t);
  o.frequency.exponentialRampToValueAtTime(60, t + 0.3);
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g);
  g.connect(c.destination);
  o.start(t);
  o.stop(t + 0.35);
}

export function PianoTiles() {
  const run = useRun();
  const save = useSave();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [track, setTrack] = useState<TrackId>('bounce');
  const [phase, setPhase] = useState<'menu' | 'play' | 'over'>('menu');
  const [result, setResult] = useState({ score: 0, coins: 0, combo: 0, best: 0, reason: '' });
  const trackRef = useRef<TrackId>(track);
  trackRef.current = track;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const game = useRef<Game | null>(null);
  const startRef = useRef<() => void>(() => {});

  const newGame = (): Game => ({
    tiles: [],
    bursts: [],
    nextSpawn: 0,
    seq: 0,
    speed: 0.42,
    score: 0,
    combo: 0,
    bestCombo: 0,
    hits: 0,
    state: 'ready',
    last: performance.now(),
    laneFlash: [0, 0, 0, 0],
    shake: 0,
    idSeq: 1,
    started: false,
  });

  useEffect(() => {
    holdMusic(true);
    return () => holdMusic(false);
  }, []);

  useEffect(() => {
    game.current = newGame();
    setPhase('menu');
  }, [run]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;

    const finish = (reason: string) => {
      const g = game.current!;
      if (g.state === 'over') return;
      g.state = 'over';
      g.shake = 0.4;
      badSound();
      const id = trackRef.current;
      commitPiano(id, g.score);
      const coins = g.hits > 0 ? Math.max(1, Math.floor(g.score / 6)) : 0;
      if (coins) addCoins(coins);
      const best = Math.max(save.bestPiano[id], g.score);
      window.setTimeout(() => {
        setResult({ score: g.score, coins, combo: g.bestCombo, best, reason });
        setPhase('over');
      }, 550);
    };

    const tapLane = (lane: number) => {
      const g = game.current;
      if (!g || phaseRef.current !== 'play' || g.state === 'over') return;
      if (getOverlay() !== 'none') return;
      unlockAudio();
      g.laneFlash[lane] = 0.18;
      if (g.state === 'ready') {
        g.state = 'play';
        g.started = true;
      }
      // lowest unhit tile in this lane that is on screen
      let cand: Tile | null = null;
      for (const t of g.tiles) {
        if (t.lane !== lane || t.hit || t.missed) continue;
        if (!cand || t.y > cand.y) cand = t;
      }
      if (!cand) {
        // nothing in this lane: wrong lane tap
        const anyVisible = g.tiles.some((t) => !t.hit && !t.missed && t.y + TILE_H > 0);
        if (anyVisible && g.hits > 0) finish('Wrong lane!');
        return;
      }
      const top = cand.y;
      const bottom = cand.y + TILE_H;
      // generous window: tile must be reasonably near the hit zone
      if (bottom < HIT_LINE - 0.42 || top > 1.02) {
        if (bottom < HIT_LINE - 0.42) return; // tapped too early, ignore gently
        finish('Missed!');
        return;
      }
      cand.hit = true;
      g.hits += 1;
      g.combo += 1;
      g.bestCombo = Math.max(g.bestCombo, g.combo);
      g.score += 10 + Math.min(20, Math.floor(g.combo / 5) * 2);
      g.bursts.push({ lane, y: cand.y + TILE_H / 2, t: 0.35, good: true });
      pianoNote(cand.note);
      g.speed = Math.min(1.35, g.speed + 0.012 + g.hits * 0.0004);
    };

    startRef.current = () => {
      game.current = newGame();
    };

    const onKey = (e: KeyboardEvent) => {
      const lane = KEYS[e.code];
      if (lane === undefined) return;
      e.preventDefault();
      if (e.repeat) return;
      tapLane(lane);
    };
    window.addEventListener('keydown', onKey);

    const laneAt = (clientX: number) => {
      const r = canvas.getBoundingClientRect();
      const x = (clientX - r.left) / r.width;
      return Math.max(0, Math.min(3, Math.floor(x * 4)));
    };
    const onPointer = (e: PointerEvent) => {
      if (phaseRef.current !== 'play') return;
      e.preventDefault();
      tapLane(laneAt(e.clientX));
    };
    canvas.addEventListener('pointerdown', onPointer);

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const g = game.current;
      if (!g) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
        canvas.width = Math.floor(W * dpr);
        canvas.height = Math.floor(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      let dt = Math.min(0.05, (now - g.last) / 1000);
      g.last = now;
      const paused = getOverlay() !== 'none' || getMode() !== 'piano';
      if (paused) dt = 0;
      const playing = phaseRef.current === 'play';
      const tr = TRACKS[trackRef.current];

      if (playing && g.state !== 'over' && !paused) {
        for (let i = 0; i < 4; i++) g.laneFlash[i] = Math.max(0, g.laneFlash[i] - dt);
        g.shake = Math.max(0, g.shake - dt);
        if (g.state === 'play') {
          for (const t of g.tiles) t.y += g.speed * dt * (1 + Math.min(0.6, g.hits * 0.006));
          g.nextSpawn -= dt * g.speed * 2.2;
          // spawn when last tile has moved down enough
          const lastTile = g.tiles[g.tiles.length - 1];
          if (!lastTile || lastTile.y > TILE_H * 1.02) {
            const note = tr.notes[g.seq % tr.notes.length];
            const prevLane = lastTile ? lastTile.lane : -1;
            g.tiles.push({ id: g.idSeq++, lane: laneFor(note, prevLane), note, y: lastTile ? lastTile.y - TILE_H : -TILE_H, hit: false, missed: false });
            g.seq += 1;
          }
          for (const t of g.tiles) {
            if (!t.hit && !t.missed && t.y > 1.0) {
              t.missed = true;
              g.bursts.push({ lane: t.lane, y: 0.92, t: 0.4, good: false });
              finish('Missed a tile!');
            }
          }
          g.tiles = g.tiles.filter((t) => t.y < 1.4 && !(t.hit && t.y > 1.05));
        } else if (g.state === 'ready' && g.tiles.length === 0) {
          // show a starting tile waiting near the hit line
          const note = tr.notes[0];
          g.tiles.push({ id: g.idSeq++, lane: laneFor(note, -1), note, y: HIT_LINE - TILE_H, hit: false, missed: false });
          g.seq = 1;
          let y = HIT_LINE - TILE_H;
          while (y > -TILE_H) {
            y -= TILE_H;
            const n = tr.notes[g.seq % tr.notes.length];
            const prev = g.tiles[g.tiles.length - 1].lane;
            g.tiles.push({ id: g.idSeq++, lane: laneFor(n, prev), note: n, y, hit: false, missed: false });
            g.seq += 1;
          }
        }
        for (const b of g.bursts) b.t -= dt;
        g.bursts = g.bursts.filter((b) => b.t > 0);
      }

      // ---- draw ----
      ctx.save();
      if (g.shake > 0) ctx.translate((Math.random() - 0.5) * 14 * g.shake * 2, (Math.random() - 0.5) * 10 * g.shake * 2);
      ctx.fillStyle = '#0b0b12';
      ctx.fillRect(-20, -20, W + 40, H + 40);
      const lw = W / 4;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#10101a' : '#151522';
        ctx.fillRect(i * lw, 0, lw, H);
        if (g.laneFlash[i] > 0) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(47,107,255,0.28)' : 'rgba(255,45,138,0.28)';
          ctx.fillRect(i * lw, 0, lw, H);
        }
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(i * lw, 0);
        ctx.lineTo(i * lw, H);
        ctx.stroke();
      }
      // hit line
      ctx.strokeStyle = 'rgba(255,201,60,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, H * HIT_LINE);
      ctx.lineTo(W, H * HIT_LINE);
      ctx.stroke();

      const pad = Math.max(4, lw * 0.05);
      for (const t of g.tiles) {
        const x = t.lane * lw + pad;
        const y = t.y * H;
        const w = lw - pad * 2;
        const h = TILE_H * H - pad;
        if (t.hit) {
          ctx.globalAlpha = 0.35;
        }
        const col = LANE_COLORS[t.lane];
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, t.lane % 2 === 0 ? '#5b8cff' : '#ff63a8');
        grad.addColorStop(1, col);
        ctx.fillStyle = t.missed ? '#ff3b3b' : grad;
        ctx.shadowColor = col;
        ctx.shadowBlur = 18;
        roundRect(ctx, x, y, w, h, 14);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#05050a';
        ctx.stroke();
        // shine
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        roundRect(ctx, x + 8, y + 8, w - 16, Math.max(4, h * 0.12), 6);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      for (const b of g.bursts) {
        const k = 1 - b.t / 0.35;
        const cx = b.lane * lw + lw / 2;
        const cy = b.y * H;
        ctx.strokeStyle = b.good ? '#FFC93C' : '#ff3b3b';
        ctx.lineWidth = 6 * (1 - k) + 1;
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.beginPath();
        ctx.arc(cx, cy, 20 + k * lw * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // key labels
      ctx.font = '800 ' + Math.round(Math.min(26, lw * 0.22)) + 'px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillText(KEY_LABELS[i], i * lw + lw / 2, H - 18);
      }
      ctx.restore();

      if (playing) {
        // score
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 ' + Math.round(Math.min(64, W * 0.12)) + 'px "Trebuchet MS", sans-serif';
        ctx.shadowColor = '#FF2D8A';
        ctx.shadowBlur = 12;
        ctx.fillText(String(g.score), W / 2, Math.min(150, H * 0.2));
        ctx.shadowBlur = 0;
        if (g.combo >= 3) {
          ctx.fillStyle = '#FFC93C';
          ctx.font = '800 24px "Trebuchet MS", sans-serif';
          ctx.fillText(g.combo + ' combo!', W / 2, Math.min(150, H * 0.2) + 32);
        }
        if (g.state === 'ready') {
          ctx.fillStyle = 'rgba(11,11,18,0.55)';
          ctx.fillRect(0, H * 0.55, W, 90);
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 ' + Math.round(Math.min(30, W * 0.06)) + 'px "Trebuchet MS", sans-serif';
          ctx.fillText('Tap the glowing tile to start!', W / 2, H * 0.55 + 54);
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointerdown', onPointer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const begin = (id: TrackId) => {
    unlockAudio();
    setTrack(id);
    trackRef.current = id;
    game.current = newGame();
    setPhase('play');
  };

  return (
    <div className="piano" data-testid="piano" data-phase={phase}>
      <canvas ref={canvasRef} className="piano-canvas" data-testid="piano-canvas" />
      {phase === 'menu' && (
        <div className="piano-panel" data-testid="piano-menu">
          <p className="piano-kicker">Piano Tiles</p>
          <h2>Blocky Beat</h2>
          <p className="piano-sub">Tap the blue & pink tiles. Don’t miss! Keys: D F J K</p>
          <div className="piano-tracks">
            {(Object.keys(TRACKS) as TrackId[]).map((id) => (
              <button key={id} className="piano-track" style={{ ['--tc' as string]: TRACKS[id].color }} data-testid={'track-' + id} onClick={() => begin(id)}>
                <b>{TRACKS[id].name}</b>
                <small>{TRACKS[id].hint}</small>
                <small>Best {save.bestPiano[id]}</small>
              </button>
            ))}
          </div>
          <button className="btn xl" data-testid="piano-hub" onClick={() => setMode('hub')}>Back to Hub</button>
        </div>
      )}
      {phase === 'over' && (
        <div className="piano-panel" data-testid="piano-over">
          <p className="piano-kicker">{result.reason}</p>
          <h2>{result.score}</h2>
          <p className="piano-sub">Best {result.best} · Top combo {result.combo} · +{result.coins} coins</p>
          <button className="btn xl blue" data-testid="piano-again" onClick={() => begin(trackRef.current)}>Again</button>
          <button className="btn xl pink" onClick={() => { game.current = newGame(); setPhase('menu'); }}>Pick a song</button>
          <button className="btn xl" onClick={() => setOverlay('quick')}>Games</button>
          <button className="btn xl ink" onClick={() => setMode('hub')}>Hub</button>
        </div>
      )}
    </div>
  );
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
