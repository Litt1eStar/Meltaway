import type { Loud } from '../audio/sound';
import type { Game, GameEvent } from '../game/game';
import { meltSeconds } from '../game/merge';
import { mergesMissing } from '../game/score';
import { TIER_RADIUS, TOP_TIER } from '../game/tiers';
import { centroid, type Body } from '../physics/body';
import type { Stage } from '../render/renderer';
import type { Place, Showcase } from '../render/showcase';
import { letters } from './lettering';
import { ENDING, MATERIALS, missing, SCREEN } from './texts';
import { Wheels } from './wheels';

const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 11h11v8.5h-11ZM8.700 11V8a3.300 3.300 0 0 1 6.600 0v3M12 14.500v1.700"/></svg>'.replace(/(\.\d)00/g, '$1');
/** Taps in the first moment were meant for the game. */
const GUARD = 550;
/** The ending: everything is shown after this long. When a tap shows it earlier, the next run waits a moment, and for a pause between taps. */
const ALL_SHOWN = 2500, CALM = 1000, PAUSE = 400;
const CENTRE: Place = { x: 0, y: 6.7, r: 2.3 };

export interface ScreenOptions {
  /** A screen opened. A shot that was being aimed is cancelled. */
  opened(): void;
  /** Loudness now, and changing it. 0 to 1. */
  volume: Readonly<Record<Loud, number>>;
  setVolume(kind: Loud, value: number): void;
  /** Play one sound, to hear how loud it is. */
  sample(): void;
  /** Save the score. Returns the best one and whether this one is new. */
  finish(): { best: number; record: boolean };
  restart(): void;
  /** For sounds. */
  shine(tier: number): void;
}

/** Everything that stops the game: discoveries, the collection, the settings and the ending. */
export class Screens {
  private mode: 'none' | 'reveal' | 'collection' | 'settings' | 'ending' = 'none';
  private readonly root = document.createElement('div');
  private queue: { tier: number; body: Body; wait: number }[] = [];
  private placed: { e: HTMLElement; x: number; y: number }[] = [];
  private openTime = 0;
  /** When the ending was completed, and when it was last tapped. */
  private shownAt = 0;
  private lastTap = 0;
  private endWait = 0;
  /** How close the run came to the next material. Empty when it was far. */
  private almost = '';
  private counter: { wheels: Wheels; time: number } | null = null;
  private showing: Body | null = null;

  constructor(private readonly stage: Stage, private readonly showcase: Showcase, private readonly game: Game, private readonly options: ScreenOptions) {
    this.root.className = 'screen';
    this.root.hidden = true;
    document.querySelector('.hud')!.appendChild(this.root);
    // Any lift of the finger goes on, because players slide all the time. Buttons and sliders of the other screens need real clicks.
    let handled = false;
    this.root.addEventListener('pointerdown', () => { handled = false; });
    this.root.addEventListener('pointerup', () => { if (this.mode === 'reveal' || this.mode === 'ending') { handled = true; this.go(); } });
    // Without this, the same touch could also press a button that comes back when the screen closes.
    this.root.addEventListener('touchend', (e) => { if (handled && e.cancelable) e.preventDefault(); });
    this.root.addEventListener('click', () => { if (!handled && (this.mode === 'collection' || this.mode === 'settings')) this.go(); });
    window.addEventListener('resize', () => this.place());
  }

  /** The game stands still. The pile keeps moving behind the ending. */
  get paused(): boolean { return this.open && this.mode !== 'ending'; }
  get open(): boolean { return this.mode !== 'none'; }
  /** The music goes dull behind a screen, but not in the settings, where the player listens to it. */
  get covered(): boolean { return this.open && this.mode !== 'settings'; }

  /** Escape closes everything. Space and Enter only go on from a discovery and from the ending. */
  key(key: 'go' | 'back'): boolean {
    if (!this.open) return false;
    if (key === 'back' || this.mode === 'reveal' || this.mode === 'ending') this.go();
    return true;
  }

