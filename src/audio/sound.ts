import type { GameEvent } from '../game/game';
import { Awake } from './awake';
import * as bake from './bake';
import { Missed } from './missed';
import { Music } from './music';
import * as voices from './voices';

const LOUDNESS = 1.5;

/** Room sound and limiter. Voices connect to `input`. `sounds` is their loudness after the limiter. Everything ends in `volume`. */
export function mixer(ctx: BaseAudioContext): { input: GainNode; sounds: GainNode; volume: GainNode } {
  const sounds = ctx.createGain();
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
  input.gain.value = LOUDNESS;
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
  limit.connect(sounds).connect(volume).connect(half).connect(ceiling).connect(ctx.destination);
  volume.gain.value = 0.7;
  return { input, sounds, volume };
}

/** Merges into this tier or higher get the short silence and the heavy hit. */
const BIG = 5;
/** Merges that follow each other within this many seconds keep climbing, even from separate shots. */
const STREAK = 2.4;

/** Pitch of a hit for each material. Index 0 is unused. */
const HIT_PITCH = [1, 1.08, 0.8, 1.32, 1.22, 1.12, 0.84, 1.18, 0.74, 1.24, 0.9];

/** Length of the silence before a big merge. */
const pauseBefore = (size: number): number => 0.05 + 0.008 * (size - BIG);

/** All stored sounds, a few versions of each so nothing repeats exactly. */
export interface Baked { squish: AudioBuffer[][]; slap: AudioBuffer[][]; plip: AudioBuffer[]; boom: AudioBuffer[] }
const SIZES = [0, 0.3, 0.6, 1], VERSIONS = [1, 2, 3];
const RATE = 44100;
const RECIPES: (() => Float32Array)[] = [
  ...SIZES.flatMap((size, i) => VERSIONS.map((v) => () => bake.squish(RATE, size, 100 * i + v))),
  ...SIZES.flatMap((size, i) => VERSIONS.map((v) => () => bake.slap(RATE, size, 500 + 100 * i + v))),
  ...VERSIONS.map((v) => () => bake.plip(RATE, 900 + v)),
  ...[0, 0.5, 1].map((size) => () => bake.boom(RATE, size)),
];
const ready: Float32Array[] = [];
/** Calculate one sound at a time while the graphics load. `bakeAll` does the rest. */
export function bakeAhead(): void {
  if (ready.length === RECIPES.length) return;
  ready.push(RECIPES[ready.length]());
  setTimeout(bakeAhead);
}
export function bakeAll(ctx: BaseAudioContext): Baked {
  while (ready.length < RECIPES.length) ready.push(RECIPES[ready.length]());
  const all = ready.map((data) => { const b = ctx.createBuffer(1, data.length, RATE); b.getChannelData(0).set(data); return b; });
  const n = VERSIONS.length, group = (from: number): AudioBuffer[][] => SIZES.map((_, i) => all.slice(from + i * n, from + (i + 1) * n));
  const slaps = SIZES.length * n;
  return { squish: group(0), slap: group(slaps), plip: all.slice(2 * slaps, 2 * slaps + n), boom: all.slice(2 * slaps + n) };
}

const any = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const sizeOf = (tier: number): number => Math.min(3, Math.floor((tier - 1) / 2.4));

function play(ctx: BaseAudioContext, out: AudioNode, t: number, buffer: AudioBuffer, gain: number, speed = 1): void {
  const source = ctx.createBufferSource(), amp = ctx.createGain();
  source.buffer = buffer;
  source.playbackRate.value = speed;
  amp.gain.value = gain;
  source.connect(amp).connect(out);
  source.start(t);
}

/** One merge, all layers. `step` is how far the chain or streak has climbed, starting at 0. */
export function playMerge(ctx: BaseAudioContext, input: GainNode, baked: Baked, t: number, tier: number, step: number): void {
  const size = tier || 11;
  let at = t;
  if (size >= BIG) {
    // Everything stops for a blink. The hit that follows feels much bigger.
    const pause = pauseBefore(size), full = LOUDNESS;
    input.gain.cancelScheduledValues(t);
    input.gain.setValueAtTime(full, t);
    input.gain.linearRampToValueAtTime(full * 0.06, t + 0.012);
    input.gain.setValueAtTime(full * 0.06, t + pause);
    input.gain.linearRampToValueAtTime(full, t + pause + 0.004);
    at += pause;
    play(ctx, input, at, baked.boom[Math.min(2, Math.floor((size - BIG) / 2))], 0.3 + 0.045 * (size - BIG));
  }
  play(ctx, input, at, any(baked.squish[sizeOf(size)]), 0.5 + 0.02 * size, 2 ** (Math.min(step, 10) / 12) * (0.97 + Math.random() * 0.06));
  const music = ctx.createGain();
  music.gain.value = 0.5;
  music.connect(input);
  voices.merge(ctx, music, at + 0.03, tier, step + 1);
  if (step > 0) voices.chain(ctx, music, at + 0.03, step);
}

