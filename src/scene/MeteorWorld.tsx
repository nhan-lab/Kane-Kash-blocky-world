import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sfx } from '../game/audio';
import { takeAction, takeJump, wishFromCamera } from '../game/input';
import { makeBody, stepBody, TUNE, type Body } from '../game/physics';
import { awardCoins, commitMeteor, getDifficulty, getOverlay, getSave, setRuntime, showResults } from '../game/store';
import { makeAnim, type AnimState } from './anim';
import { Bursts } from './bursts';
import { linkView } from '../game/touch';
import { makeCam, updateFollowCamera, type Cam } from './camera';
import { Character } from './Character';
import { Pet } from './Pet';
import { Clouds, FunLights, SkyFill } from './stageBits';

const ROUND = 40;

type Rock = { x: number; z: number; y: number; state: 'off' | 'warn' | 'fall' | 'boom'; t: number };
type Star = { x: number; z: number; active: boolean };

type Sim = {
  body: Body;
  time: number;
  left: number;
  hearts: number;
  invuln: number;
  score: number;
  combo: number;
  spawn: number;
  ended: boolean;
  rocks: Rock[];
  stars: Star[];
  diff: 'normal' | 'hard' | 'turbo';
  flash: '' | 'hurt' | 'yay';
  flashT: number;
};

function spot() {
  return { x: (Math.random() * 2 - 1) * 6.6, z: (Math.random() * 2 - 1) * 6.6 };
}

function createSim(): Sim {
  return {
    body: makeBody(0, 0, 0, 0),
    time: 0,
    left: ROUND,
    hearts: 3,
    invuln: 1,
    score: 0,
    combo: 1,
    spawn: 0.8,
    ended: false,
    diff: getDifficulty(),
    rocks: Array.from({ length: 12 }, () => ({ x: 0, z: 0, y: 16, state: 'off' as const, t: 0 })),
    stars: Array.from({ length: 3 }, () => ({ ...spot(), active: true })),
    flash: '',
    flashT: 0,
  };
}

