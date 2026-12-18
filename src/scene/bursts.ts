import * as THREE from 'three';

type Bit = {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  spin: number;
};

const COLORS = ['#2F6BFF', '#FF2D8A', '#FFC93C', '#3DDC97', '#F7F8FF', '#7A5CFF'];

export class Bursts {
  readonly group = new THREE.Group();
  private bits: Bit[] = [];
  private geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private mats: THREE.MeshStandardMaterial[];

  constructor() {
    this.mats = COLORS.map(
      (c) =>
        new THREE.MeshStandardMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 0.35,
          roughness: 0.4,
        }),
    );
    for (let i = 0; i < 72; i++) {
      const mesh = new THREE.Mesh(this.geo, this.mats[i % this.mats.length]);
      mesh.visible = false;
      this.group.add(mesh);
      this.bits.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, max: 1, spin: 0 });
    }
  }

  burst(x: number, y: number, z: number, n = 14, power = 4.5) {
    let spawned = 0;
    for (const b of this.bits) {
      if (b.life > 0) continue;
      b.life = 0.65 + Math.random() * 0.45;
      b.max = b.life;
      b.mesh.visible = true;
      b.mesh.position.set(x, y, z);
      b.vx = (Math.random() - 0.5) * power;
      b.vy = 2.2 + Math.random() * power * 0.7;
      b.vz = (Math.random() - 0.5) * power;
      b.spin = 4 + Math.random() * 8;
      b.mesh.scale.setScalar(0.55 + Math.random() * 0.7);
      spawned += 1;
      if (spawned >= n) break;
    }
  }

  update(dt: number) {
    for (const b of this.bits) {
      if (b.life <= 0) continue;
      b.life -= dt;
      b.vy -= 9 * dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      b.mesh.rotation.x += b.spin * dt;
      b.mesh.rotation.y += b.spin * 0.6 * dt;
      const k = Math.max(b.life, 0) / b.max;
      b.mesh.scale.setScalar(0.15 + k * 0.7);
      if (b.life <= 0) b.mesh.visible = false;
    }
  }

  dispose() {
    this.geo.dispose();
    this.mats.forEach((m) => m.dispose());
  }
}
