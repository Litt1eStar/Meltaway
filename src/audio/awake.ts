/** The part of an AudioContext that matters here. */
export interface Clock {
  readonly state: string;
  readonly currentTime: number;
  resume(): Promise<void>;
  suspend(): Promise<void>;
}

/** Seconds. */
const STUCK = 0.2, KICK = 0.5, REST = 0.25, RETRY = 1, TELL = 1, GIVE_UP = 0.7;

/**
 * Keeps the sound switched on. Phones refuse it until a clean tap (a finger that slid does not count),
 * take it away when another app needs it, and sometimes say that it runs while it stands still.
 */
export class Awake {
  private last = -1;
  /** Seconds that the clock stood still although it "runs", and seconds without sound. */
  private still = 0;
  private off = 0;
  private retry = 0;
  /** Seconds until it is switched on again after a kick. */
  private rest = 0;
  private worked = false;
  /** Seconds since a clean tap that has not helped yet. -1 when there was none. */
  private tapped = -1;

  constructor(private readonly clock: Clock) {}

  get on(): boolean { return this.clock.state === 'running' && this.still < STUCK && this.rest <= 0; }
  /** Long enough without sound to tell the player. */
  get silent(): boolean { return this.off > TELL; }

  resume(): void { if (this.clock.state !== 'running') void this.clock.resume().catch(() => {}); }

  /** Call inside every touch or key. `clean` is a tap, click or key. Returns true when only a new AudioContext can help. */
  touch(clean: boolean): boolean {
    if (this.on) return false;
    if (clean && this.tapped > GIVE_UP) return true;
    if (clean && this.tapped < 0) this.tapped = 0;
    this.resume();
    return false;
  }

  /** Call every frame with the real time. */
  watch(dt: number): void {
    const { clock } = this, moved = clock.currentTime !== this.last;
    this.last = clock.currentTime;
    this.still = clock.state === 'running' && !moved ? this.still + dt : 0;
    if (this.on) { this.off = this.retry = this.rest = 0; this.tapped = -1; this.worked = true; return; }
    this.off += dt;
    if (this.tapped >= 0) this.tapped += dt;
    if (this.rest > 0) { if ((this.rest -= dt) <= 0) this.resume(); return; }
    if (this.still > KICK) { this.still = 0; this.rest = REST; void clock.suspend().catch(() => {}); return; }
    // Before the first time it would be refused anyway.
    if (this.worked && clock.state !== 'running' && (this.retry += dt) > RETRY) { this.retry = 0; this.resume(); }
  }
}
