import { config } from '../config';
import type { Game, GameEvent } from '../game/game';
import type { Stage } from '../render/renderer';
import { letters } from './lettering';
import { chainOf, MATERIALS, PLAY } from './texts';
import { Wheels } from './wheels';
import './hud.css';

/** The device may refuse to store anything (private browsing). The game then simply forgets. */
export const memory = {
  get(key: string): string | null { try { return localStorage.getItem(`meld-${key}`); } catch { return null; } },
  set(key: string, value: string): void { try { localStorage.setItem(`meld-${key}`, value); } catch { /* not important */ } },
};

const CROSS = '<path class="off" d="m6 6 12 12M18 6 6 18"/>';
const SETTINGS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><g class="on"><path d="M3.5 8H12M18 8h2.5M3.5 16H6M12 16h8.5"/><circle cx="15" cy="8" r="2.8"/><circle cx="9" cy="16" r="2.8"/></g>${CROSS}</svg>`;
const SHELF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><g class="on"><circle cx="7.5" cy="7.5" r="3"/><circle cx="16.5" cy="7.5" r="3"/><circle cx="7.5" cy="16.5" r="3"/><circle cx="16.5" cy="16.5" r="3"/></g>${CROSS}</svg>`;

const make = (parent: HTMLElement, tag: string, name: string): HTMLElement => {
  const e = document.createElement(tag);
  e.className = name;
  parent.appendChild(e);
  return e;
};

export interface HudOptions {
  /** The score is counting. `fast` is 0 to 1. */
  tick(fast: number): void;
  /** The best score was just passed. */
  record(): void;
  collection(): void;
  settings(): void;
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
  /** The best score before this run. 0 in the very first one. */
  before = this.bestScore;
  private passed = false;
  private readonly tip = make(this.root, 'div', 'tip gone');
  /** Shots until the tip about keeping goes away. -1 before it was shown. */
  private tipLeft = memory.get('tip') ? 0 : -1;
  private lastAriaScore = -1;
  /** Covers everything until a clean tap, because phones refuse sound before one. */
  private readonly start = make(this.root, 'button', 'start');
  private readonly wake: HTMLElement;

