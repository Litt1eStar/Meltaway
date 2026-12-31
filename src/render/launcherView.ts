import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { config } from '../config';
import type { Game } from '../game/game';
import { guidePath, KEEP_PLACE, NEXT_PLACE } from '../game/launcher';
import { TIER_RADIUS } from '../game/tiers';
import { createBody, type Body } from '../physics/body';
import { BlobMesh } from './blobMesh';
import { HELPERS } from './renderer';

const DOTS = 48;
const DOT_GAP = 0.5;

/** A small picture of a blob that waits beside the launcher. */
class Waiting {
  private mesh: BlobMesh | null = null;
  private tier = 0;
  private pop = 1;
  constructor(private readonly parent: THREE.Group, private readonly place: { x: number; y: number }) {}

  update(tier: number, dt: number): void {
    if (tier !== this.tier) {
      if (this.mesh) { this.parent.remove(this.mesh.group); this.mesh.dispose(); this.mesh = null; }
      this.tier = tier;
      if (tier) {
        this.mesh = new BlobMesh(createBody(tier, 0, 0, TIER_RADIUS[tier]));
        this.mesh.group.position.set(this.place.x, this.place.y, 0);
        this.parent.add(this.mesh.group);
        this.pop = 0;
      }
    }
    if (!this.mesh) return;
    this.pop = Math.min(1, this.pop + dt / 0.3);
    this.mesh.update(1, dt, 0, true);
    this.mesh.group.scale.setScalar(Math.max(0.001, (0.42 / Math.sqrt(TIER_RADIUS[tier])) * (1 + 2.7 * (this.pop - 1) ** 3 + 1.7 * (this.pop - 1) ** 2)));
  }
}

const dotMatrix = new THREE.Matrix4();

/** The loaded blob and the dotted path of the next shot. */
export class LauncherView {
  readonly group = new THREE.Group();
  private readonly dots: THREE.InstancedMesh;
  private readonly ring: THREE.Mesh;
  private loaded: BlobMesh | null = null;
  private body: Body | null = null;
  private loadedTier = 0;
  private loadedVersion = 0;
  private lastShapedAngle = NaN;
  private lastShapedLong = NaN;
  private lastAngle = NaN;
  private lastTier = -1;
  private lastAiming = false;
  private lastWorldVersion = -1;
  /** How far the loaded blob is stretched along the aim, and how fast that changes. */
  private readonly next = new Waiting(this.group, NEXT_PLACE);
  private readonly kept = new Waiting(this.group, KEEP_PLACE);
  private readonly slot: THREE.Mesh;
  private stretch = 0;
  private stretchSpeed = 0;
  private lastReadiness = 1;

