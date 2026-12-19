import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sfx } from '../game/audio';
import { takeAction, takeJump, wishFromCamera } from '../game/input';
import { linkView } from '../game/touch';
import { makeBody, stepBody, TUNE, type Body } from '../game/physics';
import { awardCoins, commitLaser, getDifficulty, getOverlay, getSave, setRuntime, showResults } from '../game/store';
import { makeAnim, type AnimState } from './anim';
import { Bursts } from './bursts';
import { makeCam, updateFollowCamera, type Cam } from './camera';
import { Character } from './Character';
import { Pet } from './Pet';
import { Clouds, FunLights, SkyFill } from './stageBits';

const ARENA = 8.6;

type Beam = {
  angle: number;
  speed: number; // rad/s, signed
  kind: 'low' | 'high';
  arms: number;
  color: string;
};
type Gem = { x: number; z: number; active: boolean; respawn: number };

type Sim = {
  body: Body;
  time: number;
  hearts: number;
  invuln: number;
  score: number;
  gems: number;
  ended: boolean;
  beams: Beam[];
  gemList: Gem[];
  flash: '' | 'hurt' | 'yay';
  flashT: number;
  diff: 'normal' | 'hard' | 'turbo';
  coinTick: number;
};

function gemSpot() {
  const a = Math.random() * Math.PI * 2;
  const r = 2.2 + Math.random() * 5.4;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
}

function createSim(): Sim {
  const diff = getDifficulty();
  const beams: Beam[] = [
    { angle: 0, speed: 0.9, kind: 'low', arms: 1, color: '#FF2D8A' },
    { angle: Math.PI, speed: -0.7, kind: 'low', arms: 1, color: '#2F6BFF' },
  ];
  if (diff !== 'normal') beams.push({ angle: Math.PI / 2, speed: 1.1, kind: 'high', arms: 1, color: '#FFC93C' });
  if (diff === 'turbo') beams.push({ angle: 0.6, speed: -1.3, kind: 'low', arms: 2, color: '#3DDC97' });
  return {
    body: makeBody(0, 0, 5.2, Math.PI),
    time: 0,
    hearts: 3,
    invuln: 1.5,
    score: 0,
    gems: 0,
    ended: false,
    beams,
    gemList: Array.from({ length: 4 }, () => ({ ...gemSpot(), active: true, respawn: 0 })),
    flash: '',
    flashT: 0,
    diff,
    coinTick: 0,
  };
}

function arenaGround(x: number, z: number) {
  return x * x + z * z <= ARENA * ARENA ? 0 : null;
}

