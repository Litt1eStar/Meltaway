import { expect, test } from 'vitest';
import { config } from '../src/config';
import { createGame } from '../src/game/game';
import { fuse, meltSeconds } from '../src/game/merge';
import { createRng } from '../src/game/rng';
import { TIER_RADIUS } from '../src/game/tiers';
import { bodyArea, centroid, type Body } from '../src/physics/body';
import { createWorld } from '../src/physics/world';
import { ball, dents, momentum, setVelocity } from './helpers';

function crossesItself(b: Body): boolean {
  const p = (i: number) => [b.pos[2 * (i % b.n)], b.pos[2 * (i % b.n) + 1]];
  const side = (a: number[], q: number[], c: number[]) => Math.sign((q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < b.n; i++) for (let j = i + 2; j < b.n; j++) {
    if (i === 0 && j === b.n - 1) continue;
    const [a, c, d, e] = [p(i), p(i + 1), p(j), p(j + 1)];
    if (side(a, c, d) !== side(a, c, e) && side(d, e, a) !== side(d, e, c)) return true;
  }
  return false;
}

test('the fused outline is clean for 50 random squashed pairs', () => {
  const random = createRng(11), wide = config.halfWidth;
  config.halfWidth = 50; // room for the largest pairs
  for (let i = 0; i < 50; i++) {
    const tier = 1 + Math.floor(random() * 9), r = TIER_RADIUS[tier];
    const turn = random() * 6.28, gap = r * (1.5 + random() * 0.5);
    const pair = [ball(tier, 0, 20), ball(tier, Math.cos(turn) * gap, 20 + Math.sin(turn) * gap)];
    for (const b of pair) {
      const c = centroid(b), squash = 0.7 + random() * 0.6, lean = random() * 6.28;
      for (let k = 0; k < b.n; k++) {
        const x = b.pos[2 * k] - c.x, y = b.pos[2 * k + 1] - c.y;
        const u = (x * Math.cos(lean) + y * Math.sin(lean)) * squash, v = (y * Math.cos(lean) - x * Math.sin(lean)) / squash;
        b.pos[2 * k] = c.x + u * Math.cos(lean) - v * Math.sin(lean);
        b.pos[2 * k + 1] = c.y + u * Math.sin(lean) + v * Math.cos(lean);
      }
    }
    const child = fuse(pair[0], pair[1]);
    expect(crossesItself(child)).toBe(false);
    // The picture must not jump: about the same area and the same middle as the parents together.
    const both = bodyArea(pair[0]) + bodyArea(pair[1]);
    expect(bodyArea(child) / both).toBeGreaterThan(0.85);
    expect(bodyArea(child) / both).toBeLessThan(1.2);
  }
  config.halfWidth = wide;
});

test('a merge keeps momentum', () => {
  const a = ball(5, -1.2, 6), b = ball(5, 1.2, 6);
  setVelocity(a, 4, -2); setVelocity(b, -1, 3);
  const before = momentum([a, b]), after = momentum([fuse(a, b)]);
  expect(after.x / before.x).toBeCloseTo(1, 2);
  expect(after.y / before.y).toBeCloseTo(1, 2);
});

test('the melt ends at the size of the new tier, without dents', () => {
  const game = createGame(1);
  game.world = createWorld({ gravity: 0 });
  game.world.add(ball(5, -1.24, 6)); game.world.add(ball(5, 1.24, 6));
  const target = ball(6, 0, 0).restArea;
  let merged = -1;
  for (let i = 0; i < 90; i++) {
    game.update(1 / 60);
    if (merged < 0 && game.world.bodies.length === 1) merged = i;
    if (merged >= 0 && i - merged === Math.ceil(meltSeconds(TIER_RADIUS[6]) * 60)) {
      expect(Math.abs(bodyArea(game.world.bodies[0]) / target - 1)).toBeLessThan(0.05);
    }
  }
  expect(merged).toBeGreaterThanOrEqual(0);
  expect(dents(game.world.bodies[0])).toBeLessThan(0.1);
});

test.each([2, 4, 6])('a tier %i merge in a tight pile does not throw its neighbours', (tier) => {
  const game = createGame(1), r = TIER_RADIUS[tier], width = config.halfWidth, { pullSpeed } = config;
  config.pullSpeed = 0; // new metal pulls metal on purpose. This test is about the merge itself
  config.halfWidth = 5; // the biggest row does not fit in the real container
  // Smaller blobs of another tier lean on both sides and sit in the dip where the neck forms.
  const small = tier === 3 ? 2 : 3, R = TIER_RADIUS[small];
  const others = [ball(small, -2 * r - R, R), ball(small, 2 * r + R, R), ball(small, 0, r + Math.sqrt((r + R) ** 2 - r * r) + 0.02)];
  expect(2 * r + 2 * R).toBeLessThan(config.halfWidth);
  for (const b of others) game.world.add(b);
  const apart = ball(tier, -r, r), other = ball(tier, r, r);
  game.world.add(apart); game.world.add(other);
  let fastest = 0, merged = false;
  for (let i = 0; i < 120; i++) {
    if (game.update(1 / 60).some((e) => e.type === 'merge')) merged = true;
    if (!merged) continue;
    for (const b of others) {
      let vx = 0, vy = 0;
      for (let k = 0; k < b.n; k++) { vx += b.vel[2 * k] / b.n; vy += b.vel[2 * k + 1] / b.n; }
      fastest = Math.max(fastest, Math.hypot(vx, Math.max(0, vy)));
    }
  }
  config.halfWidth = width;
  config.pullSpeed = pullSpeed;
  const hop = fastest ** 2 / (2 * config.gravity);
  console.log(`tier ${tier} merge: fastest neighbour ${fastest.toFixed(2)}, hop ${hop.toFixed(2)}`);
  expect(merged).toBe(true);
  // A neighbour may hop, but by less than half the radius of the new blob.
  expect(hop).toBeLessThan(0.5 * TIER_RADIUS[tier + 1]);
});
