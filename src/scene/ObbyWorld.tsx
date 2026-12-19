import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sfx } from '../game/audio';
import { takeAction, takeJump, wishFromCamera } from '../game/input';
import { makeBody, stepBody, TUNE, type Body } from '../game/physics';
import { awardCoins, commitObby, getDifficulty, getOverlay, getSave, pushToast, setRuntime, showResults } from '../game/store';
import { makeAnim, type AnimState } from './anim';
import { Bursts } from './bursts';
import { linkView } from '../game/touch';
import { makeCam, updateFollowCamera, type Cam } from './camera';
import { Character } from './Character';
import { Pet } from './Pet';
import { createCourse, platformUnder, tickCourse, type CoursePlat } from './course';
import { Clouds, FunLights, SkyFill } from './stageBits';

type Sim = {
  body: Body;
  time: number;
  clock: number;
  started: boolean;
  finished: boolean;
  cp: number;
  flipped: boolean;
  respawn: number;
  riding: CoursePlat | null;
  plats: CoursePlat[];
  diff: 'normal' | 'hard' | 'turbo';
};

function spinHit(p: CoursePlat, angle: number, body: Body) {
  const py = body.y + 0.75 - (p.top + 1.22);
  const pz = body.z - p.liveZ;
  const px = body.x - p.liveX;
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  const ly = py * c - pz * s;
  const lz = py * s + pz * c;
  return Math.abs(px) < 0.55 && Math.abs(lz) < 0.42 && Math.abs(ly) < 1.28;
}

