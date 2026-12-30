import type { GameEvent } from '../game/game';
import * as voices from './voices';

/** Room sound, limiter and volume. Returns the point where voices connect. */
export function mixer(ctx: BaseAudioContext): { input: GainNode; volume: GainNode } {
  const input = ctx.createGain(), volume = ctx.createGain(), limit = ctx.createDynamicsCompressor(), room = ctx.createConvolver(), wet = ctx.createGain();
  const seconds = 1.6, echo = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = echo.getChannelData(c);
    let soft = 0;
    // Fading noise that also gets darker, like a small tiled room.
    for (let i = 0; i < d.length; i++) { const k = i / d.length; soft += (Math.random() * 2 - 1 - soft) * (0.5 - 0.4 * k); d[i] = soft * (1 - k) ** 3.2; }
  }
  room.buffer = echo;
  wet.gain.value = 0.3;
  input.gain.value = 1.5;
  limit.threshold.value = -13;
  limit.ratio.value = 14;
  limit.attack.value = 0.002;
  input.connect(limit);
  input.connect(room).connect(wet).connect(limit);
  // Soft ceiling: quiet sounds pass unchanged, a big pile-up of sounds bends instead of crackling.
  const half = ctx.createGain(), ceiling = ctx.createWaveShaper();
  half.gain.value = 0.5; // the curve covers inputs from -1 to 1, so this gives it room up to 2
  ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => {
    const u = i / 256 - 2, a = Math.abs(u);
    return a < 0.6 ? u : Math.sign(u) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35));
  });
  limit.connect(volume).connect(half).connect(ceiling).connect(ctx.destination);
  volume.gain.value = 0.7;
  return { input, volume };
}

/** Turns game events into sound. Browsers only allow sound after the first touch. */
export class Sound {
  private ctx: AudioContext | null = null;
  private input: GainNode | null = null;
  private volume: GainNode | null = null;
  private muted = false;
  private lastImpact = 0;
  private nextBeat = 0;

  constructor() {
    const wake = (): void => {
      if (this.muted) return;
      if (!this.ctx) {
        this.ctx = new AudioContext({ latencyHint: 'interactive' });
        ({ input: this.input, volume: this.volume } = mixer(this.ctx));
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    };
    for (const type of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(type, wake, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      void (document.hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
    });
  }

  mute(off: boolean): void {
    this.muted = off;
    if (this.volume && this.ctx) this.volume.gain.setTargetAtTime(off ? 0 : 0.7, this.ctx.currentTime, 0.03);
  }

  react(events: GameEvent[], danger: number): void {
    const { ctx, input } = this;
    if (!ctx || !input || this.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const e of events) {
      if (e.type === 'shoot') voices.shoot(ctx, input, t, e.body.tier);
      else if (e.type === 'merge') voices.merge(ctx, input, t, e.to, e.chain);
      else if (e.type === 'over') voices.over(ctx, input, t + 0.1);
      else if (e.speed > 4 && t - this.lastImpact > 0.045) {
        this.lastImpact = t;
        voices.impact(ctx, input, t, e.body.tier, Math.min(1, (e.speed - 4) / 20));
      }
    }
    if (danger > 0 && t >= this.nextBeat) {
      voices.warning(ctx, input, t, danger);
      this.nextBeat = t + 0.75 - 0.25 * danger;
    }
  }

  restart(): void {
    if (this.ctx && this.input && !this.muted) voices.restart(this.ctx, this.input, this.ctx.currentTime);
  }
}
