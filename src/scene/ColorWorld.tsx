import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sfx } from '../game/audio';
import { takeJump, wishFromCamera } from '../game/input';
import { linkView } from '../game/touch';
import { makeBody, stepBody, TUNE, type Body } from '../game/physics';
import { awardCoins, commitColor, getDifficulty, getOverlay, getSave, setRuntime, showResults } from '../game/store';
import { makeAnim, type AnimState } from './anim';
import { Bursts } from './bursts';
import { makeCam, updateFollowCamera, type Cam } from './camera';
import { Character } from './Character';
import { Pet } from './Pet';
import { Clouds, FunLights, SkyFill } from './stageBits';

const N = 5;
const PITCH = 2.3;

export const DASH_COLORS = [
  { name: 'BLUE', hex: '#2F6BFF' },
  { name: 'PINK', hex: '#FF2D8A' },
  { name: 'GOLD', hex: '#FFD21F' },
  { name: 'GREEN', hex: '#1FBE7A' },
];

type Tile = { x: number; z: number; color: number; state: 'up' | 'drop' | 'gone'; y: number };

type Sim = {
  body: Body;
  time: number;
  round: number;
  target: number;
  phase: 'show' | 'drop' | 'reset';
  timer: number;
  limit: number;
  hearts: number;
  score: number;
  ended: boolean;
  tiles: Tile[];
  flash: '' | 'hurt' | 'yay';
  flashT: number;
  diff: 'normal' | 'hard' | 'turbo';
  colors: number;
};

function makeTiles(colors: number): Tile[] {
  const tiles: Tile[] = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      tiles.push({ x: (i - 2) * PITCH, z: (j - 2) * PITCH, color: Math.floor(Math.random() * colors), state: 'up', y: 0 });
    }
  }
  // guarantee every color appears at least twice
  for (let c = 0; c < colors; c++) {
    let count = tiles.filter((t) => t.color === c).length;
    let guard = 0;
    while (count < 2 && guard < 50) {
      guard++;
      const t = tiles[Math.floor(Math.random() * tiles.length)];
      if (tiles.filter((q) => q.color === t.color).length > 2) {
        t.color = c;
        count++;
      }
    }
  }
  return tiles;
}

function tileAt(tiles: Tile[], x: number, z: number) {
  const i = Math.round(x / PITCH + 2);
  const j = Math.round(z / PITCH + 2);
  if (i < 0 || j < 0 || i >= N || j >= N) return null;
  if (Math.abs(x - (i - 2) * PITCH) > PITCH / 2 || Math.abs(z - (j - 2) * PITCH) > PITCH / 2) return null;
  return tiles[i * N + j];
}

function roundLimit(round: number, diff: Sim['diff']) {
  const base = diff === 'turbo' ? 3.6 : diff === 'hard' ? 4.4 : 5.4;
  const min = diff === 'turbo' ? 1.25 : diff === 'hard' ? 1.6 : 2.0;
  return Math.max(min, base - round * (diff === 'normal' ? 0.2 : 0.26));
}

function createSim(): Sim {
  const diff = getDifficulty();
  const colors = diff === 'normal' ? 3 : 4;
  return {
    body: makeBody(0, 0.3, 0, 0),
    time: 0,
    round: 0,
    target: 0,
    phase: 'show',
    timer: roundLimit(0, diff) + 1.5,
    limit: roundLimit(0, diff) + 1.5,
    hearts: 3,
    score: 0,
    ended: false,
    tiles: makeTiles(colors),
    flash: '',
    flashT: 0,
    diff,
    colors,
  };
}

