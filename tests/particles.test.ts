import { expect, test } from 'vitest';
import { config } from '../src/config';
import { MAX_PARTICLES, ParticlePool } from '../src/particles/pool';

const run = (p: ParticlePool, seconds: number): void => { for (let i = 0; i < seconds * 60; i++) p.update(1 / 60); };

test('gentle touches stay quiet and harder hits throw more', () => {
  const thrown = (speed: number): number => { const p = new ParticlePool(); p.splash(1, 0, 1, 0, 1, speed); return p.count; };
  expect(thrown(4)).toBe(0);
  expect(thrown(12)).toBeGreaterThan(0);
  expect(thrown(24)).toBeGreaterThan(thrown(12));
});

test('bigger merges throw more', () => {
  const thrown = (tier: number): number => { const p = new ParticlePool(); p.burst(tier, 0, 3, 1); return p.count; };
  expect(thrown(8)).toBeGreaterThan(thrown(2));
});

test('never more than the maximum, never outside the container, and all are gone in the end', () => {
  const p = new ParticlePool();
  for (let i = 0; i < 200; i++) p.burst(1 + (i % 10), 4.5, 0.5, 2);
  expect(p.count).toBe(MAX_PARTICLES);
  for (let i = 0; i < 60; i++) {
    p.update(1 / 60);
    for (let k = 0; k < p.count; k++) {
      if (p.glow[k]) continue;
      expect(Math.abs(p.x[k])).toBeLessThanOrEqual(config.halfWidth);
      expect(p.y[k]).toBeGreaterThanOrEqual(0);
    }
  }
  run(p, 5);
  expect(p.count).toBe(0);
});
