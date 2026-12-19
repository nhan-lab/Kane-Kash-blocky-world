import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PetId } from '../game/catalog';
import { getSave } from '../game/store';
import type { AnimState } from './anim';

type Parts = {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group | null;
  wingL: THREE.Group | null;
  wingR: THREE.Group | null;
  legs: THREE.Group[];
};

function mat(color: string, extra?: Partial<THREE.MeshStandardMaterialParameters>) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
}

function box(parent: THREE.Object3D, w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, extra?: Partial<THREE.MeshStandardMaterialParameters>) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, extra));
  m.position.set(x, y, z);
  m.castShadow = false;
  parent.add(m);
  return m;
}

function pivot(parent: THREE.Object3D, x: number, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

const EYE = '#14141c';

function eyes(head: THREE.Group, spread: number, y: number, z: number, size = 0.07) {
  box(head, size, size * 1.2, 0.03, EYE, -spread, y, z);
  box(head, size, size * 1.2, 0.03, EYE, spread, y, z);
}

/** Builds one pet model. Pets face +Z. */
function buildPet(id: PetId): Parts {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const head = new THREE.Group();
  body.add(head);
  let tail: THREE.Group | null = null;
  let wingL: THREE.Group | null = null;
  let wingR: THREE.Group | null = null;
  const legs: THREE.Group[] = [];
  const fourLegs = (color: string, w = 0.14, h = 0.2, zf = 0.18, zb = -0.18, x = 0.14, y = 0.1) => {
    for (const [lx, lz] of [[-x, zf], [x, zf], [-x, zb], [x, zb]]) {
      const l = pivot(body, lx, y + h, lz);
      box(l, w, h, w, color, 0, -h / 2, 0);
      legs.push(l);
    }
  };

  if (id === 'puppy') {
    box(body, 0.42, 0.3, 0.6, '#C68A4E', 0, 0.34, 0);
    box(body, 0.3, 0.12, 0.4, '#EBC79A', 0, 0.22, 0.04);
    fourLegs('#B57A40');
    head.position.set(0, 0.6, 0.3);
    box(head, 0.4, 0.36, 0.36, '#D29A5C');
    box(head, 0.2, 0.14, 0.16, '#EBC79A', 0, -0.08, 0.24);
    box(head, 0.1, 0.07, 0.05, EYE, 0, -0.04, 0.33);
    eyes(head, 0.1, 0.06, 0.185);
    box(head, 0.1, 0.3, 0.16, '#7A4A24', -0.24, -0.02, 0);
    box(head, 0.1, 0.3, 0.16, '#7A4A24', 0.24, -0.02, 0);
    box(body, 0.44, 0.08, 0.1, '#E23B3B', 0, 0.47, 0.2);
    tail = pivot(body, 0, 0.42, -0.3);
    box(tail, 0.09, 0.09, 0.28, '#B57A40', 0, 0.06, -0.12);
  } else if (id === 'kitty') {
    box(body, 0.36, 0.28, 0.56, '#F6E3C5', 0, 0.32, 0);
    box(body, 0.26, 0.1, 0.36, '#FFF6E8', 0, 0.21, 0.04);
    fourLegs('#E9CFA8', 0.12, 0.18);
    head.position.set(0, 0.58, 0.28);
    box(head, 0.4, 0.34, 0.32, '#F8E7CC');
    const eL = box(head, 0.13, 0.16, 0.08, '#F0A35A', -0.14, 0.23, 0);
    const eR = box(head, 0.13, 0.16, 0.08, '#F0A35A', 0.14, 0.23, 0);
    box(eL, 0.07, 0.09, 0.02, '#FF9FC6', 0, -0.01, 0.04);
    box(eR, 0.07, 0.09, 0.02, '#FF9FC6', 0, -0.01, 0.04);
    box(head, 0.06, 0.05, 0.03, '#FF7BAC', 0, -0.03, 0.17);
    eyes(head, 0.1, 0.04, 0.165, 0.08);
    box(body, 0.38, 0.06, 0.08, '#FF7BAC', 0, 0.44, 0.2);
    tail = pivot(body, 0, 0.36, -0.28);
    box(tail, 0.08, 0.08, 0.3, '#F0A35A', 0, 0.1, -0.1);
    box(tail, 0.08, 0.24, 0.08, '#F0A35A', 0, 0.24, -0.24);
  } else if (id === 'duck') {
    box(body, 0.42, 0.36, 0.5, '#FFD93B', 0, 0.32, 0);
    head.position.set(0, 0.62, 0.16);
    box(head, 0.34, 0.32, 0.32, '#FFE36A');
    box(head, 0.2, 0.07, 0.16, '#FF8A1F', 0, -0.04, 0.22);
    eyes(head, 0.09, 0.06, 0.165);
    for (const [lx] of [[-0.1], [0.1]]) {
      const l = pivot(body, lx, 0.16, 0);
      box(l, 0.1, 0.14, 0.08, '#FF8A1F', 0, -0.08, 0);
      box(l, 0.14, 0.04, 0.18, '#FF8A1F', 0, -0.15, 0.04);
      legs.push(l);
    }
    wingL = pivot(body, -0.21, 0.4, 0);
    box(wingL, 0.06, 0.2, 0.3, '#FFC61A', -0.02, -0.06, -0.02);
    wingR = pivot(body, 0.21, 0.4, 0);
    box(wingR, 0.06, 0.2, 0.3, '#FFC61A', 0.02, -0.06, -0.02);
    tail = pivot(body, 0, 0.4, -0.25);
    box(tail, 0.12, 0.1, 0.12, '#FFC61A', 0, 0.04, -0.04);
    tail.rotation.x = -0.5;
  } else if (id === 'bunny') {
    box(body, 0.38, 0.34, 0.46, '#FAFAFF', 0, 0.32, 0);
    fourLegs('#EDEDF6', 0.12, 0.14, 0.14, -0.14, 0.13, 0.07);
    head.position.set(0, 0.6, 0.2);
    box(head, 0.36, 0.32, 0.32, '#FFFFFF');
    for (const ex of [-0.1, 0.1]) {
      box(head, 0.09, 0.42, 0.07, '#FFFFFF', ex, 0.36, -0.02);
      box(head, 0.05, 0.32, 0.02, '#FFB3D1', ex, 0.36, 0.02);
    }
    box(head, 0.06, 0.05, 0.03, '#FF8FB8', 0, -0.03, 0.17);
    eyes(head, 0.09, 0.05, 0.165);
    box(body, 0.16, 0.16, 0.14, '#FFFFFF', 0, 0.36, -0.27);
  } else if (id === 'panda') {
    box(body, 0.46, 0.36, 0.54, '#FBFBFF', 0, 0.34, 0);
    fourLegs('#1D1D26', 0.15, 0.18);
    head.position.set(0, 0.64, 0.26);
    box(head, 0.46, 0.38, 0.34, '#FFFFFF');
    box(head, 0.14, 0.13, 0.08, '#1D1D26', -0.18, 0.22, 0);
    box(head, 0.14, 0.13, 0.08, '#1D1D26', 0.18, 0.22, 0);
    box(head, 0.12, 0.15, 0.02, '#1D1D26', -0.11, 0.03, 0.175);
    box(head, 0.12, 0.15, 0.02, '#1D1D26', 0.11, 0.03, 0.175);
    eyes(head, 0.11, 0.04, 0.19, 0.06);
    box(head, 0.09, 0.06, 0.04, '#1D1D26', 0, -0.08, 0.18);
    tail = pivot(body, 0, 0.36, -0.27);
    box(tail, 0.1, 0.1, 0.08, '#1D1D26', 0, 0, -0.02);
  } else if (id === 'fox') {
    box(body, 0.36, 0.28, 0.58, '#FF7A2A', 0, 0.33, 0);
    box(body, 0.26, 0.1, 0.4, '#FFF4E6', 0, 0.21, 0.04);
    fourLegs('#3A2A2A', 0.12, 0.18);
    head.position.set(0, 0.58, 0.3);
    box(head, 0.38, 0.32, 0.3, '#FF8A3A');
    box(head, 0.18, 0.13, 0.2, '#FFF4E6', 0, -0.08, 0.22);
    box(head, 0.07, 0.05, 0.04, EYE, 0, -0.05, 0.33);
    eyes(head, 0.1, 0.05, 0.155);
    for (const ex of [-0.13, 0.13]) {
      box(head, 0.11, 0.2, 0.08, '#FF7A2A', ex, 0.24, 0);
      box(head, 0.07, 0.07, 0.085, '#2A2020', ex, 0.32, 0);
    }
    box(head, 0.3, 0.1, 0.02, '#FFF4E6', 0, -0.12, 0.155);
    tail = pivot(body, 0, 0.36, -0.28);
    box(tail, 0.2, 0.2, 0.42, '#FF7A2A', 0, 0.04, -0.2);
    box(tail, 0.21, 0.21, 0.14, '#FFF4E6', 0, 0.04, -0.46);
    tail.rotation.x = -0.3;
  } else if (id === 'dino') {
    box(body, 0.4, 0.4, 0.56, '#4CCB5A', 0, 0.46, -0.02);
    box(body, 0.28, 0.26, 0.04, '#C9F27A', 0, 0.42, 0.27);
    for (const [lx] of [[-0.12], [0.12]]) {
      const l = pivot(body, lx, 0.28, -0.02);
      box(l, 0.15, 0.28, 0.18, '#3FB54E', 0, -0.14, 0);
      legs.push(l);
    }
    box(body, 0.07, 0.07, 0.16, '#3FB54E', -0.22, 0.46, 0.18);
    box(body, 0.07, 0.07, 0.16, '#3FB54E', 0.22, 0.46, 0.18);
    head.position.set(0, 0.8, 0.26);
    box(head, 0.38, 0.34, 0.44, '#5AD868');
    box(head, 0.3, 0.1, 0.1, '#3FB54E', 0, -0.15, 0.2);
    eyes(head, 0.12, 0.08, 0.225, 0.08);
    for (let i = 0; i < 3; i++) box(body, 0.08, 0.12, 0.1, i % 2 ? '#FFE14D' : '#D6FF6B', 0, 0.7, 0.02 - i * 0.16);
    tail = pivot(body, 0, 0.48, -0.28);
    box(tail, 0.2, 0.18, 0.3, '#4CCB5A', 0, 0, -0.14);
    box(tail, 0.1, 0.1, 0.26, '#4CCB5A', 0, 0.02, -0.4);
  } else if (id === 'dragon') {
    box(body, 0.38, 0.32, 0.52, '#8B4DFF', 0, 0.36, 0);
    box(body, 0.26, 0.22, 0.04, '#FFD24A', 0, 0.32, 0.26, { emissive: '#FFB800', emissiveIntensity: 0.45 });
    fourLegs('#7438E0', 0.12, 0.16);
    head.position.set(0, 0.62, 0.26);
    box(head, 0.36, 0.32, 0.34, '#9A5CFF');
    box(head, 0.22, 0.14, 0.16, '#B07CFF', 0, -0.07, 0.22);
    eyes(head, 0.1, 0.06, 0.175, 0.08);
    box(head, 0.06, 0.18, 0.06, '#FFD24A', -0.11, 0.24, -0.06);
    box(head, 0.06, 0.18, 0.06, '#FFD24A', 0.11, 0.24, -0.06);
    wingL = pivot(body, -0.18, 0.5, -0.04);
    box(wingL, 0.42, 0.04, 0.3, '#C49BFF', -0.21, 0, -0.04);
    box(wingL, 0.4, 0.03, 0.05, '#FFD24A', -0.2, 0.01, 0.12);
    wingR = pivot(body, 0.18, 0.5, -0.04);
    box(wingR, 0.42, 0.04, 0.3, '#C49BFF', 0.21, 0, -0.04);
    box(wingR, 0.4, 0.03, 0.05, '#FFD24A', 0.2, 0.01, 0.12);
    tail = pivot(body, 0, 0.34, -0.26);
    box(tail, 0.1, 0.1, 0.36, '#8B4DFF', 0, 0, -0.17);
    box(tail, 0.16, 0.14, 0.12, '#FFD24A', 0, 0.02, -0.38);
  }
  root.traverse((o) => {
    o.raycast = () => {};
  });
  return { root, body, head, tail, wingL, wingR, legs };
}

function dampAngle(a: number, b: number, lambda: number, dt: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * (1 - Math.exp(-lambda * dt));
}

type PetDebug = { id: PetId; x: number; y: number; z: number; visible: boolean; who: string; px: number; py: number; pz: number };
declare global {
  interface Window {
    __blockyPets?: Record<string, PetDebug>;
  }
}

/**
 * A blocky pet. In "follow" mode it trots behind/right of the given character.
 * In "showcase" mode it stands beside the character on the start/locker stage.
 */
export function Pet({ anim, variant = 'follow', debugKey }: { anim: MutableRefObject<AnimState>; variant?: 'follow' | 'showcase'; debugKey?: string }) {
  const holder = useRef<THREE.Group>(null);
  const models = useMemo(() => {
    const map = new Map<PetId, Parts>();
    return (id: PetId) => {
      let m = map.get(id);
      if (!m) {
        m = buildPet(id);
        map.set(id, m);
      }
      return m;
    };
  }, []);
  const st = useRef({ x: 0, y: 0, z: 0, yaw: 0, init: false, phase: Math.random() * 6, lastPet: '' as string, speed: 0, hop: 0 });

  useFrame((state, rawDt) => {
    const g = holder.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const a = anim.current;
    const save = getSave();
    const who = a.who;
    const pet: PetId = save.looks[who]?.pet ?? 'puppy';
    const s = st.current;
    const t = state.clock.elapsedTime;

    // swap model
    if (s.lastPet !== pet) {
      s.lastPet = pet;
      while (g.children.length) g.remove(g.children[0]);
      if (pet !== 'none') g.add(models(pet).root);
      s.init = false;
    }
    const show = pet !== 'none' && a.visible;
    g.visible = show;

    const fly = pet === 'dragon';
    const scale = who === 'kash' ? 0.9 : 1;
    g.scale.setScalar(variant === 'showcase' ? scale * 1.05 : scale);

    const fx = Math.sin(a.yaw);
    const fz = Math.cos(a.yaw);
    const rx = Math.cos(a.yaw);
    const rz = -Math.sin(a.yaw);

    let tx: number, ty: number, tz: number;
    if (variant === 'showcase') {
      // stand on the character's right side, slightly forward, so the camera sees both
      tx = a.x + rx * 0.95 + fx * 0.25;
      tz = a.z + rz * 0.95 + fz * 0.25;
      ty = a.y + (fly ? 0.9 : 0);
    } else {
      // behind-right of the player (the brother buddy follows directly behind)
      tx = a.x - fx * 1.25 + rx * 1.15;
      tz = a.z - fz * 1.25 + rz * 1.15;
      ty = a.y + (fly ? 1.35 : 0);
    }

    if (!s.init) {
      s.x = tx; s.y = ty; s.z = tz; s.yaw = a.yaw; s.init = true;
    }

    const dx = tx - s.x;
    const dz = tz - s.z;
    const dist = Math.hypot(dx, dz);
    const far = Math.hypot(a.x - s.x, a.z - s.z);
    let moving = false;
    if (variant === 'showcase') {
      s.x = tx; s.z = tz;
      s.yaw = dampAngle(s.yaw, a.yaw, 8, dt);
    } else if (far > 10) {
      s.x = tx; s.y = ty; s.z = tz; s.yaw = a.yaw;
    } else {
      if (dist > 0.12) {
        const k = 1 - Math.exp(-(dist > 3 ? 7 : 4.2) * dt);
        const nx = s.x + dx * k;
        const nz = s.z + dz * k;
        const step = Math.hypot(nx - s.x, nz - s.z);
        s.speed = step / Math.max(dt, 1e-3);
        moving = s.speed > 0.35;
        s.x = nx; s.z = nz;
        if (moving) s.yaw = dampAngle(s.yaw, Math.atan2(nx - (s.x - dx * k), nz - (s.z - dz * k)), 10, dt);
      } else {
        // idle: face the player
        s.yaw = dampAngle(s.yaw, Math.atan2(a.x - s.x, a.z - s.z), 3, dt);
      }
      const ky = 1 - Math.exp(-(fly ? 3 : 9) * dt);
      s.y += (ty - s.y) * ky;
    }

    // cute motion
    const ph = t * (pet === 'bunny' ? 9 : 7) + s.phase;
    let bob = 0;
    if (fly) bob = Math.sin(t * 2.4 + s.phase) * 0.08;
    else if (moving && variant === 'follow') {
      const amp = pet === 'bunny' ? 0.32 : pet === 'duck' ? 0.14 : 0.09;
      bob = Math.abs(Math.sin(ph)) * amp;
    } else bob = Math.sin(t * 2 + s.phase) * 0.015;

    g.position.set(s.x, s.y + bob, s.z);
    g.rotation.y = s.yaw;

    if (pet !== 'none') {
      const m = models(pet);
      if (m.tail) {
        const wag = pet === 'kitty' ? Math.sin(t * 2.2) * 0.45 : Math.sin(t * (moving ? 14 : 7) + s.phase) * 0.5;
        if (pet === 'kitty' || pet === 'fox' || pet === 'dino') m.tail.rotation.y = wag;
        else m.tail.rotation.z = wag * 0.6;
        if (pet === 'puppy') m.tail.rotation.y = wag;
      }
      m.head.rotation.x = Math.sin(t * 2.6 + s.phase) * 0.06 + (moving ? 0.05 : 0);
      m.head.rotation.y = variant === 'follow' && !moving ? Math.sin(t * 0.8 + s.phase) * 0.15 : 0;
      if (m.wingL && m.wingR) {
        const flap = Math.sin(t * (fly ? 11 : moving ? 12 : 4) + s.phase) * (fly ? 0.7 : 0.45);
        m.wingL.rotation.z = -flap;
        m.wingR.rotation.z = flap;
      }
      m.legs.forEach((l, i) => {
        l.rotation.x = moving && !fly ? Math.sin(ph + (i % 2 === 0 ? 0 : Math.PI) + (i > 1 ? Math.PI : 0)) * 0.6 : 0;
      });
      if (pet === 'duck') m.body.rotation.z = moving ? Math.sin(ph) * 0.12 : 0;
    }

    if (debugKey) {
      const dbg = (window.__blockyPets ??= {});
      dbg[debugKey] = { id: pet, x: g.position.x, y: g.position.y, z: g.position.z, visible: show, who, px: a.x, py: a.y, pz: a.z };
    }
  });

  return <group ref={holder} name="blocky-pet" />;
}
