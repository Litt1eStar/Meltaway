import { createBody, type Body } from '../src/physics/body';
import { createWorld, type World } from '../src/physics/world';
import { TIER_RADIUS } from '../src/game/tiers';

export const ball = (tier: number, x: number, y: number): Body => createBody(tier, x, y, TIER_RADIUS[tier]);

export function run(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) world.step();
}

export function bounds(b: Body) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < b.n; i++) {
    minX = Math.min(minX, b.pos[2 * i]); maxX = Math.max(maxX, b.pos[2 * i]);
    minY = Math.min(minY, b.pos[2 * i + 1]); maxY = Math.max(maxY, b.pos[2 * i + 1]);
  }
  return { minX, maxX, minY, maxY };
}

export function momentum(bodies: Body[]) {
  let x = 0, y = 0;
  for (const b of bodies) for (let i = 0; i < b.n; i++) { x += b.vel[2 * i] / b.invMass; y += b.vel[2 * i + 1] / b.invMass; }
  return { x, y };
}

export function setVelocity(b: Body, vx: number, vy: number): void {
  for (let i = 0; i < b.n; i++) { b.vel[2 * i] = vx; b.vel[2 * i + 1] = vy; }
}

/** Small repeatable pile: `count` blobs of tiers 1 to 5 dropped in rows. */
export function pile(count: number): World {
  const world = createWorld();
  for (let i = 0; i < count; i++) {
    world.add(ball(1 + ((i * 7) % 5), -3.6 + (i % 4) * 2.4 + 0.13 * (i % 3), 2 + Math.floor(i / 4) * 2.7));
  }
  return world;
}

/** Total inward bending of the outline, in radians. 0 for any shape without dents. */
export function dents(b: Body): number {
  let sum = 0;
  for (let i = 0; i < b.n; i++) {
    const a = 2 * ((i + b.n - 1) % b.n), k = 2 * i, c = 2 * ((i + 1) % b.n);
    const ux = b.pos[k] - b.pos[a], uy = b.pos[k + 1] - b.pos[a + 1], vx = b.pos[c] - b.pos[k], vy = b.pos[c + 1] - b.pos[k + 1];
    sum += Math.max(0, -Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
  }
  return sum;
}

/** Shoot a blob straight at the floor and watch its outline. */
export function floorHit(tier: number) {
  const world = createWorld();
  const b = ball(tier, 0, 8);
  setVelocity(b, 0, -28);
  world.add(b);
  let worst = 0, total = 0, count = 0, flattest = 1;
  for (let i = 0; i < 60; i++) {
    world.step();
    if (!b.touched) continue;
    const d = dents(b), box = bounds(b);
    worst = Math.max(worst, d); total += d; count++;
    flattest = Math.min(flattest, (box.maxY - box.minY) / (2 * b.radius));
  }
  return { worst, average: total / count, flattest };
}
