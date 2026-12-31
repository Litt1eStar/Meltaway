export interface KeyTarget {
  angle(): number;
  aim(angle: number): void;
  shoot(): void;
  swap(): void;
  skip(): boolean;
  /** A key for the screen that is open. Returns true when a screen is open, and the game then gets nothing. */
  screen(key: 'go' | 'back'): boolean;
}

export interface Keys {
  /** Whether to show the guide. True from the first arrow key until the pointer is used again. */
  aiming: boolean;
  /** Call every frame. A held arrow turns slowly at first and then faster. */
  update(dt: number): void;
}

/** Left and right aim, Space shoots, up keeps. Space, Enter and Escape close screens. */
export function listenToKeys(page: Window, target: KeyTarget): Keys {
  let turn = 0, held = 0;
  const keys: Keys = {
    aiming: false,
    update(dt) {
      if (turn === 0) return;
      held += dt;
      target.aim(target.angle() + turn * Math.min(1.7, 0.35 + 2.4 * held) * dt);
    },
  };
  page.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const { key } = e, focus = page.document.activeElement, press = key === ' ' || key === 'Enter';
    // A focused button or slider uses these keys itself.
    if (focus?.matches('input') && key !== 'Escape') return;
    if (press && focus?.matches('button') && (focus as HTMLElement).offsetParent) return;
    if (press || key === 'Escape') {
      if (e.repeat) return;
      if (press) e.preventDefault();
      if (target.screen(press ? 'go' : 'back') || !press || target.skip()) return;
      keys.aiming = true;
      target.shoot();
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      e.preventDefault();
      const way = key === 'ArrowLeft' ? -1 : 1;
      if (turn !== way) { turn = way; held = 0; }
      keys.aiming = true;
    } else if (key === 'ArrowUp') {
      e.preventDefault();
      if (!e.repeat) target.swap();
    }
  });
  page.addEventListener('keyup', (e) => { if (e.key === (turn < 0 ? 'ArrowLeft' : 'ArrowRight')) turn = 0; });
  page.addEventListener('blur', () => { turn = 0; });
  for (const type of ['pointerdown', 'pointermove']) page.addEventListener(type, () => { keys.aiming = false; });
  return keys;
}
