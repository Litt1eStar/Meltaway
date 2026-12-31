/** Seconds: hold, fall, squash on the floor, and jump up to the launcher. */
const HOLD = 0.32, FALL = 0.46, SQUASH = 0.24, RISE = 0.62;
const LAND = HOLD + FALL, LEAVE = LAND + SQUASH, ARRIVE = LEAVE + RISE;
const smooth = (t: number): number => t * t * (3 - 2 * t);

export interface IntroPlaces { from: number; to: number; radius: number }

/**
 * The first moment of the game. The drop of the loading screen falls, its landing switches the light on,
 * and it jumps into the launcher. Pure numbers, so that it can be tested.
 */
export class Intro {
  private time = 0;
  constructor(private readonly places: IntroPlaces) {}

  /** The drop has touched the floor. */
  get landed(): boolean { return this.time >= LAND; }
  /** Late enough to show the score and buttons. */
  get showTexts(): boolean { return this.time >= LEAVE + RISE * 0.45; }
  /** The drop is in the launcher and the player can shoot. */
  get arrived(): boolean { return this.time >= ARRIVE; }
  /** How far the light has spread from the landing. */
  get light(): number { const t = Math.max(0, this.time - LAND); return 15 * t + 12 * t * t; }

  update(dt: number): void { this.time += dt; }
  skip(): void { this.time = Math.max(this.time, ARRIVE); }

  /** Height of the drop, and how long it is stretched. Below 1 is squashed. */
  pose(): { y: number; long: number } {
    const { from, to, radius } = this.places, t = this.time;
    if (t < HOLD) return { y: from, long: 1 };
    if (t < LAND) {
      const u = (t - HOLD) / FALL, long = 1 + 0.25 * u;
      return { y: from + (radius * 1.25 - from) * u * u, long };
    }
    if (t < LEAVE) {
      const u = (t - LAND) / SQUASH;
      const long = u < 0.4 ? 1.25 - 0.69 * Math.sin((u / 0.4) * Math.PI / 2) : 0.56 + 0.69 * smooth((u - 0.4) / 0.6);
      return { y: radius * long, long }; // the lowest point stays on the floor
    }
    const u = Math.min(1, (t - LEAVE) / RISE), start = radius * 1.25;
    // Like a real jump: fast at first, and standing still at the top.
    return { y: start + (to - start) * (1 - (1 - u) ** 2), long: 1.25 - 0.33 * smooth(u) };
  }
}
