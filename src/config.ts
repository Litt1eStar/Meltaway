/** Every number that affects feel. The slider panel edits this object live. */
export const config = {
  // World (units; the smallest blob has radius 0.5)
  halfWidth: 4.2,
  lineY: 9,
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

  // Powers
  /** New metal pulls the nearest metal within this distance, at this speed. */
  pullReach: 4.5,
  pullSpeed: 9,
  /** Extra distance at which ink and lava still reach small blobs. */
  eatReach: 0.35,
  /** Added to `eatReach` from the fifth merge in a chain. */
  chainReach: 1.2,

  // Losing: seconds a landed blob may stay above the line
  warnAfter: 1,
  loseAfter: 3,

  // Launcher
  launcherY: 10.6,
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
  /** How much it bounces. Multiplies `wallBounce`. */
  bounce: number;
  /** How much it sticks to what it slides over. Multiplies `friction`. */
  grip: number;
}

/** How each tier's material moves. Index 0 is unused. */
export const MOVEMENT: Movement[] = [
  { density: 1, damping: 1, spring: 1, bounce: 1, grip: 1 },
  { density: 1, damping: 0.85, spring: 0.9, bounce: 1.05, grip: 0.5 }, // water: loose and slippery
  { density: 1.25, damping: 6, spring: 1, bounce: 0.15, grip: 2.4 }, // honey: heavy, syrupy and sticky
  { density: 1.55, damping: 0.9, spring: 1.5, bounce: 0.95, grip: 0.6 }, // liquid metal: dense, tight and quick
  { density: 1.3, damping: 2.2, spring: 1.3, bounce: 1.05, grip: 0.8 }, // jade: firm, like a polished stone
  { density: 1.1, damping: 1.4, spring: 1.2, bounce: 1.12, grip: 0.7 }, // pearl: smooth and a little springy
  { density: 1, damping: 2.4, spring: 0.95, bounce: 0.7, grip: 1 }, // ink: soft and lazy
  { density: 1.15, damping: 1.2, spring: 1.25, bounce: 1.1, grip: 0.8 }, // opal: lively
  { density: 1.3, damping: 3, spring: 1, bounce: 0.2, grip: 2.2 }, // lava: thick
  { density: 1, damping: 1, spring: 1.1, bounce: 1.14, grip: 0.5 }, // storm: light and restless
  { density: 1, damping: 1.6, spring: 1, bounce: 0.85, grip: 0.7 }, // aurora: calm
];
