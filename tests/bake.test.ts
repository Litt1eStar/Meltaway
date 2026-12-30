import { expect, test } from 'vitest';
import { boom, plip, slap, squish } from '../src/audio/bake';

const RATE = 44100;
const all: [string, Float32Array][] = [
  ...[0, 0.3, 0.6, 1].flatMap((s): [string, Float32Array][] => [[`squish ${s}`, squish(RATE, s, 1)], [`slap ${s}`, slap(RATE, s, 1)], [`boom ${s}`, boom(RATE, s)]]),
  ['plip', plip(RATE, 1)],
];

test.each(all)('%s is a valid sound that starts and ends silent', (_name, data) => {
  expect(data.every(Number.isFinite)).toBe(true);
  const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  expect(peak).toBeGreaterThan(0.5);
  expect(peak).toBeLessThanOrEqual(1);
  expect(Math.abs(data[0])).toBeLessThan(0.05);
  expect(Math.abs(data[data.length - 1])).toBeLessThan(0.001);
});
