import type { Game, GameEvent } from '../game/game';
import { brightness } from '../materials';
import type { Body } from '../physics/body';
import type { BlobLayer } from './blobMesh';
import type { Stage } from './renderer';
import { sway } from '../materials/light';
import { danger } from './scene';

/** From these tiers on, a merge throws strands and stops time for a blink, moves the camera, and slows time down. */
const STRAND_TIER = 3, CAMERA_TIER = 6, SLOW_TIER = 8;

/** Turns game events into waves, strands, camera movement and slow motion. It never changes the game itself. */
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

  constructor(private readonly stage: Stage, private readonly blobs: BlobLayer) {}

  react(events: GameEvent[], bodies: Body[]): void {
    for (const e of events) {
      if (e.type === 'impact') {
        this.blobs.hit(e.body, e.x, e.y, e.speed);
        // A hard hit is felt by the pile around it, and the camera gives a little.
        if (e.speed > 9) {
          const hard = Math.min(1, (e.speed - 9) / 14);
          this.blobs.ripple(bodies, e.x, e.y, 0.55 * hard);
          if (!this.calm.matches) this.dipSpeed -= 0.7 * hard * Math.min(1.6, e.body.radius);
        }
      } else if (e.type === 'merge') {
        const tier = e.to || e.from + 1;
        this.blobs.ripple(bodies, e.x, e.y, Math.min(0.9, 0.25 + tier * 0.07));
        if (this.calm.matches) continue;
        if (tier >= STRAND_TIER) {
          if (e.body) this.blobs.strands(e.body, bodies, Math.max(3, tier - 1));
          this.slowLeft = 0.05;
        }
        if (tier >= CAMERA_TIER) {
          this.zoomSpeed += 0.05 * (tier - CAMERA_TIER + 1);
          this.dipSpeed -= 0.55 * (tier - CAMERA_TIER + 1);
        }
        if (tier >= SLOW_TIER) this.slowLeft = 0.22 + 0.06 * (tier - SLOW_TIER);
      }
    }
  }

  update(game: Game, dt: number): void {
    // The warning fades in and out smoothly. Game over dims the world.
    danger.value += ((game.over ? 0 : game.danger) - danger.value) * Math.min(1, dt * 8);
    brightness.value += ((game.over ? 0.16 : 1) - brightness.value) * Math.min(1, dt * (game.over ? 2.5 : 9));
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
    const lean = this.calm.matches ? 0 : 1, ease = Math.min(1, dt * 5);
    sway.value.x += (Math.sin(game.angle) * 0.05 * lean - sway.value.x) * ease;
    sway.value.y += ((1 - Math.cos(game.angle)) * 0.05 * lean + this.dip * 0.3 - sway.value.y) * ease;
    const { camera } = this.stage;
    camera.position.y = this.dip;
    camera.zoom = 1 + this.zoom;
    camera.updateProjectionMatrix();
  }
}
