import { config } from '../config';
import type { Body } from '../physics/body';
import { createWorld, type World } from '../physics/world';
import { hitsPile, loadedBody } from './launcher';
import { fuse, Melt, meltHurry, meltSeconds, reachForMatches } from './merge';
import { createRng } from './rng';
import { mergePoints } from './score';
import { TOP_TIER, pickTier } from './tiers';

export type GameEvent =
  | { type: 'shoot'; body: Body }
  | { type: 'impact'; body: Body; x: number; y: number; speed: number }
  /** `to` is 0 and `body` is null when two top blobs vanish. */
  | { type: 'merge'; from: number; to: number; body: Body | null; x: number; y: number; chain: number; points: number }
  | { type: 'over' };

export interface Game {
  world: World;
  /** Tier loaded in the launcher. */
  current: number;
  next: number;
  /** Radians. 0 is straight down. */
  angle: number;
  /** 0 just after a shot, 1 when ready. */
  readiness: number;
  score: number;
  /** 0 is safe. Grows to 1 while a landed blob stays above the line. At 1 the run ends. */
  danger: number;
  over: boolean;
  /** How close two matching blobs are to merging, 0 to 1. 0 when the pile is still. */
  near: number;
  /** How far we are between two physics steps, from 0 to 1. For smooth drawing. */
  blend: number;
  aim(angle: number): void;
  /** Returns false while reloading or when the pile blocks the launcher. */
  shoot(): boolean;
  /** Finish reloading at once. */
  reload(): void;
  /** `realTime` is the time that really passed when `dt` is slowed down, so slow motion never delays reloading. */
  update(dt: number, realTime?: number): GameEvent[];
  reset(seed: number): void;
}

/** Hits slower than this are not worth reacting to. */
const IMPACT_SPEED = 2.5;

export function createGame(seed: number): Game {
  let random = createRng(seed);
  let time = 0;
  let events: GameEvent[] = [];
  let flying: { body: Body; invMass: number }[] = [];
  let touching = new Set<string>();
  let melts: Melt[] = [];
  /** Merged blobs that can still continue a chain. */
  let chains = new Map<number, { count: number; left: number }>();

  /** Seconds each landed blob has been above the line. */
  const above = new Map<number, number>();

  const landShots = (): void => {
    flying = flying.filter(({ body, invMass }) => {
      if (body.touched) body.invMass = invMass;
      return !body.touched;
    });
  };

  const reportImpacts = (): void => {
    const now = new Set<string>();
    for (const c of game.world.contacts) {
      const key = `${c.a.id}-${c.b?.id ?? 'wall'}`;
      now.add(key);
      if (c.speed > IMPACT_SPEED && !touching.has(key)) {
        events.push({ type: 'impact', body: c.a, x: c.x, y: c.y, speed: c.speed });
      }
    }
    touching = now;
  };

  const mergeMatches = (): void => {
    if (!config.merging) return;
    const { world } = game, used = new Set<Body>();
    // Copy: adding and removing blobs must not disturb the list we read.
    for (const { a, b, x, y } of [...world.contacts]) {
      if (!b || a.tier !== b.tier || a.melt < 1 || b.melt < 1 || used.has(a) || used.has(b)) continue;
      used.add(a).add(b);
      const chain = 1 + Math.max(chains.get(a.id)?.count ?? 0, chains.get(b.id)?.count ?? 0);
      world.remove(a.id);
      world.remove(b.id);
      const top = a.tier === TOP_TIER, body = top ? null : fuse(a, b);
      if (body) {
        world.add(body);
        melts.push(new Melt(body, meltHurry(a, b)));
        chains.set(body.id, { count: chain, left: meltSeconds(body.radius) + config.chainTime });
      }
      const to = top ? 0 : a.tier + 1, points = mergePoints(to, chain);
      above.delete(a.id);
      above.delete(b.id);
      if (!game.over) game.score += points;
      events.push({ type: 'merge', from: a.tier, to, body, x, y, chain, points });
    }
  };

  /** The run ends when a landed blob stays above the line without a break. Flying blobs do not count. */
  const watchLine = (dt: number): void => {
    let longest = 0;
    for (const b of game.world.bodies) {
      let top = -Infinity;
      if (b.touched) for (let k = 1; k < 2 * b.n; k += 2) if (b.pos[k] > top) top = b.pos[k];
      if (top <= config.lineY) { above.delete(b.id); continue; }
      const seconds = (above.get(b.id) ?? 0) + dt;
      above.set(b.id, seconds);
      longest = Math.max(longest, seconds);
    }
    game.danger = Math.max(0, Math.min(1, (longest - config.warnAfter) / (config.loseAfter - config.warnAfter)));
    if (longest < config.loseAfter) return;
    game.over = true;
    events.push({ type: 'over' });
  };

  const advanceMelts = (dt: number): void => {
    melts = melts.filter((m) => !m.advance(dt));
    for (const [id, c] of chains) if ((c.left -= dt) <= 0) chains.delete(id);
  };

  const game: Game = {
    world: createWorld(),
    current: pickTier(random),
    next: pickTier(random),
    angle: 0,
    readiness: 1,
    score: 0,
    danger: 0,
    over: false,
    near: 0,
    blend: 1,
    aim(angle) { game.angle = Math.max(-config.maxAngle, Math.min(config.maxAngle, angle)); },
    shoot() {
      if (game.over || game.readiness < 1) return false;
      const body = loadedBody(game.current, game.angle);
      if (hitsPile(body, game.world)) return false;
      flying.push({ body, invMass: body.invMass });
      body.invMass /= config.impactStrength;
      game.world.add(body);
      events.push({ type: 'shoot', body });
      game.current = game.next;
      game.next = pickTier(random);
      game.readiness = 0;
      return true;
    },
    reload() { game.readiness = 1; },
    update(dt, realTime = dt) {
      const step = 1 / config.stepsPerSecond;
      game.readiness = Math.min(1, game.readiness + realTime / config.reloadTime + 1e-9);
      // When a device cannot keep up, play a little slower instead of piling up more work.
      time = Math.min(time + dt, 2.5 * step);
      while (time >= step - 1e-9) {
        advanceMelts(step);
        game.near = !game.world.asleep && config.merging ? reachForMatches(game.world, step) : 0;
        game.world.step();
        landShots();
        if (!game.world.asleep) { reportImpacts(); mergeMatches(); }
        if (!game.over) watchLine(step);
        time -= step;
      }
      game.blend = Math.max(0, time / step);
      const out = events;
      events = [];
      return out;
    },
    reset(newSeed) {
      random = createRng(newSeed);
      game.world = createWorld();
      game.current = pickTier(random);
      game.next = pickTier(random);
      game.readiness = 1;
      game.score = game.danger = game.near = 0;
      game.over = false;
      above.clear();
      time = 0;
      events = [];
      flying = [];
      touching.clear();
      melts = [];
      chains = new Map();
    },
  };
  return game;
}
