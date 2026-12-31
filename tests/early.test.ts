import { expect, test } from 'vitest';
import { config } from '../src/config';
import { createGame, type GameEvent } from '../src/game/game';

const wait = (game: ReturnType<typeof createGame>, seconds: number): GameEvent[] => {
  const all: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) all.push(...game.update(1 / 60));
  return all;
};
const shots = (events: GameEvent[]): number => events.filter((e) => e.type === 'shoot').length;

test('a shot during reloading happens when ready, at its own angle', () => {
  const game = createGame(1);
  game.aim(0);
  game.shootSoon();
  expect(shots(wait(game, 0.1))).toBe(1);
  game.aim(-1);
  game.shootSoon();
  game.aim(1); // already aiming the one after
  const events = wait(game, config.reloadTime);
  expect(shots(events)).toBe(1);
  const shot = events.find((e) => e.type === 'shoot');
  expect(shot?.type === 'shoot' && shot.body.vel[0]).toBeLessThan(0);
  expect(game.angle).toBe(1);
  expect(shots(wait(game, 1))).toBe(0);
});

test('only the last early shot counts, and a keep before it is kept too', () => {
  const game = createGame(5);
  game.shoot();
  game.shootSoon(); game.shootSoon(); game.shootSoon();
  expect(shots(wait(game, 2))).toBe(2); // with the first one
  const { current, next } = game;
  game.shoot();
  game.swapSoon();
  game.shootSoon();
  wait(game, 1.5);
  expect(game.held).toBe(next);
  expect(current).toBeGreaterThan(0);
});

test('an early shot is forgotten by a screen, a new run and the end', () => {
  const game = createGame(1);
  for (const stop of [() => game.cancel(), () => game.reset(1), () => { game.over = true; }]) {
    game.reload(); game.shoot(); wait(game, 0.02);
    game.shootSoon();
    stop();
    expect(shots(wait(game, 1))).toBe(0);
    game.over = false;
  }
});
