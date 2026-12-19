import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { input } from '../game/input';
import { getOverlay, getSave } from '../game/store';
import { makeAnim, type AnimState } from './anim';
import { Character } from './Character';
import { Pet } from './Pet';
import { Clouds, FunLights, SkyFill } from './stageBits';

export function Showcase() {
  const kane = useRef<AnimState>(makeAnim({ who: 'kane', x: -1.35, y: 0, z: 0, showName: true, wave: true }));
  const kash = useRef<AnimState>(makeAnim({ who: 'kash', x: 1.28, y: 0, z: 0.1, showName: true, wave: true }));
  const yaw = useRef(0.35);
  const sky = useRef(new THREE.Color('#9fd0ff'));
  const ring = useRef<THREE.Mesh>(null);
  const padKane = useRef<THREE.Mesh>(null);
  const padKash = useRef<THREE.Mesh>(null);
  const { camera } = useThree();

  useFrame((state, dt) => {
    const active = getSave().active;
    const locker = getOverlay() === 'locker';
    const t = state.clock.elapsedTime;
    kane.current.who = 'kane';
    kash.current.who = 'kash';
    kane.current.showName = true;
    kash.current.showName = true;
    kane.current.wave = true;
    kash.current.wave = true;
    const narrow = window.innerWidth < 900;
    if (locker) {
      kane.current.x = -1.2;
      kash.current.x = 1.2;
    } else if (narrow) {
      kane.current.x = -0.95;
      kash.current.x = 0.95;
    } else {
      kane.current.x = 1.7;
      kash.current.x = 3.7;
    }
    kane.current.z = active === 'kane' ? 0.45 : 0;
    kash.current.z = active === 'kash' ? 0.5 : 0.06;
    kane.current.y = 0;
    kash.current.y = 0;
    yaw.current += input.lookDX;
    input.lookDX = 0;
    if (locker) {
      kane.current.yaw = yaw.current;
      kash.current.yaw = yaw.current;
    } else {
      kane.current.yaw = Math.sin(t * 0.6) * 0.35;
      kash.current.yaw = Math.sin(t * 0.7 + 1) * 0.4;
    }
    if (padKane.current) padKane.current.position.set(kane.current.x, 0.18, kane.current.z);
    if (padKash.current) padKash.current.position.set(kash.current.x, 0.14, kash.current.z);
    if (ring.current) {
      ring.current.position.x = active === 'kane' ? kane.current.x : kash.current.x;
      ring.current.position.z = active === 'kane' ? kane.current.z : kash.current.z;
    }
    const tx = locker ? Math.sin(yaw.current) * 6.4 : narrow ? 0 : 0.15;
    const tz = locker ? Math.cos(yaw.current) * 6.4 : narrow ? 6.6 : 7.5;
    const ty = locker ? 2.4 : narrow ? 1.05 : 2.55;
    const lookX = locker ? 0 : narrow ? 0 : 0.15;
    const lookY = locker ? 1.15 : narrow ? -0.15 : 1.05;
    const k = 1 - Math.exp(-3 * dt);
    camera.position.x += (tx - camera.position.x) * k;
    camera.position.y += (ty - camera.position.y) * k;
    camera.position.z += (tz - camera.position.z) * k;
    camera.lookAt(lookX, lookY, 0);
  });

  return (
    <>
      <SkyFill colorRef={sky} near={16} far={40} />
      <FunLights />
      <Clouds y={8} spread={22} />
      <mesh position={[1.1, -0.45, 0]}>
        <cylinderGeometry args={[7.2, 7.8, 0.5, 8]} />
        <meshStandardMaterial color="#17171F" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.1, -0.18, 0]}>
        <circleGeometry args={[6.4, 8]} />
        <meshStandardMaterial color="#d7e6ff" />
      </mesh>
      <mesh ref={padKane}>
        <boxGeometry args={[1.5, 0.36, 1.5]} />
        <meshStandardMaterial color="#2F6BFF" />
      </mesh>
      <mesh ref={padKash}>
        <boxGeometry args={[1.3, 0.28, 1.3]} />
        <meshStandardMaterial color="#FF2D8A" />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[-1.35, 0.4, 0]}>
        <ringGeometry args={[0.7, 0.88, 24]} />
        <meshBasicMaterial color="#FFC93C" transparent opacity={0.9} side={THREE.DoubleSide} />
      </mesh>
      <Character anim={kane} />
      <Character anim={kash} />
      <Pet anim={kane} variant="showcase" debugKey="kane" />
      <Pet anim={kash} variant="showcase" debugKey="kash" />
    </>
  );
}
