import * as THREE from 'three/webgpu';
import type { Game, GameEvent } from '../game/game';
import { lamps, mood, sway } from '../materials/light';
import type { Body } from '../physics/body';
import type { BlobLayer } from './blobMesh';
import { Lightning } from './lightning';
import type { Stage } from './renderer';
import { danger, spotlight } from './scene';

/** From these tiers on, a merge throws strands and stops time for a blink, moves the camera, and becomes a big moment. */
const STRAND_TIER = 3, CAMERA_TIER = 5, BIG_TIER = 7;

/** Light on the wall for the highest material made in this run. It starts dark and calm. Index 0 is for two vanishing auroras. */
const MOODS: [number, number, number][] = [
  [1.8, 1.7, 1.5], [0.62, 0.66, 0.76], [0.66, 0.66, 0.7], [0.72, 0.76, 0.84], [0.66, 0.98, 0.84], [1.12, 1.0, 1.02],
  [0.9, 0.72, 1.45], [1.15, 0.9, 1.3], [1.9, 0.82, 0.5], [0.6, 0.98, 1.75], [0.55, 1.75, 1.3],
];
/** Light of the big moments. */
const GLOW: Record<number, [number, number, number]> = { 0: [1, 0.95, 0.85], 7: [0.95, 0.75, 1], 8: [1, 0.42, 0.14], 9: [0.4, 0.68, 1], 10: [0.3, 1, 0.7] };

/** 0 for a touch to 1 for the hardest shot. Most hits stay small, so that the big ones feel big. */
export const hardness = (speed: number): number => Math.min(1, Math.max(0, (speed - 3) / 28)) ** 1.4;
const weight = (b: Body): number => b.n / b.invMass;
const approach = (from: number, to: number, amount: number): number => from + (to - from) * Math.min(1, amount);

const lampOn = (opening: number, from: number): number => {
  const t = Math.max(0, opening - from);
  return 1 - Math.exp(-7 * t) * Math.cos(9 * t);
};

