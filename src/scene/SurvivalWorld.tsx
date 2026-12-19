import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { otherBrother } from '../game/catalog';
import { sfx } from '../game/audio';
import { makeBuddy, randomCheer, stepBuddy, type BuddySim } from '../game/buddy';
import { takeAction, takeJump, wishFromCamera } from '../game/input';
import { makeBody, stepBody, TUNE, type Body } from '../game/physics';
import { awardCoins, commitSurvival, getDifficulty, getOverlay, getSave, pushToast, setRuntime, takeUpgrade } from '../game/store';
import { makeAnim, type AnimState } from './anim';
import { Bursts } from './bursts';
import { linkView } from '../game/touch';
import { makeCam, updateFollowCamera, type Cam } from './camera';
import { Character } from './Character';
import { Pet } from './Pet';
import { ISLAND, islandTop } from './island';
import { Clouds, SkyFill } from './stageBits';

const CYCLE = 62;
const COLORS = ['#2F6BFF', '#FF2D8A', '#2A2A38'];

type Item = { kind: 'wood' | 'stone' | 'berry' | 'coin'; x: number; z: number; y: number; active: boolean; respawn: number };
type Enemy = { active: boolean; kind: 'slime' | 'bot'; x: number; y: number; z: number; hop: number; color: string; boss: boolean; hp: number };

type Sim = {
  body: Body;
  buddy: BuddySim;
  time: number;
  wasNight: boolean;
  nights: number;
  hearts: number;
  maxHearts: number;
  wood: number;
  stone: number;
  berries: number;
  fuel: number;
  sword: number;
  fort: number;
  coins: number;
  invuln: number;
  swingCd: number;
  useCd: number;
  flash: '' | 'hurt' | 'yay';
  flashT: number;
  items: Item[];
  enemies: Enemy[];
  nightOn: boolean;
  cleared: boolean;
  who: 'kane' | 'kash';
  diff: 'normal' | 'hard' | 'turbo';
};

function scoreOf(sim: Sim) {
  return sim.nights * 300 + sim.coins * 10 + (sim.sword - 1) * 50 + (sim.fort - 1) * 50;
}

function createSim(): Sim {
  const y = islandTop(0, 5) ?? 3;
  return {
    body: makeBody(0, y, 5, Math.PI),
    buddy: makeBuddy(-1.1, y, 6.4),
    time: 8,
    wasNight: false,
    nights: 0,
    hearts: 4,
    maxHearts: 4,
    wood: 0,
    stone: 0,
    berries: 0,
    fuel: 46,
    sword: 1,
    fort: 1,
    coins: 0,
    invuln: 0,
    swingCd: 0,
    useCd: 0,
    flash: '',
    flashT: 0,
    items: ISLAND.spots.map((s) => ({ ...s, active: true, respawn: 0 })),
    enemies: Array.from({ length: 10 }, () => ({ active: false, kind: 'slime' as const, x: 0, y: 0, z: 0, hop: 0, color: COLORS[0], boss: false, hp: 1 })),
    nightOn: false,
    cleared: false,
    who: getSave().active,
    diff: getDifficulty(),
  };
}

