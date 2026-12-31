import { config } from '../config';
import type { Game, GameEvent } from '../game/game';
import type { Stage } from '../render/renderer';
import { letters } from './lettering';
import { MATERIALS } from './texts';
import { Wheels } from './wheels';
import './hud.css';

/** The device may refuse to store anything (private browsing). The game then simply forgets. */
export const memory = {
  get(key: string): string | null { try { return localStorage.getItem(`meld-${key}`); } catch { return null; } },
  set(key: string, value: string): void { try { localStorage.setItem(`meld-${key}`, value); } catch { /* not important */ } },
};

const SOUND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h3.500L12 18V6L7.500 10Z"/><path class="on" d="M15.500 9.500a3.500 3.500 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/><path class="off" d="m16 10 4 4m0-4-4 4"/></svg>';
const SHELF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><g class="on"><circle cx="7.5" cy="7.5" r="3"/><circle cx="16.5" cy="7.5" r="3"/><circle cx="7.5" cy="16.5" r="3"/><circle cx="16.5" cy="16.5" r="3"/></g><path class="off" d="m6 6 12 12M18 6 6 18"/></svg>';

const make = (parent: HTMLElement, tag: string, name: string): HTMLElement => {
  const e = document.createElement(tag);
  e.className = name;
  parent.appendChild(e);
  return e;
};

export interface HudOptions {
  mute(off: boolean): void;
  /** The score is counting. `fast` is 0 to 1. */
  tick(fast: number): void;
  collection(): void;
}

/** Score, best, next label, buttons and hint. Everything else is drawn in the world. */
export class Hud {
  private readonly root = make(document.body, 'div', 'hud');
  private readonly score = make(this.root, 'div', 'score');
  private readonly best = make(this.root, 'div', 'best');
  private readonly next = make(this.root, 'div', 'next');
  private readonly keep = make(this.root, 'div', 'next keep');
  private readonly hint = make(this.root, 'div', 'hint');
  private readonly pops: HTMLElement[] = [];
  private pop = 0;
  private readonly wheels = new Wheels(this.score);
  /** What the score shows now, how fast it moves, and where it is going. */
  private shown = 0;
  private speed = 0;
  private goal = 0;
  /** Points still flying to the score. */
  private flying: { points: number; left: number }[] = [];
  private bestScore = Number(memory.get('best')) || 0;