  private go(): void {
    const now = performance.now(), pause = now - this.lastTap;
    this.lastTap = now;
    if (now - this.openTime < GUARD) return;
    if (this.mode === 'reveal') this.endReveal();
    else if (this.mode === 'collection') this.toggleCollection();
    else if (this.mode === 'settings') this.close();
    else if (this.mode === 'ending') {
      if (!this.shownAt && now - this.openTime < ALL_SHOWN) {
        this.shownAt = now;
        if (this.counter) this.counter.time = 1;
        this.root.classList.add('done');
      } else if (!this.shownAt || (now - this.shownAt > CALM && pause > PAUSE)) { this.close(); this.options.restart(); }
    }
  }

  react(events: GameEvent[]): void {
    for (const e of events) {
      // Wait until the melt, and the camera of a big moment, are done.
      if (e.type === 'discover' && e.ever) this.queue.push({ tier: e.tier, body: e.body, wait: meltSeconds(e.body.radius) + (e.tier >= 7 ? 1 : 0.25) });
      else if (e.type === 'over') {
        this.endWait = 0.9;
        // Count now, because the pile keeps moving and melting behind the ending.
        const next = this.game.highest + 1, merges = next > TOP_TIER ? Infinity : mergesMissing(this.game.world.bodies.map((b) => b.tier), next);
        this.almost = merges > 0 && merges <= 3 ? missing(merges, MATERIALS[next].name) : '';
      }
    }
  }

  update(dt: number): void {
    const next = this.queue[0];
    for (const q of this.queue) q.wait -= dt;
    if (this.endWait > 0 && !next && this.mode === 'none') { this.endWait -= dt; if (this.endWait <= 0) this.ending(); }
    if (next && next.wait <= 0 && this.mode === 'none') { this.queue.shift(); this.reveal(next.tier, next.body); }
    if (this.counter) {
      this.counter.time = Math.min(1, this.counter.time + dt / 1.5);
      const t = this.counter.time, k = t * t * (3 - 2 * t);
      this.counter.wheels.show(t === 1 ? this.game.score : this.game.score * k);
      if (t === 1) this.counter = null;
    }
  }

  // ---- the screens

  private reveal(tier: number, body: Body): void {
    const from = this.placeOf(body), { name, line } = MATERIALS[tier];
    this.start('reveal');
    this.showing = body;
    this.showcase.show([{ tier, at: CENTRE, from: from ?? undefined }], 0.86);
    this.text('soft', SCREEN.discovered, 0, 10.4, 0.4, 0.35);
    this.text('name', name, 0, 3.35, 1.05, 0.5);
    this.text('line', line, 0, 2.1, 0.42, 0.8);
    this.text('go', SCREEN.goOn, 0, 0.5, 0.38, 1.4);
    this.options.shine(tier);
  }

  private endReveal(): void {
    this.showcase.hide(this.placeOf(this.showing!) ?? undefined);
    this.close(false);
  }