  constructor(private readonly stage: Stage, private readonly game: Game, private readonly options: HudOptions) {
    this.next.innerHTML = letters('next');
    this.keep.innerHTML = letters('keep');
    this.hint.innerHTML = `<div class="logo">${letters('meltaway', 1.5)}</div><div class="words"><div>${letters(matchMedia('(pointer: coarse)').matches ? 'slide to aim, lift to shoot' : 'aim, then click to shoot')}</div></div>`;
    this.tip.innerHTML = letters(PLAY.keep);
    for (let i = 0; i < 10; i++) this.pops.push(make(this.root, 'div', 'pop'));

    const buttons = make(this.root, 'div', 'buttons');
    const button = (name: string, icon: string, label: string, press: () => void): HTMLElement => {
      const b = make(buttons, 'button', name);
      b.innerHTML = icon;
      b.setAttribute('aria-label', label);
      b.title = label;
      // After a tap the button must not keep the keyboard, or Space would press it again instead of shooting.
      b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); press(); });
      return b;
    };
    button('shelf', `${SHELF}<span>${letters('collection')}</span>`, 'Collection', () => options.collection());
    // The tap itself switches the sound on, see sound.ts.
    this.wake = button('wake', letters(PLAY.wake), 'Turn the sound on', () => { this.wake.hidden = true; });
    this.wake.hidden = true;
    this.start.hidden = true;
    this.start.addEventListener('click', () => this.begin());
    button('settings', SETTINGS, 'Volume settings', () => options.settings());

    this.restart();
    this.place();
    window.addEventListener('resize', () => this.place());
  }

  /** Waiting for the first tap. */
  get waiting(): boolean { return !this.start.hidden; }
  wait(words = PLAY.start): void { this.start.innerHTML = letters(words); this.start.hidden = false; }
  begin(): void { this.start.hidden = true; }
  /** Offer a button while there is no sound. */
  offerSound(silent: boolean): void { if (this.wake.hidden === silent) this.wake.hidden = !silent; }

  /** Go on with a saved run. `before` is the best score before it started. */
  resume(before: number): void {
    this.before = before;
    this.hint.classList.add('gone');
    this.settle();
    this.passed = before > 0 && this.game.score > before;
    this.showBest();
  }

  react(events: GameEvent[]): void {
    if (events.length === 0) return;
    // At once, because a phone may close the game at any moment.
    if (this.game.score > this.bestScore) { this.bestScore = this.game.score; memory.set('best', String(this.bestScore)); }
    let scoreBox: DOMRect | null = null;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if ((e.type === 'merge' && !this.game.over) || (e.type === 'power' && e.points && !this.game.over)) {
        scoreBox = this.score.getBoundingClientRect();
        break;
      }
    }
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e.type === 'shoot') { this.hint.classList.add('gone'); this.moveTip(); }
      else if (e.type === 'keep') { this.tipLeft = 0; memory.set('tip', '1'); this.tip.classList.add('gone'); }
      else if (e.type === 'over') this.settle();
      else if (e.type === 'discover' && !e.ever) this.announce(e.x, e.y, MATERIALS[e.tier].name);
      else if (e.type === 'merge' && !this.game.over) this.popup(e.x, e.y, e.points, e.chain, e.chain > 1 || e.to === 0 || e.to > 4, scoreBox!);
      else if (e.type === 'power' && e.points && !this.game.over) {
        this.popup(e.x, e.y + 0.8, e.points, 1, false, scoreBox!);
        if (e.chained) this.announce(0, config.lineY * 0.72, PLAY.cleared, 18);
      }
    }
  }

  update(dt: number): void {
    if (this.flying.length > 0) {
      let keep = 0;
      for (let i = 0; i < this.flying.length; i++) {
        const f = this.flying[i];
        if ((f.left -= dt) > 0) this.flying[keep++] = f;
        else this.goal += f.points;
      }
      this.flying.length = keep;
    }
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

  /** The first time that keeping is useful: the loaded blob and the next one differ. */
  private moveTip(): void {
    if (this.tipLeft > 0 && --this.tipLeft === 0) this.tip.classList.add('gone');
    if (this.tipLeft >= 0 || this.game.held || this.game.current === this.game.next) return;
    this.tipLeft = 4;
    memory.set('tip', '1');
    this.tip.classList.remove('gone');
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
    if (!this.passed && this.before > 0 && this.shown > this.before && !this.game.over) {
      this.passed = true;
      this.showBest();
      this.score.classList.add('shine');
      this.options.record();
    }
    const s = this.game.score;
    if (s !== this.lastAriaScore) {
      this.lastAriaScore = s;
      this.score.setAttribute('aria-label', `Score ${s}`);
    }
  }

  private showBest(): void {
    this.best.classList.toggle('new', this.passed);
    this.best.innerHTML = this.passed ? letters(PLAY.record) : this.before ? letters(`best ${this.before}`) : '';
  }

  /** The best score, which `react` has already saved, and whether this run made it. */
  finish(): { best: number; record: boolean } {
    return { best: this.bestScore, record: this.game.score > this.before };
  }

  /** A clean start: show the real score and the best one. */
  restart(): void {
    this.before = this.bestScore;
    this.passed = false;
    this.score.classList.remove('shine');
    this.settle();
    this.showBest();
  }

  /** The name of a material that is new in this run. */
  private announce(x: number, y: number, name: string, size = 26): void {
    const e = this.pops[this.pop++ % this.pops.length], p = this.stage.toPixels(Math.max(-2.6, Math.min(2.6, x)), Math.min(y + 1.1, config.lineY));
    e.innerHTML = `<i>${letters(name)}</i>`;
    e.style.left = `${p.x}px`;
    e.style.top = `${p.y}px`;
    e.style.setProperty('--size', `${size}px`);
    e.getAnimations().forEach((a) => a.cancel());
    e.animate([
      { opacity: 0, transform: 'translate(-50%,-50%) scale(.7)', easing: 'cubic-bezier(.2,.9,.3,1)' },
      { opacity: 1, transform: 'translate(-50%,-90%) scale(1.08)', offset: 0.18 },
      { opacity: 1, transform: 'translate(-50%,-105%) scale(1)', offset: 0.7 },
      { opacity: 0, transform: 'translate(-50%,-170%) scale(1)' },
    ], { duration: 1700 });
  }

  /** Points appear at the merge, wait a moment, and fly to the score. */
  private popup(x: number, y: number, points: number, chain: number, loud: boolean, box: DOMRect): void {
    const e = this.pops[this.pop++ % this.pops.length], p = this.stage.toPixels(chain > 1 ? Math.max(-2.4, Math.min(2.4, x)) : x, Math.min(y, config.lineY));
    e.innerHTML = letters(`+${points}`) + (chain > 1 ? `<i>${letters(chainOf(chain))}</i>` : '');
    e.style.left = `${p.x}px`;
    e.style.top = `${p.y}px`;
    e.style.setProperty('--size', `${loud ? Math.min(34, 15 + points * 0.3) : 12}px`);
    const dx = box.left + box.width / 2 - p.x, dy = box.top + box.height / 2 - p.y;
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
    style.setProperty('--floor', `${this.stage.toPixels(0, -1.12).y}px`);
    style.setProperty('--middle', `${this.stage.toPixels(0, config.lineY * 0.6).y}px`);
  }
}
