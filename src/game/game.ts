import { config } from '../config';
import { centroid, createBody, pointCount, type Body } from '../physics/body';
import { createWorld, type World } from '../physics/world';
import { hitsPile, loadedBody } from './launcher';
import { fuse, grow, Melt, meltHurry, meltSeconds, reachForMatches } from './merge';
import { powersOf, pullTogether, type Power } from './powers';
import { createRng } from './rng';
import { mergePoints } from './score';
import { LOAD_WEIGHTS, TIER_RADIUS, TOP_TIER, pickTier } from './tiers';

export type GameEvent =
  | { type: 'shoot'; body: Body }
  /**
   * `body` hit `other` (null for glass). `shot` is true when it was just fired. `speed` is straight into the surface.
   * (nx, ny) is the way `body` is pushed back. `slide` is its speed along the surface, toward (-ny, nx).
   */
  | { type: 'impact'; body: Body; other: Body | null; shot: boolean; x: number; y: number; speed: number; nx: number; ny: number; slide: number }
  /** `to` is 0 and `body` is null when two top blobs vanish. */
  | { type: 'merge'; from: number; to: number; body: Body | null; x: number; y: number; chain: number; points: number }
  /** `body` was just made and does something to `targets`. An upgraded target gets the new body `into`. `chained` is true when only a long chain made it possible. */
  | { type: 'power'; kind: Power['kind']; chained: boolean; body: Body; x: number; y: number; targets: { id: number; tier: number; x: number; y: number; into: Body | null }[]; points: number }
  /** The first time `tier` is made in this run. `ever` is true when it was never made before at all. */
  | { type: 'discover'; tier: number; ever: boolean; body: Body; x: number; y: number }
  | { type: 'keep' }
  | { type: 'over' };

/** Goes up when the sizes or rules change so much that an old pile no longer fits. */
const SAVE_VERSION = 1;
/** A run as plain numbers, to go on later. */
export interface SavedRun {
  v: number;
  current: number; next: number; held: number;
  score: number; highest: number; longest: number;
  blobs: { tier: number; touched: boolean; melting: boolean; pos: number[]; vel: number[] }[];
}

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
  /** Like `shoot` and `swap`, but during reloading they wait until the launcher is ready. A shot keeps the angle it was made with. */
  shootSoon(): void;
  swapSoon(): void;
  /** Forget what is waiting for the launcher. */
  cancel(): void;
  /** 0 is safe, 1 ends the run: how long this blob has been above the line. */
  dangerOf(id: number): number;
  snapshot(): SavedRun;
  /** Go on with a saved run. Returns false and changes nothing when it cannot be used. */
  restore(saved: unknown): boolean;
  /** Finish reloading at once. */
  reload(): void;
  /** `realTime` is the time that really passed when `dt` is slowed down, so slow motion never delays reloading. */
  update(dt: number, realTime?: number): GameEvent[];
  reset(seed: number): void;
}

/** Hits slower than this are not worth reacting to. */
const IMPACT_SPEED = 2.5;
const EMPTY_EVENTS: GameEvent[] = [];

/** A save may be old, cut off or changed by hand. */
function usable(saved: unknown): saved is SavedRun {
  const s = saved as SavedRun | null;
  if (typeof s !== 'object' || s === null || s.v !== SAVE_VERSION || !Array.isArray(s.blobs)) return false;
  const whole = (n: unknown, from: number, to: number): boolean => Number.isInteger(n) && (n as number) >= from && (n as number) <= to;
  const numbers = (a: unknown, many: number): boolean => Array.isArray(a) && a.length === many && a.every((n) => Number.isFinite(n));
  const most = LOAD_WEIGHTS.length;
  return whole(s.current, 1, most) && whole(s.next, 1, most) && whole(s.held, 0, most) && whole(s.score, 0, 1e9) && whole(s.highest, 1, TOP_TIER) && whole(s.longest, 0, 1e6)
    && s.blobs.every((b) => b && whole(b.tier, 1, TOP_TIER) && numbers(b.pos, 2 * pointCount(TIER_RADIUS[b.tier])) && numbers(b.vel, b.pos.length));
}

