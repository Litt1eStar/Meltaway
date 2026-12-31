/**
 * Plays whole games without a screen, to see whether good decisions pay off.
 * npx vite build --ssr scripts/simulate.ts --outDir .sim --logLevel error && node .sim/simulate.js careful 1 2 3
 * Players: careless (random angles), careful (looks for matches), skilled (careful, and also uses the keep slot and powers).
 */
import { createGame, type Game } from '../src/game/game';
import { guidePath } from '../src/game/launcher';
import { createRng } from '../src/game/rng';
import { TIER_RADIUS } from '../src/game/tiers';
import { centroid } from '../src/physics/body';

const ANGLES = Array.from({ length: 23 }, (_, i) => -1.25 + (i / 22) * 2.5);

/** How good the best shot with this tier is, and its angle. */
function bestShot(game: Game, tier: number, powers: boolean): { value: number; angle: number } {
  const { current, angle } = game, best = { value: -Infinity, angle: 0 };
  const pile = game.world.bodies.map((b) => ({ ...centroid(b), tier: b.tier, r: b.radius }));
  game.current = tier;
  for (const a of ANGLES) {
    game.angle = a;
    const { end } = guidePath(game);
    if (!end) continue;
    let value = -end.y * 0.6;
    for (const b of pile) {
      const gap = Math.hypot(b.x - end.x, b.y - end.y) - b.r - TIER_RADIUS[tier];
      if (gap > 0.35) continue;
      if (b.tier === tier) {
        value += 10;
        // A merge next to small blobs is worth more when the new material removes them.
        if (powers && (tier === 5 || tier === 7)) value += 2 * pile.filter((o) => o.tier < 4 && Math.hypot(o.x - end.x, o.y - end.y) < 3).length;
      } else if (b.tier === tier + 1) value += 3;
      else if (b.tier < tier) value -= 1;
    }
    if (value > best.value) { best.value = value; best.angle = a; }
  }
  game.current = current;
  game.angle = angle;
  return best;
}

const [player = 'careful', ...seeds] = process.argv.slice(2);
for (const seed of seeds.map(Number)) {
  const game = createGame(seed), random = createRng(seed + 999), born = Array(11).fill(0) as number[];
  let shots = 0, swaps = 0, powers = 0, row = 0;
  /** How often each chain length ended, and each number of merging shots in a row. */
  const chains = Array(8).fill(0) as number[], rows = Array(12).fill(0) as number[];
  while (!game.over && shots < 600) {
    if (player === 'careless') game.aim((random() * 2 - 1) * 1.25);
    else {
      let shot = bestShot(game, game.current, player === 'skilled');
      if (player === 'skilled' && 'swap' in game) {
        const g = game as Game & { held: number; swap(): boolean }, other = bestShot(game, g.held || g.next, true);
        if (other.value > shot.value + 4 && g.swap()) { swaps++; game.reload(); shot = other; }
      }
      game.aim(shot.angle);
    }
    let merged = false;
    if (game.shoot()) shots++;
    for (let i = 0; i < 54 && !game.over; i++) for (const e of game.update(1 / 60)) {
      if (e.type === 'merge') { born[e.to]++; merged = true; chains[Math.min(7, e.chain)]++; }
      else if ((e.type as string) === 'power') powers++;
    }
    if (merged) row++; else { rows[Math.min(11, row)]++; row = 0; }
  }
  console.log(JSON.stringify({ player, seed, shots, score: game.score, swaps, powers, born, chains, rows }));
}
