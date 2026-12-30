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
  shapeHz: 3.2,
  edgeHz: 14,
  areaStiffness: 0.9,
  wobbleDamping: 5,

  // Contact
  wallBounce: 0.45,
  friction: 0.35,
  contactDamping: 1.2,
  /** Extra damping for touching blobs that already move slower than settleSpeed. */
  settleDamping: 16,
  settleSpeed: 0.8,
  /** Fastest speed at which overlapping blobs are pushed apart. Keeps deep overlaps from exploding. */
  separateSpeed: 3,

  // Resting
  sleepSpeed: 0.12,
  sleepAfter: 0.5,
  wakeSpeed: 0.6,

  // Launcher
  launcherY: 13.6,
  maxAngle: (80 * Math.PI) / 180,
  shotSpeed: 17,
  /** How heavy a blob is while flying in, compared with its normal weight. */
  impactStrength: 1,
  reloadTime: 0.4,
};
