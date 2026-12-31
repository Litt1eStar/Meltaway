import { expect, test } from 'vitest';
import { createGame, type Game } from '../src/game/game';
import { TIER_RADIUS } from '../src/game/tiers';
import { centroid } from '../src/physics/body';
import { ball } from './helpers';

const wait = (game: Game, seconds: number): void => { for (let i = 0; i < Math.round(seconds * 60); i++) game.update(1 / 60); };
/** Through text, like the storage of a browser. */
const copy = (game: Game): unknown => JSON.parse(JSON.stringify(game.snapshot()));

function played(): Game {
  const game = createGame(4, 6);
  for (let i = 0; i < 25; i++) { game.aim(((i * 7) % 11) / 5 - 1); game.shoot(); wait(game, 0.9); }
  game.reload(); game.swap();
  return game;
}

test('a saved run comes back as it was', () => {
  const a = played(), b = createGame(99, 6);
  expect(b.restore(copy(a))).toBe(true);
  expect([b.current, b.next, b.held, b.score, b.highest, b.longest]).toEqual([a.current, a.next, a.held, a.score, a.highest, a.longest]);
  expect(b.world.bodies.map((o) => o.tier)).toEqual(a.world.bodies.map((o) => o.tier));
  a.world.bodies.forEach((o, i) => {
    const p = centroid(o), q = centroid(b.world.bodies[i]);
    expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(0.01);
  });
  const before = b.world.bodies.map(centroid), count = before.length;
  wait(b, 2);
  if (b.world.bodies.length === count) b.world.bodies.forEach((o, i) => { const p = centroid(o); expect(Math.hypot(p.x - before[i].x, p.y - before[i].y)).toBeLessThan(0.6); });
  b.reload();
  expect(b.shoot()).toBe(true);
});

test('a blob saved while melting finishes and can merge again', () => {
  const a = createGame(1, 10), r = TIER_RADIUS[3];
  a.world.add(ball(3, -r * 0.9, r)); a.world.add(ball(3, r * 0.9, r));
  wait(a, 0.2);
  expect(a.world.bodies.map((b) => b.tier)).toEqual([4]);
  expect(a.world.bodies[0].melt).toBeLessThan(1);
  const b = createGame(1, 10);
  b.restore(copy(a));
  wait(b, 2);
  expect(b.world.bodies[0].melt).toBe(1);
  expect(b.world.bodies[0].restArea).toBeCloseTo(ball(4, 0, 0).restArea, 3);
});

test('a broken or old save is refused and changes nothing', () => {
  const good = copy(played()) as Record<string, unknown> & { blobs: { pos: unknown[] }[] };
  const game = createGame(1), { current } = game;
  const bad: unknown[] = [null, 5, {}, { ...good, v: 0 }, { ...good, current: 77 }, { ...good, score: 'x' }, { ...good, blobs: [{ tier: 2, pos: [1, 2], vel: [0, 0] }] }, { ...good, blobs: [{ ...good.blobs[0], pos: good.blobs[0].pos.map(() => null) }] }];
  for (const b of bad) expect(game.restore(b)).toBe(false);
  expect([game.current, game.score, game.world.bodies.length]).toEqual([current, 0, 0]);
});
