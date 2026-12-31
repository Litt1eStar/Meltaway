import { config } from '../config';
import { centroid, type Body } from '../physics/body';
import { createWorld, type World } from '../physics/world';
import { hitsPile, loadedBody } from './launcher';
import { fuse, grow, Melt, meltHurry, meltSeconds, reachForMatches } from './merge';
import { powersOf, pullTogether, type Power } from './powers';
import { createRng } from './rng';
import { mergePoints } from './score';
import { LOAD_WEIGHTS, TOP_TIER, pickTier } from './tiers';

export type GameEvent =
  | { type: 'shoot'; body: Body }
  /**
   * `body` hit `other` (null for glass). `shot` is true when it was just fired. `speed` is straight into the surface.
   * (nx, ny) is the way `body` is pushed back. `slide` is its speed along the surface, toward (-ny, nx).
   */
  | { type: 'impact'; body: Body; other: Body | null; shot: boolean; x: number; y: number; speed: number; nx: number; ny: number; slide: number }
  /** `to` is 0 and `body` is null when two top blobs vanish. */
  | { type: 'merge'; from: number; to: number; body: Body | null; x: number; y: number; chain: number; points: number }
  /** `body` was just made and does something to `targets`. An upgraded target gets the new body `into`. */
  | { type: 'power'; kind: Power['kind']; body: Body; x: number; y: number; targets: { id: number; tier: number; x: number; y: number; into: Body | null }[]; points: number }
  /** The first time `tier` is made in this run. `ever` is true when it was never made before at all. */
  | { type: 'discover'; tier: number; ever: boolean; body: Body; x: number; y: number }
  | { type: 'keep' }
  | { type: 'over' };

export interface Game {
  world: World;
  /** Tier loaded in the launcher. */
  current: number;
  next: number;
  /** Tier kept for later. 0 when empty. */
  held: number;
  /** Radians. 0 is straight down. */
  angle: number;
  /** 0 just after a shot, 1 when ready. */
  readiness: number;
  score: number;
  /** 0 is safe. Grows to 1 while a landed blob stays above the line. At 1 the run ends. */
  danger: number;
  /** Highest tier ever made, also in earlier runs. The launcher never loads more. */
  known: number;
  /** Highest tier of this run. Starts at what the launcher can load. */
  highest: number;
  /** Longest chain of this run. */
  longest: number;
  /** The run cannot end. For the tutorial. */
  safe: boolean;
  over: boolean;
  /** How close two matching blobs are to merging, 0 to 1. 0 when the pile is still. */
  near: number;
  /** How far we are between two physics steps, from 0 to 1. For smooth drawing. */
  blend: number;
  aim(angle: number): void;
  /** Returns false while reloading or when the pile blocks the launcher. */
  shoot(): boolean;
  /** Keep the loaded blob for later, or trade it for the kept one. Returns false while reloading. */
  swap(): boolean;
  /** Finish reloading at once. */
  reload(): void;
  /** `realTime` is the time that really passed when `dt` is slowed down, so slow motion never delays reloading. */
  update(dt: number, realTime?: number): GameEvent[];
  reset(seed: number): void;
}

/** Hits slower than this are not worth reacting to. */
const IMPACT_SPEED = 2.5;

