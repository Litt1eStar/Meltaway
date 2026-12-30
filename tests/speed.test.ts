import { expect, test } from 'vitest';
import { bodyArea } from '../src/physics/body';
import { pile, run } from './helpers';

test('one step with 30 blobs is fast', () => {
  const world = pile(30);
  run(world, 2);
  const times: number[] = [];
  let worst = 0;
  for (let i = 0; i < 180; i++) {
    world.wake();
    const t = performance.now();
    world.step();
    times.push(performance.now() - t);
    for (const b of world.bodies) worst = Math.max(worst, Math.abs(bodyArea(b) / b.restArea - 1));
  }
  times.sort((a, b) => a - b);
  console.log(`30 blobs: median ${times[90].toFixed(2)} ms, 95% ${times[171].toFixed(2)} ms per step, worst area error ${(worst * 100).toFixed(1)}%`);
  expect(times[90]).toBeLessThan(8);
});
