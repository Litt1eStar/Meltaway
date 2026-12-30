import { expect, test } from 'vitest';
import { bodyArea, centroid, createBody } from '../src/physics/body';
import { createWorld } from '../src/physics/world';
import { ball, bounds, floorHit, run } from './helpers';
import { config } from '../src/config';

test('a new blob has the right area and centre', () => {
  const b = createBody(4, 2, 3, 1);
  const ring = 0.5 * b.n * Math.sin((2 * Math.PI) / b.n);
  expect(bodyArea(b)).toBeCloseTo(ring, 4);
  const c = centroid(b);
  expect(c.x).toBeCloseTo(2, 4);
  expect(c.y).toBeCloseTo(3, 4);
});

test('a squashed blob returns to a circle within 2 seconds', () => {
  const world = createWorld({ gravity: 0 });
  const b = createBody(4, 0, 6, 1);
  for (let i = 0; i < b.n; i++) b.pos[2 * i + 1] = 6 + (b.pos[2 * i + 1] - 6) * 0.5;
  world.add(b);
  run(world, 2);
  const c = centroid(b);
  for (let i = 0; i < b.n; i++) {
    const r = Math.hypot(b.pos[2 * i] - c.x, b.pos[2 * i + 1] - c.y);
    expect(Math.abs(r - 1)).toBeLessThan(0.05);
  }
});

test('free fall keeps shape and matches gravity', () => {
  const world = createWorld();
  const b = ball(4, 0, 40);
  world.add(b);
  run(world, 1);
  const fallen = 40 - centroid(b).y;
  expect(Math.abs(fallen / (0.5 * config.gravity) - 1)).toBeLessThan(0.01);
  const box = bounds(b);
  expect(box.maxX - box.minX).toBeCloseTo(box.maxY - box.minY, 1);
});

test.each([1, 4, 7, 10])('a hard hit squashes tier %i without denting it', (tier) => {
  const { worst, flattest } = floorHit(tier);
  expect(worst).toBeLessThan(0.1); // it was above 1.5 before wrinkle smoothing
  expect(flattest).toBeLessThan(0.85); // still clearly soft
});
