import { expect, test } from 'vitest';
import { centroid } from '../src/physics/body';
import { createWorld } from '../src/physics/world';
import { ball, bounds, pile, run, setVelocity } from './helpers';

test('a dropped blob ends on the floor', () => {
  const world = createWorld();
  const b = ball(5, 0, 9);
  world.add(b);
  for (let i = 0; i < 180; i++) { world.step(); expect(bounds(b).minY).toBeGreaterThan(-0.01); }
  expect(bounds(b).minY).toBeLessThan(0.02);
  expect(b.touched).toBe(true);
});

test('a full-speed shot bounces off the wall and stays inside', () => {
  const world = createWorld({ gravity: 0 });
  const b = ball(1, 0, 8);
  setVelocity(b, 60, 0);
  world.add(b);
  let turned = false;
  for (let i = 0; i < 60; i++) {
    world.step();
    const box = bounds(b);
    expect(box.maxX).toBeLessThan(5.01);
    expect(box.minX).toBeGreaterThan(-5.01);
    if (b.vel[0] < -1) turned = true;
  }
  expect(turned).toBe(true);
});

test('the same start gives exactly the same result', () => {
  const a = pile(12), b = pile(12);
  run(a, 2); run(b, 2);
  a.bodies.forEach((body, i) => expect(Array.from(body.pos)).toEqual(Array.from(b.bodies[i].pos)));
  expect(Number.isFinite(centroid(a.bodies[0]).x)).toBe(true);
});
