export type ControlSpeed = 'slow' | 'normal' | 'fast';

export const CONTROL_SPEEDS: { id: ControlSpeed; name: string; hint: string }[] = [
  { id: 'slow', name: 'Slow', hint: 'Extra calm' },
  { id: 'normal', name: 'Normal', hint: 'Easy control' },
  { id: 'fast', name: 'Fast', hint: 'Quicker' },
];

export type SensTune = {
  /** finger travel (px) ignored around the drag start */
  deadzone: number;
  /** finger travel (px) from drag start needed to reach full speed */
  fullDist: number;
  /** top speed while drag-steering, as a fraction of normal run speed */
  dragSpeed: number;
  /** top speed while running to a tapped spot */
  tapSpeed: number;
  /** how quickly the steering direction/speed eases toward the finger (higher = snappier) */
  ease: number;
};

export const SENS_TUNING: Record<ControlSpeed, SensTune> = {
  slow: { deadzone: 16, fullDist: 170, dragSpeed: 0.55, tapSpeed: 0.6, ease: 4.5 },
  normal: { deadzone: 12, fullDist: 130, dragSpeed: 0.72, tapSpeed: 0.78, ease: 6 },
  fast: { deadzone: 8, fullDist: 90, dragSpeed: 0.9, tapSpeed: 0.95, ease: 8.5 },
};

let current: ControlSpeed = 'normal';

export function setControlSpeedValue(v: ControlSpeed) {
  current = v;
}

export function getControlSpeedValue(): ControlSpeed {
  return current;
}

export function sensTune(): SensTune {
  return SENS_TUNING[current];
}