export function LaserWorld() {
  const sim = useRef<Sim | null>(null);
  if (!sim.current) sim.current = createSim();
  const data = sim.current;
  const { camera, scene } = useThree();
  const cam = useRef<Cam>(makeCam(0));
  const anim = useRef<AnimState>(makeAnim({ who: getSave().active }));
  const beamRefs = useRef<(THREE.Group | null)[]>([]);
  const gemRefs = useRef<(THREE.Group | null)[]>([]);
  const bursts = useRef<Bursts | null>(null);
  const sky = useRef(new THREE.Color('#1b1b2e'));

  useEffect(() => {
    const fx = new Bursts();
    bursts.current = fx;
    scene.add(fx.group);
    const current = sim.current!;
    return () => {
      if (!current.ended) commitLaser(Math.floor(current.score));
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
      place(s, anim.current);
      return;
    }
    s.time += dt;
    if (s.invuln > 0) s.invuln -= dt;
    const ramp = 1 + Math.min(1.6, s.time * 0.035) + (s.diff === 'turbo' ? 0.45 : s.diff === 'hard' ? 0.22 : 0);
    s.score += dt * 10 * ramp;
    s.coinTick += dt;
    if (s.coinTick >= 10) {
      s.coinTick -= 10;
      awardCoins(1);
    }

    for (const b of s.beams) b.angle += b.speed * ramp * dt;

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
      speed: TUNE.maxSpeed,
      jumpV: TUNE.jumpV,
      ground: (x, z) => arenaGround(x, z),
      blockers: [{ x: 0, z: 0, r: 0.9 }],
      step: 0.3,
    });
    if (stepped.jumped) sfx.jump();
    if (s.body.y < -6) {
      s.body.x = 0;
      s.body.z = 5.2;
      s.body.y = 0;
      s.body.vx = s.body.vy = s.body.vz = 0;
      s.hearts -= 1;
      s.flash = 'hurt';
      s.flashT = 0.35;
      sfx.hurt();
    }

    if (s.invuln <= 0) {
      const px = s.body.x;
      const pz = s.body.z;
      let hit = false;
      for (const b of s.beams) {
        for (let k = 0; k < b.arms; k++) {
          const a = b.angle + (k * Math.PI * 2) / b.arms;
          const dx = Math.cos(a);
          const dz = Math.sin(a);
          const along = px * dx + pz * dz;
          if (along < 0.6 || along > ARENA + 0.3) continue;
          const perp = Math.abs(px * dz - pz * dx);
          if (perp > 0.42) continue;
          if (b.kind === 'low') {
            if (s.body.y < 0.62) hit = true;
          } else if (s.body.y + 1.5 > 1.72 && s.body.y < 2.2) {
            hit = true;
          }
        }
        if (hit) break;
      }
      if (hit) {
        s.hearts -= 1;
        s.invuln = 1.3;
        s.flash = 'hurt';
        s.flashT = 0.35;
        sfx.hurt();
        bursts.current?.burst(px, 0.8, pz, 14, 4);
        const len = Math.hypot(px, pz) || 1;
        s.body.vx = (-px / len) * 5;
        s.body.vz = (-pz / len) * 5;
        s.body.vy = 4;
      }
    }

    for (const g of s.gemList) {
      if (!g.active) {
        g.respawn -= dt;
        if (g.respawn <= 0) {
          const p = gemSpot();
          g.x = p.x;
          g.z = p.z;
          g.active = true;
        }
        continue;
      }
      if (Math.hypot(g.x - s.body.x, g.z - s.body.z) < 0.95 && Math.abs(s.body.y) < 1.6) {
        g.active = false;
        g.respawn = 2.5;
        s.gems += 1;
        s.score += 30;
        awardCoins(1);
        sfx.coin();
        bursts.current?.burst(g.x, 0.7, g.z, 8, 3);
      }
    }

    if (s.hearts <= 0 && !s.ended) {
      s.ended = true;
      const finalScore = Math.floor(s.score);
      commitLaser(finalScore);
      const best = Math.max(getSave().bestLaser, finalScore);
      showResults({
        title: 'Zapped!',
        score: String(finalScore),
        best: String(best),
        detail: s.gems + ' gems collected. Jump the low lasers and stay low under gold ones!',
        mode: 'laser',
      });
    }

    place(s, anim.current);
    updateFollowCamera(camera as THREE.PerspectiveCamera, s.body, cam.current, dt, true);
    setRuntime({
      objective: 'Jump low lasers, stay low under gold',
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
      timerLabel: Math.floor(s.time) + 's',
      score: Math.floor(s.score),
      combo: 1,
      pills: 'Gems ' + s.gems + ' · Speed x' + ramp.toFixed(1),
      flash: s.flashT > 0 ? s.flash : '',
    });

    s.beams.forEach((b, i) => {
      const g = beamRefs.current[i];
      if (!g) return;
      g.rotation.y = -b.angle;
    });
    s.gemList.forEach((gem, i) => {
      const g = gemRefs.current[i];
      if (!g) return;
      g.visible = gem.active;
      g.position.set(gem.x, 0.65 + Math.sin(s.time * 3 + i) * 0.12, gem.z);
      g.rotation.y += dt * 2.2;
    });
  });

  return (
    <>
      <SkyFill colorRef={sky} near={22} far={60} />
      <FunLights night />
      <Clouds y={12} spread={34} />
      <mesh position={[0, -0.5, 0]}>
        <cylinderGeometry args={[ARENA + 0.6, ARENA + 1.2, 0.8, 48]} />
        <meshStandardMaterial color="#101018" />
      </mesh>
      <mesh position={[0, -0.08, 0]}>
        <cylinderGeometry args={[ARENA, ARENA, 0.16, 48]} />
        <meshStandardMaterial color="#1d1d2c" />
      </mesh>
      {[2.5, 5, 7.5].map((r, i) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[r - 0.06, r + 0.06, 64]} />
          <meshBasicMaterial color={i % 2 ? '#FF2D8A' : '#2F6BFF'} transparent opacity={0.55} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.7, 0.85, 2.4, 12]} />
        <meshStandardMaterial color="#17171F" emissive="#2F6BFF" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0, 2.6, 0]}>
        <boxGeometry args={[0.6, 0.6, 0.6]} />
        <meshStandardMaterial color="#FF2D8A" emissive="#FF2D8A" emissiveIntensity={0.8} />
      </mesh>
      {data.beams.map((b, i) => (
        <group key={i} ref={(el) => { beamRefs.current[i] = el; }}>
          {Array.from({ length: b.arms }, (_, k) => {
            const a = (k * Math.PI * 2) / b.arms;
            const y = b.kind === 'low' ? 0.36 : 1.85;
            const len = ARENA - 0.6;
            return (
              <group key={k} rotation={[0, -a, 0]}>
                <mesh position={[0.6 + len / 2, y, 0]}>
                  <boxGeometry args={[len, 0.14, 0.14]} />
                  <meshStandardMaterial color={b.color} emissive={b.color} emissiveIntensity={1.4} />
                </mesh>
                <mesh position={[0.6 + len / 2, y, 0]}>
                  <boxGeometry args={[len, 0.34, 0.34]} />
                  <meshBasicMaterial color={b.color} transparent opacity={0.22} />
                </mesh>
                <mesh position={[ARENA, y / 2 + 0.1, 0]}>
                  <boxGeometry args={[0.3, y + 0.4, 0.3]} />
                  <meshStandardMaterial color="#20202c" />
                </mesh>
              </group>
            );
          })}
        </group>
      ))}
      {data.gemList.map((_, i) => (
        <group key={i} ref={(el) => { gemRefs.current[i] = el; }}>
          <mesh rotation={[0.6, 0.4, 0]}>
            <octahedronGeometry args={[0.36]} />
            <meshStandardMaterial color="#3DDC97" emissive="#3DDC97" emissiveIntensity={0.7} />
          </mesh>
        </group>
      ))}
      <Character anim={anim} />
      <Pet anim={anim} debugKey="follow" />
    </>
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
  anim.blink = s.invuln;
  anim.shadowY = 0;
  anim.showSword = false;
}