export function MeteorWorld() {
  const sim = useRef<Sim | null>(null);
  if (!sim.current) sim.current = createSim();
  const data = sim.current;
  const { camera, scene } = useThree();
  const cam = useRef<Cam>(makeCam(0.6));
  const anim = useRef<AnimState>(makeAnim({ who: getSave().active }));
  const rockRefs = useRef<(THREE.Group | null)[]>([]);
  const starRefs = useRef<(THREE.Group | null)[]>([]);
  const bursts = useRef<Bursts | null>(null);
  const sky = useRef(new THREE.Color('#c5d4f5'));

  useEffect(() => {
    const fx = new Bursts();
    bursts.current = fx;
    scene.add(fx.group);
    const current = sim.current!;
    return () => {
      if (!current.ended) commitMeteor(Math.floor(current.score));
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
    s.left -= dt;
    s.score += dt * 12 * s.combo;
    if (s.invuln > 0) s.invuln -= dt;
    s.spawn -= dt;
    if (s.spawn <= 0) {
      const df = s.diff === 'turbo' ? 0.5 : s.diff === 'hard' ? 0.72 : 1;
      s.spawn = Math.max(0.42 * df, (0.9 - s.time * 0.012) * df);
      const burst = s.diff === 'turbo' ? 3 : s.diff === 'hard' ? 2 : 1;
      for (let bi = 0; bi < burst; bi++) {
      const rock = s.rocks.find((r) => r.state === 'off');
      if (rock) {
        const p = spot();
        rock.x = p.x;
        rock.z = p.z;
        rock.y = 16;
        rock.state = 'warn';
        rock.t = 0.85 * (s.diff === 'turbo' ? 0.62 : s.diff === 'hard' ? 0.8 : 1);
      }
      }
    }
    for (const rock of s.rocks) {
      if (rock.state === 'off') continue;
      rock.t -= dt;
      if (rock.state === 'warn' && rock.t <= 0) {
        rock.state = 'fall';
        rock.t = 0.42;
      } else if (rock.state === 'fall') {
        const k = 1 - Math.max(rock.t, 0) / 0.42;
        rock.y = 16 - k * 15.2;
        if (rock.t <= 0) {
          rock.state = 'boom';
          rock.t = 0.32;
          rock.y = 0.7;
          bursts.current?.burst(rock.x, 0.6, rock.z, 12, 4);
          sfx.bonk();
          const d = Math.hypot(rock.x - s.body.x, rock.z - s.body.z);
          if (d < 1.75 && s.invuln <= 0) {
            s.hearts -= 1;
            s.invuln = 1.15;
            s.combo = 1;
            s.flash = 'hurt';
            s.flashT = 0.35;
            sfx.hurt();
            const kdx = s.body.x - rock.x || 1;
            const kdz = s.body.z - rock.z;
            const len = Math.hypot(kdx, kdz) || 1;
            s.body.vx = (kdx / len) * 8;
            s.body.vz = (kdz / len) * 8;
            s.body.vy = 6;
          }
        }
      } else if (rock.state === 'boom' && rock.t <= 0) rock.state = 'off';
    }

    for (const star of s.stars) {
      if (!star.active) continue;
      if (Math.hypot(star.x - s.body.x, star.z - s.body.z) < 0.95) {
        star.active = false;
        const gain = 25 * s.combo;
        s.score += gain;
        awardCoins(1);
        s.combo = Math.min(8, s.combo + 1);
        sfx.coin();
        const next = spot();
        star.x = next.x;
        star.z = next.z;
        star.active = true;
      }
    }

    linkView(camera, s.body);
    const wish = wishFromCamera(cam.current.yaw, s.body);
    const action = takeAction();
    if (action.edge) {
      const len = Math.hypot(wish.wishX, wish.wishZ) || 1;
      const fx = wish.moving ? wish.wishX / len : Math.sin(s.body.yaw);
      const fz = wish.moving ? wish.wishZ / len : Math.cos(s.body.yaw);
      s.body.vx += fx * 8;
      s.body.vz += fz * 8;
      sfx.whoosh();
    }
    const stepped = stepBody(s.body, dt, {
      ...wish,
      jump: takeJump(),
      speed: TUNE.maxSpeed,
      jumpV: TUNE.jumpV,
      ground: () => 0,
      step: 0.2,
    });
    if (stepped.jumped) sfx.jump();
    s.body.x = Math.max(-8.2, Math.min(8.2, s.body.x));
    s.body.z = Math.max(-8.2, Math.min(8.2, s.body.z));

    if ((s.left <= 0 || s.hearts <= 0) && !s.ended) {
      s.ended = true;
      const finalScore = Math.floor(s.score);
      if (s.hearts > 0) {
        sfx.fanfare();
        bursts.current?.burst(s.body.x, 1.2, s.body.z, 24, 5);
      }
      commitMeteor(finalScore);
      const best = Math.max(getSave().bestMeteor, finalScore);
      showResults({
        title: s.hearts > 0 ? 'You dodged!' : 'Big boom!',
        score: String(finalScore),
        best: String(best),
        detail: s.hearts > 0 ? 'Combo champion!' : 'Shake it off!',
        mode: 'meteor',
      });
    }

    place(s, anim.current);
    updateFollowCamera(camera as THREE.PerspectiveCamera, s.body, cam.current, dt, true);
    setRuntime({
      objective: 'Dodge the meteors',
      hint: '',
      hearts: s.hearts,
      maxHearts: 3,
      showHearts: true,
      showScore: true,
      showCombo: true,
      showFuel: false,
      showResources: false,
      nearCamp: false,
      isNight: false,
      timerLabel: String(Math.max(0, Math.ceil(s.left))),
      score: Math.floor(s.score),
      combo: s.combo,
      pills: '',
      flash: s.flashT > 0 ? s.flash : '',
    });

    s.rocks.forEach((rock, i) => {
      const g = rockRefs.current[i];
      if (!g) return;
      g.visible = rock.state !== 'off';
      const ring = g.getObjectByName('ring');
      const cube = g.getObjectByName('cube');
      if (ring) {
        ring.visible = rock.state === 'warn' || rock.state === 'boom';
        ring.position.set(rock.x, 0.08, rock.z);
        const pulse = 1 + Math.sin(s.time * 16) * 0.08;
        ring.scale.setScalar(rock.state === 'boom' ? 1.4 : pulse);
      }
      if (cube) {
        cube.visible = rock.state === 'fall' || rock.state === 'boom';
        cube.position.set(rock.x, rock.y, rock.z);
        cube.rotation.y += dt * 2;
      }
    });
    s.stars.forEach((star, i) => {
      const g = starRefs.current[i];
      if (!g) return;
      g.visible = star.active;
      g.position.set(star.x, 0.7 + Math.sin(s.time * 3 + i) * 0.1, star.z);
      g.rotation.y += dt * 2;
    });
  });

  const walls: [number, number, number, number][] = [
    [0, 0.6, 9.2, 0],
    [0, 0.6, -9.2, 0],
    [9.2, 0.6, 0, 1],
    [-9.2, 0.6, 0, 1],
  ];

  return (
    <>
      <SkyFill colorRef={sky} near={20} far={55} />
      <FunLights />
      <Clouds y={12} spread={30} />
      <mesh position={[0, -0.42, 0]}>
        <boxGeometry args={[18.6, 0.4, 18.6]} />
        <meshStandardMaterial color="#17171F" />
      </mesh>
      {Array.from({ length: 9 }, (_, i) =>
        Array.from({ length: 9 }, (_, j) => {
          const band = (i + j) % 3;
          const color = band === 0 ? '#2F6BFF' : band === 1 ? '#FF2D8A' : '#F4F7FF';
          return (
            <mesh key={`${i}-${j}`} position={[-8 + i * 2, -0.12, -8 + j * 2]}>
              <boxGeometry args={[2, 0.24, 2]} />
              <meshStandardMaterial color={color} />
            </mesh>
          );
        }),
      )}
      {walls.map(([x, y, z, axis]) => (
        <mesh key={`${x}${z}`} position={[x, y, z]}>
          <boxGeometry args={axis ? [0.5, 1.2, 18.4] : [18.4, 1.2, 0.5]} />
          <meshStandardMaterial color={x + z > 0 ? '#2F6BFF' : '#FF2D8A'} />
        </mesh>
      ))}
      {data.rocks.map((_, i) => (
        <group key={i} ref={(el) => { rockRefs.current[i] = el; }}>
          <mesh name="ring" rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.35, 1.45, 28]} />
            <meshBasicMaterial color="#FF2D8A" transparent opacity={0.9} side={THREE.DoubleSide} />
          </mesh>
          <mesh name="cube">
            <boxGeometry args={[1.05, 1.05, 1.05]} />
            <meshStandardMaterial color="#2A2A38" emissive="#FF4D1A" emissiveIntensity={0.65} />
          </mesh>
        </group>
      ))}
      {data.stars.map((_, i) => (
        <group key={i} ref={(el) => { starRefs.current[i] = el; }}>
          <mesh>
            <boxGeometry args={[0.42, 0.42, 0.42]} />
            <meshStandardMaterial color="#FFC93C" emissive="#FFC93C" emissiveIntensity={0.45} />
          </mesh>
          <mesh rotation={[0, 0.8, 0]}>
            <boxGeometry args={[0.7, 0.12, 0.12]} />
            <meshStandardMaterial color="#FF2D8A" emissive="#FF2D8A" emissiveIntensity={0.3} />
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
