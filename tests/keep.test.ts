import { expect, test } from 'vitest';
import { createGame } from '../src/game/game';

test('keeping a blob loads the next one, and swapping brings it back', () => {
  const game = createGame(5), first = game.current, second = game.next;
  expect(game.held).toBe(0);
  expect(game.swap()).toBe(true);
  expect([game.held, game.current]).toEqual([first, second]);
  const { next } = game;
  expect(game.swap()).toBe(false); // still reloading
  game.reload();
  expect(game.swap()).toBe(true);
  expect([game.held, game.current, game.next]).toEqual([second, first, next]);
  game.reset(5);
  expect(game.held).toBe(0);
  game.over = true;
  expect(game.swap()).toBe(false);
});