export function ObbyWorld() {
  const sim = useRef<Sim | null>(null);
  if (!sim.current) {
    const plats = createCourse();
    const start = plats[0];
    sim.current = {
      body: makeBody(start.x, start.top + 0.05, start.z - 1.2, 0),
      time: 0,
      clock: 0,
      started: false,
      finished: false,
      cp: 0,
      flipped: false,
      respawn: 0,
      riding: null,
      plats,
      diff: getDifficulty(),
    };
  }
  const data = sim.current;
  const { camera, scene } = useThree();
  const cam = useRef<Cam>(makeCam(0));
  const anim = useRef<AnimState>(makeAnim({ who: getSave().active }));
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const bursts = useRef<Bursts | null>(null);
  const trophy = useRef<THREE.Group>(null);
  const sky = useRef(new THREE.Color('#b9dcff'));

  useEffect(() => {
    const fx = new Bursts();
    bursts.current = fx;
    scene.add(fx.group);
    return () => {
      scene.remove(fx.group);
      fx.dispose();
    };
  }, [scene]);

  useFrame((_, dtIn) => {
    const dt = Math.min(dtIn, 0.033);
    const s = sim.current!;
    bursts.current?.update(dt);
    s.clock += dt;
    if (s.respawn > 0) s.respawn -= dt;
    if (getOverlay() !== 'none') return;

    tickCourse(s.plats, s.clock * (s.diff === 'turbo' ? 1.75 : s.diff === 'hard' ? 1.35 : 1));
    if (s.riding && !s.finished) {
      s.body.x += s.riding.dx;
      s.body.z += s.riding.dz;
    }
    linkView(camera, s.body);
    const wish = wishFromCamera(cam.current.yaw, s.body);
    const jump = takeJump();
    if (!s.started && (wish.moving || jump)) s.started = true;
    if (s.started && !s.finished) s.time += dt;
    const action = takeAction();
    const stepped = stepBody(s.body, dt, {
      ...wish,
      jump,
      speed: TUNE.maxSpeed,
      jumpV: TUNE.jumpV,
      ground: (x, z, feet) => platformUnder(s.plats, x, z, feet, TUNE.stepAir)?.top ?? null,
      step: TUNE.stepAir,
    });
    if (stepped.jumped) sfx.jump();
    if (action.edge && !stepped.jumped && !s.body.grounded && !s.flipped) {
      s.body.vy = 8.6;
      s.flipped = true;
      s.body.grounded = false;
      sfx.jump();
    }
    if (s.body.grounded) s.flipped = false;

    const under = s.body.grounded ? platformUnder(s.plats, s.body.x, s.body.z, s.body.y + 0.2, TUNE.stepAir) : null;
    if (under && stepped.landed && under.kind === 'bounce') {
      s.body.vy = TUNE.bounceV;
      s.body.grounded = false;
      sfx.jump();
    }
    if (under && under.cp > s.cp) {
      s.cp = under.cp;
      sfx.checkpoint();
      pushToast('Checkpoint!');
    }
    if (under && under.kind === 'finish' && !s.finished) {
      s.finished = true;
      sfx.fanfare();
      bursts.current?.burst(s.body.x, s.body.y + 1.2, s.body.z, 30, 6);
      commitObby(s.time);
      awardCoins(s.diff === 'turbo' ? 6 : s.diff === 'hard' ? 4 : 3);
      const best = getSave().bestObby;
      const show = best === 0 ? s.time : Math.min(best, s.time);
      showResults({
        title: 'Trophy!',
        score: `${s.time.toFixed(1)}s`,
        best: `${show.toFixed(1)}s`,
        detail: 'You finished the jumps!',
        mode: 'obby',
      });
    }
    s.riding = s.body.grounded ? under : null;

    for (const p of s.plats) {
      if (!p.spin || s.finished) continue;
      const angle = s.clock * 1.35 * (s.diff === 'turbo' ? 1.9 : s.diff === 'hard' ? 1.45 : 1) + p.z * 0.1;
      if (s.respawn <= 0 && spinHit(p, angle, s.body)) {
        s.respawn = 0.7;
        const pad = s.plats.find((q) => q.cp === s.cp) ?? s.plats[0];
        s.body.x = pad.liveX;
        s.body.y = pad.top + 0.1;
        s.body.z = pad.liveZ;
        s.body.vx = s.body.vy = s.body.vz = 0;
        s.flipped = false;
        pushToast('Jump the bar!');
        sfx.bonk();
      }
    }

    const pad = s.plats.find((q) => q.cp === s.cp) ?? s.plats[0];
    if (s.body.y < pad.top - 8 && s.respawn <= 0) {
      s.respawn = 0.6;
      s.body.x = pad.liveX;
      s.body.y = pad.top + 0.1;
      s.body.z = pad.liveZ;
      s.body.vx = s.body.vy = s.body.vz = 0;
      s.flipped = false;
      pushToast('Try again!');
      sfx.checkpoint();
    }

    const a = anim.current;
    a.x = s.body.x;
    a.y = s.body.y;
    a.z = s.body.z;
    a.yaw = s.body.yaw;
    a.moving = wish.moving;
    a.airborne = !s.body.grounded;
    a.who = getSave().active;
    a.shadowY = under ? under.top : s.body.y;
    a.showSword = false;
    updateFollowCamera(camera as THREE.PerspectiveCamera, s.body, cam.current, dt, true);

    s.plats.forEach((p, i) => {
      const g = groupRefs.current[i];
      if (!g) return;
      g.position.set(p.liveX, 0, p.liveZ);
      const bar = g.getObjectByName('bar');
      if (bar) bar.rotation.x = s.clock * 1.35 * (s.diff === 'turbo' ? 1.9 : s.diff === 'hard' ? 1.45 : 1) + p.z * 0.1;
    });
    if (trophy.current) trophy.current.rotation.y += dt * 1.6;

    setRuntime({
      objective: s.finished ? 'You did it!' : 'Jump to the trophy',
      hint: s.cp > 0 ? `Flag ${s.cp}` : 'Start',
      timerLabel: s.time.toFixed(1),
      showHearts: false,
      showScore: false,
      showCombo: false,
      showFuel: false,
      showResources: false,
      nearCamp: false,
      isNight: false,
      score: Math.floor(s.time * 10),
      pills: '',
      flash: '',
    });
  });

  return (
    <>
      <SkyFill colorRef={sky} near={30} far={90} />
      <FunLights />
      <Clouds y={22} spread={50} />
      {data.plats.map((p, i) => (
        <group key={i} ref={(el) => { groupRefs.current[i] = el; }} position={[p.liveX, 0, p.liveZ]}>
          <mesh position={[0, p.top - p.h / 2, 0]}>
            <boxGeometry args={[p.w, p.h, p.d]} />
            <meshStandardMaterial color={p.color} roughness={0.55} />
          </mesh>
          {p.kind === 'bounce' && (
            <mesh position={[0, p.top + 0.08, 0]}>
              <boxGeometry args={[p.w * 0.7, 0.12, p.d * 0.7]} />
              <meshStandardMaterial color="#fff6c8" emissive="#FFC93C" emissiveIntensity={0.45} />
            </mesh>
          )}
          {p.kind === 'checkpoint' && (
            <mesh position={[0, p.top + 0.8, 0]}>
              <boxGeometry args={[0.12, 1.4, 0.12]} />
              <meshStandardMaterial color="#F7F8FF" />
            </mesh>
          )}
          {p.kind === 'checkpoint' && (
            <mesh position={[0.28, p.top + 1.35, 0]}>
              <boxGeometry args={[0.46, 0.28, 0.08]} />
              <meshStandardMaterial color="#FF2D8A" />
            </mesh>
          )}
          {p.spin && (
            <mesh name="bar" position={[0, p.top + 1.22, 0]}>
              <boxGeometry args={[0.32, 2.55, 0.32]} />
              <meshStandardMaterial color="#FF2D8A" emissive="#FF2D8A" emissiveIntensity={0.45} />
            </mesh>
          )}
          {p.kind === 'finish' && (
            <group ref={trophy} position={[0, p.top + 0.7, 0]}>
              <mesh>
                <boxGeometry args={[0.9, 0.28, 0.9]} />
                <meshStandardMaterial color="#FFC93C" emissive="#FFC93C" emissiveIntensity={0.3} />
              </mesh>
              <mesh position={[0, 0.45, 0]}>
                <boxGeometry args={[0.42, 0.55, 0.42]} />
                <meshStandardMaterial color="#2F6BFF" />
              </mesh>
              <mesh position={[0, 0.9, 0]}>
                <boxGeometry args={[0.7, 0.16, 0.16]} />
                <meshStandardMaterial color="#FF2D8A" emissive="#FF2D8A" emissiveIntensity={0.4} />
              </mesh>
            </group>
          )}
        </group>
      ))}
      {[
        [-9, 3, 12],
        [10, 5, 36],
        [-11, 7, 60],
        [12, 9, 84],
      ].map(([x, y, z]) => (
        <mesh key={`${x}-${z}`} position={[x, y, z]}>
          <boxGeometry args={[2.2, 0.7, 2.2]} />
          <meshStandardMaterial color="#17171F" />
        </mesh>
      ))}
      <Character anim={anim} />
      <Pet anim={anim} debugKey="follow" />
    </>
  );
}
