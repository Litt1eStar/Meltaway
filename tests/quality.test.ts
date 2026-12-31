import { expect, test } from 'vitest';
import { createQualityGuard, type Stage } from '../src/render/renderer';

const play = (gap: number, seconds: number): string => {
  const stage: Stage = { quality: 'standard', setQuality: (q: 'light' | 'standard') => { stage.quality = q; } } as Stage;
  const guard = createQualityGuard(stage);
  for (let t = 0; t < seconds * 1000; t += gap) guard.check(gap);
  return stage.quality;
};

test('a new run tries the full quality again, but only once', () => {
  const stage: Stage = { quality: 'standard', setQuality: (q: 'light' | 'standard') => { stage.quality = q; } } as Stage;
  const guard = createQualityGuard(stage), slow = (): void => { for (let i = 0; i < 100; i++) guard.check(30); };
  slow(); expect(stage.quality).toBe('light');
  guard.retry(); expect(stage.quality).toBe('standard');
  slow(); guard.retry(); expect(stage.quality).toBe('light');
});

test('slow frames switch to Light', () => expect(play(30, 3)).toBe('light'));
test('60 frames per second stays on Standard', () => expect(play(16.7, 10)).toBe('standard'));
test('a hidden tab does not count as slow', () => expect(play(1000, 20)).toBe('standard'));
