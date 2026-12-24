import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { brotherName, brotherScale, type TrailId } from '../game/catalog';
import { getSave } from '../game/store';
import type { AnimState } from './anim';
import { blobTexture, labelTexture } from './labels';

const TRAIL: Record<Exclude<TrailId, 'none'>, string[]> = {
  spark: ['#FFC93C', '#FF2D8A'],
  bubbles: ['#7EB0FF', '#3DDC97'],
  stars: ['#FFC93C', '#F7F8FF', '#FF2D8A'],
  rainbow: ['#FF2D8A', '#FFC93C', '#3DDC97', '#2F6BFF', '#C56BFF'],
  bolt: ['#19E6FF', '#FFE14D', '#FF2D8A'],
};

type Bit = { mesh: THREE.Mesh; life: number; max: number };

export function Character({ anim }: { anim: MutableRefObject<AnimState> }) {
  const root = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const sword = useRef<THREE.Group>(null);
  const blade = useRef<THREE.Mesh>(null);
  const blob = useRef<THREE.Mesh>(null);
  const nameRef = useRef<THREE.Sprite>(null);
  const cheerRef = useRef<THREE.Sprite>(null);
  const cape = useRef<THREE.Group>(null);
  const hatCap = useRef<THREE.Group>(null);
  const hatPhones = useRef<THREE.Group>(null);
  const hatShades = useRef<THREE.Group>(null);
  const hatDino = useRef<THREE.Group>(null);
  const hatCrown = useRef<THREE.Group>(null);
  const hatWizard = useRef<THREE.Group>(null);
  const hatParty = useRef<THREE.Group>(null);
  const hatKitty = useRef<THREE.Group>(null);
  const hatFire = useRef<THREE.Group>(null);
  const hatPup = useRef<THREE.Group>(null);
  const hatZap = useRef<THREE.Group>(null);
  const outfitArcade = useRef<THREE.Group>(null);
  const outfitExplorer = useRef<THREE.Group>(null);
  const outfitNinja = useRef<THREE.Group>(null);
  const outfitAstro = useRef<THREE.Group>(null);
  const outfitKnight = useRef<THREE.Group>(null);
  const outfitHero = useRef<THREE.Group>(null);
  const ninjaMask = useRef<THREE.Mesh>(null);
  const astroHelm = useRef<THREE.Group>(null);
  const knightHelm = useRef<THREE.Group>(null);
  const heroMask = useRef<THREE.Mesh>(null);
  const blush = useRef<THREE.Group>(null);
  const eyeL = useRef<THREE.Mesh>(null);
  const eyeR = useRef<THREE.Mesh>(null);
  const brow = useRef<THREE.Group>(null);
  const prevAir = useRef(false);
  const squash = useRef(0);
  const tagKey = useRef('');
  const cheerKey = useRef('');
  const cursor = useRef(0);
  const dropAt = useRef(0);
  const { scene } = useThree();

  const skin = useMemo(() => new THREE.MeshStandardMaterial({ color: '#F3C39A', roughness: 0.55 }), []);
  const shirt = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2F6BFF', roughness: 0.48 }), []);
  const pants = useMemo(() => new THREE.MeshStandardMaterial({ color: '#17171F', roughness: 0.55 }), []);
  const accent = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8FB4FF', roughness: 0.42 }), []);
  const ink = useMemo(() => new THREE.MeshStandardMaterial({ color: '#14141C', roughness: 0.5 }), []);
  const white = useMemo(() => new THREE.MeshStandardMaterial({ color: '#F7F8FF', roughness: 0.35 }), []);
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: '#FFC93C', emissive: '#FFC93C', emissiveIntensity: 0.18, roughness: 0.35 }), []);
  const sole = useMemo(() => new THREE.MeshStandardMaterial({ color: '#F4F6FF', roughness: 0.7 }), []);
  const visor = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9EE7FF', emissive: '#2F6BFF', emissiveIntensity: 0.55, roughness: 0.15 }), []);
  const dinoMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1FBE7A', roughness: 0.48 }), []);
  const swordMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#E7EEFF', emissive: '#2F6BFF', emissiveIntensity: 0.45, roughness: 0.28 }), []);
  const nameMat = useMemo(() => new THREE.SpriteMaterial({ transparent: true, depthWrite: false }), []);
  const cheerMat = useMemo(() => new THREE.SpriteMaterial({ transparent: true, depthWrite: false }), []);
  const blobMap = useMemo(() => blobTexture(), []);
  const bits = useRef<Bit[]>([]);

  useEffect(() => {
    const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const made: Bit[] = [];
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.45, transparent: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      made.push({ mesh, life: 0, max: 1 });
    }
    bits.current = made;
    return () => {
      made.forEach((b) => {
        scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
      });
      geo.dispose();
      [skin, shirt, pants, accent, ink, white, gold, sole, visor, swordMat, dinoMat, nameMat, cheerMat].forEach((m) => m.dispose());
    };
  }, [scene, skin, shirt, pants, accent, ink, white, gold, sole, visor, swordMat, dinoMat, nameMat, cheerMat]);

  useFrame((state, dt) => {
    const a = anim.current;
    const rootG = root.current;
    if (!rootG) return;
    const look = getSave().looks[a.who];
    const base = brotherScale(a.who);
    skin.color.set(look.skin);
    shirt.color.set(look.shirt);
    pants.color.set(look.pants);
    accent.color.set(look.accent);
    swordMat.emissive.set(look.shirt);
    const flash = a.blink > 0 && Math.floor(a.blink * 18) % 2 === 0;
    shirt.emissive.set(flash ? '#ffffff' : '#000000');
    shirt.emissiveIntensity = flash ? 0.65 : 0;

    const t = state.clock.elapsedTime;
    const walk = a.moving && !a.airborne ? Math.sin(t * 11) : 0;
    if (legL.current) legL.current.rotation.x = walk * 0.85;
    if (legR.current) legR.current.rotation.x = -walk * 0.85;
    const swingK = a.swing > 0 ? Math.sin(((0.32 - a.swing) / 0.32) * Math.PI) : 0;
    if (armL.current) armL.current.rotation.x = -walk * 0.7 + (a.wave ? 0.85 + Math.sin(t * 8) * 0.55 : 0);
    if (armR.current) armR.current.rotation.x = a.swing > 0 ? -0.45 - swingK * 1.75 : walk * 0.7;
    if (sword.current) sword.current.visible = a.showSword;
    if (blade.current) blade.current.scale.y = 0.75 + a.swordLevel * 0.28;
    if (cape.current) cape.current.rotation.x = 0.18 + Math.sin(t * 3 + (a.moving ? 2 : 0)) * (a.moving ? 0.16 : 0.05);

    const show = (g: THREE.Object3D | null, on: boolean) => {
      if (g) g.visible = on;
    };
    show(hatCap.current, look.hat === 'cap');
    show(hatPhones.current, look.hat === 'headphones');
    show(hatShades.current, look.hat === 'shades');
    show(hatDino.current, look.hat === 'dino');
    show(hatCrown.current, look.hat === 'crown');
    show(hatWizard.current, look.hat === 'wizard');
    show(hatParty.current, look.hat === 'party');
    show(hatKitty.current, look.hat === 'kitty');
    show(hatFire.current, look.hat === 'firehat');
    show(hatPup.current, look.hat === 'pupears');
    show(hatZap.current, look.hat === 'zapvisor');
    show(outfitArcade.current, look.outfit === 'arcade');
    show(outfitExplorer.current, look.outfit === 'explorer');
    show(outfitNinja.current, look.outfit === 'ninja');
    show(outfitAstro.current, look.outfit === 'astronaut');
    show(outfitKnight.current, look.outfit === 'knight');
    show(outfitHero.current, look.outfit === 'hero');
    show(ninjaMask.current, look.outfit === 'ninja' && look.hat !== 'shades' && look.hat !== 'dino');
    show(astroHelm.current, look.outfit === 'astronaut' && look.hat === 'none');
    show(knightHelm.current, look.outfit === 'knight' && look.hat === 'none');
    show(heroMask.current, look.outfit === 'hero' && look.hat !== 'shades');
    show(blush.current, a.who === 'kash');
    show(brow.current, a.who === 'kane');
    const eyeScale = a.who === 'kash' ? 1.18 : 0.92;
    const blinkY = Math.sin(t * 0.7 + (a.who === 'kash' ? 1 : 0)) > 0.97 ? 0.12 : 1;
    if (eyeL.current) eyeL.current.scale.set(eyeScale, eyeScale * blinkY, 1);
    if (eyeR.current) eyeR.current.scale.set(eyeScale, eyeScale * blinkY, 1);

    if (prevAir.current && !a.airborne) squash.current = 0.16;
    prevAir.current = a.airborne;
    const bob = a.airborne ? 0 : a.moving ? Math.abs(Math.sin(t * 11)) * 0.07 : Math.sin(t * 2.2) * 0.035;
    rootG.visible = a.visible;
    rootG.position.set(a.x, a.y + bob, a.z);
    rootG.rotation.y = a.yaw;
    if (squash.current > 0) {
      squash.current = Math.max(0, squash.current - dt);
      const k = squash.current / 0.16;
      rootG.scale.set(base * (1 + k * 0.14), base * (1 - k * 0.18), base * (1 + k * 0.14));
    } else {
      rootG.scale.setScalar(base);
    }
    if (blob.current) {
      const drop = a.shadowY - a.y;
      blob.current.position.y = drop + 0.035;
      blob.current.visible = drop > -2.5;
    }

    const spriteScale = 1 / base;
    if (nameRef.current) {
      nameRef.current.visible = a.showName;
      nameRef.current.scale.set(1.5 * spriteScale, 0.48 * spriteScale, 1);
      const key = `${a.who}|${look.shirt}`;
      if (tagKey.current !== key) {
        nameMat.map = labelTexture(brotherName(a.who), '#F7F8FF', 'rgba(16,16,24,0.8)', look.shirt);
        nameMat.needsUpdate = true;
        tagKey.current = key;
      }
    }
    if (cheerRef.current) {
      const on = a.cheerT > 0 && a.cheer.length > 0;
      cheerRef.current.visible = on;
      cheerRef.current.scale.set(1.15 * spriteScale, 0.42 * spriteScale, 1);
      if (on && cheerKey.current !== a.cheer) {
        cheerMat.map = labelTexture(a.cheer, '#17171F', '#FFF6C8', '#FF2D8A');
        cheerMat.needsUpdate = true;
        cheerKey.current = a.cheer;
      }
    }

    for (const bit of bits.current) {
      if (bit.life <= 0) continue;
      bit.life -= dt;
      const mat = bit.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = Math.max(0, bit.life / bit.max);
      bit.mesh.position.y += dt * 0.35;
      if (bit.life <= 0) bit.mesh.visible = false;
    }
    if (look.trail !== 'none' && a.moving && a.visible) {
      dropAt.current -= dt;
      if (dropAt.current <= 0) {
        dropAt.current = 0.07;
        const colors = TRAIL[look.trail];
        const bit = bits.current[cursor.current % bits.current.length];
        cursor.current += 1;
        bit.life = 0.45;
        bit.max = 0.45;
        bit.mesh.visible = true;
        bit.mesh.position.set(a.x, a.y + 0.2, a.z);
        const color = colors[cursor.current % colors.length];
        const mat = bit.mesh.material as THREE.MeshStandardMaterial;
        mat.color.set(color);
        mat.emissive.set(color);
        mat.opacity = 1;
      }
    }
  });

  return (
    <group ref={root} frustumCulled={false}>
      <mesh ref={blob} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <planeGeometry args={[1.2, 1.2]} />
        <meshBasicMaterial map={blobMap} transparent depthWrite={false} />
      </mesh>

      <group ref={legL} position={[-0.16, 0.52, 0]}>
        <mesh position={[0, -0.26, 0]} material={pants}>
          <boxGeometry args={[0.24, 0.5, 0.26]} />
        </mesh>
        <mesh position={[0, -0.5, 0.04]} material={sole}>
          <boxGeometry args={[0.26, 0.12, 0.34]} />
        </mesh>
      </group>
      <group ref={legR} position={[0.16, 0.52, 0]}>
        <mesh position={[0, -0.26, 0]} material={pants}>
          <boxGeometry args={[0.24, 0.5, 0.26]} />
        </mesh>
        <mesh position={[0, -0.5, 0.04]} material={sole}>
          <boxGeometry args={[0.26, 0.12, 0.34]} />
        </mesh>
      </group>

      <mesh position={[0, 0.84, 0]} material={shirt}>
          <boxGeometry args={[0.64, 0.58, 0.36]} />
        </mesh>

      <group ref={armL} position={[-0.42, 1.05, 0]}>
        <mesh position={[0, -0.26, 0]} material={shirt}>
          <boxGeometry args={[0.18, 0.5, 0.2]} />
        </mesh>
        <mesh position={[0, -0.52, 0]} material={skin}>
          <boxGeometry args={[0.16, 0.16, 0.16]} />
        </mesh>
      </group>
      <group ref={armR} position={[0.42, 1.05, 0]}>
        <mesh position={[0, -0.26, 0]} material={shirt}>
          <boxGeometry args={[0.18, 0.5, 0.2]} />
        </mesh>
        <mesh position={[0, -0.52, 0]} material={skin}>
          <boxGeometry args={[0.16, 0.16, 0.16]} />
        </mesh>
        <group ref={sword} position={[0, -0.48, 0.18]}>
          <mesh ref={blade} position={[0, 0.34, 0]} material={swordMat}>
          <boxGeometry args={[0.1, 0.62, 0.16]} />
        </mesh>
          <mesh position={[0, 0.02, 0]} material={gold}>
          <boxGeometry args={[0.22, 0.1, 0.2]} />
        </mesh>
        </group>
      </group>

      <group position={[0, 1.36, 0]}>
        <mesh material={skin}>
          <boxGeometry args={[0.5, 0.48, 0.48]} />
        </mesh>
        <mesh ref={eyeL} position={[-0.12, 0.06, 0.24]} material={white}>
          <boxGeometry args={[0.12, 0.12, 0.06]} />
        </mesh>
        <mesh ref={eyeR} position={[0.12, 0.06, 0.24]} material={white}>
          <boxGeometry args={[0.12, 0.12, 0.06]} />
        </mesh>
        <mesh position={[-0.12, 0.05, 0.28]} material={ink}>
          <boxGeometry args={[0.06, 0.06, 0.04]} />
        </mesh>
        <mesh position={[0.12, 0.05, 0.28]} material={ink}>
          <boxGeometry args={[0.06, 0.06, 0.04]} />
        </mesh>
        <mesh position={[0, -0.12, 0.25]} material={ink}>
          <boxGeometry args={[0.18, 0.05, 0.05]} />
        </mesh>
        <group ref={blush}>
          <mesh position={[-0.2, -0.06, 0.22]} material={accent}>
          <boxGeometry args={[0.08, 0.05, 0.04]} />
        </mesh>
          <mesh position={[0.2, -0.06, 0.22]} material={accent}>
          <boxGeometry args={[0.08, 0.05, 0.04]} />
        </mesh>
        </group>
        <group ref={brow}>
          <mesh position={[-0.12, 0.16, 0.25]} rotation={[0, 0, 0.3]} material={ink}>
          <boxGeometry args={[0.12, 0.04, 0.04]} />
        </mesh>
          <mesh position={[0.12, 0.16, 0.25]} rotation={[0, 0, -0.3]} material={ink}>
          <boxGeometry args={[0.12, 0.04, 0.04]} />
        </mesh>
        </group>

        <group ref={hatCap}>
          <mesh position={[0, 0.32, -0.02]} material={shirt}>
          <boxGeometry args={[0.36, 0.18, 0.36]} />
        </mesh>
          <mesh position={[0, 0.22, 0.22]} material={ink}>
          <boxGeometry args={[0.4, 0.06, 0.24]} />
        </mesh>
        </group>
        <group ref={hatPhones}>
          <mesh position={[0, 0.32, 0]} material={ink}>
          <boxGeometry args={[0.46, 0.08, 0.1]} />
        </mesh>
          <mesh position={[-0.26, 0.12, 0]} material={accent}>
          <boxGeometry args={[0.12, 0.22, 0.16]} />
        </mesh>
          <mesh position={[0.26, 0.12, 0]} material={accent}>
          <boxGeometry args={[0.12, 0.22, 0.16]} />
        </mesh>
        </group>
        <group ref={hatShades}>
          <mesh position={[-0.12, 0.06, 0.3]} material={ink}>
          <boxGeometry args={[0.18, 0.12, 0.06]} />
        </mesh>
          <mesh position={[0.12, 0.06, 0.3]} material={ink}>
          <boxGeometry args={[0.18, 0.12, 0.06]} />
        </mesh>
          <mesh position={[0, 0.06, 0.3]} material={ink}>
          <boxGeometry args={[0.08, 0.04, 0.04]} />
        </mesh>
          <mesh position={[-0.12, 0.08, 0.34]} material={gold}>
          <boxGeometry args={[0.06, 0.06, 0.04]} />
        </mesh>
          <mesh position={[0.12, 0.08, 0.34]} material={gold}>
          <boxGeometry args={[0.06, 0.06, 0.04]} />
        </mesh>
        </group>
        <group ref={hatDino}>
          <mesh position={[0, 0.08, -0.06]} material={dinoMat}>
          <boxGeometry args={[0.62, 0.42, 0.42]} />
        </mesh>
          <mesh position={[0, 0.02, 0.32]} material={dinoMat}>
          <boxGeometry args={[0.22, 0.16, 0.28]} />
        </mesh>
          <mesh position={[0, 0.4, -0.02]} material={accent}>
          <boxGeometry args={[0.1, 0.22, 0.1]} />
        </mesh>
          <mesh position={[-0.16, 0.34, -0.02]} material={accent}>
          <boxGeometry args={[0.08, 0.16, 0.08]} />
        </mesh>
          <mesh position={[0.16, 0.34, -0.02]} material={accent}>
          <boxGeometry args={[0.08, 0.16, 0.08]} />
        </mesh>
        </group>
        <group ref={hatCrown}>
          <mesh position={[0, 0.32, 0]} material={gold}>
          <boxGeometry args={[0.46, 0.1, 0.46]} />
        </mesh>
          {[-0.16, 0, 0.16].map((x) => (
            <mesh key={x} position={[x, 0.46, 0]} material={gold}>
              <boxGeometry args={[0.1, 0.18, 0.1]} />
            </mesh>
          ))}
        </group>
        <group ref={hatParty}>
          <mesh position={[0, 0.5, 0]} material={accent}>
            <coneGeometry args={[0.22, 0.46, 4]} />
          </mesh>
          <mesh position={[0, 0.78, 0]} material={gold}>
            <boxGeometry args={[0.12, 0.12, 0.12]} />
          </mesh>
        </group>
        <group ref={hatFire}>
          <mesh position={[0, 0.36, 0]}>
            <boxGeometry args={[0.52, 0.22, 0.52]} />
            <meshStandardMaterial color="#FF3B3B" />
          </mesh>
          <mesh position={[0, 0.26, 0]}>
            <boxGeometry args={[0.7, 0.06, 0.7]} />
            <meshStandardMaterial color="#FF3B3B" />
          </mesh>
          <mesh position={[0, 0.38, 0.27]}>
            <boxGeometry args={[0.18, 0.18, 0.04]} />
            <meshStandardMaterial color="#FFC93C" />
          </mesh>
        </group>
        <group ref={hatZap}>
          <mesh position={[0, 0.02, 0.29]}>
            <boxGeometry args={[0.62, 0.16, 0.06]} />
            <meshStandardMaterial color="#19E6FF" emissive="#19E6FF" emissiveIntensity={0.7} />
          </mesh>
          <mesh position={[0, 0.29, 0]}>
            <boxGeometry args={[0.6, 0.1, 0.6]} />
            <meshStandardMaterial color="#FF2D8A" emissive="#FF2D8A" emissiveIntensity={0.3} />
          </mesh>
        </group>
        <group ref={hatPup}>
          {[-0.33, 0.33].map((x) => (
            <mesh key={x} position={[x, 0.08, 0]} rotation={[0, 0, x > 0 ? 0.18 : -0.18]}>
              <boxGeometry args={[0.14, 0.42, 0.22]} />
              <meshStandardMaterial color="#B9732A" />
            </mesh>
          ))}
          <mesh position={[0, 0.29, 0]} material={ink}>
            <boxGeometry args={[0.6, 0.05, 0.1]} />
          </mesh>
        </group>
        <group ref={hatKitty}>
          {[-0.17, 0.17].map((x) => (
            <mesh key={x} position={[x, 0.38, 0]} material={shirt}>
              <coneGeometry args={[0.13, 0.24, 4]} />
            </mesh>
          ))}
          <mesh position={[0, 0.27, 0]} material={ink}>
            <boxGeometry args={[0.46, 0.05, 0.1]} />
          </mesh>
        </group>
        <group ref={hatWizard}>
          <mesh position={[0, 0.3, 0]} material={accent}>
          <boxGeometry args={[0.7, 0.08, 0.7]} />
        </mesh>
          <mesh position={[0, 0.48, 0]} material={shirt}>
          <boxGeometry args={[0.4, 0.28, 0.4]} />
        </mesh>
          <mesh position={[0, 0.7, 0]} material={shirt}>
          <boxGeometry args={[0.26, 0.22, 0.26]} />
        </mesh>
          <mesh position={[0, 0.88, 0]} material={shirt}>
          <boxGeometry args={[0.14, 0.18, 0.14]} />
        </mesh>
          <mesh position={[0, 0.5, 0.2]} material={gold}>
          <boxGeometry args={[0.12, 0.12, 0.06]} />
        </mesh>
        </group>
      </group>

      <group ref={outfitArcade}>
        <mesh position={[0, 0.96, 0.19]} material={accent}>
          <boxGeometry args={[0.66, 0.12, 0.06]} />
        </mesh>
        <mesh position={[0, 0.6, 0]} material={gold}>
          <boxGeometry args={[0.66, 0.1, 0.38]} />
        </mesh>
        <mesh position={[0.12, 0.98, 0.22]} material={gold}>
          <boxGeometry args={[0.12, 0.12, 0.06]} />
        </mesh>
      </group>
      <group ref={outfitExplorer}>
        <mesh position={[0, 0.9, -0.26]} material={accent}>
          <boxGeometry args={[0.36, 0.4, 0.18]} />
        </mesh>
        <mesh position={[-0.14, 0.72, 0.2]} material={gold}>
          <boxGeometry args={[0.16, 0.14, 0.06]} />
        </mesh>
      </group>
      <group ref={outfitNinja}>
        <mesh position={[0, 1.52, 0.18]} material={accent}>
          <boxGeometry args={[0.52, 0.08, 0.12]} />
        </mesh>
        <mesh ref={ninjaMask} position={[0, 1.4, 0.26]} material={ink}>
          <boxGeometry args={[0.42, 0.1, 0.06]} />
        </mesh>
        <mesh position={[0.2, 0.85, -0.22]} rotation={[0.4, 0, 0.4]} material={accent}>
          <boxGeometry args={[0.12, 0.36, 0.06]} />
        </mesh>
      </group>
      <group ref={outfitAstro}>
        <group ref={astroHelm}>
          <mesh position={[0, 1.38, 0]} material={white}>
          <boxGeometry args={[0.62, 0.58, 0.58]} />
        </mesh>
          <mesh position={[0, 1.38, 0.28]} material={visor}>
          <boxGeometry args={[0.4, 0.24, 0.08]} />
        </mesh>
        </group>
        <mesh position={[-0.12, 0.95, -0.28]} material={accent}>
          <boxGeometry args={[0.16, 0.32, 0.16]} />
        </mesh>
        <mesh position={[0.12, 0.95, -0.28]} material={shirt}>
          <boxGeometry args={[0.16, 0.32, 0.16]} />
        </mesh>
      </group>
      <group ref={outfitKnight}>
        <mesh position={[-0.42, 1.08, 0]} material={accent}>
          <boxGeometry args={[0.22, 0.16, 0.28]} />
        </mesh>
        <mesh position={[0.42, 1.08, 0]} material={accent}>
          <boxGeometry args={[0.22, 0.16, 0.28]} />
        </mesh>
        <mesh position={[0, 0.9, 0.2]} material={gold}>
          <boxGeometry args={[0.4, 0.36, 0.06]} />
        </mesh>
        <group ref={knightHelm} position={[0, 1.36, 0]}>
          <mesh material={accent}>
          <boxGeometry args={[0.58, 0.4, 0.56]} />
        </mesh>
          <mesh position={[0, 0.02, 0.28]} material={ink}>
          <boxGeometry args={[0.36, 0.08, 0.06]} />
        </mesh>
        </group>
      </group>
      <group ref={outfitHero}>
        <group ref={cape} position={[0, 1.05, -0.2]}>
          <mesh position={[0, -0.34, 0]} material={shirt}>
          <boxGeometry args={[0.5, 0.7, 0.06]} />
        </mesh>
        </group>
        <mesh position={[0, 0.96, 0.22]} material={gold}>
          <boxGeometry args={[0.16, 0.16, 0.06]} />
        </mesh>
        <mesh ref={heroMask} position={[0, 1.42, 0.26]} material={ink}>
          <boxGeometry args={[0.4, 0.1, 0.05]} />
        </mesh>
      </group>

      <sprite ref={nameRef} position={[0, 2.15, 0]} material={nameMat} />
      <sprite ref={cheerRef} position={[0, 2.62, 0]} material={cheerMat} />
    </group>
  );
}
