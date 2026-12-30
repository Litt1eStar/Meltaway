import { expect, test } from 'vitest';
import { createQualityGuard, type Stage } from '../src/render/renderer';

const play = (gap: number, seconds: number): string => {
  const stage: Stage = { quality: 'standard', setQuality: (q: 'light' | 'standard') => { stage.quality = q; } } as Stage;
  const guard = createQualityGuard(stage);
  for (let t = 0; t < seconds * 1000; t += gap) guard(gap);
  return stage.quality;
};

test('slow frames switch to Light', () => expect(play(30, 3)).toBe('light'));
test('60 frames per second stays on Standard', () => expect(play(16.7, 10)).toBe('standard'));
test('a hidden tab does not count as slow', () => expect(play(1000, 20)).toBe('standard'));
