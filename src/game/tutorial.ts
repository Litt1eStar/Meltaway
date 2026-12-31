import { centroid } from '../physics/body';
import type { Game } from './game';
import { guidePath, KEEP_PLACE } from './launcher';
import { config } from '../config';
import { createBody } from '../physics/body';
import { TIER_RADIUS } from './tiers';

export type Step = 'shoot' | 'wait' | 'keep' | 'match' | 'back' | 'finish' | 'done';
const WATER = 1, HONEY = 2, METAL = 3;

/**
 * The first game teaches itself: make honey, keep it, make honey again, bring the first one back, make metal.
 * It only decides what is loaded and what is allowed. The next step always follows from the pile, so a lucky or wrong shot never blocks it.
 */
export class Tutorial {
  step: Step = 'shoot';
  private shown: { key: string; angle: number; x: number; y: number } | null = null;

  constructor(private readonly game: Game) {
    game.known = game.highest = 1;
    game.safe = true;
    this.drop(0.5);
    this.load(WATER);
  }

  get canShoot(): boolean { return !['wait', 'keep', 'back'].includes(this.step); }
  get canSwap(): boolean { return ['keep', 'back', 'done'].includes(this.step); }

  private has(tier: number): boolean { return this.game.world.bodies.some((b) => b.tier === tier); }
  private load(tier: number): void { this.game.current = this.game.next = tier; }
  private drop(y: number): void {
    const b = createBody(WATER, 1.7, y, TIER_RADIUS[WATER]);
    b.touched = y < 1;
    this.game.world.add(b);
  }

  /** Call after every game update. */
  update(): void {
    const { game } = this;
    if (this.step === 'done') return;
    if (game.known >= METAL) { this.skip(); return; }
    if (this.step === 'shoot') {
      if (game.known >= HONEY) this.step = 'wait';
      else this.load(WATER);
    }
    if (this.step === 'keep' && game.held) this.step = 'match';
    if (this.step === 'match') {
      if (this.has(HONEY)) this.step = 'back';
      else this.load(WATER);
    }
    if (this.step === 'back' && game.current === HONEY) this.step = 'finish';
    if (this.step === 'finish') this.load(HONEY);
  }

  /** The first honey was shown. It goes into the launcher, not back to the pile. */
  revealed(tier: number): void {
    const { game } = this;
    if (tier !== HONEY || this.step === 'done') return;
    for (const b of game.world.bodies.filter((o) => o.tier === HONEY)) game.world.remove(b.id);
    if (!this.has(WATER)) this.drop(config.lineY - 1);
    game.current = HONEY;
    game.next = WATER;
    game.readiness = 0;
    this.step = 'keep';
  }

  /** End the lesson. The normal game goes on with the same pile. */
  skip(): void {
    this.step = 'done';
    this.game.safe = false;
  }

  /** The move to show: where to point, and the angle if it is a shot. */
  hand(): { kind: 'aim' | 'tap'; x: number; y: number; angle: number } | null {
    const { game } = this;
    if (this.step === 'keep') return { kind: 'tap', x: 0, y: config.launcherY, angle: 0 };
    if (this.step === 'back') return { kind: 'tap', ...KEEP_PLACE, angle: 0 };
    if (!this.canShoot || this.step === 'done') return null;
    const target = game.world.bodies.find((b) => b.tier === game.current && b.touched && b.melt === 1);
    if (!target) return null;
    const c = centroid(target), key = `${target.id} ${c.x.toFixed(1)} ${c.y.toFixed(1)} ${game.world.bodies.length}`;
    if (this.shown?.key !== key) {
      // Try real shots and take the one that comes closest.
      const { angle } = game;
      let near = Infinity;
      for (let i = 0; i <= 40; i++) {
        game.angle = -1 + i / 20;
        const { end } = guidePath(game), far = end ? Math.hypot(end.x - c.x, end.y - c.y) + 0.2 * Math.abs(game.angle) : Infinity;
        if (far < near) { near = far; this.shown = { key, angle: game.angle, x: c.x, y: c.y }; }
      }
      game.angle = angle;
    }
    return this.shown && { kind: 'aim', angle: this.shown.angle, x: this.shown.x, y: this.shown.y };
  }
}
