import { expect, test } from 'vitest';
import { createGame, type Game, type GameEvent } from '../src/game/game';
import { powersOf } from '../src/game/powers';
import { mergesMissing } from '../src/game/score';
import { TIER_RADIUS } from '../src/game/tiers';
import { ball } from './helpers';

const play = (game: Game, seconds: number): GameEvent[] => {
  const all: GameEvent[] = [];
  for (let i = 0; i < seconds * 60; i++) all.push(...game.update(1 / 60));
  return all;
};
const pair = (game: Game, tier: number, x: number): void => {
  const r = TIER_RADIUS[tier];
  game.world.add(ball(tier, x - r * 0.95, r));
  game.world.add(ball(tier, x + r * 0.95, r));
};

test('the launcher only loads materials that were made before', () => {
  const loaded = (known: number): Set<number> => {
    const game = createGame(3, known), seen = new Set<number>();
    for (let i = 0; i < 60; i++) { seen.add(game.current); game.reload(); game.shoot(); game.world.remove(game.world.bodies[0].id); }
    return seen;
  };
  expect(loaded(1)).toEqual(new Set([1]));
  expect(loaded(2)).toEqual(new Set([1, 2]));
  expect(loaded(10)).toEqual(new Set([1, 2, 3, 4]));
});

test('a new material is discovered once ever, and once in each run', () => {
  const game = createGame(1, 4), found = (events: GameEvent[]) => events.filter((e) => e.type === 'discover').map((e) => e.type === 'discover' && [e.tier, e.ever]);
  pair(game, 4, 0);
  expect(found(play(game, 2))).toEqual([[5, true]]);
  expect([game.known, game.highest]).toEqual([5, 5]);
  pair(game, 4, -2.5);
  expect(found(play(game, 1))).toEqual([]);
  game.reset(2);
  expect([game.known, game.highest]).toEqual([5, 4]);
  pair(game, 4, 0);
  expect(found(play(game, 2))).toEqual([[5, false]]);
});

test('merges missing to the next material', () => {
  expect(mergesMissing([6, 6], 7)).toBe(1);
  expect(mergesMissing([6, 5, 5], 7)).toBe(2);
  expect(mergesMissing([6, 5, 4, 4], 7)).toBe(3);
  expect(mergesMissing([6, 5], 7)).toBe(Infinity);
  expect(mergesMissing([4, 4, 4, 4], 6)).toBe(3);
});

test('from the fifth merge a chain clears small blobs, also a little further away', () => {
  const cleared = (chain: number, distance: number): number[] => {
    const { world } = createGame(1), made = ball(7, 0, 2), r = TIER_RADIUS;
    world.add(made);
    [1, 2, 3, 4, 5].forEach((t, i) => {
      const a = (i / 5) * Math.PI * 2, far = r[7] + r[t] + distance, b = ball(t, Math.cos(a) * far, Math.sin(a) * far + 2);
      b.touched = true;
      world.add(b);
    });
    return powersOf(made, world, chain).flatMap((p) => p.targets.map((b) => b.tier)).sort();
  };
  expect([1, 2, 3, 4, 5, 6].map((chain) => cleared(chain, 0.05).length)).toEqual([0, 0, 0, 0, 4, 5]);
  expect(cleared(5, 1)).toEqual([1, 2, 3, 4]);
});