  constructor() {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.55 });
    material.colorNode = vec3(0.81, 0.85, 0.93); // already a screen colour
    const circle = new THREE.CircleGeometry(0.06, 12);
    this.dots = new THREE.InstancedMesh(circle, material, DOTS);
    this.dots.layers.set(HELPERS);
    this.dots.frustumCulled = false;
    this.dots.count = 0;
    this.dots.visible = false;
    this.group.add(this.dots);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64), material);
    this.ring.layers.set(HELPERS);
    this.group.add(this.ring);
    this.slot = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.36, 48), material);
    this.slot.layers.set(HELPERS);
    this.slot.position.set(KEEP_PLACE.x, KEEP_PLACE.y, 0);
    this.group.add(this.slot);
    this.group.position.z = 2;
  }

  /** Stretch the loaded blob toward the aim with a springy movement. Its area stays the same. */
  private pull(angle: number, target: number, dt: number): void {
    const settled = Math.abs(this.stretch - target) < 1e-5 && Math.abs(this.stretchSpeed) < 1e-5;
    if (settled) {
      this.stretch = target;
      this.stretchSpeed = 0;
    } else {
      // Small steps keep the spring stable when a frame takes long.
      for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) {
        const h = Math.min(left, 0.008);
        this.stretchSpeed += ((target - this.stretch) * 520 - this.stretchSpeed * 13) * h;
        this.stretch += this.stretchSpeed * h;
      }
    }
    const long = 1 + Math.max(-0.3, Math.min(0.3, this.stretch));
    if (long !== this.lastShapedLong || angle !== this.lastShapedAngle) {
      this.shape(angle, long);
    }
  }

  /** `long` is the length along `angle`. The area stays the same. */
  private shape(angle: number, long: number): void {
    this.lastShapedAngle = angle;
    this.lastShapedLong = long;
    this.loadedVersion++;
    const body = this.body!, dx = Math.sin(angle), dy = -Math.cos(angle);
    for (let k = 0; k < 2 * body.n; k += 2) {
      const x = body.rest[k], y = body.rest[k + 1], along = x * dx + y * dy, across = x * dy - y * dx;
      body.pos[k] = body.last[k] = dx * along * long + (dy * across) / long;
      body.pos[k + 1] = body.last[k + 1] = dy * along * long - (dx * across) / long;
    }
  }

  /** The opening: only the loaded blob, at this height and stretched up and down. */
  open(game: Game, y: number, long: number, dt: number): void {
    this.load(game);
    this.slot.visible = this.ring.visible = false;
    this.dots.visible = false;
    this.dots.count = 0;
    this.shape(0, long);
    this.stretch = long - 1; // the spring goes on from here
    this.loaded!.group.position.y = y;
    this.loaded!.update(1, dt, this.loadedVersion, true);
  }

  private load(game: Game): void {
    if (game.current !== this.loadedTier) {
      if (this.loaded) { this.group.remove(this.loaded.group); this.loaded.dispose(); }
      this.loadedTier = game.current;
      this.body = createBody(game.current, 0, 0, TIER_RADIUS[game.current]);
      this.loaded = new BlobMesh(this.body);
      this.loaded.group.position.set(0, config.launcherY, 0);
      this.group.add(this.loaded.group);
      this.loadedVersion = 0;
      this.lastShapedAngle = NaN;
      this.lastShapedLong = NaN;
      this.lastTier = -1;
    }
  }

  update(game: Game, aiming: boolean, dt: number): void {
    this.load(game);
    this.loaded!.group.position.y = config.launcherY;
    // After a shot the next blob arrives wobbling.
    if (game.readiness < this.lastReadiness) this.stretchSpeed = -5;
    this.lastReadiness = game.readiness;
    this.pull(game.angle, aiming ? 0.13 : 0, dt);

    this.next.update(game.next, dt);
    this.kept.update(game.held, dt);
    this.slot.visible = game.held === 0;
    this.group.visible = !game.over;

    // The next blob pops in while reloading, slightly too big and then right.
    const t = game.readiness;
    this.loaded!.update(1, dt, this.loadedVersion, true);
    this.loaded!.group.scale.setScalar(Math.max(0.001, 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2));

    // Flying the ghost costs time, so only do it when something changed.
    const wv = game.world.version;
    if (game.angle === this.lastAngle && game.current === this.lastTier && aiming === this.lastAiming && (game.world.asleep || wv === this.lastWorldVersion)) return;
    this.lastAngle = game.angle;
    this.lastTier = game.current;
    this.lastAiming = aiming;
    this.lastWorldVersion = wv;
    this.dots.visible = false;
    this.dots.count = 0;
    this.ring.visible = false;
    if (!aiming) return;

    const { path, end } = guidePath(game);
    let next = TIER_RADIUS[game.current] + 0.25, walked = 0, used = 0;
    for (let i = 2; i < path.length && used < DOTS; i += 2) {
      const dx = path[i] - path[i - 2], dy = path[i + 1] - path[i - 1], len = Math.hypot(dx, dy);
      while (walked + len >= next && used < DOTS) {
        const s = (next - walked) / len;
        dotMatrix.makeTranslation(path[i - 2] + dx * s, path[i - 1] + dy * s, 0);
        this.dots.setMatrixAt(used++, dotMatrix);
        next += DOT_GAP;
      }
      walked += len;
    }
    if (used > 0) {
      this.dots.count = used;
      this.dots.visible = true;
      this.dots.instanceMatrix.needsUpdate = true;
    }
    if (end) {
      this.ring.visible = true;
      this.ring.position.set(end.x, end.y, 0);
      this.ring.scale.setScalar(TIER_RADIUS[game.current]);
    }
  }
}