function paint(mesh: THREE.InstancedMesh, items: { x: number; y: number; z: number; tint: number }[], colorAt: (tint: number, out: THREE.Color) => void) {
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach((item, i) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    colorAt(item.tint, color);
    mesh.setColorAt(i, color);
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export function SurvivalWorld() {
  const sim = useRef<Sim | null>(null);
  if (!sim.current) sim.current = createSim();
  const data = sim.current;
  const { camera, scene } = useThree();
  const cam = useRef<Cam>(makeCam(Math.PI));
  const playerAnim = useRef<AnimState>(makeAnim({ showSword: true, who: getSave().active }));
  const buddyAnim = useRef<AnimState>(makeAnim({ showName: true, wave: true }));
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const dirtRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);
  const itemRefs = useRef<(THREE.Group | null)[]>([]);
  const enemyRefs = useRef<(THREE.Group | null)[]>([]);
  const bursts = useRef<Bursts | null>(null);
  const sky = useRef(new THREE.Color('#8ec8ff'));
  const hemi = useRef<THREE.HemisphereLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const sunMesh = useRef<THREE.Mesh>(null);
  const moonMesh = useRef<THREE.Mesh>(null);
  const fire = useRef<THREE.PointLight>(null);
  const flame = useRef<THREE.Group>(null);
  const fort2 = useRef<THREE.Group>(null);
  const fort3 = useRef<THREE.Group>(null);
  const grassC = useRef(new THREE.Color('#3ECF6E'));
  const grassB = useRef(new THREE.Color('#24914A'));
  const sand = useRef(new THREE.Color('#F0D2A0'));
  const dirtA = useRef(new THREE.Color('#8A5A3A'));
  const dirtB = useRef(new THREE.Color('#6B4128'));
  const pink = useRef(new THREE.Color('#FF4F9A'));
  const blue = useRef(new THREE.Color('#3D7EFF'));
  const day = useRef(new THREE.Color('#8ec8ff'));
  const night = useRef(new THREE.Color('#1a2148'));

  useLayoutEffect(() => {
    if (grassRef.current) {
      paint(grassRef.current, ISLAND.grass, (tint, out) => (tint < 0 ? out.copy(sand.current) : out.copy(grassC.current).lerp(grassB.current, tint)));
    }
    if (dirtRef.current) paint(dirtRef.current, ISLAND.dirt, (tint, out) => out.copy(dirtA.current).lerp(dirtB.current, tint));
    const flowers = flowerRef.current;
    if (flowers) {
      const dummy = new THREE.Object3D();
      ISLAND.flowers.forEach((item, i) => {
        dummy.position.set(item.x, item.y, item.z);
        dummy.scale.setScalar(0.22);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        flowers.setMatrixAt(i, dummy.matrix);
        flowers.setColorAt(i, item.tint > 0.5 ? pink.current : blue.current);
      });
      flowers.count = ISLAND.flowers.length;
      flowers.instanceMatrix.needsUpdate = true;
      if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
      flowers.computeBoundingSphere();
    }
  }, [blue, dirtA, dirtB, grassB, grassC, pink, sand]);

  useEffect(() => {
    const fx = new Bursts();
    bursts.current = fx;
    scene.add(fx.group);
    const current = sim.current!;
    const saveRun = () => commitSurvival(current.nights, scoreOf(current));
    window.addEventListener('beforeunload', saveRun);
    return () => {
      window.removeEventListener('beforeunload', saveRun);
      saveRun();
      scene.remove(fx.group);
      fx.dispose();
    };
  }, [scene]);

  useFrame((_, dtIn) => {
    const dt = Math.min(dtIn, 0.033);
    const s = sim.current!;
    bursts.current?.update(dt);
    if (s.flashT > 0) s.flashT = Math.max(0, s.flashT - dt);
    if (getOverlay() !== 'none') return;

    s.time += dt;
    const u = (s.time % CYCLE) / CYCLE;
    const isNight = u > 0.58 && u < 0.97;
    if (isNight && !s.wasNight) {
      s.nightOn = true;
      s.cleared = false;
      const extra = s.diff === 'turbo' ? 4 : s.diff === 'hard' ? 2 : 0;
      const count = Math.min(10, 2 + s.nights + extra);
      s.enemies.forEach((e) => {
        e.active = false;
      });
      for (let n = 0; n < count; n++) {
        const e = s.enemies[n];
        for (let attempt = 0; attempt < 10; attempt++) {
          const ang = Math.random() * Math.PI * 2;
          const radius = 9.5 + Math.random() * 2.2;
          const x = Math.cos(ang) * radius;
          const z = Math.sin(ang) * radius;
          const h = islandTop(x, z);
          if (h === null) continue;
          e.active = true;
          e.kind = n % 2 === 0 ? 'slime' : 'bot';
          e.x = x;
          e.z = z;
          e.y = h;
          e.hop = Math.random() * 4;
          e.color = COLORS[(s.nights + n) % COLORS.length];
          const bossFrom = s.diff === 'turbo' ? 0 : s.diff === 'hard' ? 1 : 3;
          e.boss = e.kind === 'slime' && s.nights >= bossFrom && n === count - 1;
          e.hp = e.boss ? (s.diff === 'turbo' ? 5 : 4) : 1;
          if (e.boss) e.color = '#FF2D8A';
          break;
        }
      }
      pushToast('Night time!');
      sfx.night();
    }
    if (!isNight && s.wasNight) {
      for (const e of s.enemies) {
        if (!e.active) continue;
        bursts.current?.burst(e.x, e.y + 0.6, e.z, 10, 3.5);
        e.active = false;
      }
      s.nights += 1;
      s.nightOn = false;
      awardCoins(2);
      s.coins += 2;
      commitSurvival(s.nights, scoreOf(s));
      pushToast('Morning! You did it!');
      sfx.fanfare();
      randomCheer(s.buddy);
      s.flash = 'yay';
      s.flashT = 0.45;
    }
    s.wasNight = isNight;
    if (isNight) s.fuel = Math.max(0, s.fuel - dt * 3.1);
    const nightMix = isNight ? Math.min(1, (u - 0.58) / 0.08) : u > 0.9 ? Math.max(0, (0.97 - u) / 0.07) : 0;
    sky.current.copy(day.current).lerp(night.current, Math.min(1, Math.max(0, nightMix)));

    if (s.who !== getSave().active) {
      s.who = getSave().active;
      s.body.vy = 5.5;
      sfx.power();
    }

    linkView(camera, s.body);
    const wish = wishFromCamera(cam.current.yaw, s.body);
    const stepped = stepBody(s.body, dt, {
      ...wish,
      jump: takeJump(),
      speed: TUNE.maxSpeed,
      jumpV: TUNE.jumpV,
      ground: (x, z) => islandTop(x, z),
      blockers: ISLAND.blockers,
      step: TUNE.stepIsland,
    });
    if (stepped.jumped) sfx.jump();

    for (const it of s.items) {
      if (it.active) continue;
      it.respawn -= dt;
      if (it.respawn <= 0) it.active = true;
    }

    const collect = (x: number, z: number, radius: number, buddy: boolean) => {
      for (const it of s.items) {
        if (!it.active) continue;
        if (buddy && it.kind !== 'wood' && it.kind !== 'coin') continue;
        if (Math.hypot(it.x - x, it.z - z) > radius) continue;
        it.active = false;
        it.respawn = it.kind === 'coin' ? 11 : 15;
        if (it.kind === 'wood') {
          s.wood += 1;
          pushToast('Wood!');
          sfx.click();
        } else if (it.kind === 'stone') {
          s.stone += 1;
          pushToast('Stone!');
          sfx.click();
        } else if (it.kind === 'berry') {
          s.berries += 1;
          pushToast('Berry!');
          sfx.click();
        } else {
          s.coins += 1;
          awardCoins(1);
          sfx.coin();
        }
        if (Math.random() < 0.45) randomCheer(s.buddy);
        return;
      }
    };
    collect(s.body.x, s.body.z, 1.2, false);

    let seek: { x: number; z: number } | null = null;
    let best = 4.4;
    for (const it of s.items) {
      if (!it.active || (it.kind !== 'wood' && it.kind !== 'coin')) continue;
      if (Math.hypot(it.x - s.body.x, it.z - s.body.z) > 9) continue;
      const d = Math.hypot(it.x - s.buddy.x, it.z - s.buddy.z);
      if (d < best) {
        best = d;
        seek = it;
      }
    }
    stepBuddy(s.buddy, s.body, dt, islandTop, seek);
    if (seek) collect(s.buddy.x, s.buddy.z, 0.9, true);

    const camp = Math.hypot(s.body.x, s.body.z) < 2.55;
    s.useCd -= dt;
    if (camp && s.useCd <= 0 && s.wood > 0) {
      const n = s.wood;
      s.wood = 0;
      s.fuel = Math.min(100, s.fuel + n * 22);
      s.useCd = 0.45;
      pushToast('Fire fed!');
      sfx.power();
      randomCheer(s.buddy);
    } else if (camp && s.useCd <= 0 && s.berries > 0 && s.hearts < s.maxHearts) {
      s.berries -= 1;
      s.hearts += 1;
      s.useCd = 0.35;
      pushToast('Yum!');
      sfx.heal();
    }

    const upgrade = takeUpgrade();
    if (upgrade) {
      if (!camp) pushToast('Go to camp');
      else if (upgrade === 'sword') {
        const cost = s.sword === 1 ? 3 : s.sword === 2 ? 5 : 0;
        if (s.sword >= 3) pushToast('Sword is max!');
        else if (s.stone < cost) {
          sfx.nope();
          pushToast('Need stones');
        } else {
          s.stone -= cost;
          s.sword += 1;
          sfx.fanfare();
          pushToast('Sword up!');
        }
      } else {
        const cost = s.fort === 1 ? 4 : s.fort === 2 ? 6 : 0;
        if (s.fort >= 3) pushToast('Fort is max!');
        else if (s.stone < cost) {
          sfx.nope();
          pushToast('Need stones');
        } else {
          s.stone -= cost;
          s.fort += 1;
          sfx.fanfare();
          pushToast('Fort up!');
        }
      }
    }

    const action = takeAction();
    if (s.swingCd > 0) s.swingCd -= dt;
    if (playerAnim.current.swing > 0) playerAnim.current.swing = Math.max(0, playerAnim.current.swing - dt);
    if ((action.edge || action.held) && s.swingCd <= 0) {
      s.swingCd = 0.4;
      playerAnim.current.swing = 0.32;
      const reach = 1.2 + s.sword * 0.32;
      const fx = Math.sin(s.body.yaw);
      const fz = Math.cos(s.body.yaw);
      s.body.vx += fx * 2.2;
      s.body.vz += fz * 2.2;
      let hits = 0;
      for (const e of s.enemies) {
        if (!e.active) continue;
        const dx = e.x - s.body.x;
        const dz = e.z - s.body.z;
        const d = Math.hypot(dx, dz);
        if (d > reach) continue;
        const dot = (dx * fx + dz * fz) / (d || 1);
        if (d > 0.75 && dot < 0.1) continue;
        if (e.boss && e.hp > 1) {
          e.hp -= 1;
          const kd = d || 1;
          e.x += (dx / kd) * 1.1;
          e.z += (dz / kd) * 1.1;
          bursts.current?.burst(e.x, e.y + 0.8, e.z, 6, 3);
          sfx.bonk();
          hits += 1;
          if (s.sword < 2) break;
          continue;
        }
        e.active = false;
        bursts.current?.burst(e.x, e.y + 0.55, e.z, 16, 5);
        const coins = e.boss ? 6 : e.kind === 'bot' ? 2 : 1;
        s.coins += coins;
        awardCoins(coins);
        sfx.bonk();
        randomCheer(s.buddy);
        hits += 1;
        if (s.sword < 2) break;
      }
      if (hits === 0) sfx.whoosh();
    }

    if (s.invuln > 0) s.invuln -= dt;
    const speedy = isNight && s.fuel < 8 ? 1.28 : 1;
    for (const e of s.enemies) {
      if (!e.active) continue;
      const chase = Math.hypot(e.x - s.body.x, e.z - s.body.z) < 6.2;
      let dx = (chase ? s.body.x : 0) - e.x;
      let dz = (chase ? s.body.z : 0) - e.z;
      let dist = Math.hypot(dx, dz) || 1;
      if (s.fort >= 3 && Math.hypot(e.x, e.z) < 2.35) {
        dx = e.x;
        dz = e.z;
        dist = Math.hypot(dx, dz) || 1;
      }
      const dmul = s.diff === 'turbo' ? 1.5 : s.diff === 'hard' ? 1.25 : 1;
      let sp = (e.kind === 'slime' ? 2.05 : 2.65) * speedy * (1 + s.nights * 0.04) * dmul * (e.boss ? 0.85 : 1);
      if (s.fort >= 2 && Math.hypot(e.x, e.z) < 3.5) sp *= 0.5;
      const nx = e.x + (dx / dist) * sp * dt;
      const nz = e.z + (dz / dist) * sp * dt;
      const h = islandTop(nx, nz);
      if (h !== null) {
        e.x = nx;
        e.z = nz;
        e.y = h;
      }
      e.hop += dt * (e.kind === 'slime' ? 7 : 3);
      const touch = Math.hypot(e.x - s.body.x, e.z - s.body.z);
      if (touch < (e.boss ? 1.35 : 0.92) && s.invuln <= 0) {
        s.hearts -= e.boss ? 2 : 1;
        s.invuln = 1.35;
        const k = touch || 1;
        s.body.vx = ((s.body.x - e.x) / k) * 8;
        s.body.vz = ((s.body.z - e.z) / k) * 8;
        s.body.vy = 5.2;
        s.flash = 'hurt';
        s.flashT = 0.35;
        sfx.hurt();
        try {
          navigator.vibrate?.(16);
        } catch {
          /* ignore */
        }
      }
    }

    if (s.hearts <= 0 || s.body.y < -6) {
      const fell = s.hearts > 0 && s.body.y < -6;
      s.hearts = s.maxHearts;
      s.invuln = 2.3;
      const hy = islandTop(0, 5) ?? 3;
      s.body.x = 0;
      s.body.y = hy;
      s.body.z = 5;
      s.body.vx = 0;
      s.body.vy = 0;
      s.body.vz = 0;
      s.flash = 'yay';
      s.flashT = 0.4;
      pushToast(fell ? 'Back to camp!' : "You're okay!");
      sfx.heal();
      bursts.current?.burst(0, hy + 1, 5, 12, 3);
    }

    if (isNight && s.nightOn && s.enemies.every((e) => !e.active) && !s.cleared) {
      s.cleared = true;
      pushToast('Camp is safe!');
      randomCheer(s.buddy);
    }

    const active = getSave().active;
    const pa = playerAnim.current;
    pa.x = s.body.x;
    pa.y = s.body.y;
    pa.z = s.body.z;
    pa.yaw = s.body.yaw;
    pa.moving = wish.moving;
    pa.airborne = !s.body.grounded;
    pa.who = active;
    pa.showSword = true;
    pa.swordLevel = s.sword;
    pa.blink = s.invuln;
    pa.shadowY = islandTop(s.body.x, s.body.z) ?? s.body.y;
    pa.visible = true;
    const ba = buddyAnim.current;
    ba.x = s.buddy.x;
    ba.y = s.buddy.y;
    ba.z = s.buddy.z;
    ba.yaw = s.buddy.yaw;
    ba.moving = s.buddy.moving;
    ba.airborne = false;
    ba.wave = s.buddy.wave;
    ba.cheer = s.buddy.cheer;
    ba.cheerT = s.buddy.cheerT;
    ba.who = otherBrother(active);
    ba.showName = true;
    ba.showSword = false;
    ba.shadowY = islandTop(s.buddy.x, s.buddy.z) ?? s.buddy.y;

    updateFollowCamera(camera as THREE.PerspectiveCamera, s.body, cam.current, dt, true);

    s.items.forEach((it, i) => {
      const g = itemRefs.current[i];
      if (!g) return;
      g.visible = it.active;
      g.position.set(it.x, it.y + 0.35 + Math.sin(s.time * 3 + i) * 0.12, it.z);
      g.rotation.y += dt * 1.4;
    });
    s.enemies.forEach((e, i) => {
      const g = enemyRefs.current[i];
      if (!g) return;
      g.visible = e.active;
      if (!e.active) return;
      const hop = e.kind === 'slime' ? Math.abs(Math.sin(e.hop)) * 0.38 : 0;
      g.position.set(e.x, e.y + hop, e.z);
      g.rotation.set(0, Math.atan2(s.body.x - e.x, s.body.z - e.z), 0);
      g.scale.setScalar(e.boss ? 1.7 : 1);
      g.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.name === 'body' && mesh.isMesh) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (!Array.isArray(mat)) mat.color.set(e.color);
        }
      });
      const slime = g.getObjectByName('slime');
      const bot = g.getObjectByName('bot');
      if (slime) slime.visible = e.kind === 'slime';
      if (bot) bot.visible = e.kind === 'bot';
    });

    if (fort2.current) fort2.current.visible = s.fort >= 2;
    if (fort3.current) fort3.current.visible = s.fort >= 3;
    if (flame.current) flame.current.scale.setScalar(Math.max(0.25, 0.55 + (s.fuel / 100) * 0.9 + Math.sin(s.time * 14) * 0.08));
    if (fire.current) fire.current.intensity = 0.8 + (s.fuel / 100) * (isNight ? 8 : 3.5);
    if (hemi.current) hemi.current.intensity = 0.32 + (1 - nightMix) * 0.4;
    if (amb.current) amb.current.intensity = 0.18 + (1 - nightMix) * 0.22;
    if (sun.current) sun.current.intensity = 0.25 + (1 - nightMix) * 0.9;
    const ang = u * Math.PI * 2;
    if (sunMesh.current) {
      sunMesh.current.position.set(Math.cos(ang) * 28, Math.sin(ang) * 16 + 4, -12);
      sunMesh.current.visible = Math.sin(ang) > 0;
    }
    if (moonMesh.current) {
      moonMesh.current.position.set(Math.cos(ang + Math.PI) * 26, Math.sin(ang + Math.PI) * 14 + 6, -14);
      moonMesh.current.visible = Math.sin(ang + Math.PI) > 0;
    }

    const objective = isNight ? (s.fuel < 16 ? 'Feed the campfire!' : 'Bonk the silly baddies!') : s.hearts < s.maxHearts ? 'Berries heal you' : 'Gather wood, stone & berries';
    setRuntime({
      objective,
      hint: camp ? 'Campfire' : '',
      hearts: s.hearts,
      maxHearts: s.maxHearts,
      wood: s.wood,
      stone: s.stone,
      berries: s.berries,
      fuel: s.fuel,
      sword: s.sword,
      fort: s.fort,
      isNight,
      nights: s.nights,
      timerLabel: '',
      score: scoreOf(s),
      combo: 1,
      pills: '',
      nearCamp: camp,
      flash: s.flashT > 0 ? s.flash : '',
      showHearts: true,
      showFuel: true,
      showScore: true,
      showCombo: false,
      showResources: true,
      swordCost: s.sword === 1 ? 3 : s.sword === 2 ? 5 : 0,
      fortCost: s.fort === 1 ? 4 : s.fort === 2 ? 6 : 0,
    });
  });

  const leaf = ['#2EBB62', '#FF4F9A', '#3D7EFF'];
  return (
    <>
      <SkyFill colorRef={sky} near={22} far={70} />
      <hemisphereLight ref={hemi} args={['#e7f3ff', '#ffd5ea', 0.7]} />
      <ambientLight ref={amb} intensity={0.36} />
      <directionalLight ref={sun} position={[14, 20, 8]} intensity={1.05} color="#fff6e4" />
      <directionalLight position={[-8, 7, -5]} intensity={0.48} color="#ff4f9d" />
      <directionalLight position={[5, 4, -6]} intensity={0.25} color="#3d7eff" />
      <pointLight ref={fire} position={[0, 4.6, 0]} color="#ffb15a" distance={18} decay={2} intensity={4} />
      <Clouds y={12} spread={40} />
      <mesh ref={sunMesh} position={[20, 16, -12]}>
        <boxGeometry args={[2.2, 2.2, 2.2]} />
        <meshBasicMaterial color="#ffe08a" />
      </mesh>
      <mesh ref={moonMesh} position={[-20, 14, -12]}>
        <boxGeometry args={[1.6, 1.6, 1.6]} />
        <meshBasicMaterial color="#f4f7ff" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, 0]}>
        <circleGeometry args={[48, 36]} />
        <meshStandardMaterial color="#2F6BFF" roughness={0.18} metalness={0.08} />
      </mesh>
      <instancedMesh ref={grassRef} args={[undefined, undefined, ISLAND.grass.length]}>
        <boxGeometry args={[0.98, 1, 0.98]} />
        <meshStandardMaterial color="#ffffff" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={dirtRef} args={[undefined, undefined, Math.max(1, ISLAND.dirt.length)]}>
        <boxGeometry args={[0.98, 1, 0.98]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={flowerRef} args={[undefined, undefined, Math.max(1, ISLAND.flowers.length)]}>
        <boxGeometry args={[1, 1.4, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.5} />
      </instancedMesh>

      {ISLAND.trees.map((t, i) => (
        <group key={`t${i}`} position={[t.x, t.h, t.z]}>
          <mesh position={[0, 0.7, 0]}>
            <boxGeometry args={[0.42, 1.4, 0.42]} />
            <meshStandardMaterial color="#6B4226" />
          </mesh>
          <mesh position={[0, 1.7, 0]}>
            <boxGeometry args={[1.45, 1.15, 1.45]} />
            <meshStandardMaterial color={leaf[t.kind] ?? leaf[0]} />
          </mesh>
          <mesh position={[0, 2.35, 0]}>
            <boxGeometry args={[0.9, 0.7, 0.9]} />
            <meshStandardMaterial color={leaf[t.kind] ?? leaf[0]} />
          </mesh>
        </group>
      ))}
      {ISLAND.bushes.map((t, i) => (
        <group key={`b${i}`} position={[t.x, t.h, t.z]}>
          <mesh position={[0, 0.32, 0]}>
            <boxGeometry args={[0.85, 0.55, 0.85]} />
            <meshStandardMaterial color="#24914A" />
          </mesh>
          <mesh position={[0.18, 0.55, 0.18]}>
            <boxGeometry args={[0.18, 0.18, 0.18]} />
            <meshStandardMaterial color={t.kind ? '#2F6BFF' : '#FF2D8A'} />
          </mesh>
        </group>
      ))}
      {ISLAND.rocks.map((t, i) => (
        <group key={`r${i}`} position={[t.x, t.h, t.z]}>
          <mesh position={[0, 0.28, 0]}>
            <boxGeometry args={[0.7, 0.5, 0.6]} />
            <meshStandardMaterial color="#8E93A6" />
          </mesh>
          <mesh position={[0.15, 0.62, -0.05]}>
            <boxGeometry args={[0.4, 0.32, 0.36]} />
            <meshStandardMaterial color="#6E7488" />
          </mesh>
        </group>
      ))}

      <group position={[0, 3, 0]}>
        <mesh position={[0.35, 0.12, 0]} rotation={[0, 0.4, 0.2]}>
          <boxGeometry args={[0.7, 0.18, 0.18]} />
          <meshStandardMaterial color="#6B4226" />
        </mesh>
        <mesh position={[-0.2, 0.12, 0.2]} rotation={[0.2, 1, 0]}>
          <boxGeometry args={[0.7, 0.18, 0.18]} />
          <meshStandardMaterial color="#6B4226" />
        </mesh>
        <group ref={flame} position={[0, 0.55, 0]}>
          <mesh position={[0, 0.15, 0]}>
            <boxGeometry args={[0.28, 0.4, 0.28]} />
            <meshStandardMaterial color="#FF7A32" emissive="#FF4D1A" emissiveIntensity={0.8} />
          </mesh>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[0.16, 0.32, 0.16]} />
            <meshStandardMaterial color="#FFC93C" emissive="#FFC93C" emissiveIntensity={0.9} />
          </mesh>
        </group>
        <mesh position={[0, 5.2, 0]}>
          <boxGeometry args={[0.16, 8, 0.16]} />
          <meshBasicMaterial color="#FFC93C" transparent opacity={0.28} />
        </mesh>
      </group>

      <group ref={fort2} visible={false}>
        {[
          [2.5, 2.5],
          [2.5, -2.5],
          [-2.5, 2.5],
          [-2.5, -2.5],
        ].map(([x, z]) => (
          <mesh key={`${x}-${z}`} position={[x, 3.7, z]}>
            <boxGeometry args={[0.35, 1.5, 0.35]} />
            <meshStandardMaterial color="#6B4226" />
          </mesh>
        ))}
        <mesh position={[0, 3.35, 2.5]}>
          <boxGeometry args={[4.4, 0.7, 0.22]} />
          <meshStandardMaterial color="#C9854A" />
        </mesh>
        <mesh position={[0, 3.35, -2.5]}>
          <boxGeometry args={[4.4, 0.7, 0.22]} />
          <meshStandardMaterial color="#C9854A" />
        </mesh>
        <mesh position={[2.5, 3.35, 0]}>
          <boxGeometry args={[0.22, 0.7, 4.4]} />
          <meshStandardMaterial color="#C9854A" />
        </mesh>
        <mesh position={[-2.5, 3.35, 0]}>
          <boxGeometry args={[0.22, 0.7, 4.4]} />
          <meshStandardMaterial color="#C9854A" />
        </mesh>
      </group>
      <group ref={fort3} visible={false}>
        <mesh position={[2.5, 4.7, 2.5]}>
          <boxGeometry args={[0.5, 0.16, 0.28]} />
          <meshStandardMaterial color="#2F6BFF" />
        </mesh>
        <mesh position={[-2.5, 4.7, -2.5]}>
          <boxGeometry args={[0.5, 0.16, 0.28]} />
          <meshStandardMaterial color="#FF2D8A" />
        </mesh>
      </group>

      {data.items.map((it, i) => (
        <group key={`it${i}`} position={[it.x, it.y + 0.35, it.z]} ref={(el) => { itemRefs.current[i] = el; }}>
          {it.kind === 'wood' && (
            <mesh rotation={[0, 0.4, 0.4]}>
              <boxGeometry args={[0.48, 0.16, 0.16]} />
              <meshStandardMaterial color="#8A5A3A" />
            </mesh>
          )}
          {it.kind === 'stone' && (
            <mesh>
              <boxGeometry args={[0.34, 0.28, 0.3]} />
              <meshStandardMaterial color="#B7BDD0" />
            </mesh>
          )}
          {it.kind === 'berry' && (
            <mesh>
              <boxGeometry args={[0.28, 0.28, 0.28]} />
              <meshStandardMaterial color="#FF2D8A" emissive="#FF2D8A" emissiveIntensity={0.25} />
            </mesh>
          )}
          {it.kind === 'coin' && (
            <mesh>
              <boxGeometry args={[0.32, 0.1, 0.32]} />
              <meshStandardMaterial color="#FFC93C" emissive="#FFC93C" emissiveIntensity={0.35} />
            </mesh>
          )}
        </group>
      ))}

      {data.enemies.map((_, i) => (
        <group key={`e${i}`} ref={(el) => { enemyRefs.current[i] = el; }} visible={false}>
          <group name="slime">
            <mesh name="body" position={[0, 0.36, 0]}>
              <boxGeometry args={[0.78, 0.5, 0.78]} />
              <meshStandardMaterial color="#2F6BFF" roughness={0.4} />
            </mesh>
            <mesh position={[-0.16, 0.5, 0.34]}>
              <boxGeometry args={[0.14, 0.14, 0.06]} />
              <meshStandardMaterial color="#F7F8FF" />
            </mesh>
            <mesh position={[0.16, 0.5, 0.34]}>
              <boxGeometry args={[0.14, 0.14, 0.06]} />
              <meshStandardMaterial color="#F7F8FF" />
            </mesh>
            <mesh position={[-0.16, 0.48, 0.38]}>
              <boxGeometry args={[0.06, 0.06, 0.04]} />
              <meshStandardMaterial color="#17171F" />
            </mesh>
            <mesh position={[0.16, 0.48, 0.38]}>
              <boxGeometry args={[0.06, 0.06, 0.04]} />
              <meshStandardMaterial color="#17171F" />
            </mesh>
          </group>
          <group name="bot">
            <mesh position={[-0.16, 0.2, 0]}>
              <boxGeometry args={[0.16, 0.36, 0.16]} />
              <meshStandardMaterial color="#17171F" />
            </mesh>
            <mesh position={[0.16, 0.2, 0]}>
              <boxGeometry args={[0.16, 0.36, 0.16]} />
              <meshStandardMaterial color="#17171F" />
            </mesh>
            <mesh name="body" position={[0, 0.62, 0]}>
              <boxGeometry args={[0.55, 0.48, 0.4]} />
              <meshStandardMaterial color="#FF2D8A" />
            </mesh>
            <mesh position={[0, 1.05, 0]}>
              <boxGeometry args={[0.36, 0.32, 0.32]} />
              <meshStandardMaterial color="#F7F8FF" />
            </mesh>
            <mesh position={[0, 1.32, 0]}>
              <boxGeometry args={[0.06, 0.22, 0.06]} />
              <meshStandardMaterial color="#17171F" />
            </mesh>
            <mesh position={[0, 1.46, 0]}>
              <boxGeometry args={[0.12, 0.12, 0.12]} />
              <meshStandardMaterial color="#FFC93C" emissive="#FFC93C" emissiveIntensity={0.5} />
            </mesh>
          </group>
        </group>
      ))}

      <Character anim={playerAnim} />
      <Pet anim={playerAnim} debugKey="follow" />
      <Character anim={buddyAnim} />
    </>
  );
}
