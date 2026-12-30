import { config } from '../config';

export const MAX_PARTICLES = 320;

interface Splash {
  /** Colour as light, red green blue. */
  color: [number, number, number];
  /** How many, compared with water. */
  amount: number;
  size: number;
  speed: number;
  /** Air resistance. Thick drops slow down quickly. */
  drag: number;
  /** Speed kept after hitting the floor. */
  bounce: number;
}

const jelly = (r: number, g: number, b: number): Splash => ({ color: [r, g, b], amount: 0.6, size: 0.13, speed: 0.8, drag: 1.2, bounce: 0.3 });

/** One entry per tier. Index 0 is unused. */
const SPLASH: Splash[] = [
  jelly(1, 1, 1),
  { color: [0.12, 0.5, 0.75], amount: 1, size: 0.1, speed: 1.1, drag: 0.6, bounce: 0.15 }, // water: many fast droplets
  { color: [0.95, 0.46, 0.05], amount: 0.45, size: 0.17, speed: 0.6, drag: 3, bounce: 0 }, // honey: few thick drops
  { color: [0.5, 0.56, 0.66], amount: 0.6, size: 0.12, speed: 0.95, drag: 0.2, bounce: 0.6 }, // metal: beads that bounce
  jelly(0.12, 0.5, 0.26), // jade
  jelly(0.85, 0.7, 0.72), // pearl
  jelly(0.2, 0.1, 0.62), // ink
  jelly(0.6, 0.66, 0.85), // opal
  { color: [1.6, 0.36, 0.04], amount: 0.9, size: 0.1, speed: 1, drag: 1, bounce: 0.35 }, // lava: glowing sparks
  jelly(0.45, 0.56, 0.9), // storm
  jelly(0.12, 0.95, 0.62), // aurora
];

const between = (a: number, b: number): number => a + Math.random() * (b - a);

/** A fixed number of particles in plain arrays. The living ones always come first. Nothing is allocated while playing. */
export class ParticlePool {
  count = 0;
  /** Fewer particles on weak devices: 1 is normal. */
  amount = 1;
  readonly x = new Float32Array(MAX_PARTICLES);
  readonly y = new Float32Array(MAX_PARTICLES);
  readonly vx = new Float32Array(MAX_PARTICLES);
  readonly vy = new Float32Array(MAX_PARTICLES);
  readonly size = new Float32Array(MAX_PARTICLES);
  /** Seconds left, and seconds at the start. */
  readonly left = new Float32Array(MAX_PARTICLES);
  readonly life = new Float32Array(MAX_PARTICLES);
  /** Tier whose colour and movement it uses. */
  readonly tier = new Uint8Array(MAX_PARTICLES);
  /** 1 for a soft flash of light instead of a drop. */
  readonly glow = new Uint8Array(MAX_PARTICLES);

  colorOf(i: number): [number, number, number] { return SPLASH[this.tier[i]].color; }
  static color(tier: number): readonly [number, number, number] { return SPLASH[tier].color; }

  /** Drops from a hit at (x, y). (nx, ny) points away from the surface that was hit. */
  splash(tier: number, x: number, y: number, nx: number, ny: number, speed: number): void {
    const s = SPLASH[tier], hard = Math.min(1, (speed - 7) / 18);
    if (hard <= 0) return;
    const many = Math.ceil((3 + 13 * hard) * s.amount * this.amount);
    for (let i = 0; i < many; i++) {
      // Mostly sideways along the surface, a little away from it.
      const side = between(-1, 1), out = between(0.25, 0.9), v = (3 + 7 * hard) * s.speed * between(0.5, 1);
      this.drop(tier, x, y, (nx * out - ny * side) * v, (ny * out + nx * side) * v);
    }
  }

  /** A merge into `tier`: drops all around, and a flash that grows with the tier. */
  burst(tier: number, x: number, y: number, radius: number): void {
    const s = SPLASH[tier], many = Math.ceil((1 + tier * 2.2) * s.amount * this.amount);
    this.add(tier, x, y, 0, 0, radius * (1.5 + tier * 0.08), 0.35 + tier * 0.03, 1);
    for (let i = 0; i < many; i++) {
      const a = (i / many) * Math.PI * 2 + between(-0.3, 0.3), v = (3 + tier * 0.7) * s.speed * between(0.6, 1.1);
      this.drop(tier, x + Math.cos(a) * radius * 0.9, y + Math.sin(a) * radius * 0.9, Math.cos(a) * v, Math.sin(a) * v + 1.5);
    }
  }

  update(dt: number): void {
    const wall = config.halfWidth;
    for (let i = 0; i < this.count; i++) {
      this.left[i] -= dt;
      if (this.left[i] <= 0) { this.remove(i--); continue; }
      if (this.glow[i]) continue;
      const s = SPLASH[this.tier[i]], keep = Math.exp(-s.drag * dt);
      this.vx[i] *= keep;
      this.vy[i] = this.vy[i] * keep - config.gravity * 0.7 * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      if (Math.abs(this.x[i]) > wall) { this.x[i] = Math.sign(this.x[i]) * wall; this.vx[i] *= -s.bounce; }
      if (this.y[i] < 0) { this.y[i] = 0; this.vy[i] *= -s.bounce; this.vx[i] *= 0.5 + s.bounce / 2; }
    }
  }

  clear(): void { this.count = 0; }

  private drop(tier: number, x: number, y: number, vx: number, vy: number): void {
    const wall = config.halfWidth;
    this.add(tier, Math.max(-wall, Math.min(wall, x)), Math.max(0, y), vx, vy, SPLASH[tier].size * between(0.45, 1.35), between(0.5, 1), 0);
  }

  private add(tier: number, x: number, y: number, vx: number, vy: number, size: number, life: number, glow: number): void {
    if (this.count === MAX_PARTICLES) return;
    const i = this.count++;
    this.tier[i] = tier; this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy;
    this.size[i] = size; this.life[i] = this.left[i] = life; this.glow[i] = glow;
  }

  private remove(i: number): void {
    const j = --this.count;
    this.tier[i] = this.tier[j]; this.x[i] = this.x[j]; this.y[i] = this.y[j]; this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j];
    this.size[i] = this.size[j]; this.life[i] = this.life[j]; this.left[i] = this.left[j]; this.glow[i] = this.glow[j];
  }
}
