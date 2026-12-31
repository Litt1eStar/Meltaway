import { config } from '../config';
import type { Game } from '../game/game';
import type { Tutorial } from '../game/tutorial';
import type { Stage } from '../render/renderer';

const HAND = '<svg viewBox="0 0 40 48" fill="#f4f7ff" stroke="#0b0f1e" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M13 25V6.5a3.7 3.7 0 0 1 7.4 0V19l12.2 2.6c3 .7 4.8 2.7 4.5 5.8l-1.4 11.2c-.5 4.2-3.3 7-7.5 7h-7.4c-2.8 0-5-1-6.7-3.2L3.6 29.5c-1.5-2.1-1.1-4.3.6-5.5 1.7-1.1 3.7-.8 5.2.8Z"/></svg>';
const smooth = (t: number): number => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** A ghost hand that shows the next move, again and again, until the player does it. */
export class Hand {
  private readonly root = document.createElement('div');
  private time = 0;
  private quiet = 0;
  private seen = '';

  constructor(private readonly stage: Stage) {
    this.root.className = 'hand';
    this.root.innerHTML = `<i></i>${HAND}`;
    document.querySelector('.hud')!.appendChild(this.root);
  }

  /** Hide for a moment, because the player is doing something. */
  rest(): void { this.quiet = 1.6; }
  /** Show it now: the player tried something else. */
  nudge(): void { this.quiet = 0; this.time = 0; }

  /** Returns true while the hand itself is aiming, so the dotted path shows. */
  update(lesson: Tutorial, game: Game, dt: number): boolean {
    const goal = this.quiet > 0 ? null : lesson.hand();
    this.quiet = Math.max(0, this.quiet - dt);
    if (!goal || game.readiness < 1) { this.root.style.opacity = '0'; this.time = 0; return false; }
    if (this.seen !== lesson.step) { this.seen = lesson.step; this.time = 0; }
    this.time = (this.time + dt) % 2.6;
    const t = this.time, aim = goal.kind === 'aim', press = smooth((t - 1.35) / 0.15) * (1 - smooth((t - 1.6) / 0.15)), wave = Math.max(0, (t - 1.5) / 0.6);
    let { x, y } = goal;
    if (aim) {
      // Slide along the aim until it points at the target.
      const k = smooth((t - 0.25) / 0.95), angle = goal.angle - Math.sign(goal.angle || 1) * 0.55 * (1 - k), far = 5.6;
      x = Math.sin(angle) * far; y = config.launcherY - Math.cos(angle) * far;
      game.aim(angle);
    } else y -= 1.2 * (1 - smooth((t - 0.25) / 0.8));
    const p = this.stage.toPixels(x, y), { style } = this.root;
    style.opacity = String(Math.min(smooth(t / 0.25), 1 - smooth((t - 2.05) / 0.3)));
    style.transform = `translate(${p.x}px, ${p.y}px)`;
    style.setProperty('--press', String(1 - 0.16 * press));
    style.setProperty('--wave', String(wave > 0 && wave < 1 ? 0.3 + wave * 1.5 : 0));
    style.setProperty('--fade', String(1 - Math.min(1, wave)));
    return aim && t > 0.2;
  }

  remove(): void { this.root.remove(); }
}
