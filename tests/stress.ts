import { expect, test } from 'vitest';
import { config } from '../src/config';
import { createGame } from '../src/game/game';
import { createRng } from '../src/game/rng';
import { bodyArea } from '../src/physics/body';
import { bounds } from './helpers';

/** Plays `shots` random shots in short games. Split over several files so they run at the same time. */
export function stress(seed: number, shots: number): void {
  test(`${shots} random shots from seed ${seed}`, () => {
    const random = createRng(seed);
    let game = createGame(seed), fired = 0, merges = 0, games = 1, blocked = 0, best = 0, worstArea = 0;
    while (fired < shots) {
      game.aim((random() * 2 - 1) * config.maxAngle);
      game.reload();
      if (game.shoot()) { fired++; blocked = 0; } else if (++blocked > 4) {
        game = createGame(seed * 1000 + ++games); // the pile reached the launcher
        blocked = 0;
      }
      for (let i = 0; i < 20; i++) {
        for (const e of game.update(1 / 60)) if (e.type === 'merge') { merges++; best = Math.max(best, e.to); }
        for (const b of game.world.bodies) {
          const box = bounds(b), where = `seed ${seed}, shot ${fired}, tier ${b.tier}`;
          if (!(box.minX > -config.halfWidth - 0.02 && box.maxX < config.halfWidth + 0.02 && box.minY > -0.02 && box.maxY < 60)) {
            expect.fail(`${where}: outside the container ${JSON.stringify(box)}`);
          }
          if (b.melt === 1) worstArea = Math.max(worstArea, Math.abs(bodyArea(b) / b.restArea - 1));
        }
      }
    }
    console.log(`STRESS seed ${seed}: ${fired} shots, ${games} games, ${merges} merges, best tier ${best}, worst area error ${(worstArea * 100).toFixed(0)}%`);
    expect(merges).toBeGreaterThan(shots / 4);
  }, 60000);
}
