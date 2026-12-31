import { expect, test } from 'vitest';
import { config } from '../src/config';
import { createGame, type Game, type GameEvent } from '../src/game/game';
import { TIER_RADIUS } from '../src/game/tiers';
import { centroid } from '../src/physics/body';
import { ball, bounds } from './helpers';

const play = (game: Game, seconds: number): GameEvent[] => {
  const all: GameEvent[] = [];
  for (let i = 0; i < seconds * 60; i++) all.push(...game.update(1 / 60));
  return all;
};
/** Two overlapping blobs that merge at once, resting on the floor. */
const pair = (game: Game, tier: number, x: number): void => {
  const r = TIER_RADIUS[tier];
  game.world.add(ball(tier, x - r * 0.95, r));
  game.world.add(ball(tier, x + r * 0.95, r));
};
/** A blob that already landed. */
const landed = (game: Game, tier: number, x: number, y: number) => {
  const b = ball(tier, x, y);
  b.touched = true;
  game.world.add(b);
  return b;
};
const powers = (events: GameEvent[]) => events.filter((e) => e.type === 'power');
const tiers = (game: Game): number[] => game.world.bodies.map((b) => b.tier).sort();

test('new ink drinks touching water and honey, but nothing bigger', () => {
  const game = createGame(1);
  pair(game, 5, -1);
  landed(game, 1, -1 + 1.89 * TIER_RADIUS[6], 0.5);
  landed(game, 4, -1, 2 * TIER_RADIUS[6]);
  const events = play(game, 2.5), [power] = powers(events);
  expect(tiers(game)).toEqual([4, 6]);
  expect(power.type === 'power' && power.targets.map((t) => t.tier)).toEqual([1]);
  expect(game.score).toBe(21 + 1);
});

test('new lava melts touching blobs up to jade', () => {
  const game = createGame(1);
  pair(game, 7, 0);
  landed(game, 4, 0, 2.2 * TIER_RADIUS[7]);
  play(game, 3);
  expect(tiers(game)).toEqual([8]);
});

test('new storm upgrades the two nearest smaller blobs and they stay inside', () => {
  const game = createGame(1);
  pair(game, 8, 0);
  landed(game, 1, -3.6, 0.5);
  landed(game, 5, 0, 7.6);
  play(game, 3);
  expect(tiers(game)).toEqual([2, 6, 9]);
  for (const b of game.world.bodies) {
    const box = bounds(b);
    expect(b.melt).toBe(1);
    expect(Math.max(-box.minX, box.maxX)).toBeLessThan(config.halfWidth + 0.01);
    expect(box.minY).toBeGreaterThan(-0.01);
  }
});

test('new metal pulls the nearest metal closer', () => {
  const game = createGame(1);
  pair(game, 2, -2);
  const other = landed(game, 3, 1.6, 0.79);
  const events = play(game, 0.8);
  expect(powers(events).length).toBe(1);
  expect(centroid(other).x).toBeLessThan(1.3);
});

test('a flying shot is never a target', () => {
  const game = createGame(1), gravity = config.gravity;
  config.gravity = 0;
  pair(game, 7, 0);
  const shot = ball(1, 0, 4.7);
  game.world.add(shot); // not touched yet
  game.update(1 / 60);
  expect(game.world.bodies).toContain(shot);
  config.gravity = gravity;
});
