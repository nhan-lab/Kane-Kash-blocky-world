import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sfx } from '../game/audio';
import { Bursts } from './bursts';
import { linkView } from '../game/touch';
import { makeCam, updateFollowCamera, type Cam } from './camera';
import { Character } from './Character';
import { Pet } from './Pet';
import { makeAnim, type AnimState } from './anim';
import { Clouds, FunLights, SkyFill } from './stageBits';
import { takeAction, takeJump, wishFromCamera } from '../game/input';
import { makeBody, stepBody, TUNE, type Body } from '../game/physics';
import { awardCoins, commitLava, getDifficulty, getOverlay, getSave, showResults, setRuntime } from '../game/store';

const N = 7;
const PITCH = 1.7;
const ROUND = 45;

type Tile = { x: number; z: number; state: 'safe' | 'warn' | 'lava'; timer: number };
type DropKind = 'coin' | 'gem' | 'speed' | 'jump' | 'magnet';
type Drop = { kind: DropKind; x: number; z: number; active: boolean; life: number };

type Sim = {
  body: Body;
  time: number;
  left: number;
  hearts: number;
  invuln: number;
  score: number;
  coins: number;
  gems: number;
  speedT: number;
  jumpT: number;
  magnetT: number;
  spawn: number;
  power: number;
  ended: boolean;
  who: 'kane' | 'kash';
  diff: 'normal' | 'hard' | 'turbo';
  tiles: Tile[];
  drops: Drop[];
  flash: '' | 'hurt' | 'yay';
  flashT: number;
};

function makeTiles(): Tile[] {
  const tiles: Tile[] = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) tiles.push({ x: (i - 3) * PITCH, z: (j - 3) * PITCH, state: 'safe', timer: 0 });
  }
  return tiles;
}

function tileAt(tiles: Tile[], x: number, z: number) {
  const i = Math.round(x / PITCH + 3);
  const j = Math.round(z / PITCH + 3);
  if (i < 0 || j < 0 || i >= N || j >= N) return null;
  return tiles[i * N + j];
}

function randomTile(tiles: Tile[], avoidLava = true) {
  const pool = tiles.filter((t) => (avoidLava ? t.state !== 'lava' : true));
  return pool[Math.floor(Math.random() * pool.length)] ?? tiles[24];
}

function createSim(): Sim {
  const tiles = makeTiles();
  const drops: Drop[] = [];
  for (let n = 0; n < 10; n++) {
    const t = randomTile(tiles);
    drops.push({ kind: 'coin', x: t.x, z: t.z, active: true, life: 99 });
  }
  for (let n = 0; n < 2; n++) {
    const t = randomTile(tiles);
    drops.push({ kind: 'gem', x: t.x, z: t.z, active: true, life: 99 });
  }
  drops.push({ kind: 'speed', x: 0, z: 0, active: false, life: 0 });
  return {
    body: makeBody(0, 0.2, 0, 0),
    time: 0,
    left: ROUND,
    hearts: 3,
    invuln: 1.2,
    score: 0,
    coins: 0,
    gems: 0,
    speedT: 0,
    jumpT: 0,
    magnetT: 0,
    spawn: 1.2,
    power: 6,
    ended: false,
    who: getSave().active,
    diff: getDifficulty(),
    tiles,
    drops,
    flash: '',
    flashT: 0,
  };
}

