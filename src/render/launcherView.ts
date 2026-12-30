import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { config } from '../config';
import type { Game } from '../game/game';
import { guidePath } from '../game/launcher';
import { TIER_RADIUS } from '../game/tiers';
import { createBody } from '../physics/body';
import { BlobMesh } from './blobMesh';

const DOTS = 48;
const DOT_GAP = 0.5;

/** The loaded blob and the dotted path of the next shot. */
export class LauncherView {
  readonly group = new THREE.Group();
  private readonly dots: THREE.Mesh[] = [];
  private readonly ring: THREE.Mesh;
  private loaded: BlobMesh | null = null;
  private loadedTier = 0;
  private seen = '';

  constructor() {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.55 });
    material.colorNode = vec3(0.81, 0.85, 0.93); // already a screen colour
    const circle = new THREE.CircleGeometry(0.06, 12);
    for (let i = 0; i < DOTS; i++) {
      const dot = new THREE.Mesh(circle, material);
      this.dots.push(dot);
      this.group.add(dot);
    }
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64), material);
    this.group.add(this.ring);
    this.group.position.z = 2;
  }

  update(game: Game, aiming: boolean, dt: number): void {
    if (game.current !== this.loadedTier) {
      if (this.loaded) { this.group.remove(this.loaded.group); this.loaded.dispose(); }
      this.loadedTier = game.current;
      this.loaded = new BlobMesh(createBody(game.current, 0, 0, TIER_RADIUS[game.current]));
      this.loaded.group.position.set(0, config.launcherY, 0);
      this.group.add(this.loaded.group);
      this.seen = '';
    }
    // The next blob pops in while reloading, slightly too big and then right.
    const t = game.readiness;
    this.loaded!.update(1, dt);
    this.loaded!.group.scale.setScalar(Math.max(0.001, 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2));

    // Flying the ghost costs time, so only do it when something changed.
    const state = `${game.angle.toFixed(4)} ${game.current} ${aiming}`;
    if (state === this.seen && game.world.asleep) return;
    this.seen = state;
    for (const dot of this.dots) dot.visible = false;
    this.ring.visible = false;
    if (!aiming) return;

    const { path, end } = guidePath(game);
    let next = TIER_RADIUS[game.current] + 0.25, walked = 0, used = 0;
    for (let i = 2; i < path.length && used < DOTS; i += 2) {
      const dx = path[i] - path[i - 2], dy = path[i + 1] - path[i - 1], len = Math.hypot(dx, dy);
      while (walked + len >= next && used < DOTS) {
        const s = (next - walked) / len, dot = this.dots[used++];
        dot.position.set(path[i - 2] + dx * s, path[i - 1] + dy * s, 0);
        dot.visible = true;
        next += DOT_GAP;
      }
      walked += len;
    }
    if (end) {
      this.ring.visible = true;
      this.ring.position.set(end.x, end.y, 0);
      this.ring.scale.setScalar(TIER_RADIUS[game.current]);
    }
  }
}
