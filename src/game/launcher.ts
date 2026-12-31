import { config } from '../config';
import { centroid, createBody, type Body } from '../physics/body';
import { BOX, boxesTouch, outlineBox, overlaps } from '../physics/contacts';
import { createWorld, type World } from '../physics/world';
import type { Game } from './game';
import { TIER_RADIUS } from './tiers';

/** Where the next blob waits, and where one blob can be kept for later. */
export const NEXT_PLACE = { x: config.halfWidth - 0.75, y: config.launcherY + 0.5 }, KEEP_PLACE = { x: NEXT_PLACE.x - 1.45, y: NEXT_PLACE.y };

/** Touching the launcher or the keep slot swaps instead of shooting. */
export const onSwap = (x: number, y: number): boolean => {
  const dy0 = y - config.launcherY;
  const dx1 = x - KEEP_PLACE.x, dy1 = y - KEEP_PLACE.y;
  return x * x + dy0 * dy0 <= 0.81 || dx1 * dx1 + dy1 * dy1 <= 0.49;
};

/** Aiming needs a place below the launcher, and not on the next and keep blobs or their labels. */
export const canAim = (x: number, y: number): boolean => y <= config.launcherY && !(x > KEEP_PLACE.x - 0.6 && y > config.launcherY - 0.5);

/** A blob at the launcher, already moving toward `angle` (0 is straight down). */
export function loadedBody(tier: number, angle: number): Body {
  const b = createBody(tier, 0, config.launcherY, TIER_RADIUS[tier]);
  const vx = Math.sin(angle) * config.shotSpeed, vy = -Math.cos(angle) * config.shotSpeed;
  const vel = b.vel, m = 2 * b.n;
  for (let k = 0; k < m; k += 2) {
    vel[k] = vx;
    vel[k + 1] = vy;
  }
  return b;
}

const boxA = new Float32Array(BOX), boxB = new Float32Array(BOX);
const nowBuf = new Float32Array(2 * 48);

export function hitsPile(b: Body, world: World): boolean {
  outlineBox(b, boxA);
  for (let i = 0; i < world.bodies.length; i++) {
    const other = world.bodies[i];
    outlineBox(other, boxB);
    if (boxesTouch(boxA, boxB) && overlaps(b, other, boxA, boxB)) return true;
  }
  return false;
}

let pileBoxCap = 32;
let pileBoxData = new Float32Array(pileBoxCap * BOX);
let pileBoxes: Float32Array[] = Array.from({ length: pileBoxCap }, (_, i) => pileBoxData.subarray(i * BOX, (i + 1) * BOX));

const ensurePileBoxes = (count: number): void => {
  if (count <= pileBoxCap) return;
  while (pileBoxCap < count) pileBoxCap *= 2;
  pileBoxData = new Float32Array(pileBoxCap * BOX);
  pileBoxes = Array.from({ length: pileBoxCap }, (_, i) => pileBoxData.subarray(i * BOX, (i + 1) * BOX));
};

function hitsPileCached(b: Body, bodies: Body[], count: number, pileMaxY: number): boolean {
  if (count === 0) return false;
  outlineBox(b, boxA);
  if (boxA[1] > pileMaxY) return false;
  const a0 = boxA[0], a1 = boxA[1], a2 = boxA[2], a3 = boxA[3];
  for (let i = 0; i < count; i++) {
    const bb = pileBoxes[i];
    if (a0 < bb[2] && bb[0] < a2 && a1 < bb[3] && bb[1] < a3 && overlaps(b, bodies[i], boxA, bb)) return true;
  }
  return false;
}

interface CachedGhost {
  body: Body;
  rest: Float32Array;
  restLen: Float32Array;
  restSize: number;
  restArea: number;
  invMass: number;
}
const ghostCache = new Map<number, CachedGhost>();
const guideSpace = createWorld();

function resetGhost(tier: number, angle: number): Body {
  const radius = TIER_RADIUS[tier];
  let entry = ghostCache.get(tier);
  if (!entry || entry.body.radius !== radius) {
    const body = createBody(tier, 0, config.launcherY, radius);
    entry = {
      body,
      rest: body.rest.slice(),
      restLen: body.restLen.slice(),
      restSize: body.restSize,
      restArea: body.restArea,
      invMass: body.invMass,
    };
    ghostCache.set(tier, entry);
  }
  const b = entry.body, { pos, prev, last, vel, rest, n } = b, m = 2 * n;
  const ly = config.launcherY;
  const vx = Math.sin(angle) * config.shotSpeed, vy = -Math.cos(angle) * config.shotSpeed;
  rest.set(entry.rest);
  b.restLen.set(entry.restLen);
  b.restSize = entry.restSize;
  b.restArea = entry.restArea;
  b.invMass = entry.invMass;
  b.touched = false;
  b.melt = 1;
  b.safeX = 0;
  b.safeY = ly;
  for (let k = 0; k < m; k += 2) {
    const x = rest[k], y = ly + rest[k + 1];
    pos[k] = prev[k] = last[k] = x;
    pos[k + 1] = prev[k + 1] = last[k + 1] = y;
    vel[k] = vx;
    vel[k + 1] = vy;
  }
  return b;
}

export interface Guide {
  /** Centre of the blob after each step: x0, y0, x1, y1, ... */
  path: number[];
  /** Where it first hits the pile or floor. Null if it reaches a second wall first. */
  end: { x: number; y: number } | null;
}

/** Fly a ghost blob with the real physics until it hits something. */
export function guidePath(game: Game): Guide {
  const ghost = resetGhost(game.current, game.angle);
  guideSpace.bodies.length = 0;
  guideSpace.add(ghost);

  const pile = game.world.bodies;
  const pileCount = pile.length;
  ensurePileBoxes(pileCount);
  let pileMaxY = -Infinity;
  for (let i = 0; i < pileCount; i++) {
    const bb = pileBoxes[i];
    outlineBox(pile[i], bb);
    if (bb[3] > pileMaxY) pileMaxY = bb[3];
  }

  const path = [0, config.launcherY];
  let wallHits = 0, onWall = false;
  for (let i = 0; i < 180; i++) {
    guideSpace.step();
    if (ghost.touched || hitsPileCached(ghost, pile, pileCount, pileMaxY)) {
      // Slide back along the last step to the moment of contact.
      const len = ghost.pos.length;
      const now = nowBuf.subarray(0, len);
      now.set(ghost.pos);
      let clear = 0, blocked = 1;
      for (let k = 0; k < 7; k++) {
        const mid = (clear + blocked) * 0.5;
        for (let p = 0; p < len; p++) ghost.pos[p] = ghost.last[p] + (now[p] - ghost.last[p]) * mid;
        outlineBox(ghost, boxA);
        if (boxA[1] <= 1e-4 || hitsPileCached(ghost, pile, pileCount, pileMaxY)) blocked = mid; else clear = mid;
      }
      const end = centroid(ghost);
      path.push(end.x, end.y);
      return { path, end };
    }
    const touching = guideSpace.contacts.length > 0;
    if (touching && !onWall && ++wallHits === 2) return { path, end: null };
    onWall = touching;
    const c = centroid(ghost);
    path.push(c.x, c.y);
  }
  return { path, end: null };
}
