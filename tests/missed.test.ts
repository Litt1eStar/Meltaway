import { expect, test } from 'vitest';
import type { GameEvent } from '../src/game/game';
import { Missed } from '../src/audio/missed';

const keep: GameEvent = { type: 'keep' }, over: GameEvent = { type: 'over' };

test('what happened just before the sound was ready is played once', () => {
  const missed = new Missed();
  missed.add([keep], 1);
  expect(missed.take(1.2)).toEqual([keep]);
  expect(missed.take(1.2)).toEqual([]);
});

test('older events stay silent, so the first sound is never a pile of old ones', () => {
  const missed = new Missed();
  missed.add([keep], 1);
  missed.add([over], 2);
  expect(missed.take(2.1)).toEqual([over]);
  missed.add([keep], 3);
  expect(missed.take(9)).toEqual([]);
});
