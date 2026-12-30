import { expect, test } from 'vitest';
import { createGame, type GameEvent } from '../src/game/game';
import { ball } from './helpers';

type Impact = Extract<GameEvent, { type: 'impact' }>;
/** Shoot at an angle and return the first hit on `onto`. */
function shootAt(angle: number, target?: ReturnType<typeof ball>): { hit: Impact; shot: number } {
  const game = createGame(1);
  if (target) game.world.add(target);
  game.current = 2;
  game.aim(angle);
  game.shoot();
  const shot = game.world.bodies[game.world.bodies.length - 1].id;
  for (let i = 0; i < 200; i++) for (const e of game.update(1 / 60)) if (e.type === 'impact' && e.shot) return { hit: e, shot };
  throw new Error('no hit');
}

test('the shot is the one that hits, and the other blob is known', () => {
  const target = ball(6, 0, 1.59), { hit, shot } = shootAt(0, target);
  expect(hit.body.id).toBe(shot);
  expect(hit.other?.id).toBe(target.id);
  expect(hit.ny).toBeGreaterThan(0.9); // pushed back up
  expect(Math.abs(hit.slide)).toBeLessThan(0.3 * hit.speed);
});

test('a hit from the side slides', () => {
  const { hit } = shootAt(0.35, ball(6, 0, 1.59)), straight = shootAt(0).hit;
  expect(Math.abs(hit.slide)).toBeGreaterThan(Math.abs(straight.slide) + 3);
  expect(hit.speed).toBeLessThan(straight.speed);
});
