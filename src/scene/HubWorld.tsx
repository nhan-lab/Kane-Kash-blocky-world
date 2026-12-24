import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { otherBrother, type Brother } from '../game/catalog';
import { sfx } from '../game/audio';
import { makeBuddy, randomCheer, stepBuddy, type BuddySim } from '../game/buddy';
import { takeAction, takeJump, wishFromCamera } from '../game/input';
import { dampAngle, makeBody, stepBody, TUNE, type Body } from '../game/physics';
import { addCoins, getOverlay, getSave, pushToast, setMode, setOverlay, setRuntime, type Mode } from '../game/store';
import { makeAnim, type AnimState } from './anim';
import { linkView } from '../game/touch';
import { makeCam, updateFollowCamera, type Cam } from './camera';
import { Character } from './Character';
import { Pet } from './Pet';
import { labelTexture } from './labels';
import { Clouds, FunLights, SkyFill } from './stageBits';

const PORTALS: { mode: Mode; label: string; color: string; x: number; z: number }[] = [
  { mode: 'survival', label: 'CAMP', color: '#1FBE7A', x: 0, z: 7.35 },
  { mode: 'lava', label: 'LAVA', color: '#FF4D1A', x: 7.35, z: 0 },
  { mode: 'obby', label: 'JUMP', color: '#2F6BFF', x: -7.35, z: 0 },
  { mode: 'meteor', label: 'DODGE', color: '#B06BFF', x: 0, z: -7.35 },
  { mode: 'piano', label: 'BEAT', color: '#FFC93C', x: -5.4, z: 5.4 },
  { mode: 'laser', label: 'LASER', color: '#3DDC97', x: 5.4, z: -5.4 },
  { mode: 'color', label: 'COLOR', color: '#FF7A32', x: -5.4, z: -5.4 },
  { mode: 'defense', label: 'DEFEND', color: '#FFC93C', x: 6.3, z: 4.3 },
  { mode: 'toddler', label: '123', color: '#FF2D8A', x: 3.4, z: 7.25 },
  { mode: 'animals', label: 'ANIMALS', color: '#2FA84F', x: 8.03, z: -3.08 },
  { mode: 'diner', label: 'DINER', color: '#FF6A2B', x: -8.59, z: 3.3 },
  { mode: 'build', label: 'BUILD', color: '#19C6D8', x: -3.22, z: -7.97 },
  { mode: 'learn', label: 'LEARN', color: '#FF2D8A', x: -3.2, z: 7.7 },
  { mode: 'trips', label: 'TRIPS', color: '#2F6BFF', x: 3.29, z: -7.95 },
  { mode: 'pups', label: 'PUPS', color: '#FF9CCF', x: -7.95, z: -3.29 },
  { mode: 'math', label: 'MATH', color: '#19E6FF', x: 8.22, z: 2.52 },
];

const COIN_SPOTS = [
  [3.2, 4.2],
  [-3.2, 4.4],
  [4.6, -2.2],
  [-4.4, -2.8],
  [1.6, -5.2],
  [-2.2, 5.6],
  [6.1, 2.4],
  [-5.8, 1.2],
];

type Coin = { x: number; z: number; active: boolean; respawn: number };

type Sim = { body: Body; buddy: BuddySim; time: number; coins: Coin[]; wave: number; who: Brother };

function hubGround(x: number, z: number) {
  return x * x + z * z <= 10.7 * 10.7 ? 0 : null;
}

