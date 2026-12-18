import type { Brother } from '../game/catalog';

export type AnimState = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  moving: boolean;
  airborne: boolean;
  swing: number;
  wave: boolean;
  cheer: string;
  cheerT: number;
  blink: number;
  who: Brother;
  showName: boolean;
  showSword: boolean;
  swordLevel: number;
  visible: boolean;
  shadowY: number;
};

export function makeAnim(partial: Partial<AnimState> = {}): AnimState {
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    moving: false,
    airborne: false,
    swing: 0,
    wave: false,
    cheer: '',
    cheerT: 0,
    blink: 0,
    who: 'kane',
    showName: false,
    showSword: false,
    swordLevel: 1,
    visible: true,
    shadowY: 0,
    ...partial,
  };
}