export function LavaWorld() {
  const sim = useRef<Sim | null>(null);
  if (!sim.current) sim.current = createSim();
  const data = sim.current;
  const { camera, scene } = useThree();
  const cam = useRef<Cam>(makeCam(0.4));
  const anim = useRef<AnimState>(makeAnim({ who: getSave().active, showSword: false }));
  const tileRefs = useRef<(THREE.Mesh | null)[]>([]);
  const dropRefs = useRef<(THREE.Group | null)[]>([]);
  const bursts = useRef<Bursts | null>(null);
  const sky = useRef(new THREE.Color('#ffd2c4'));

  useEffect(() => {
    const fx = new Bursts();
    bursts.current = fx;
    scene.add(fx.group);
    const current = sim.current!;
    const save = () => {
      if (!current.ended) commitLava(current.score);
    };
    return () => {
      save();
      scene.remove(fx.group);
      fx.dispose();
    };
  }, [scene]);

  useFrame((_, dtIn) => {
    const dt = Math.min(dtIn, 0.033);
    const s = sim.current!;
    bursts.current?.update(dt);
    if (s.flashT > 0) s.flashT = Math.max(0, s.flashT - dt);
    if (getOverlay() !== 'none' || s.ended) {
      sync(s, anim.current, 0);
      return;
    }
    s.time += dt;
    s.left = Math.max(0, s.left - dt);
    if (s.speedT > 0) s.speedT -= dt;
    if (s.jumpT > 0) s.jumpT -= dt;
    if (s.magnetT > 0) s.magnetT -= dt;
    if (s.invuln > 0) s.invuln -= dt;

    s.spawn -= dt;
    if (s.spawn <= 0) {
      s.spawn = s.diff === 'turbo' ? 0.55 : s.diff === 'hard' ? 0.78 : 1.05;
      const warnScale = s.diff === 'turbo' ? 0.55 : s.diff === 'hard' ? 0.75 : 1;
      const safe = s.tiles.filter((t) => t.state === 'safe');
      const cap = s.diff === 'turbo' ? 13 : s.diff === 'hard' ? 10 : 8;
      const keep = s.diff === 'turbo' ? 11 : s.diff === 'hard' ? 14 : 18;
      const maxPick = Math.min(cap, Math.max(0, safe.length - keep));
      const picks: Tile[] = [];
      let guard = 0;
      while (picks.length < maxPick && guard < 30) {
        guard += 1;
        const t = safe[Math.floor(Math.random() * safe.length)];
        if (t && !picks.includes(t)) picks.push(t);
      }
      for (const t of picks) {
        const onPlayer = Math.abs(t.x - s.body.x) < 0.95 && Math.abs(t.z - s.body.z) < 0.95;
        t.state = 'warn';
        t.timer = (onPlayer ? 1.2 : 0.75) * warnScale;
        if (onPlayer) sfx.warn();
      }
    }
    for (const t of s.tiles) {
      if (t.state === 'safe') continue;
      t.timer -= dt;
      if (t.state === 'warn' && t.timer <= 0) {
        t.state = 'lava';
        t.timer = 1.75;
      } else if (t.state === 'lava' && t.timer <= 0) t.state = 'safe';
    }

    if (s.who !== getSave().active) {
      s.who = getSave().active;
      s.body.vy = 5;
    }
    linkView(camera, s.body);
    const wish = wishFromCamera(cam.current.yaw, s.body);
    const action = takeAction();
    if (action.edge) {
      const len = Math.hypot(wish.wishX, wish.wishZ) || 1;
      const fx = wish.moving ? wish.wishX / len : Math.sin(s.body.yaw);
      const fz = wish.moving ? wish.wishZ / len : Math.cos(s.body.yaw);
      s.body.vx += fx * 7.5;
      s.body.vz += fz * 7.5;
      sfx.whoosh();
    }
    const stepped = stepBody(s.body, dt, {
      ...wish,
      jump: takeJump(),
      speed: TUNE.maxSpeed * (s.speedT > 0 ? 1.5 : 1),
      jumpV: TUNE.jumpV * (s.jumpT > 0 ? 1.38 : 1),
      ground: (x, z) => {
        const t = tileAt(s.tiles, x, z);
        if (!t || t.state === 'lava') return null;
        return 0.2;
      },
      step: 0.25,
    });
    if (stepped.jumped) sfx.jump();

    const under = tileAt(s.tiles, s.body.x, s.body.z);
    if ((!under || under.state === 'lava' || s.body.y < -0.45) && s.invuln <= 0) {
      s.hearts -= 1;
      s.invuln = 1.15;
      const safe = s.tiles.filter((t) => t.state !== 'lava');
      let best = safe[0] ?? s.tiles[24];
      let bestD = Infinity;
      for (const t of safe) {
        const d = (t.x - s.body.x) ** 2 + (t.z - s.body.z) ** 2;
        if (d < bestD) {
          best = t;
          bestD = d;
        }
      }
      s.body.x = best.x;
      s.body.z = best.z;
      s.body.y = 0.2;
      s.body.vy = 7;
      s.flash = 'hurt';
      s.flashT = 0.35;
      sfx.hurt();
      bursts.current?.burst(s.body.x, 0.6, s.body.z, 10, 3);
    }

    s.power -= dt;
    if (s.power <= 0 && !s.drops.some((d) => d.active && d.kind !== 'coin' && d.kind !== 'gem')) {
      s.power = 7.5;
      const kinds: DropKind[] = ['speed', 'jump', 'magnet'];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const t = randomTile(s.tiles);
      const slot = s.drops.find((d) => !d.active && d.kind !== 'coin' && d.kind !== 'gem');
      if (slot) {
        slot.kind = kind;
        slot.x = t.x;
        slot.z = t.z;
        slot.active = true;
        slot.life = 8;
      }
    }

    for (const d of s.drops) {
      if (!d.active) continue;
      if (d.kind !== 'coin' && d.kind !== 'gem') {
        d.life -= dt;
        if (d.life <= 0) d.active = false;
      }
      let dx = d.x - s.body.x;
      let dz = d.z - s.body.z;
      let dist = Math.hypot(dx, dz);
      if (s.magnetT > 0 && dist < 4.4 && dist > 0.05) {
        d.x -= (dx / dist) * 7 * dt;
        d.z -= (dz / dist) * 7 * dt;
        dx = d.x - s.body.x;
        dz = d.z - s.body.z;
        dist = Math.hypot(dx, dz);
      }
      if (dist < 0.85) {
        d.active = false;
        if (d.kind === 'coin') {
          s.coins += 1;
          s.score += 10;
          awardCoins(1);
          sfx.coin();
          const spot = randomTile(s.tiles);
          d.x = spot.x;
          d.z = spot.z;
          d.active = true;
        } else if (d.kind === 'gem') {
          s.gems += 1;
          s.score += 40;
          awardCoins(3);
          sfx.power();
          bursts.current?.burst(d.x, 0.6, d.z, 8, 3);
          const spot = randomTile(s.tiles);
          d.x = spot.x;
          d.z = spot.z;
          d.active = true;
        } else if (d.kind === 'speed') {
          s.speedT = 6.5;
          s.score += 15;
          awardCoins(1);
          sfx.power();
        } else if (d.kind === 'jump') {
          s.jumpT = 6.5;
          s.score += 15;
          awardCoins(1);
          sfx.power();
        } else {
          s.magnetT = 6.5;
          s.score += 15;
          awardCoins(1);
          sfx.power();
        }
      }
    }

    const clear = s.left <= 0;
    const fail = s.hearts <= 0;
    if ((clear || fail) && !s.ended) {
      s.ended = true;
      if (clear && s.hearts > 0) {
        s.score += 100;
        awardCoins(5);
        sfx.fanfare();
        bursts.current?.burst(s.body.x, 1, s.body.z, 24, 5);
      }
      commitLava(s.score);
      const best = Math.max(getSave().bestLava, s.score);
      showResults({
        title: clear && s.hearts > 0 ? 'Time!' : 'Nice try!',
        score: String(s.score),
        best: String(best),
        detail: `${s.diff === 'normal' ? 'Normal' : s.diff === 'hard' ? 'Hard' : 'Turbo'} · ${clear && s.hearts > 0 ? 'You stayed sunny!' : 'The lava was tickly.'}`,
        mode: 'lava',
      });
    }

    sync(s, anim.current, dt);
    updateFollowCamera(camera as THREE.PerspectiveCamera, s.body, cam.current, dt, true);
    const pills = [s.speedT > 0 ? 'Speed' : '', s.jumpT > 0 ? 'Jump' : '', s.magnetT > 0 ? 'Magnet' : ''].filter(Boolean).join(' · ');
    setRuntime({
      objective: 'Hop the safe tiles',
      hint: '',
      hearts: s.hearts,
      maxHearts: 3,
      showHearts: true,
      showFuel: false,
      showScore: true,
      showCombo: false,
      showResources: false,
      nearCamp: false,
      isNight: false,
      timerLabel: String(Math.ceil(s.left)),
      score: s.score,
      combo: 1,
      pills,
      flash: s.flashT > 0 ? s.flash : '',
    });

    s.tiles.forEach((t, i) => {
      const mesh = tileRefs.current[i];
      if (!mesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const warnFlash = t.state === 'warn' && Math.sin(s.time * 22) > 0;
      const color = t.state === 'lava' ? '#FF4D1A' : warnFlash ? '#FF2D8A' : t.state === 'warn' ? '#FFC93C' : (i + Math.floor(i / N)) % 2 === 0 ? '#d7e6ff' : '#ffd0e8';
      mat.color.set(color);
      mat.emissive.set(t.state === 'safe' ? '#000000' : color);
      mat.emissiveIntensity = t.state === 'safe' ? 0 : 0.75;
      mesh.position.y = t.state === 'lava' ? -0.28 : t.state === 'warn' ? 0.12 : 0;
      const bang = mesh.parent?.getObjectByName('bang');
      if (bang) bang.visible = t.state === 'warn';
    });
    s.drops.forEach((d, i) => {
      const g = dropRefs.current[i];
      if (!g) return;
      g.visible = d.active;
      g.position.set(d.x, 0.7 + Math.sin(s.time * 4 + i) * 0.08, d.z);
      g.rotation.y += dt * 2;
      const icon = g.children[0] as THREE.Mesh | undefined;
      const mat = icon && (icon.material as THREE.MeshStandardMaterial);
      if (mat && !Array.isArray(mat)) {
        const color = d.kind === 'gem' ? '#FF2D8A' : d.kind === 'speed' ? '#2F6BFF' : d.kind === 'jump' ? '#FF7A32' : d.kind === 'magnet' ? '#F7F8FF' : '#FFC93C';
        mat.color.set(color);
        mat.emissive.set(color);
      }
    });
  });

  return (
    <>
      <SkyFill colorRef={sky} near={18} far={48} />
      <FunLights />
      <Clouds y={9} spread={24} />
      <mesh position={[0, -0.8, 0]}>
        <boxGeometry args={[16, 0.4, 16]} />
        <meshStandardMaterial color="#2a1218" />
      </mesh>
      {data.tiles.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          <mesh ref={(el) => { tileRefs.current[i] = el; }}>
            <boxGeometry args={[1.7, 0.4, 1.7]} />
            <meshStandardMaterial color="#d7e6ff" />
          </mesh>
          <mesh name="bang" position={[0, 0.7, 0]} visible={false}>
            <boxGeometry args={[0.12, 0.55, 0.12]} />
            <meshStandardMaterial color="#FFC93C" emissive="#FFC93C" emissiveIntensity={0.6} />
          </mesh>
        </group>
      ))}
      {data.drops.map((d, i) => (
        <group key={i} ref={(el) => { dropRefs.current[i] = el; }}>
          <mesh>
            <boxGeometry args={d.kind === 'gem' ? [0.36, 0.36, 0.36] : [0.32, 0.32, 0.32]} />
            <meshStandardMaterial
              color={d.kind === 'gem' ? '#FF2D8A' : d.kind === 'speed' ? '#2F6BFF' : d.kind === 'jump' ? '#FF2D8A' : d.kind === 'magnet' ? '#17171F' : '#FFC93C'}
              emissive={d.kind === 'coin' ? '#FFC93C' : d.kind === 'gem' ? '#FF2D8A' : '#8FB4FF'}
              emissiveIntensity={0.4}
            />
          </mesh>
        </group>
      ))}
      <Character anim={anim} />
      <Pet anim={anim} debugKey="follow" />
    </>
  );
}

function sync(s: Sim, anim: AnimState, dt: number) {
  anim.x = s.body.x;
  anim.y = s.body.y;
  anim.z = s.body.z;
  anim.yaw = s.body.yaw;
  anim.moving = Math.hypot(s.body.vx, s.body.vz) > 0.45;
  anim.airborne = !s.body.grounded;
  anim.who = getSave().active;
  anim.blink = s.invuln;
  anim.shadowY = 0.2;
  anim.showSword = false;
  if (anim.swing > 0) anim.swing = Math.max(0, anim.swing - dt);
}