export function HubWorld() {
  const sim = useRef<Sim | null>(null);
  if (!sim.current) {
    sim.current = {
      body: makeBody(0, 0, 3.3, 0),
      buddy: makeBuddy(-1.2, 0, 4.4),
      time: 0,
      coins: COIN_SPOTS.map(([x, z]) => ({ x, z, active: true, respawn: 0 })),
      wave: 0,
      who: getSave().active,
    };
  }
  const data = sim.current;
  const { camera } = useThree();
  const cam = useRef<Cam>(makeCam(0));
  const playerAnim = useRef<AnimState>(makeAnim({ who: getSave().active }));
  const buddyAnim = useRef<AnimState>(makeAnim({ showName: true, wave: true }));
  const coinRefs = useRef<(THREE.Group | null)[]>([]);
  const portalRefs = useRef<(THREE.Group | null)[]>([]);
  const floorRef = useRef<THREE.InstancedMesh>(null);
  const sky = useRef(new THREE.Color('#9fd0ff'));
  const tiles = useMemo(() => {
    const list: { x: number; z: number; tint: number }[] = [];
    for (let x = -9; x <= 9; x++) {
      for (let z = -9; z <= 9; z++) {
        if (x * x + z * z > 9.2 * 9.2) continue;
        const band = (Math.abs(x) + Math.abs(z)) % 4;
        let tint = band;
        if ((x + z) % 7 === 0) tint = 4;
        else if ((x * 3 + z) % 11 === 0) tint = 5;
        list.push({ x: x * 1.05, z: z * 1.05, tint });
      }
    }
    return list;
  }, []);

  useLayoutEffect(() => {
    const mesh = floorRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const colors = ['#d7e6ff', '#ffd4ea', '#fff4cc', '#e5ffef', '#2F6BFF', '#FF2D8A'].map((c) => new THREE.Color(c));
    tiles.forEach((tile, i) => {
      dummy.position.set(tile.x, -0.16, tile.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, colors[tile.tint] ?? colors[0]);
    });
    mesh.count = tiles.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [tiles]);

  useFrame((_, dtIn) => {
    const dt = Math.min(dtIn, 0.033);
    const s = sim.current!;
    s.time += dt;
    const overlay = getOverlay();
    if (s.wave > 0) s.wave -= dt;
    if (s.who !== getSave().active) {
      s.who = getSave().active;
      s.body.vy = 5;
      sfx.power();
    }

    if (overlay === 'locker') {
      s.body.x += (-1.25 - s.body.x) * Math.min(1, dt * 4);
      s.body.z += (0.15 - s.body.z) * Math.min(1, dt * 4);
      s.body.y = 0;
      s.body.yaw = dampAngle(s.body.yaw, 0, 6, dt);
      s.buddy.x += (1.25 - s.buddy.x) * Math.min(1, dt * 4);
      s.buddy.z += (0.15 - s.buddy.z) * Math.min(1, dt * 4);
      s.buddy.y = 0;
      s.buddy.yaw = dampAngle(s.buddy.yaw, 0, 6, dt);
      s.buddy.wave = true;
      const k = 1 - Math.exp(-4 * dt);
      camera.position.x += (0 - camera.position.x) * k;
      camera.position.y += (2.55 - camera.position.y) * k;
      camera.position.z += (6.2 - camera.position.z) * k;
      camera.lookAt(0, 1.15, 0);
    } else if (overlay === 'none') {
      linkView(camera, s.body);
    const wish = wishFromCamera(cam.current.yaw, s.body);
      const stepped = stepBody(s.body, dt, {
        ...wish,
        jump: takeJump(),
        speed: TUNE.maxSpeed,
        jumpV: TUNE.jumpV,
        ground: (x, z) => hubGround(x, z),
        blockers: [{ x: 0, z: 0, r: 0.95 }],
        step: 0.4,
      });
      if (stepped.jumped) sfx.jump();
      if (s.body.y < -6) {
        s.body.x = 0;
        s.body.y = 0;
        s.body.z = 3.3;
        s.body.vx = s.body.vy = s.body.vz = 0;
        pushToast('Whoops!');
      }
      for (const c of s.coins) {
        if (c.active) continue;
        c.respawn -= dt;
        if (c.respawn <= 0) c.active = true;
      }
      const grab = (x: number, z: number, radius: number) => {
        for (const c of s.coins) {
          if (!c.active) continue;
          if (Math.hypot(c.x - x, c.z - z) > radius) continue;
          c.active = false;
          c.respawn = 8;
          addCoins(1);
          sfx.coin();
          randomCheer(s.buddy);
          return;
        }
      };
      grab(s.body.x, s.body.z, 1.05);
      let seek: { x: number; z: number } | null = null;
      let best = 4;
      for (const c of s.coins) {
        if (!c.active) continue;
        if (Math.hypot(c.x - s.body.x, c.z - s.body.z) > 8) continue;
        const d = Math.hypot(c.x - s.buddy.x, c.z - s.buddy.z);
        if (d < best) {
          best = d;
          seek = c;
        }
      }
      stepBuddy(s.buddy, s.body, dt, hubGround, seek);
      if (seek) grab(s.buddy.x, s.buddy.z, 0.8);

      const action = takeAction();
      let hint = 'Walk into a portal';
      let nearest: (typeof PORTALS)[number] | null = null;
      let nearestD = 99;
      for (const p of PORTALS) {
        const d = Math.hypot(s.body.x - p.x, s.body.z - p.z);
        if (d < nearestD) {
          nearestD = d;
          nearest = p;
        }
      }
      const lockerD = Math.hypot(s.body.x - 4.2, s.body.z - 4.2);
      if (nearest && nearestD < 2.6) hint = nearest.label;
      else if (lockerD < 2.2) hint = 'Locker';
      if (nearest && nearestD < 1.45) {
        sfx.portal();
        setMode(nearest.mode);
        return;
      }
      if (action.edge) {
        if (nearest && nearestD < 2.5) {
          sfx.portal();
          setMode(nearest.mode);
          return;
        }
        if (lockerD < 2) {
          sfx.click();
          setOverlay('locker');
        } else s.wave = 0.9;
      }
      updateFollowCamera(camera as THREE.PerspectiveCamera, s.body, cam.current, dt, true);
      setRuntime({
        objective: 'Pick a glowing portal',
        hint,
        showHearts: false,
        showFuel: false,
        showScore: false,
        showCombo: false,
        showResources: false,
        nearCamp: false,
        isNight: false,
        timerLabel: '',
        pills: '',
        flash: '',
      });
    }

    const active = getSave().active;
    const pa = playerAnim.current;
    pa.x = s.body.x;
    pa.y = s.body.y;
    pa.z = s.body.z;
    pa.yaw = s.body.yaw;
    pa.moving = overlay === 'none' && Math.hypot(s.body.vx, s.body.vz) > 0.4;
    pa.airborne = !s.body.grounded;
    pa.who = active;
    pa.wave = s.wave > 0;
    pa.showName = false;
    pa.showSword = false;
    pa.shadowY = 0;
    const ba = buddyAnim.current;
    ba.x = s.buddy.x;
    ba.y = s.buddy.y;
    ba.z = s.buddy.z;
    ba.yaw = s.buddy.yaw;
    ba.moving = s.buddy.moving;
    ba.wave = s.buddy.wave || overlay === 'locker';
    ba.cheer = s.buddy.cheer;
    ba.cheerT = s.buddy.cheerT;
    ba.who = otherBrother(active);
    ba.showName = true;
    ba.shadowY = 0;

    s.coins.forEach((c, i) => {
      const g = coinRefs.current[i];
      if (!g) return;
      g.visible = c.active;
      g.position.set(c.x, 0.45 + Math.sin(s.time * 3 + i) * 0.1, c.z);
      g.rotation.y += dt * 2;
    });
    portalRefs.current.forEach((g, i) => {
      if (!g) return;
      const ring = g.getObjectByName('ring');
      if (ring) ring.rotation.z = s.time * (0.8 + i * 0.15);
    });
  });

  return (
    <>
      <SkyFill colorRef={sky} near={24} far={64} />
      <FunLights />
      <Clouds y={10} spread={36} />
      <mesh position={[0, -0.55, 0]}>
        <cylinderGeometry args={[12.5, 13, 0.4, 40]} />
        <meshStandardMaterial color="#14141C" />
      </mesh>
      <instancedMesh ref={floorRef} args={[undefined, undefined, tiles.length]}>
        <boxGeometry args={[0.96, 0.32, 0.96]} />
        <meshStandardMaterial color="#ffffff" roughness={0.85} />
      </instancedMesh>
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.35, 0]}>
          <boxGeometry args={[1.1, 0.7, 1.1]} />
          <meshStandardMaterial color="#2F6BFF" />
        </mesh>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[0.45, 0.7, 0.45]} />
          <meshStandardMaterial color="#8FB4FF" emissive="#2F6BFF" emissiveIntensity={0.25} />
        </mesh>
      </group>
      <group position={[4.2, 0, 4.2]}>
        <mesh position={[0, 0.7, 0]}>
          <boxGeometry args={[1.1, 1.4, 0.7]} />
          <meshStandardMaterial color="#FF2D8A" />
        </mesh>
        <mesh position={[0, 1.55, 0]}>
          <boxGeometry args={[1.3, 0.2, 0.9]} />
          <meshStandardMaterial color="#17171F" />
        </mesh>
        <LabelSprite text="LOCKER" color="#FF2D8A" position={[0, 2.15, 0]} />
      </group>
      {PORTALS.map((p, i) => (
        <group key={p.mode} ref={(el) => { portalRefs.current[i] = el; }} position={[p.x, 0, p.z]}>
          {p.mode === 'toddler' && ['#FF3B3B', '#FF9F1C', '#FFE14D', '#3DDC97', '#2F6BFF'].map((c, k) => (
            <mesh key={c} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06 + k * 0.004, 0]}>
              <ringGeometry args={[1.15 + k * 0.11, 1.26 + k * 0.11, 28]} />
              <meshBasicMaterial color={c} transparent opacity={0.95} side={THREE.DoubleSide} />
            </mesh>
          ))}
          {p.mode !== 'toddler' && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
            <ringGeometry args={[1.15, 1.7, 28]} />
            <meshBasicMaterial color={p.color} transparent opacity={0.85} side={THREE.DoubleSide} />
          </mesh>
          )}
          <mesh position={[-0.9, 1.3, 0]}>
            <boxGeometry args={[0.28, 2.6, 0.28]} />
            <meshStandardMaterial color="#17171F" />
          </mesh>
          <mesh position={[0.9, 1.3, 0]}>
            <boxGeometry args={[0.28, 2.6, 0.28]} />
            <meshStandardMaterial color="#17171F" />
          </mesh>
          <mesh name="ring" position={[0, 1.7, 0]}>
            <torusGeometry args={[0.85, 0.1, 8, 20]} />
            <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={0.7} />
          </mesh>
          <LabelSprite text={p.label} color={p.color} position={[0, 2.9, 0]} />
        </group>
      ))}
      {data.coins.map((_, i) => (
        <group key={i} ref={(el) => { coinRefs.current[i] = el; }}>
          <mesh>
            <boxGeometry args={[0.34, 0.1, 0.34]} />
            <meshStandardMaterial color="#FFC93C" emissive="#FFC93C" emissiveIntensity={0.35} />
          </mesh>
        </group>
      ))}
      <Character anim={playerAnim} />
      <Pet anim={playerAnim} debugKey="follow" />
      <Character anim={buddyAnim} />
    </>
  );
}

function LabelSprite({ text, color, position }: { text: string; color: string; position: [number, number, number] }) {
  const map = useMemo(() => labelTexture(text, '#F7F8FF', 'rgba(16,16,24,0.8)', color), [text, color]);
  const mat = useMemo(() => new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }), [map]);
  useEffect(() => () => mat.dispose(), [mat]);
  return <sprite position={position} scale={[1.7, 0.52, 1]} material={mat} />;
}
