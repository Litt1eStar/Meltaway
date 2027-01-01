import { expect, test } from 'vitest';
import { Awake, type Clock } from '../src/audio/awake';

/** A sound clock that can be refused, or stuck although it says that it runs. */
class Fake implements Clock {
  state = 'suspended'; currentTime = 0; refuse = false; stuck = false; log: string[] = [];
  async resume(): Promise<void> { this.log.push('resume'); if (!this.refuse) this.state = 'running'; }
  async suspend(): Promise<void> { this.log.push('suspend'); this.state = 'suspended'; }
}
/** Frames of 16 ms. */
const run = (awake: Awake, clock: Fake, seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.016) { if (clock.state === 'running' && !clock.stuck) clock.currentTime += 0.016; awake.watch(0.016); }
};

test('sound that runs is left alone', () => {
  const clock = new Fake(), awake = new Awake(clock);
  awake.touch(false);
  clock.log = [];
  run(awake, clock, 5);
  expect(awake.on).toBe(true);
  expect(awake.silent).toBe(false);
  expect(clock.log).toEqual([]);
});

test('a refused touch is tried again, and the player is told after a second', () => {
  const clock = new Fake(), awake = new Awake(clock);
  clock.refuse = true;
  awake.touch(false);
  run(awake, clock, 0.5);
  expect(awake.silent).toBe(false);
  run(awake, clock, 1);
  expect(awake.silent).toBe(true);
  clock.refuse = false;
  awake.touch(false);
  run(awake, clock, 0.1);
  expect(awake.on).toBe(true);
  expect(awake.silent).toBe(false);
});

test('a clock that says it runs but stands still is switched off and on', () => {
  const clock = new Fake(), awake = new Awake(clock);
  awake.touch(true);
  run(awake, clock, 1);
  clock.stuck = true;
  clock.log = [];
  run(awake, clock, 0.4);
  expect(awake.on).toBe(false);
  run(awake, clock, 0.3);
  expect(clock.log).toEqual(['suspend']);
  clock.stuck = false;
  run(awake, clock, 0.5);
  expect(clock.log).toEqual(['suspend', 'resume']);
  expect(awake.on).toBe(true);
});

test('sound that was on comes back by itself after an interruption', () => {
  const clock = new Fake(), awake = new Awake(clock);
  awake.touch(true);
  run(awake, clock, 1);
  clock.state = 'interrupted';
  run(awake, clock, 1.2);
  expect(awake.on).toBe(true);
});

test('only when a clean tap did not help, the next one asks for a new start', () => {
  const clock = new Fake(), awake = new Awake(clock);
  clock.refuse = true;
  expect(awake.touch(false)).toBe(false);
  run(awake, clock, 2);
  expect(awake.touch(true)).toBe(false);
  expect(awake.touch(true)).toBe(false); // too soon to know
  run(awake, clock, 1);
  expect(awake.touch(false)).toBe(false); // a slide may not start sound
  expect(awake.touch(true)).toBe(true);
});
