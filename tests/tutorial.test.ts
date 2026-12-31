import { expect, test } from 'vitest';
import { createGame, type Game } from '../src/game/game';
import { createRng } from '../src/game/rng';
import { Tutorial } from '../src/game/tutorial';

/** Play the tutorial with a player that chooses an angle, or returns null to follow the hand. */
function learn(player: (n: number) => number | null, seconds: number, skipAt = ''): { game: Game; lesson: Tutorial; steps: string[]; time: number } {
  const game = createGame(5, 1), lesson = new Tutorial(game), steps = [lesson.step as string];
  let shots = 0, time = 0;
  for (; time < seconds && lesson.step !== 'done'; time += 1 / 60) {
    const events = game.update(1 / 60);
    lesson.update();
    // The reveal ends right away here.
    for (const e of events) if (e.type === 'discover' && e.ever) lesson.revealed(e.tier);
    if (steps[steps.length - 1] !== lesson.step) steps.push(lesson.step);
    if (lesson.step === skipAt) lesson.skip();
    if (Math.round(time * 60) % 50 !== 49) continue;
    const hand = lesson.hand();
    if (lesson.canSwap) game.swap();
    else if (lesson.canShoot && hand) {
      const angle = player(shots++);
      game.aim(angle ?? hand.angle);
      game.shoot();
    }
  }
  return { game, lesson, steps, time };
}

test('following the hand teaches every step quickly', () => {
  const { game, steps, time } = learn(() => null, 60);
  expect(steps).toEqual(['shoot', 'keep', 'match', 'back', 'finish', 'done']);
  expect(game.known).toBe(3);
  expect(time).toBeLessThan(30);
});

test('a random player and one who aims at the wrong side also finish, and nobody loses', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const random = createRng(seed), { game, lesson } = learn(() => random() * 2.4 - 1.2, 240);
    expect([seed, lesson.step, game.over]).toEqual([seed, 'done', false]);
  }
  const wrong = learn(() => -0.35, 240);
  expect(wrong.lesson.step).toBe('done');
});

test('skipping works at every step and the normal game goes on', () => {
  for (const step of ['shoot', 'keep', 'match', 'back', 'finish']) {
    const { game, lesson } = learn(() => null, 60, step);
    expect(lesson.step).toBe('done');
    expect(lesson.canShoot && lesson.canSwap).toBe(true);
    expect(game.safe).toBe(false);
    game.reload();
    expect(game.shoot()).toBe(true);
  }
});
