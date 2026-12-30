import type { GameEvent } from '../game/game';
import type { ParticlePool } from '../particles/pool';
import { centroid, type Body } from '../physics/body';
import type { BlobLayer } from './blobMesh';
import type { Stage } from './renderer';

/** Merges into this tier or higher move the camera, and into this tier or higher also slow time down. */
const CAMERA_TIER = 6, SLOW_TIER = 8;

/** Turns game events into ripples, drops, camera movement and slow motion. It never changes the game itself. */
export class Feedback {
  /** Below 1 during slow motion. */
  timeSpeed = 1;
  private slowLeft = 0;
  private zoom = 0;
  private zoomSpeed = 0;
  private dip = 0;
  private dipSpeed = 0;
  /** Players can ask their device for less movement. */
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly stage: Stage, private readonly blobs: BlobLayer, private readonly drops: ParticlePool) {}

  react(events: GameEvent[], bodies: Body[]): void {
    this.drops.amount = (this.stage.quality === 'light' ? 0.5 : 1) * (this.calm.matches ? 0.5 : 1);
    for (const e of events) {
      if (e.type === 'impact') {
        this.blobs.hit(e.body, e.speed);
        const c = centroid(e.body), x = c.x - e.x, y = c.y - e.y, far = Math.hypot(x, y) || 1;
        this.drops.splash(e.body.tier, e.x, e.y, x / far, y / far, e.speed);
      } else if (e.type === 'merge') {
        // Two top blobs vanish with the biggest show of all.
        const tier = e.to || e.from + 1, look = e.to || e.from;
        this.drops.burst(look, e.x, e.y, e.body?.radius ?? 4);
        this.blobs.ripple(bodies, e.x, e.y, Math.min(0.9, 0.25 + tier * 0.07));
        if (this.calm.matches) continue;
        if (tier >= CAMERA_TIER) {
          this.zoomSpeed += 0.05 * (tier - CAMERA_TIER + 1);
          this.dipSpeed -= 0.55 * (tier - CAMERA_TIER + 1);
        }
        if (tier >= SLOW_TIER) this.slowLeft = 0.22 + 0.06 * (tier - SLOW_TIER);
      }
    }
  }

  update(dt: number): void {
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    // Slow down at once, speed up again gently.
    const goal = this.slowLeft > 0 ? 0.3 : 1;
    this.timeSpeed = goal < this.timeSpeed ? goal : Math.min(1, this.timeSpeed + dt * 3);

    for (let left = dt; left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.zoomSpeed += (-this.zoom * 160 - this.zoomSpeed * 14) * h;
      this.zoom += this.zoomSpeed * h;
      this.dipSpeed += (-this.dip * 160 - this.dipSpeed * 14) * h;
      this.dip += this.dipSpeed * h;
    }
    const { camera } = this.stage;
    camera.position.y = this.dip;
    camera.zoom = 1 + this.zoom;
    camera.updateProjectionMatrix();
  }
}
