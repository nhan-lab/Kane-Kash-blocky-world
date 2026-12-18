import { clearTouchTarget } from './touch';
import { worldWish } from './physics';
import { onEscape, toggleMute } from './store';
import { keyboardMoving, touchWish } from './touch';

export const input = {
  keys: new Set<string>(),
  joyActive: false,
  joyX: 0,
  joyY: 0,
  jumpHeld: false,
  actionHeld: false,
  jumpPulse: false,
  actionPulse: false,
  lookDX: 0,
  userLookingUntil: 0,
};

export function clearHold() {
  input.jumpHeld = false;
  input.actionHeld = false;
  input.joyActive = false;
  input.joyX = 0;
  input.joyY = 0;
}

export function attachInput() {
  const down = (e: KeyboardEvent) => {
    input.keys.add(e.code);
    if (e.code === 'Space') {
      if (!e.repeat) input.jumpPulse = true;
      input.jumpHeld = true;
      e.preventDefault();
    }
    if (e.code === 'KeyE' || e.code === 'KeyF') {
      if (!e.repeat) input.actionPulse = true;
      input.actionHeld = true;
      e.preventDefault();
    }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
    }
    if (e.code === 'KeyM' && !e.repeat) toggleMute();
    if (e.code === 'Escape' && !e.repeat) onEscape();
  };
  const up = (e: KeyboardEvent) => {
    input.keys.delete(e.code);
    if (e.code === 'Space') input.jumpHeld = false;
    if (e.code === 'KeyE' || e.code === 'KeyF') input.actionHeld = false;
  };
  const blur = () => {
    input.keys.clear();
    clearHold();
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
  };
}

export function readStick(): { x: number; y: number; moving: boolean } {
  let x = 0;
  let y = 0;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y += 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y -= 1;
  if (input.joyActive) {
    const jx = input.joyX;
    const jy = -input.joyY;
    if (Math.hypot(jx, jy) > Math.hypot(x, y)) {
      x = jx;
      y = jy;
    }
  }
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x, y, moving: len > 0.12 };
}

export function takeJump() {
  const jump = input.jumpHeld || input.keys.has('Space') || input.jumpPulse;
  input.jumpPulse = false;
  return jump;
}

export function wishFromCamera(yaw: number, body?: { x: number; z: number }) {
  if (body) {
    if (keyboardMoving() || input.joyActive) {
      if (keyboardMoving()) clearTouchTarget();
    } else {
      const t = touchWish(body);
      if (t) return { wishX: t.wishX, wishZ: t.wishZ, moving: t.moving };
    }
  }
  const stick = readStick();
  const wish = worldWish(stick.x, stick.y, yaw);
  return { wishX: wish.x, wishZ: wish.z, moving: stick.moving };
}

export function takeAction() {
  const edge = input.actionPulse;
  input.actionPulse = false;
  const held = input.actionHeld || input.keys.has('KeyE') || input.keys.has('KeyF');
  return { edge, held };
}
