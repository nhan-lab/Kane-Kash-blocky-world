import { useLayoutEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export function FunLights({ night = false }: { night?: boolean }) {
  return (
    <>
      <hemisphereLight args={[night ? '#8ea0d0' : '#e7f3ff', night ? '#241028' : '#ffd5ea', night ? 0.38 : 0.72]} />
      <ambientLight intensity={night ? 0.22 : 0.38} />
      <directionalLight position={[12, 18, 8]} intensity={night ? 0.28 : 1.12} color={night ? '#b7c6ff' : '#fff6e4'} />
      <directionalLight position={[-8, 7, -6]} intensity={night ? 0.35 : 0.5} color="#ff4f9d" />
      <directionalLight position={[6, 5, -8]} intensity={0.28} color="#3d7eff" />
    </>
  );
}

export function SkyFill({ colorRef, near = 26, far = 78 }: { colorRef: MutableRefObject<THREE.Color>; near?: number; far?: number }) {
  const { scene } = useThree();
  const fog = useMemo(() => new THREE.Fog(colorRef.current.clone(), near, far), [colorRef, near, far]);
  useLayoutEffect(() => {
    const prevFog = scene.fog;
    const prevBg = scene.background;
    scene.fog = fog;
    scene.background = colorRef.current;
    return () => {
      scene.fog = prevFog;
      scene.background = prevBg;
    };
  }, [scene, fog, colorRef]);
  useFrame(() => {
    fog.color.copy(colorRef.current);
    if (scene.background instanceof THREE.Color) scene.background.copy(colorRef.current);
  });
  return null;
}

export function Clouds({ y = 11, spread = 46 }: { y?: number; spread?: number }) {
  const g = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const list = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      list.push({
        x: Math.cos(a) * (spread * 0.45 + (i % 3) * 3),
        y: y + (i % 4) * 0.6,
        z: Math.sin(a) * (spread * 0.45 + (i % 5)),
        s: 0.8 + (i % 3) * 0.45,
      });
    }
    return list;
  }, [y, spread]);
  useFrame((_, dt) => {
    if (g.current) g.current.rotation.y += dt * 0.015;
  });
  return (
    <group ref={g}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]}>
          <mesh>
            <boxGeometry args={[1.8 * c.s, 0.55 * c.s, 0.9 * c.s]} />
            <meshStandardMaterial color="#ffffff" roughness={1} />
          </mesh>
          <mesh position={[0.7 * c.s, 0.18, 0.1]}>
            <boxGeometry args={[0.9 * c.s, 0.42 * c.s, 0.7 * c.s]} />
            <meshStandardMaterial color="#f4f7ff" roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

