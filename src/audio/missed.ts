import type { GameEvent } from '../game/game';

/** Seconds. A shot that is heard later than this feels wrong, so it stays silent. */
const LATE = 0.35;

/** Browsers need a moment to switch the sound on at the first touch. This keeps the events of that moment. */
export class Missed {
  private list: { event: GameEvent; at: number }[] = [];

  add(events: GameEvent[], now: number): void {
    if (this.list.length > 0) this.list = this.list.filter((m) => now - m.at <= LATE);
    for (const event of events) this.list.push({ event, at: now });
  }

  /** The events that are still fresh enough to play. */
  take(now: number): GameEvent[] {
    if (this.list.length === 0) return [];
    const fresh = this.list.filter((m) => now - m.at <= LATE).map((m) => m.event);
    this.list = [];
    return fresh;
  }
}
