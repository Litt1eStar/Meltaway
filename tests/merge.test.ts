import { expect, test } from 'vitest';
import { createGame, type GameEvent } from '../src/game/game';
import { ball } from './helpers';

function play(setup: (add: (tier: number, x: number, y: number) => void) => void, seconds = 2) {
  const game = createGame(1);
  setup((tier, x, y) => game.world.add(ball(tier, x, y)));
  const merges: Extract<GameEvent, { type: 'merge' }>[] = [];
  for (let i = 0; i < seconds * 60; i++) for (const e of game.update(1 / 60)) if (e.type === 'merge') merges.push(e);
  return { game, merges, tiers: game.world.bodies.map((b) => b.tier).sort() };
}

test('two of the same tier become the next tier', () => {
  const { merges, tiers } = play((add) => { add(3, 0, 0.8); add(3, 0.2, 3); });
  expect(tiers).toEqual([4]);
  expect(merges).toHaveLength(1);
  expect(merges[0]).toMatchObject({ from: 3, to: 4, chain: 1 });
});

test('different tiers never merge', () => {
  const { tiers } = play((add) => { add(3, 0, 0.8); add(4, 0.1, 3); });
  expect(tiers).toEqual([3, 4]);
});

test('when three touch at once, one pair merges and one stays', () => {
  const { tiers } = play((add) => { add(4, -1.95, 1); add(4, 0, 1); add(4, 1.95, 1); });
  expect(tiers).toEqual([4, 5]);
});

test('two of the top tier vanish', () => {
  const { tiers, merges } = play((add) => { add(10, 0, 4); add(10, 0.3, 12); });
  expect(tiers).toEqual([]);
  expect(merges[0]).toMatchObject({ from: 10, to: 0, body: null });
});

test('a merge that leads to another one counts as a chain', () => {
  const { merges, tiers } = play((add) => { add(4, -0.6, 1); add(3, 1.1, 0.8); add(3, 1.3, 3); }, 3);
  expect(tiers).toEqual([5]);
  expect(merges.map((m) => m.chain)).toEqual([1, 2]);
});