/** Turns game events into waves, strands, light, camera movement and slow motion. It never changes the game itself. */
export class Feedback {
  /** Below 1 during slow motion. */
  timeSpeed = 1;
  readonly lightning = new Lightning();
  private slowLeft = 0;
  private zoom = 0;
  private zoomSpeed = 0;
  private dip = 0;
  private dipSpeed = 0;
  private shove = 0;
  private shoveSpeed = 0;
  private lastZoom = NaN;
  /** A big moment: seconds left, how big, and how far the camera has moved in. */
  private bigLeft = 0;
  private big = 0;
  private push = 0;
  /** How far the camera has pulled away after the end. */
  private away = 0;
  private highest = 1;
  /** Seconds since the lamps started to switch on. */
  private opening = 0;
  /** Players can ask their device for less movement. */
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly stage: Stage, private readonly blobs: BlobLayer) {}

  /** Go on with a saved run: the room has its light again. */
  resume(highest: number): void { this.highest = highest; }

  /** Switch the lamps on again for a new run. */
  restart(): void {
    this.opening = 0;
    this.highest = 1;
    this.bigLeft = 0;
  }

  /** The opening brings its own light, so the lamps are already on. */
  open(): void { this.opening = 9; }

  /** The first drop lands. */
  land(): void { if (!this.calm.matches) this.dipSpeed -= 1.1; }

  react(events: GameEvent[], bodies: Body[]): void {
    for (const e of events) {
      if (e.type === 'impact') this.hit(e, bodies);
      else if (e.type === 'power') {
        if (e.kind === 'upgrade') e.targets.forEach((t, i) => this.lightning.strike(i, e, t));
        // The pulled metal feels the call first.
        else if (e.kind === 'pull') this.blobs.ripple(bodies, e.x, e.y, 0.5);
      } else if (e.type === 'merge') {
        const tier = e.to || e.from + 1;
        this.highest = Math.max(this.highest, Math.min(10, tier));
        this.blobs.ripple(bodies, e.x, e.y, Math.min(0.9, 0.25 + tier * 0.07));
        if (tier >= BIG_TIER) {
          const [r, g, b] = GLOW[e.to] ?? GLOW[0];
          this.big = Math.min(1, (tier - BIG_TIER + 1) / 4);
          // Aurora is the goal of the whole game, so its moment is twice as long.
          this.bigLeft = tier >= 10 ? 1.7 : 0.45 + 0.35 * this.big;
          spotlight.at.value.set(e.x, e.y);
          spotlight.color.value.set(r, g, b);
        }
        if (this.calm.matches) continue;
        if (tier >= STRAND_TIER) {
          if (e.body) this.blobs.strands(e.body, bodies, Math.max(3, tier - 1));
          this.slowLeft = 0.05;
        }
        if (tier >= CAMERA_TIER) {
          this.zoomSpeed += 0.05 * (tier - CAMERA_TIER + 1);
          this.dipSpeed -= 0.5 * (tier - CAMERA_TIER + 1);
        }
        if (tier >= BIG_TIER) this.slowLeft = tier >= 10 ? 0.75 : 0.16 + 0.07 * (tier - BIG_TIER);
      }
    }
  }

  private hit(e: Extract<GameEvent, { type: 'impact' }>, bodies: Body[]): void {
    const hard = hardness(e.speed), { body, other } = e, total = other ? weight(body) + weight(other) : 1;
    // How much of the movement is along the surface. (-ny, nx) is the way it slides.
    const side = Math.max(-0.95, Math.min(0.95, (1.4 * e.slide) / (Math.abs(e.speed) + Math.abs(e.slide) + 1)));
    // The lighter blob feels more of the hit. Glass gives nothing back.
    const share = other ? Math.min(1, (1.5 * weight(other)) / total) : 1;
    this.blobs.hit(body, e.x, e.y, hard * share, -e.ny * side, e.nx * side);
    if (other) this.blobs.hit(other, e.x, e.y, hard * Math.min(1, (1.8 * weight(body)) / total), e.ny * side, -e.nx * side);
    if (hard < 0.35 || !e.shot) return;
    // A heavy shot is felt by the whole pile, and the camera gives way in the same direction.
    const heavy = (hard - 0.35) * Math.min(2, Math.sqrt(weight(body)));
    this.blobs.ripple(bodies, e.x, e.y, 0.6 * heavy);
    if (this.calm.matches) return;
    this.dipSpeed -= e.ny * 0.95 * heavy;
    this.shoveSpeed -= e.nx * 0.95 * heavy;
  }

  update(game: Game, dt: number): void {
    // The warning fades in and out smoothly.
    danger.value += ((game.over ? 0 : game.danger) - danger.value) * Math.min(1, dt * 8);
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    // Slow down at once, speed up again gently.
    const goal = this.slowLeft > 0 ? 0.3 : 1;
    this.timeSpeed = goal < this.timeSpeed ? goal : Math.min(1, this.timeSpeed + dt * 3);
    this.lightning.update(dt);
    this.light(dt);

    for (let left = dt; left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.zoomSpeed += (-this.zoom * 160 - this.zoomSpeed * 14) * h;
      this.zoom += this.zoomSpeed * h;
      this.dipSpeed += (-this.dip * 160 - this.dipSpeed * 14) * h;
      this.dip += this.dipSpeed * h;
      this.shoveSpeed += (-this.shove * 160 - this.shoveSpeed * 14) * h;
      this.shove += this.shoveSpeed * h;
    }
    const still = this.calm.matches, lean = still ? 0 : 1, ease = Math.min(1, dt * 5);
    sway.value.x += (Math.sin(game.angle) * 0.05 * lean + this.shove * 0.3 - sway.value.x) * ease;
    sway.value.y += ((1 - Math.cos(game.angle)) * 0.05 * lean + this.dip * 0.3 - sway.value.y) * ease;

    // Move in fast on a big moment and back slowly. After the end, drift away.
    this.bigLeft = Math.max(0, this.bigLeft - dt);
    this.push = approach(this.push, this.bigLeft > 0 && !still ? this.big : 0, dt * (this.bigLeft > 0 ? 7 : 1.8));
    this.away = approach(this.away, game.over && !still ? 1 : 0, dt * (game.over ? 0.55 : 4));
    const { camera } = this.stage, close = 1 + 0.13 * this.push, at = spotlight.at.value;
    const zoom = (1 + this.zoom) * close * (1 - 0.13 * this.away);
    camera.zoom = zoom;
    // Zoom toward the merge, not toward the middle of the screen.
    camera.position.x = this.shove + at.x * (1 - 1 / close);
    camera.position.y = this.dip + (at.y - (camera.top + camera.bottom) / 2) * (1 - 1 / close);
    if (zoom !== this.lastZoom) {
      this.lastZoom = zoom;
      camera.updateProjectionMatrix();
    }
  }

  private light(dt: number): void {
    // The lamps come on one by one: left, right, then the wall.
    this.opening += dt;
    lamps.value.set(lampOn(this.opening, 0.15), lampOn(this.opening, 0.5));
    const wall = lampOn(this.opening, 0.85), goal = MOODS[this.highest];
    this.color.lerp(this.next.set(goal[0], goal[1], goal[2]), Math.min(1, dt * 0.9));
    (mood.value as THREE.Vector3).copy(this.color).multiplyScalar(wall);
    spotlight.strength.value = approach(spotlight.strength.value, this.bigLeft > 0 ? 0.55 + 0.45 * this.big : 0, dt * (this.bigLeft > 0 ? 12 : 2));
  }
  private readonly color = new THREE.Vector3(...MOODS[1]);
  private readonly next = new THREE.Vector3();
}