export type Loud = 'music' | 'sounds';
/** The music slider has some room above its usual place, 0.7. The sounds are at their best at 1. */
const gainOf = (kind: Loud, v: number): number => (kind === 'music' ? v / 0.7 : v) ** 2;
const HUM_RATIOS = [1, 1.503, 2.01];

/**
 * Turns game events into sound. Browsers only allow sound after the first touch, so everything is built while the game loads,
 * and that touch only has to switch it on.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private awake: Awake | null = null;
  private input: GainNode | null = null;
  private loudness: { music: GainNode; sounds: GainNode } | null = null;
  private baked: Baked | null = null;
  private music: Music | null = null;
  private hum: { gain: GainNode; tone: OscillatorNode[] } | null = null;
  private lastImpact = 0;
  private lastTick = 0;
  private nextBeat = 0;
  private streak = -1;
  private lastMerge = -9;
  private lastNear = -1;
  private readonly missed = new Missed();

  /** 0 to 1, chosen by the player. */
  constructor(readonly volume: Record<Loud, number>) {
    bakeAhead();
    // A finger only counts when it lifts, a mouse when it presses. An iPhone only accepts a clean tap, which ends in a click.
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, () => {
      if (this.awake?.touch(type === 'click' || type === 'keydown')) this.renew();
    }, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend().catch(() => {});
      else this.awake?.resume();
    });
    window.addEventListener('pageshow', () => this.awake?.resume());
  }

  /** Build everything that makes sound. Call once, before play starts. */
  prepare(): void {
    const ctx = new AudioContext({ latencyHint: 'interactive' }), { input, sounds, volume } = mixer(ctx), music = ctx.createGain();
    music.connect(volume);
    this.loudness = { music, sounds };
    for (const kind of ['music', 'sounds'] as const) this.loudness[kind].gain.value = gainOf(kind, this.volume[kind]);
    this.baked = bakeAll(ctx);
    this.hum = this.startHum(ctx, input);
    // After the limiter of the effects, so the music never changes how a merge sounds.
    this.music = new Music(ctx, music);
    this.input = input;
    this.ctx = ctx;
    this.awake = new Awake(ctx);
  }

  /** The device never gave the sound back, so start again with a new AudioContext. Its clock begins at 0. */
  private renew(): void {
    const old = this.ctx, level = this.music?.level ?? 1;
    try { this.prepare(); } catch { return; }
    this.lastImpact = this.lastTick = this.nextBeat = 0;
    this.lastMerge = -9;
    this.lastNear = -1;
    this.resume(level);
    this.awake?.resume();
    void old?.close().catch(() => {});
  }

  /** Before the first touch the clock stands still. Everything started then would play at once later. */
  private get on(): boolean { return this.awake?.on ?? false; }
  private get wanted(): boolean { return this.volume.music > 0 || this.volume.sounds > 0; }
  /** The browser waits for a tap. */
  get blocked(): boolean { return this.awake !== null && !this.on && this.wanted; }
  /** The player should hear something, but has not for a while. */
  get silent(): boolean { return this.awake !== null && this.awake.silent && this.wanted; }
  /** Call every frame with the real time. */
  watch(dt: number): void { this.awake?.watch(dt); }

  /** Two matching blobs that almost touch: a low hum that rises. The merge then feels like a release. */
  private startHum(ctx: AudioContext, out: AudioNode): { gain: GainNode; tone: OscillatorNode[] } {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(out);
    const tone = HUM_RATIOS.map((k) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 130 * k; o.connect(gain); o.start(); return o; });
    return { gain, tone };
  }

  setVolume(kind: Loud, value: number): void {
    this.volume[kind] = value;
    if (this.loudness && this.ctx) this.loudness[kind].gain.setTargetAtTime(gainOf(kind, value), this.ctx.currentTime, 0.03);
  }

  /** One merge, to hear the chosen loudness. */
  sample(): void {
    if (this.on && this.ctx && this.input && this.baked) playMerge(this.ctx, this.input, this.baked, this.ctx.currentTime, 4, 0);
  }

  /** `still` is true while a screen covers the game. */
  react(events: GameEvent[], danger: number, near: number, still: boolean): void {
    const { ctx, input, baked, hum, music } = this;
    if (!ctx || !input || !baked || !hum || !music) return;
    const now = performance.now() / 1000;
    if (!this.on) { this.missed.add(events, now); return; }
    const t = ctx.currentTime;
    music.mood(danger, still);
    music.update();
    for (const e of [...this.missed.take(now), ...events]) {
      if (e.type === 'shoot') play(ctx, input, t, any(baked.plip), 0.34, 1.12 - 0.09 * e.body.tier);
      else if (e.type === 'merge') {
        this.streak = t - this.lastMerge < STREAK ? this.streak + 1 : 0;
        this.streak = Math.max(this.streak, e.chain - 1);
        this.lastMerge = t;
        const size = e.to || 11;
        if (size >= BIG) music.hush(t, pauseBefore(size));
        music.level = Math.max(music.level, Math.min(10, size));
        playMerge(ctx, input, baked, t, e.to, Math.min(this.streak, 10));
      } else if (e.type === 'over') voices.over(ctx, input, t + 0.1);
      else if (e.type === 'impact' && e.speed > 4 && t - this.lastImpact > 0.045) {
        this.lastImpact = t;
        // Soft hits are quiet and dull, hard ones loud and bright.
        const hard = Math.min(1, (e.speed - 4) / 27);
        play(ctx, input, t, any(baked.slap[sizeOf(e.body.tier)]), 0.04 + 0.5 * hard ** 1.3, HIT_PITCH[e.body.tier] * (0.84 + 0.2 * hard + Math.random() * 0.1));
      } else if (e.type === 'keep') play(ctx, input, t, any(baked.plip), 0.3, 0.85);
      else if (e.type === 'power') {
        if (e.kind === 'pull') play(ctx, input, t + 0.05, any(baked.plip), 0.2, 0.6);
        // Every blob that grows gets its own small merge, a little after the storm itself. Eaten blobs plop when they arrive.
        if (e.kind === 'upgrade') e.targets.forEach((_, i) => play(ctx, input, t + 0.2 + 0.13 * i, any(baked.squish[1]), 0.4, 1.25 + 0.25 * i));
      }
    }
    if (near !== this.lastNear) {
      this.lastNear = near;
      hum.gain.gain.setTargetAtTime(0.055 * near * near, t, near > 0 ? 0.05 : 0.025);
      const base = 120 + 90 * near;
      for (let i = 0; i < hum.tone.length; i++) hum.tone[i].frequency.setTargetAtTime(HUM_RATIOS[i] * base, t, 0.05);
    }
    if (danger > 0 && t >= this.nextBeat) {
      voices.warning(ctx, input, t, danger);
      this.nextBeat = t + 0.75 - 0.25 * danger;
    }
  }

  /** The score is counting. `fast` is 0 to 1. */
  tick(fast: number): void {
    if (!this.on || !this.ctx || !this.input || !this.baked || this.ctx.currentTime - this.lastTick < 0.045) return;
    this.lastTick = this.ctx.currentTime;
    play(this.ctx, this.input, this.lastTick, this.baked.plip[0], 0.035 + 0.03 * fast, 2.3 + 0.7 * fast);
  }

  /** A loose drop fell back into its blob. */
  plip(): void {
    if (this.on && this.ctx && this.input && this.baked) play(this.ctx, this.input, this.ctx.currentTime, any(this.baked.plip), 0.16, 1.3 + Math.random() * 0.5);
  }

  /** A discovery is shown: its own sound again, with bells. */
  shine(tier: number): void {
    if (!this.on || !this.ctx || !this.input) return;
    const soft = this.ctx.createGain(), t = this.ctx.currentTime;
    soft.gain.value = 0.55;
    soft.connect(this.input);
    voices.merge(this.ctx, soft, t + 0.1, tier, 1);
    voices.chain(this.ctx, soft, t + 0.45, 4);
  }

  /** The best score was passed: bells that climb twice. */
  record(): void {
    if (!this.on || !this.ctx || !this.input) return;
    const soft = this.ctx.createGain(), t = this.ctx.currentTime;
    soft.gain.value = 0.6;
    soft.connect(this.input);
    voices.chain(this.ctx, soft, t, 2);
    voices.chain(this.ctx, soft, t + 0.22, 5);
  }

  /** Go on with a saved run: the music has all its layers again. */
  resume(highest: number): void { if (this.music) this.music.level = highest; }

  restart(): void {
    this.music?.restart();
    if (!this.on || !this.ctx || !this.input || !this.baked) return;
    this.streak = -1;
    // The old pile pops away from bottom to top.
    for (let i = 0; i < 7; i++) play(this.ctx, this.input, this.ctx.currentTime + i * 0.045, any(this.baked.plip), 0.2, 0.7 + i * 0.13);
  }
}
