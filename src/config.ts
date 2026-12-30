/** Every number that affects feel. The slider panel edits this object live. */
export const config = {
  // World (units; the smallest blob has radius 0.5)
  halfWidth: 5,
  lineY: 12,
  stepsPerSecond: 60,
  substeps: 8,
  maxSpeed: 60,
  gravity: 24,

  // Softness: how fast a blob springs back, in wobbles per second for radius 1
  shapeHz: 3.6,
  edgeHz: 16.5,
  areaStiffness: 0.9,
  /** Small wrinkles spring flat and fade quickly. The big squash is barely touched. */
  wrinkleHz: 13,
  wrinkleFade: 500,
  wobbleDamping: 5.7,

  // Contact
  /** 0 is a dead stop, 1 keeps all the spring of the skin. */
  wallBounce: 0.83,
  friction: 0.35,
  contactDamping: 1.2,
  /** Extra damping for touching blobs that already move slower than settleSpeed. */
  settleDamping: 16,
  settleSpeed: 0.8,
  /** How much firmer settling gets for every second the pile stays slow. */
  settleGrowth: 3,
  /** Fastest speed at which overlapping blobs are pushed apart. Keeps deep overlaps from exploding. */
  separateSpeed: 3,

  // Resting
  sleepSpeed: 0.12,
  sleepAfter: 0.5,
  wakeSpeed: 0.6,

  // Merging
  merging: true,
  /** Seconds, for a new blob of radius 1. */
  meltTime: 0.6,
  /** Width of the first neck between two merging blobs, compared with their radius. */
  neckSize: 0.5,
  /** Parents that collide at this speed melt twice as fast. */
  meltHurrySpeed: 15,
  /** Extra smoothness while melting, so a hard hit cannot crease the new blob. */
  meltSmoothHz: 45,
  /** How close matching blobs must be to lean toward each other, compared with their radius. */
  reachGap: 0.4,
  reachPull: 46,
  /** A merge this many seconds after the last one counts as a chain. */
  chainTime: 1.2,

  // Launcher
  launcherY: 13.6,
  maxAngle: (80 * Math.PI) / 180,
  shotSpeed: 24.5,
  /** How heavy a blob is while flying in, compared with its normal weight. */
  impactStrength: 2.2,
  reloadTime: 0.4,
};

export interface Movement {
  /** Weight for its size. */
  density: number;
  /** How fast wobbling dies. Multiplies `wobbleDamping`. */
  damping: number;
  /** How quickly it springs back. Multiplies `shapeHz`. */
  spring: number;
}

const PLAIN: Movement = { density: 1, damping: 1, spring: 1 };

/** How each tier's material moves. Index 0 is unused. Tiers without a material of their own share PLAIN. */
export const MOVEMENT: Movement[] = [
  PLAIN,
  PLAIN, // water
  { density: 1.25, damping: 6, spring: 1 }, // honey: heavy and syrupy
  { density: 1.4, damping: 0.9, spring: 1.5 }, // liquid metal: dense, tight and quick
  PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, PLAIN, PLAIN,
];