  toggleCollection(): void {
    if (this.mode === 'collection') { this.showcase.hide(); this.close(false); return; }
    if (this.mode !== 'none' || this.game.over) return;
    this.start('collection');
    const { known } = this.game, places = Array.from({ length: TOP_TIER }, (_, i): Place => (i === 9 ? { x: 0, y: 2.1, r: 0.9 } : { x: ((i % 3) - 1) * 3, y: 10 - 2.62 * Math.floor(i / 3), r: 0.85 }));
    this.showcase.show(places.map((at, i) => ({ tier: i + 1, at, hidden: i + 1 > known })), 0.93);
    this.text('soft', `${known} of ${TOP_TIER}`, 0, 11.75, 0.42, 0);
    let line = this.text('line', SCREEN.pick, 0, -0.35, 0.4, 0.3);
    places.forEach(({ x, y }, i) => {
      const tier = i + 1, seen = tier <= known, item = document.createElement('button');
      item.className = `item${seen ? '' : ' locked'}`;
      item.innerHTML = seen ? '' : LOCK;
      item.setAttribute('aria-label', seen ? `${MATERIALS[tier].name}. ${MATERIALS[tier].line}` : 'Not discovered yet');
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        this.showcase.poke(i);
        this.placed = this.placed.filter((p) => p.e !== line);
        line.remove();
        line = this.text('line', seen ? MATERIALS[tier].line : SCREEN.locked, 0, -0.35, 0.4, 0);
      });
      this.add(item, x, y);
      if (seen) this.text('label', MATERIALS[tier].name, x, y - 1.28, 0.33, 0.1 + 0.03 * i);
    });
  }

  /** Only the loudness of the music and of the sounds. */
  toggleSettings(): void {
    if (this.mode === 'settings') { this.close(); return; }
    if (this.mode !== 'none' || this.game.over) return;
    this.start('settings');
    this.showcase.show([], 0.8);
    this.text('name', SCREEN.volume, 0, 8.6, 0.8, 0);
    (['music', 'sounds'] as const).forEach((kind, i) => {
      const y = 6.4 - 2.3 * i, slider = document.createElement('input');
      this.text('line', kind, 0, y, 0.46, 0.05);
      slider.type = 'range';
      slider.min = '0'; slider.max = '100';
      slider.value = String(Math.round(this.options.volume[kind] * 100));
      slider.setAttribute('aria-label', kind);
      const show = (): void => slider.style.setProperty('--full', `${slider.value}%`);
      show();
      slider.addEventListener('input', () => { show(); this.options.setVolume(kind, Number(slider.value) / 100); });
      slider.addEventListener('change', () => { if (kind === 'sounds') this.options.sample(); });
      slider.addEventListener('click', (e) => e.stopPropagation());
      this.add(slider, 0, y - 0.95);
    });
  }

  private ending(): void {
    const { game } = this, { best, record } = this.options.finish();
    this.start('ending');
    this.showcase.show([{ tier: game.highest, at: { x: 0, y: 9.3, r: 1.55 } }], 0.84);
    this.text('soft', MATERIALS[game.highest].name, 0, 7.15, 0.46, 0.3);
    const score = document.createElement('div');
    score.className = 'total';
    score.setAttribute('aria-label', `Score ${game.score}`);
    this.add(score, 0, 5.6);
    this.counter = { wheels: new Wheels(score), time: 0 };
    this.text(record ? 'record' : 'soft', record ? ENDING.record : `best ${best}`, 0, 4.2, record ? 0.56 : 0.44, 1.5);
    if (game.longest > 1) this.text('soft', `${ENDING.chain} ${game.longest}`, 0, 3.2, 0.42, 1.8);
    if (this.almost) this.text('close', this.almost, 0, 2.2, 0.46, 2.1);
    this.text('go', ENDING.again, 0, 0.5, 0.42, 2.4);
  }

  // ---- helpers

  private placeOf(body: Body): Place | null {
    return this.game.world.bodies.includes(body) ? { ...centroid(body), r: TIER_RADIUS[body.tier] } : null;
  }

  private start(mode: 'reveal' | 'collection' | 'settings' | 'ending'): void {
    this.mode = mode;
    this.root.innerHTML = '';
    this.root.dataset.mode = mode;
    document.querySelector<HTMLElement>('.hud')!.dataset.screen = mode;
    this.placed = [];
    this.root.hidden = false;
    this.openTime = performance.now();
    this.shownAt = 0;
    this.root.classList.remove('done');
    this.options.opened();
  }

  private close(hide = true): void {
    if (hide) this.showcase.hide();
    this.mode = 'none';
    this.root.hidden = true;
    this.counter = null;
    this.showing = null;
    delete document.querySelector<HTMLElement>('.hud')!.dataset.screen;
  }

  /** `size` is the letter height in world units. */
  private text(name: string, words: string, x: number, y: number, size: number, delay: number): HTMLElement {
    const e = document.createElement('div');
    e.className = `text ${name}`;
    e.innerHTML = letters(words, size > 0.9 ? 1.4 : 1.7);
    e.setAttribute('aria-label', words);
    e.style.setProperty('--size', `calc(var(--unit) * ${size})`);
    e.style.animationDelay = `${delay}s`;
    this.add(e, x, y);
    return e;
  }

  private add(e: HTMLElement, x: number, y: number): void {
    this.root.appendChild(e);
    this.placed.push({ e, x, y });
    this.placeOne(e, x, y);
  }

  private placeOne(e: HTMLElement, x: number, y: number): void {
    const p = this.stage.toPixels(x, y);
    e.style.left = `${p.x}px`;
    e.style.top = `${p.y}px`;
  }

  private place(): void {
    for (const { e, x, y } of this.placed) this.placeOne(e, x, y);
  }
}
