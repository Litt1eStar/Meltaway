import { config } from '../config';
import type { Body } from '../physics/body';
import { createWorld, type World } from '../physics/world';
import { hitsPile, loadedBody } from './launcher';
import { createRng } from './rng';
import { pickTier } from './tiers';

export type GameEvent =
  | { type: 'shoot'; body: Body }
  | { type: 'impact'; body: Body; x: number; y: number; speed: number };

export interface Game {
  world: World;
  /** Tier loaded in the launcher. */
  current: number;
  next: number;
  /** Radians. 0 is straight down. */
  angle: number;
  /** 0 just after a shot, 1 when ready. */
  readiness: number;
  /** How far we are between two physics steps, from 0 to 1. For smooth drawing. */
  blend: number;
  aim(angle: number): void;
  /** Returns false while reloading or when the pile blocks the launcher. */
  shoot(): boolean;
  /** Finish reloading at once. */
  reload(): void;
  update(dt: number): GameEvent[];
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

  const game: Game = {
    world: createWorld(),
    current: pickTier(random),
    next: pickTier(random),
    angle: 0,
    readiness: 1,
    blend: 1,
    aim(angle) { game.angle = Math.max(-config.maxAngle, Math.min(config.maxAngle, angle)); },
    shoot() {
      if (game.readiness < 1) return false;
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
    update(dt) {
      const step = 1 / config.stepsPerSecond;
      game.readiness = Math.min(1, game.readiness + dt / config.reloadTime + 1e-9);
      // After a long pause, skip time instead of trying to catch up.
      time = Math.min(time + dt, 4 * step);
      while (time >= step - 1e-9) {
        game.world.step();
        landShots();
        if (!game.world.asleep) reportImpacts();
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
      time = 0;
      events = [];
      flying = [];
      touching.clear();
    },
  };
  return game;
}
