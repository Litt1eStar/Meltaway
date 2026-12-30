import { expect, test } from 'vitest';
import { config } from '../src/config';
import { createGame, type GameEvent } from '../src/game/game';
import { mergePoints } from '../src/game/score';
import { TIER_RADIUS } from '../src/game/tiers';
import { createBody } from '../src/physics/body';
import { ball } from './helpers';

const play = (game: ReturnType<typeof createGame>, seconds: number): GameEvent[] => {
  const all: GameEvent[] = [];
  for (let i = 0; i < seconds * 60; i++) all.push(...game.update(1 / 60));
  return all;
};

test('points grow with the tier and with the chain', () => {
  expect(mergePoints(2, 1)).toBe(3);
  expect(mergePoints(10, 1)).toBe(55);
  expect(mergePoints(4, 2)).toBe(15);
  expect(mergePoints(4, 3)).toBe(20);
  expect(mergePoints(0, 1)).toBeGreaterThan(mergePoints(10, 3)); // two top blobs vanish
});

test('a merge adds its points to the score', () => {
  const game = createGame(1);
  game.world.add(ball(3, 0, 0.8));
  game.world.add(ball(3, 0.4, 2.6));
  const merges = play(game, 2).filter((e) => e.type === 'merge');
  expect(merges.length).toBe(1);
  expect(merges[0].type === 'merge' && merges[0].points).toBe(10);
  expect(game.score).toBe(10);
});

/** A tower of different blobs that ends above the line. */
function tower(game: ReturnType<typeof createGame>): void {
  let y = 0, tier = 8;
  while (y < config.lineY + 0.8) { const b = ball(tier, 0, 0); y += b.radius; game.world.add(ball(tier, 0, y)); y += b.radius; tier = tier === 8 ? 7 : 8; }
  for (const b of game.world.bodies) b.touched = true;
}

test('the run ends after 3 seconds above the line, with a warning after 1', () => {
  const game = createGame(1);
  config.merging = false;
  const gravity = config.gravity;
  config.gravity = 0; // keep the tower standing
  tower(game);
  play(game, 0.9);
  expect(game.danger).toBe(0);
  play(game, 1);
  expect(game.danger).toBeGreaterThan(0.2);
  expect(game.over).toBe(false);
  const events = play(game, 1.3);
  expect(events.filter((e) => e.type === 'over').length).toBe(1);
  expect(game.over).toBe(true);
  game.reload();
  expect(game.shoot()).toBe(false);
  game.reset(2);
  expect(game.over || game.score || game.danger).toBeFalsy();
  config.gravity = gravity;
  config.merging = true;
});

test('a flying blob above the line does not count', () => {
  const game = createGame(1);
  const gravity = config.gravity;
  config.gravity = 0;
  game.world.add(ball(1, 0, config.lineY + 1));
  play(game, 4);
  expect(game.over).toBe(false);
  config.gravity = gravity;
});

test('matching blobs that nearly touch are reported as near, others are not', () => {
  const near = (tier: number): number => {
    const game = createGame(1);
    game.world.add(createBody(1, -0.55, 0.5, TIER_RADIUS[1]));
    game.world.add(createBody(tier, 0.55, 0.5, TIER_RADIUS[1]));
    game.update(1 / 60);
    return game.near;
  };
  expect(near(1)).toBeGreaterThan(0.3);
  expect(near(2)).toBe(0);
});
