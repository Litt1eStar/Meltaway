import { config } from '../config';
import { canAim, onSwap } from '../game/launcher';

export interface PointerTarget {
  toWorld(clientX: number, clientY: number): { x: number; y: number };
  aim(angle: number): void;
  shoot(): void;
  swap(): void;
  /** Skips the opening. Returns true when it did, and the tap then does nothing else. */
  skip(): boolean;
}

export interface PointerState {
  /** Whether to show the guide. */
  aiming: boolean;
  /** Forget the touch in progress, so its release does nothing. */
  cancel(): void;
}

/**
 * Touch: slide to aim, lift to shoot. Mouse: move to aim, click to shoot. Releasing on the launcher or above it cancels.
 * Pressing and releasing on the launcher or the keep slot swaps. */
export function listenToPointer(element: HTMLElement, target: PointerTarget): PointerState {
  let active: number | null = null, onSlot = false, pressedSlot = false;
  const state: PointerState = { aiming: false, cancel() { active = null; state.aiming = false; } };

  const point = (e: PointerEvent): void => {
    const { x, y } = target.toWorld(e.clientX, e.clientY);
    onSlot = onSwap(x, y);
    state.aiming = !onSlot && canAim(x, y);
    if (state.aiming) target.aim(Math.atan2(x, config.launcherY - y));
  };

  element.addEventListener('pointerdown', (e) => {
    if (active !== null || e.button !== 0) return;
    active = e.pointerId;
    element.setPointerCapture(e.pointerId);
    point(e);
    pressedSlot = onSlot;
  });
  element.addEventListener('pointermove', (e) => {
    if (e.pointerId === active || (active === null && e.pointerType === 'mouse')) point(e);
  });
  element.addEventListener('pointerup', (e) => {
    if (e.pointerId !== active) return;
    active = null;
    point(e);
    if (target.skip()) { /* only that */ }
    else if (state.aiming) target.shoot();
    else if (pressedSlot && onSlot) target.swap();
    if (e.pointerType !== 'mouse') state.aiming = false;
  });
  element.addEventListener('pointercancel', (e) => {
    if (e.pointerId === active) { active = null; state.aiming = false; }
  });
  element.addEventListener('pointerleave', () => { if (active === null) state.aiming = false; });
  return state;
}
