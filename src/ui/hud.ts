import { config } from '../config';
import type { Game, GameEvent } from '../game/game';
import type { Stage } from '../render/renderer';
import { letters } from './lettering';
import './hud.css';

/** The device may refuse to store anything (private browsing). The game then simply forgets. */
export const memory = {
  get(key: string): string | null { try { return localStorage.getItem(`meld-${key}`); } catch { return null; } },
  set(key: string, value: string): void { try { localStorage.setItem(`meld-${key}`, value); } catch { /* not important */ } },
};

const SOUND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h3.500L12 18V6L7.500 10Z"/><path class="on" d="M15.500 9.500a3.500 3.500 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/><path class="off" d="m16 10 4 4m0-4-4 4"/></svg>';
const SPARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4c.8 5 3 7.200 8 8-5 .8-7.200 3-8 8-.8-5-3-7.200-8-8 5-.8 7.200-3 8-8Z"/></svg>';

const make = (parent: HTMLElement, tag: string, name: string): HTMLElement => {
  const e = document.createElement(tag);
  e.className = name;
  parent.appendChild(e);
  return e;
};

export interface HudOptions {
  restart(): void;
  mute(off: boolean): void;
  /** Missing when this device cannot run Ultra. */
  ultra?: { on: boolean; set(on: boolean): void };
}

/** Score, best, next label, buttons, hint and the game over screen. Everything else is drawn in the world. */
export class Hud {
  private readonly root = make(document.body, 'div', 'hud');
  private readonly score = make(this.root, 'div', 'score');
  private readonly best = make(this.root, 'div', 'best');
  private readonly next = make(this.root, 'div', 'next');
  private readonly hint = make(this.root, 'div', 'hint');
  private readonly end = make(this.root, 'button', 'end') as HTMLButtonElement;
  private readonly pops: HTMLElement[] = [];
  private ultraButton: HTMLElement | null = null;
  private pop = 0;
  private shown = -1;
  private bestScore = Number(memory.get('best')) || 0;
  private endTime = 0;

  constructor(private readonly stage: Stage, private readonly game: Game, options: HudOptions) {
    this.next.innerHTML = letters('next');
    this.hint.innerHTML = `<div class="logo">${letters('meld', 1.5)}</div><div>${letters(matchMedia('(pointer: coarse)').matches ? 'slide to aim, lift to shoot' : 'aim, then click to shoot')}</div>`;
    for (let i = 0; i < 6; i++) this.pops.push(make(this.root, 'div', 'pop'));

    const buttons = make(this.root, 'div', 'buttons');
    const toggle = (icon: string, label: string, on: boolean, change: (on: boolean) => void): HTMLElement => {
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
      return b;
    };
    if (options.ultra) {
      const { on, set } = options.ultra;
      this.ultraButton = toggle(SPARK, 'Ultra effects', on, (v) => { memory.set('ultra', v ? '1' : '0'); set(v); });
    }
    const quiet = memory.get('mute') === '1';
    options.mute(quiet);
    toggle(SOUND, 'Sound', !quiet, (v) => { memory.set('mute', v ? '0' : '1'); options.mute(!v); });

    this.end.hidden = true;
    this.end.addEventListener('click', () => {
      // A shot fired in the last moment must not restart the game.
      if (performance.now() - this.endTime < 700) return;
      this.end.hidden = true;
      options.restart();
      this.showBest();
    });
    this.showBest();
    this.place();
    window.addEventListener('resize', () => this.place());
  }

  react(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'shoot') this.hint.classList.add('gone');
      else if (e.type === 'over') this.finish();
      // Small merges stay quiet.
      else if (e.type === 'merge' && !this.game.over && (e.chain > 1 || e.to === 0 || e.to > 4)) this.popup(e.x, e.y, e.points, e.chain);
    }
  }

  update(): void {
    // Ultra can also switch itself off when the device is too slow.
    const ultra = String(this.stage.quality === 'ultra');
    if (this.ultraButton && this.ultraButton.getAttribute('aria-pressed') !== ultra) this.ultraButton.setAttribute('aria-pressed', ultra);
    const { score } = this.game;
    if (score === this.shown) return;
    // Count up quickly instead of jumping.
    this.shown = score < this.shown || this.shown < 0 ? score : this.shown + Math.ceil((score - this.shown) / 6);
    this.score.innerHTML = letters(String(this.shown));
    this.score.setAttribute('aria-label', `Score ${this.shown}`);
  }

  private showBest(): void {
    this.best.innerHTML = this.bestScore ? letters(`best ${this.bestScore}`) : '';
  }

  private finish(): void {
    const { score } = this.game, record = score > this.bestScore;
    if (record) { this.bestScore = score; memory.set('best', String(score)); }
    this.end.innerHTML = `<span class="big">${letters(String(score), 1.3)}</span><span class="${record ? 'record' : 'line'}">${letters(record ? 'new best' : `best ${this.bestScore}`)}</span><span class="again">${letters('tap to play again')}</span>`;
    this.end.setAttribute('aria-label', `Score ${score}. ${record ? 'New best.' : `Best ${this.bestScore}.`} Play again`);
    this.end.hidden = false;
    this.endTime = performance.now();
  }

  private popup(x: number, y: number, points: number, chain: number): void {
    const e = this.pops[this.pop++ % this.pops.length], p = this.stage.toPixels(x, Math.min(y, config.lineY));
    e.innerHTML = letters(`+${points}`) + (chain > 1 ? `<i>${letters(`×${chain}`)}</i>` : '');
    e.style.left = `${p.x}px`;
    e.style.top = `${p.y}px`;
    e.style.setProperty('--size', `${Math.min(30, 13 + points * 0.28)}px`);
    e.getAnimations().forEach((a) => a.cancel());
    e.animate(
      [{ opacity: 0, transform: 'translate(-50%,-20%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-70%) scale(1.08)', offset: 0.18 }, { opacity: 1, transform: 'translate(-50%,-90%) scale(1)', offset: 0.6 }, { opacity: 0, transform: 'translate(-50%,-150%) scale(1)' }],
      { duration: 1100, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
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
