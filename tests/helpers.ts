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
