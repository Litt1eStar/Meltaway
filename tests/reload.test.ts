import { expect, test } from 'vitest';
import { config } from '../src/config';
import { createGame } from '../src/game/game';

test('slow motion does not slow down reloading', () => {
  const game = createGame(1);
  game.shoot();
  for (let t = 0; t < config.reloadTime; t += 1 / 60) game.update(0.3 / 60, 1 / 60);
  expect(game.readiness).toBe(1);
});