export function createGame(seed: number, known = TOP_TIER): Game {
  let random = createRng(seed);
  const load = (): number => pickTier(random, game.known), start = (n: number): number => Math.min(n, LOAD_WEIGHTS.length);
  let time = 0;
  let events: GameEvent[] = [];
  let flying: { body: Body; invMass: number }[] = [];
  /** Shots that were in the air at the start of this step. */
  let landing = new Set<Body>();
  let touching = new Set<string>();
  let melts: Melt[] = [];
  /** Merged blobs that can still continue a chain. */
  let chains = new Map<number, { count: number; left: number }>();

  /** Seconds each landed blob has been above the line. */
  const above = new Map<number, number>();

  const landShots = (): void => {
    landing = new Set(flying.map((f) => f.body));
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
        // The shot is always the one that hits. Otherwise it is the smaller blob.
        const turn = c.b && (landing.has(c.b) || (!landing.has(c.a) && c.b.radius < c.a.radius)), body = turn ? c.b! : c.a, side = turn ? -1 : 1;
        events.push({ type: 'impact', body, other: turn ? c.a : c.b, shot: landing.has(body), x: c.x, y: c.y, speed: c.speed, nx: side * c.nx, ny: side * c.ny, slide: c.slide });
      }
    }
    touching = now;
  };

  const mergeMatches = (): void => {
    if (!config.merging) return;
    const { world } = game, used = new Set<Body>(), made: { body: Body; chain: number }[] = [];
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
        made.push({ body, chain });
        melts.push(new Melt(body, meltHurry(a, b)));
        chains.set(body.id, { count: chain, left: meltSeconds(body.radius) + config.chainTime });
      }
      const to = top ? 0 : a.tier + 1, points = mergePoints(to, chain);
      above.delete(a.id);
      above.delete(b.id);
      if (!game.over) game.score += points;
      events.push({ type: 'merge', from: a.tier, to, body, x, y, chain, points });
      if (!game.over) game.longest = Math.max(game.longest, chain);
      if (body && !game.over && to > game.highest) {
        events.push({ type: 'discover', tier: to, ever: to > game.known, body, x, y });
        game.highest = to;
        game.known = Math.max(game.known, to);
      }
    }
    // Only after all merges, because a power may remove blobs that this list still holds.
    for (const { body, chain } of made) for (const power of powersOf(body, world, chain)) usePower(body, power);
  };

  const usePower = (body: Body, power: Power): void => {
    const { world } = game;
    let points = 0;
    const targets = power.targets.map((b) => {
      const { x, y } = centroid(b);
      let into: Body | null = null;
      if (power.kind === 'pull') pullTogether(body, b);
      else {
        world.remove(b.id);
        above.delete(b.id);
        chains.delete(b.id);
        if (power.kind === 'upgrade') {
          into = grow(b);
          world.add(into);
          melts.push(new Melt(into));
        }
        points += mergePoints(into?.tier ?? b.tier, 1);
      }
      return { id: b.id, tier: b.tier, x, y, into };
    });
    if (!game.over) game.score += points;
    events.push({ type: 'power', kind: power.kind, body, ...centroid(body), targets, points });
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
    if (game.safe) game.danger = 0;
    if (longest < config.loseAfter || game.safe) return;
    game.over = true;
    events.push({ type: 'over' });
  };

  const advanceMelts = (dt: number): void => {
    melts = melts.filter((m) => !m.advance(dt));
    for (const [id, c] of chains) if ((c.left -= dt) <= 0) chains.delete(id);
  };

  const game: Game = {
    world: createWorld(),
    current: pickTier(random, known),
    next: pickTier(random, known),
    held: 0,
    angle: 0,
    readiness: 1,
    score: 0,
    danger: 0,
    known,
    highest: start(known),
    longest: 0,
    safe: false,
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
      game.next = load();
      game.readiness = 0;
      return true;
    },
    swap() {
      if (game.over || game.readiness < 1) return false;
      const kept = game.held;
      game.held = game.current;
      if (kept) game.current = kept;
      else {
        game.current = game.next;
        game.next = load();
      }
      game.readiness = 0;
      events.push({ type: 'keep' });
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
      game.current = load();
      game.next = load();
      game.held = 0;
      game.readiness = 1;
      game.score = game.danger = game.near = 0;
      game.over = false;
      game.highest = start(game.known);
      game.longest = 0;
      above.clear();
      time = 0;
      events = [];
      flying = [];
      landing.clear();
      touching.clear();
      melts = [];
      chains = new Map();
    },
  };
  return game;
}
