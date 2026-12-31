import { expect, test } from 'vitest';
import { Intro } from '../src/render/intro';

const places = { from: 6, to: 11, radius: 0.5 };

test('the drop moves without jumps, stays above the floor, and ends in the launcher', () => {
  const intro = new Intro(places);
  let before = intro.pose(), lowest = 9;
  expect(before).toEqual({ y: 6, long: 1 });
  for (let i = 0; i < 400; i++) {
    intro.update(0.005);
    const now = intro.pose();
    expect(Math.abs(now.y - before.y)).toBeLessThan(0.2);
    expect(Math.abs(now.long - before.long)).toBeLessThan(0.06);
    expect(now.y - places.radius * now.long).toBeGreaterThan(-1e-6);
    lowest = Math.min(lowest, now.y);
    before = now;
  }
  expect(lowest).toBeLessThan(0.32);
  expect(before.y).toBeCloseTo(11);
  expect(intro.arrived).toBe(true);
});

test('the light only starts at the landing, and skipping goes straight to the launcher', () => {
  const intro = new Intro(places);
  intro.update(0.5);
  expect([intro.landed, intro.light]).toEqual([false, 0]);
  intro.skip();
  expect([intro.landed, intro.arrived, intro.showTexts]).toEqual([true, true, true]);
  expect(intro.pose().y).toBeCloseTo(11);
});
