import { expect, test } from 'vitest';
import { bodyArea, centroid } from '../src/physics/body';
import { createWorld } from '../src/physics/world';
import { ball, bounds, pile, run, setVelocity } from './helpers';

test.each([10, 20, 30, 40])('a pile of %i blobs comes to rest and keeps its volume', (count) => {
  const world = pile(count);
  let steps = 0, lastImpact = 0;
  while (!world.asleep && steps < 60 * 12) {
    world.step();
    steps++;
    if (world.contacts.some((c) => c.speed > 3)) lastImpact = steps;
  }
  console.log(`pile of ${count}: last impact ${(lastImpact / 60).toFixed(2)} s, at rest ${((steps - lastImpact) / 60).toFixed(2)} s later`);
  expect(world.asleep).toBe(true);
  expect((steps - lastImpact) / 60).toBeLessThan(3);
  for (const b of world.bodies) expect(Math.abs(bodyArea(b) / b.restArea - 1)).toBeLessThan(0.05);
});

test('a sleeping blob wakes when hit', () => {
  const world = createWorld();
  const a = ball(4, 0, 1);
  world.add(a);
  run(world, 4);
  expect(world.asleep).toBe(true);
  const shot = ball(4, -1, 8);
  setVelocity(shot, 0, -15);
  world.add(shot);
  const x = centroid(a).x;
  run(world, 2);
  expect(Math.abs(centroid(a).x - x)).toBeGreaterThan(0.05);
});

test('a sleeping blob falls when its support is removed', () => {
  const world = createWorld();
  const under = ball(8, 0, 2.5), top = ball(3, 0, 6);
  world.add(under); world.add(top);
  run(world, 6);
  const y = centroid(top).y;
  world.remove(under.id);
  run(world, 1.5);
  expect(centroid(top).y).toBeLessThan(Math.max(1, y - 0.01));
});

test('broken blobs recover', () => {
  const world = createWorld();
  const bad = ball(4, 0, 3), flipped = ball(4, 3, 3);
  world.add(bad); world.add(flipped);
  run(world, 0.1);
  bad.pos[4] = NaN;
  for (let i = 0; i < flipped.n; i++) flipped.pos[2 * i] = 6 - flipped.pos[2 * i];
  run(world, 2);
  for (const b of [bad, flipped]) {
    expect(bodyArea(b) / b.restArea).toBeGreaterThan(0.9);
    expect(bounds(b).maxX - bounds(b).minX).toBeLessThan(2.6);
  }
});

test('a blob stuck inside another one gets out', () => {
  const world = createWorld();
  const a = ball(4, 0, 1), b = ball(4, 0.05, 1.05);
  world.add(a); world.add(b);
  run(world, 1.5);
  const p = centroid(a), q = centroid(b);
  expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(1.4);
});
