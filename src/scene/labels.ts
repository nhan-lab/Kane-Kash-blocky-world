import * as THREE from 'three';

const cache = new Map<string, THREE.CanvasTexture>();

function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function labelTexture(text: string, fg: string, bg: string, border: string) {
  const key = `${text}|${fg}|${bg}|${border}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  if (g) {
    g.clearRect(0, 0, 256, 96);
    rounded(g, 8, 14, 240, 68, 22);
    g.fillStyle = bg;
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = border;
    g.stroke();
    g.font = '700 40px Trebuchet MS, Segoe UI, sans-serif';
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 50);
  }
  tex.needsUpdate = true;
  cache.set(key, tex);
  return tex;
}

let blob: THREE.CanvasTexture | null = null;

export function blobTexture() {
  if (blob) return blob;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grd = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    grd.addColorStop(0, 'rgba(0,0,0,0.4)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  }
  blob = new THREE.CanvasTexture(c);
  return blob;
}