export function ColorWorld() {
  const sim = useRef<Sim | null>(null);
  if (!sim.current) sim.current = createSim();
  const data = sim.current;
  const { camera, scene } = useThree();
  const cam = useRef<Cam>(makeCam(0));
  const anim = useRef<AnimState>(makeAnim({ who: getSave().active }));
  const tileRefs = useRef<(THREE.Mesh | null)[]>([]);
  const bursts = useRef<Bursts | null>(null);
  const sky = useRef(new THREE.Color('#15152a'));

  useEffect(() => {
    const fx = new Bursts();
    bursts.current = fx;
    scene.add(fx.group);
    const current = sim.current!;
    return () => {
      if (!current.ended) commitColor(current.score);
      scene.remove(fx.group);
      fx.dispose();
    };
  }, [scene]);

  const nextRound = (s: Sim) => {
    s.round += 1;
    s.tiles = makeTiles(s.colors);
    s.target = Math.floor(Math.random() * s.colors);
    s.limit = roundLimit(s.round, s.diff);
    s.timer = s.limit;
    s.phase = 'show';
    // put the player on a safe standing spot: keep position if tile exists, else center
  };

  useFrame((_, dtIn) => {
    const dt = Math.min(dtIn, 0.033);
    const s = sim.current!;
    bursts.current?.update(dt);
    if (s.flashT > 0) s.flashT = Math.max(0, s.flashT - dt);
    if (getOverlay() !== 'none' || s.ended) {
      place(s, anim.current);
      return;
    }
    s.time += dt;

    linkView(camera, s.body);
    const wish = wishFromCamera(cam.current.yaw, s.body);
    const stepped = stepBody(s.body, dt, {
      ...wish,
      jump: takeJump(),
      speed: TUNE.maxSpeed * 1.08,
      jumpV: TUNE.jumpV,
      ground: (x, z) => {
        const t = tileAt(s.tiles, x, z);
        if (!t || t.state !== 'up') return null;
        return 0.3;
      },
      step: 0.3,
    });
    if (stepped.jumped) sfx.jump();

    if (s.phase === 'show' && s.body.y < -5) {
      s.hearts -= 1;
      s.flash = 'hurt';
      s.flashT = 0.4;
      sfx.hurt();
      s.body.x = 0;
      s.body.z = 0;
      s.body.y = 0.3;
      s.body.vx = s.body.vy = s.body.vz = 0;
      if (s.hearts <= 0) s.timer = 0;
    }

    s.timer -= dt;
    if (s.phase === 'show' && s.timer <= 0) {
      const under = tileAt(s.tiles, s.body.x, s.body.z);
      const ok = !!under && under.state === 'up' && under.color === s.target && s.body.y > -0.5;
      for (const t of s.tiles) {
        if (t.color !== s.target) {
          t.state = 'drop';
        }
      }
      if (ok) {
        s.score += 1;
        awardCoins(1);
        sfx.checkpoint();
        s.flash = 'yay';
        s.flashT = 0.3;
        bursts.current?.burst(s.body.x, 1, s.body.z, 12, 4);
      } else {
        s.hearts -= 1;
        s.flash = 'hurt';
        s.flashT = 0.4;
        sfx.hurt();
      }
      s.phase = 'drop';
      s.timer = 1.3;
    } else if (s.phase === 'drop') {
      for (const t of s.tiles) {
        if (t.state === 'drop') {
          t.y -= dt * 9;
          if (t.y < -14) t.state = 'gone';
        }
      }
      if (s.timer <= 0) {
        if (s.hearts <= 0) {
          s.ended = true;
          commitColor(s.score);
          const best = Math.max(getSave().bestColor, s.score);
          showResults({
            title: 'Splash!',
            score: String(s.score),
            best: String(best),
            detail: 'Rounds survived: ' + s.score + '. Get to the matching color before the tiles drop!',
            mode: 'color',
          });
          return;
        }
        const keepHeartLoss = s.hearts;
        void keepHeartLoss;
        nextRound(s);
        // respawn on a target tile
        const spots = s.tiles.filter((t) => t.color === s.target);
        const spot = spots[Math.floor(Math.random() * spots.length)] ?? s.tiles[12];
        void spot;
        s.body.x = 0;
        s.body.z = 0;
        s.body.y = 0.3;
        s.body.vx = s.body.vy = s.body.vz = 0;
        // make sure center tile is standing
        const mid = s.tiles[12];
        mid.state = 'up';
        mid.y = 0;
      }
    }

    place(s, anim.current);
    updateFollowCamera(camera as THREE.PerspectiveCamera, s.body, cam.current, dt, false);
    const c = DASH_COLORS[s.target];
    setRuntime({
      objective: s.phase === 'drop' ? (s.flash === 'hurt' && s.flashT > 0 ? 'Oops! Wrong color' : 'Nice!') : 'Run to ' + c.name + '!',
      hint: '',
      hearts: Math.max(0, s.hearts),
      maxHearts: 3,
      showHearts: true,
      showScore: true,
      showCombo: false,
      showFuel: false,
      showResources: false,
      nearCamp: false,
      isNight: false,
      timerLabel: s.phase === 'show' ? Math.max(0, s.timer).toFixed(1) : '',
      score: s.score,
      combo: 1,
      pills: 'Round ' + (s.round + 1) + ' · Target ' + c.name,
      flash: s.flashT > 0 ? s.flash : '',
    });

    s.tiles.forEach((t, i) => {
      const mesh = tileRefs.current[i];
      if (!mesh) return;
      mesh.visible = t.state !== 'gone';
      mesh.position.set(t.x, t.y, t.z);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const hex = DASH_COLORS[t.color].hex;
      mat.color.set(hex);
      const isTarget = t.color === s.target && s.phase === 'show';
      mat.emissive.set(isTarget ? hex : '#000000');
      mat.emissiveIntensity = isTarget ? 0.25 + Math.max(0, Math.sin(s.time * 9)) * 0.45 : 0;
    });
  });

  return (
    <>
      <SkyFill colorRef={sky} near={24} far={70} />
      <FunLights night />
      <Clouds y={12} spread={36} />
      <mesh position={[0, -16, 0]}>
        <boxGeometry args={[60, 0.4, 60]} />
        <meshStandardMaterial color="#0b0b12" />
      </mesh>
      {data.tiles.map((t, i) => (
        <mesh key={i} ref={(el) => { tileRefs.current[i] = el; }} position={[t.x, 0, t.z]}>
          <boxGeometry args={[PITCH - 0.12, 0.6, PITCH - 0.12]} />
          <meshLambertMaterial color={DASH_COLORS[t.color].hex} emissive={DASH_COLORS[t.color].hex} emissiveIntensity={0.18} />
        </mesh>
      ))}
      <Character anim={anim} />
      <Pet anim={anim} debugKey="follow" />
      <ColorBanner sim={sim} />
    </>
  );
}

/** Big floating target-color sign above the arena. */
function ColorBanner({ sim }: { sim: React.MutableRefObject<Sim | null> }) {
  const ref = useRef<THREE.Mesh>(null);
  const mats = useRef<THREE.MeshBasicMaterial[]>([]);
  useFrame(() => {
    const s = sim.current;
    const m = ref.current;
    if (!s || !m) return;
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.set(DASH_COLORS[s.target].hex);
    m.visible = s.phase === 'show';
    const pulse = 1 + Math.sin(s.time * 8) * 0.08;
    m.scale.setScalar(pulse);
  });
  void mats;
  return (
    <mesh ref={ref} position={[0, 7.2, 7.5]}>
      <boxGeometry args={[3.2, 1.6, 0.3]} />
      <meshBasicMaterial color="#FF2D8A" />
    </mesh>
  );
}

function place(s: Sim, anim: AnimState) {
  anim.x = s.body.x;
  anim.y = s.body.y;
  anim.z = s.body.z;
  anim.yaw = s.body.yaw;
  anim.moving = Math.hypot(s.body.vx, s.body.vz) > 0.45;
  anim.airborne = !s.body.grounded;
  anim.who = getSave().active;
  anim.shadowY = 0.3;
  anim.showSword = false;
}
