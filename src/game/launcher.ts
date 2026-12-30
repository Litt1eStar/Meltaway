import { config } from '../config';
import { centroid, createBody, type Body } from '../physics/body';
import { BOX, boxesTouch, outlineBox, overlaps } from '../physics/contacts';
import { createWorld, type World } from '../physics/world';
import type { Game } from './game';
import { TIER_RADIUS } from './tiers';

/** Where the next blob waits, and where one blob can be kept for later. */
export const NEXT_PLACE = { x: config.halfWidth - 0.75, y: config.launcherY + 0.5 }, KEEP_PLACE = { x: NEXT_PLACE.x - 1.45, y: NEXT_PLACE.y };

/** Touching the launcher or the keep slot swaps instead of shooting. */
export const onSwap = (x: number, y: number): boolean =>
  Math.hypot(x, y - config.launcherY) <= 0.9 || Math.hypot(x - KEEP_PLACE.x, y - KEEP_PLACE.y) <= 0.7;

/** A blob at the launcher, already moving toward `angle` (0 is straight down). */
export function loadedBody(tier: number, angle: number): Body {
  const b = createBody(tier, 0, config.launcherY, TIER_RADIUS[tier]);
  for (let i = 0; i < b.n; i++) {
    b.vel[2 * i] = Math.sin(angle) * config.shotSpeed;
    b.vel[2 * i + 1] = -Math.cos(angle) * config.shotSpeed;
  }
  return b;
}

const boxA = new Float32Array(BOX), boxB = new Float32Array(BOX);

export function hitsPile(b: Body, world: World): boolean {
  outlineBox(b, boxA);
  for (const other of world.bodies) {
    outlineBox(other, boxB);
    if (boxesTouch(boxA, boxB) && overlaps(b, other, boxA, boxB)) return true;
  }
  return false;
}

export interface Guide {
  /** Centre of the blob after each step: x0, y0, x1, y1, ... */
  path: number[];
  /** Where it first hits the pile or floor. Null if it reaches a second wall first. */
  end: { x: number; y: number } | null;
}

/** Fly a ghost blob with the real physics until it hits something. */
export function guidePath(game: Game): Guide {
  const ghost = loadedBody(game.current, game.angle);
  const space = createWorld();
  space.add(ghost);
  const path = [0, config.launcherY];
  let wallHits = 0, onWall = false;
  for (let i = 0; i < 180; i++) {
    space.step();
    if (ghost.touched || hitsPile(ghost, game.world)) {
      // Slide back along the last step to the moment of contact.
      const now = ghost.pos.slice();
      let clear = 0, blocked = 1;
      for (let k = 0; k < 7; k++) {
        const mid = (clear + blocked) / 2;
        for (let p = 0; p < now.length; p++) ghost.pos[p] = ghost.last[p] + (now[p] - ghost.last[p]) * mid;
        outlineBox(ghost, boxA);
        if (boxA[1] <= 1e-4 || hitsPile(ghost, game.world)) blocked = mid; else clear = mid;
      }
      const end = centroid(ghost);
      path.push(end.x, end.y);
      return { path, end };
    }
    const touching = space.contacts.length > 0;
    if (touching && !onWall && ++wallHits === 2) return { path, end: null };
    onWall = touching;
    const c = centroid(ghost);
    path.push(c.x, c.y);
  }
  return { path, end: null };
}