  constructor(private readonly stage: Stage, private readonly game: Game, private readonly options: HudOptions) {
    this.next.innerHTML = letters('next');
    this.keep.innerHTML = letters('keep');
    this.hint.innerHTML = `<div class="logo">${letters('meld', 1.5)}</div><div class="words"><div>${letters(matchMedia('(pointer: coarse)').matches ? 'slide to aim, lift to shoot' : 'aim, then click to shoot')}</div><div class="second">${letters('tap the blob on top to keep it for later')}</div></div>`;
    for (let i = 0; i < 10; i++) this.pops.push(make(this.root, 'div', 'pop'));

    const buttons = make(this.root, 'div', 'buttons');
    const toggle = (icon: string, label: string, on: boolean, change: (on: boolean) => void): void => {
      const b = make(buttons, 'button', 'toggle');
      b.innerHTML = icon;
      b.setAttribute('aria-label', label);
      b.title = label;
      b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', () => {
        const now = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(now));
        change(now);
      });
    };
    const quiet = memory.get('mute') === '1';
    options.mute(quiet);
    const shelf = make(buttons, 'button', 'toggle shelf');
    shelf.innerHTML = SHELF;
    shelf.setAttribute('aria-label', 'Collection');
    shelf.title = 'Collection';
    shelf.addEventListener('click', () => options.collection());
    toggle(SOUND, 'Sound', !quiet, (v) => { memory.set('mute', v ? '0' : '1'); options.mute(!v); });

    this.restart();
    this.place();
    window.addEventListener('resize', () => this.place());
  }

  react(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'shoot') this.hint.classList.add('gone');
      else if (e.type === 'over') this.settle();
      else if (e.type === 'discover' && !e.ever) this.announce(e.x, e.y, MATERIALS[e.tier].name);
      else if (e.type === 'merge' && !this.game.over) this.popup(e.x, e.y, e.points, e.chain, e.chain > 1 || e.to === 0 || e.to > 4);
      else if (e.type === 'power' && e.points && !this.game.over) this.popup(e.x, e.y + 0.8, e.points, 1, false);
    }
  }

  update(dt: number): void {
    this.flying = this.flying.filter((f) => {
      if ((f.left -= dt) > 0) return true;
      this.goal += f.points;
      return false;
    });
    if (this.shown === this.goal) return;
    // Speeds up, rolls, and slows down softly. Bigger steps take a little longer.
    const before = Math.floor(this.shown), pull = 9 - Math.min(4, (this.goal - this.shown) / 40);
    for (let left = dt; left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.speed += ((this.goal - this.shown) * pull * pull - 2 * pull * this.speed) * h;
      this.shown += this.speed * h;
    }
    if (this.goal - this.shown < 0.03) { this.shown = this.goal; this.speed = 0; }
    const fast = Math.min(1, this.speed / 220);
    if (Math.floor(this.shown) !== before) this.options.tick(fast);
    this.drawScore();
    this.score.style.transform = `scale(${1 + 0.3 * Math.sqrt(fast)})`;
  }

  /** Show the real score at once and forget points in the air. */
  settle(): void {
    this.flying = [];
    this.goal = this.shown = this.game.score;
    this.speed = 0;
    this.score.style.transform = '';
    this.drawScore();
  }

  private drawScore(): void {
    this.wheels.show(this.shown);
    this.score.setAttribute('aria-label', `Score ${this.game.score}`);
  }

  private showBest(): void {
    this.best.innerHTML = this.bestScore ? letters(`best ${this.bestScore}`) : '';
  }

  /** Save the score. Returns the best one and whether this one is new. */
  finish(): { best: number; record: boolean } {
    const { score } = this.game, record = score > this.bestScore;
    if (record) { this.bestScore = score; memory.set('best', String(score)); }
    return { best: this.bestScore, record };
  }

  /** A clean start: show the real score and the best one. */
  restart(): void {
    this.settle();
    this.showBest();
  }

  /** The name of a material that is new in this run. */
  private announce(x: number, y: number, name: string): void {
    const e = this.pops[this.pop++ % this.pops.length], p = this.stage.toPixels(Math.max(-2.6, Math.min(2.6, x)), Math.min(y + 1.1, config.lineY));
    e.innerHTML = `<i>${letters(name)}</i>`;
    e.style.left = `${p.x}px`;
    e.style.top = `${p.y}px`;
    e.style.setProperty('--size', '26px');
    e.getAnimations().forEach((a) => a.cancel());
    e.animate([
      { opacity: 0, transform: 'translate(-50%,-50%) scale(.7)', easing: 'cubic-bezier(.2,.9,.3,1)' },
      { opacity: 1, transform: 'translate(-50%,-90%) scale(1.08)', offset: 0.18 },
      { opacity: 1, transform: 'translate(-50%,-105%) scale(1)', offset: 0.7 },
      { opacity: 0, transform: 'translate(-50%,-170%) scale(1)' },
    ], { duration: 1700 });
  }

  /** Points appear at the merge, wait a moment, and fly to the score. */
  private popup(x: number, y: number, points: number, chain: number, loud: boolean): void {
    const e = this.pops[this.pop++ % this.pops.length], p = this.stage.toPixels(x, Math.min(y, config.lineY));
    e.innerHTML = letters(`+${points}`) + (chain > 1 ? `<i>${letters(`×${chain}`)}</i>` : '');
    e.style.left = `${p.x}px`;
    e.style.top = `${p.y}px`;
    e.style.setProperty('--size', `${loud ? Math.min(34, 15 + points * 0.3) : 12}px`);
    const box = this.score.getBoundingClientRect(), dx = box.left + box.width / 2 - p.x, dy = box.top + box.height / 2 - p.y;
    const seconds = loud ? 1.05 : 0.7, full = loud ? 1 : 0.75, at = (mx: number, my: number, size: number): string => `translate(calc(-50% + ${mx}px), calc(-50% + ${my}px)) scale(${size})`;
    e.getAnimations().forEach((a) => a.cancel());
    e.animate([
      { opacity: 0, transform: at(0, 0, 0.5), easing: 'cubic-bezier(.2,.9,.3,1)' },
      { opacity: full, transform: at(0, -20, 1.1), offset: 0.2, easing: 'ease-out' },
      { opacity: full, transform: at(0, -28, 1), offset: 0.5, easing: 'cubic-bezier(.6,0,.9,.5)' },
      { opacity: full, transform: at(dx * 0.8, dy * 0.86, 0.75), offset: 0.92 },
      { opacity: 0, transform: at(dx, dy, 0.5) },
    ], { duration: seconds * 1000 });
    this.flying.push({ points, left: seconds * 0.94 });
  }

  /** Line the texts up with the container. */
  private place(): void {
    const a = this.stage.toPixels(-config.halfWidth, config.launcherY + 0.95), b = this.stage.toPixels(config.halfWidth, 0);
    const unit = (b.x - a.x) / (2 * config.halfWidth), { style } = this.root;
    style.setProperty('--left', `${a.x}px`);
    style.setProperty('--right', `${window.innerWidth - b.x}px`);
    style.setProperty('--top', `${Math.max(8, a.y)}px`);
    style.setProperty('--unit', `${unit}px`);
    style.setProperty('--middle', `${this.stage.toPixels(0, config.lineY * 0.6).y}px`);
  }
}
