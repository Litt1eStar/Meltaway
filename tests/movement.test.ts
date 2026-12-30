import { expect, test } from 'vitest';
import { MOVEMENT } from '../src/config';
import { createBody } from '../src/physics/body';
import { createWorld } from '../src/physics/world';

/** Drop a blob, then add up how much its height keeps changing after it lands. */
function wobble(tier: number): number {
  const world = createWorld(), b = createBody(tier, 0, 4, 0.7);
  world.add(b);
  let before = 0, sum = 0;
  for (let i = 0; i < 180; i++) {
    world.step();
    let low = Infinity, high = -Infinity;
    for (let k = 1; k < 2 * b.n; k += 2) { low = Math.min(low, b.pos[k]); high = Math.max(high, b.pos[k]); }
    if (b.touched) sum += Math.abs(high - low - before);
    before = high - low;
  }
  return sum;
}

test('honey wobbles much less than water of the same size', () => {
  const water = wobble(1), honey = wobble(2);
  console.log(`wobble: water ${water.toFixed(2)}, honey ${honey.toFixed(2)}`);
  expect(honey).toBeLessThan(water * 0.6);
});

test('honey is heavier than water of the same size', () => {
  const mass = (tier: number): number => { const b = createBody(tier, 0, 0, 0.7); return b.n / b.invMass; };
  expect(mass(2) / mass(1)).toBeCloseTo(MOVEMENT[2].density / MOVEMENT[1].density, 5);
  expect(mass(2)).toBeGreaterThan(mass(1));
});