export function createGame(seed: number, known = TOP_TIER): Game {
  let random = createRng(seed);
  const load = (): number => pickTier(random, game.known), start = (n: number): number => Math.min(n, LOAD_WEIGHTS.length);
  let time = 0;
  let events: GameEvent[] = [];
  let flying: { body: Body; invMass: number }[] = [];
  /** Shots that were in the air at the start of this step. */
  const landing = new Set<Body>();
  let touching = new Set<number>();
  let touchingNext = new Set<number>();
  let melts: Melt[] = [];
  /** Merged blobs that can still continue a chain. */
  let chains = new Map<number, { count: number; left: number }>();

  /** Seconds each landed blob has been above the line. */
  const above = new Map<number, number>();
  const dangerAfter = (seconds: number): number => Math.max(0, Math.min(1, (seconds - config.warnAfter) / (config.loseAfter - config.warnAfter)));

  /** What the player asked for during reloading. The angle is null for a swap. */
  let waiting: { angle: number | null }[] = [];
  const later = (angle: number | null): void => {
    const last = waiting[waiting.length - 1];
    // Only the last shot counts, but a swap before it must not get lost.
    if (last && (last.angle === null) === (angle === null)) last.angle = angle;
    else if (waiting.length < 2) waiting.push({ angle });
  };
  const doWaiting = (): void => {
    const ask = waiting.shift()!, live = game.angle;
    if (ask.angle === null) { game.swap(); return; }
    game.angle = ask.angle;
    game.shoot();
    game.angle = live; // the player may already aim the next one
  };

  const landShots = (): void => {
    if (flying.length === 0) {
      if (landing.size > 0) landing.clear();
      return;
    }
    landing.clear();
    let keep = 0;
    for (let i = 0; i < flying.length; i++) {
      const f = flying[i];
      landing.add(f.body);
      if (f.body.touched) f.body.invMass = f.invMass;
      else flying[keep++] = f;
    }
    flying.length = keep;
  };

  const reportImpacts = (): void => {
    touchingNext.clear();
    const contacts = game.world.contacts;
    for (let i = 0; i < contacts.length; i++) {
      const c = contacts[i];
      const key = c.a.id * 1e7 + (c.b ? c.b.id : 0);
      touchingNext.add(key);
      if (c.speed > IMPACT_SPEED && !touching.has(key)) {
        // The shot is always the one that hits. Otherwise it is the smaller blob.
        const turn = c.b && (landing.has(c.b) || (!landing.has(c.a) && c.b.radius < c.a.radius)), body = turn ? c.b! : c.a, side = turn ? -1 : 1;
        events.push({ type: 'impact', body, other: turn ? c.a : c.b, shot: landing.has(body), x: c.x, y: c.y, speed: c.speed, nx: side * c.nx, ny: side * c.ny, slide: c.slide });
      }
    }
    const prev = touching;
    touching = touchingNext;
    touchingNext = prev;
  };

  const mergeMatches = (): void => {
    if (!config.merging) return;
    const { world } = game;
    const contacts = world.contacts;
    let any = false;
    for (let i = 0; i < contacts.length; i++) {
      const { a, b } = contacts[i];
      if (b && a.tier === b.tier && a.melt === 1 && b.melt === 1) { any = true; break; }
    }
    if (!any) return;
    const used = new Set<Body>(), made: { body: Body; chain: number }[] = [];
    // Copy: adding and removing blobs must not disturb the list we read.
    for (const { a, b, x, y } of [...contacts]) {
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
    events.push({ type: 'power', kind: power.kind, chained: power.chained ?? false, body, ...centroid(body), targets, points });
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
    game.danger = dangerAfter(longest);
    if (longest < config.loseAfter) return;
    game.over = true;
    events.push({ type: 'over' });
  };

  const advanceMelts = (dt: number): void => {
    if (melts.length > 0) {
      let keep = 0;
      for (let i = 0; i < melts.length; i++) {
        const m = melts[i];
        if (!m.advance(dt)) melts[keep++] = m;
      }
      melts.length = keep;
    }
    if (chains.size > 0) {
      for (const [id, c] of chains) if ((c.left -= dt) <= 0) chains.delete(id);
    }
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
    shootSoon() {
      if (game.over) return;
      if (game.readiness < 1) later(game.angle); else game.shoot();
    },
    swapSoon() {
      if (game.over) return;
      if (game.readiness < 1) later(null); else game.swap();
    },
    cancel() { waiting = []; },
    dangerOf: (id) => dangerAfter(above.get(id) ?? 0),
    snapshot() {
      const short = (a: Float32Array): number[] => Array.from(a, (v) => Math.round(v * 1e4) / 1e4);
      const { current, next, held, score, highest, longest } = game;
      return {
        v: SAVE_VERSION, current, next, held, score, highest, longest,
        blobs: game.world.bodies.map((b) => ({ tier: b.tier, touched: b.touched, melting: b.melt < 1, pos: short(b.pos), vel: short(b.vel) })),
      };
    },
    restore(saved) {
      if (!usable(saved)) return false;
      game.reset(Date.now());
      for (const s of saved.blobs) {
        let x = 0, y = 0;
        for (let k = 0; k < s.pos.length; k += 2) { x += s.pos[k]; y += s.pos[k + 1]; }
        const b = createBody(s.tier, (2 * x) / s.pos.length, (2 * y) / s.pos.length, TIER_RADIUS[s.tier]);
        b.pos.set(s.pos); b.prev.set(s.pos); b.last.set(s.pos); b.vel.set(s.vel);
        b.touched = s.touched;
        game.world.add(b);
        if (s.melting) melts.push(new Melt(b));
      }
      const { current, next, held, score, highest, longest } = saved;
      Object.assign(game, { current, next, held, score, highest, longest, known: Math.max(game.known, highest) });
      return true;
    },
    reload() { game.readiness = 1; },
    update(dt, realTime = dt) {
      const step = 1 / config.stepsPerSecond;
      game.readiness = Math.min(1, game.readiness + realTime / config.reloadTime + 1e-9);
      if (game.over) waiting = [];
      else if (waiting.length > 0 && game.readiness === 1) doWaiting();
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
      if (events.length === 0) return EMPTY_EVENTS;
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
      waiting = [];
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
      touchingNext.clear();
      melts = [];
      chains = new Map();
    },
  };
  return game;
}
