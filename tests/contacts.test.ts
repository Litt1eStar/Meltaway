import { expect, test } from 'vitest';
import { bodyArea, centroid } from '../src/physics/body';
import { createWorld } from '../src/physics/world';
import { ball, bounds, momentum, run, setVelocity } from './helpers';

test('overlapping blobs separate and momentum is kept', () => {
  const world = createWorld({ gravity: 0, contactDamping: 0 });
  const a = ball(4, -0.8, 6), b = ball(3, 0.7, 6.1);
  setVelocity(a, 3, 0);
  world.add(a); world.add(b);
  const before = momentum([a, b]);
  run(world, 0.5);
  const after = momentum([a, b]);
  expect(Math.abs(after.x / before.x - 1)).toBeLessThan(0.01);
  expect(Math.abs(after.y)).toBeLessThan(0.01 * before.x);
  expect(bounds(b).minX).toBeGreaterThan(bounds(a).maxX - 0.05);
});

test('blobs squeezed together share a flat side', () => {
  // Two radius-2.52 blobs need 10.08 units, the container is 10 wide, so add weight on top.
  const world = createWorld();
  const a = ball(8, -2.5, 2.6), b = ball(8, 2.5, 2.6), top = ball(8, 0, 8);
  world.add(a); world.add(b); world.add(top);
  run(world, 4);
  const box = bounds(a);
  const midY = (Math.max(box.minY, bounds(b).minY) + Math.min(box.maxY, bounds(b).maxY)) / 2;
  const side: { x: number; y: number }[] = [];
  for (let i = 0; i < a.n; i++) {
    if (a.pos[2 * i] > centroid(a).x && Math.abs(a.pos[2 * i + 1] - midY) < 0.8) side.push({ x: a.pos[2 * i], y: a.pos[2 * i + 1] });
  }
  expect(side.length).toBeGreaterThan(2);
  // Flat means close to a straight line, which may lean a little.
  const mx = side.reduce((t, s) => t + s.x, 0) / side.length, my = side.reduce((t, s) => t + s.y, 0) / side.length;
  const lean = side.reduce((t, s) => t + (s.x - mx) * (s.y - my), 0) / side.reduce((t, s) => t + (s.y - my) ** 2, 0);
  for (const s of side) expect(Math.abs(s.x - mx - lean * (s.y - my))).toBeLessThan(0.05);
});

test('a small blob under a big one survives', () => {
  const world = createWorld();
  const small = ball(1, 0, 0.5), big = ball(8, 0.2, 5);
  world.add(small); world.add(big);
  for (let i = 0; i < 240; i++) { world.step(); expect(bounds(small).minY).toBeGreaterThan(-0.01); }
  expect(bodyArea(small) / small.restArea).toBeGreaterThan(0.8);
});
