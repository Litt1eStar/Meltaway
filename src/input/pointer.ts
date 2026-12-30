import { config } from '../config';

export interface PointerTarget {
  toWorld(clientX: number, clientY: number): { x: number; y: number };
  aim(angle: number): void;
  shoot(): void;
}

export interface PointerState {
  /** Whether to show the guide. */
  aiming: boolean;
}

/** Touch: slide to aim, lift to shoot. Mouse: move to aim, click to shoot. Releasing on the launcher cancels. */
export function listenToPointer(element: HTMLElement, target: PointerTarget): PointerState {
  const state: PointerState = { aiming: false };
  let active: number | null = null;

  const point = (e: PointerEvent): void => {
    const { x, y } = target.toWorld(e.clientX, e.clientY);
    const dy = config.launcherY - y;
    state.aiming = Math.hypot(x, dy) > 0.9;
    if (state.aiming) target.aim(Math.atan2(x, dy));
  };

  element.addEventListener('pointerdown', (e) => {
    if (active !== null || e.button !== 0) return;
    active = e.pointerId;
    element.setPointerCapture(e.pointerId);
    point(e);
  });
  element.addEventListener('pointermove', (e) => {
    if (e.pointerId === active || (active === null && e.pointerType === 'mouse')) point(e);
  });
  element.addEventListener('pointerup', (e) => {
    if (e.pointerId !== active) return;
    active = null;
    point(e);
    if (state.aiming) target.shoot();
    if (e.pointerType !== 'mouse') state.aiming = false;
  });
  element.addEventListener('pointercancel', (e) => {
    if (e.pointerId === active) { active = null; state.aiming = false; }
  });
  element.addEventListener('pointerleave', () => { if (active === null) state.aiming = false; });
  return state;
}
