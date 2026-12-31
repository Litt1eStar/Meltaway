/**
 * Quiet music made in code. It starts almost silent, and every new material of the run adds a layer.
 * Everything uses the five notes of the merges (C D E G A), so any merge at any moment fits.
 * Held notes avoid C, because honey and metal chains contain a B, which would rub against it.
 */
const BEAT = 60 / 82, STEP = BEAT / 2;
/** Loudness of the whole music. It must stay under the effects. */
const LEVEL = 0.9;
const N: Record<string, number> = { C: 261.63, D: 293.66, E: 329.63, G: 392, A: 440 };
const f = (name: string, octave: number): number => N[name] * 2 ** (octave - 4);

/** Two bars each. `pad` is held, `low` is the bass, `play` is for the short notes. */
const CHORDS: { pad: [string, number][]; low: [string, number]; play: string[] }[] = [
  { pad: [['A', 3], ['E', 4], ['G', 4]], low: ['A', 2], play: ['A', 'C', 'E', 'G'] },
  { pad: [['G', 3], ['D', 4], ['A', 4]], low: ['G', 2], play: ['G', 'A', 'D', 'E'] },
  { pad: [['E', 3], ['G', 3], ['D', 4]], low: ['E', 2], play: ['E', 'G', 'D', 'A'] },
  { pad: [['D', 3], ['A', 3], ['E', 4]], low: ['D', 2], play: ['D', 'E', 'A', 'G'] },
];
const BAR = 8, LOOP = CHORDS.length * 2 * BAR;

export class Music {
  /** Highest material merged in this run. */
  level = 1;
  private readonly bus: GainNode;
  private readonly duck: GainNode;
  private readonly thin: BiquadFilterNode;
  private readonly dull: BiquadFilterNode;
  private readonly echo: GainNode;
  private readonly noise: AudioBuffer;
  private step = 0;
  /** The very first chord comes in quickly, so the player hears at once that there is music. */
  private first = true;
  private next = -1;
  private danger = 0;
  private lastDanger = -1;
  private lastDull: boolean | null = null;

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode) {
    this.bus = ctx.createGain();
    this.duck = ctx.createGain();
    this.thin = ctx.createBiquadFilter();
    this.dull = ctx.createBiquadFilter();
    this.thin.type = 'highpass';
    this.thin.frequency.value = 30;
    this.dull.type = 'lowpass';
    this.dull.frequency.value = 14000;
    this.bus.gain.value = LEVEL;
    this.bus.connect(this.thin).connect(this.dull).connect(this.duck).connect(out);
    // One soft echo gives space without a second reverb.
    this.echo = ctx.createGain();
    const delay = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter();
    delay.delayTime.value = STEP * 1.5;
    back.gain.value = 0.42;
    soft.type = 'lowpass';
    soft.frequency.value = 2400;
    this.echo.connect(delay).connect(soft).connect(back).connect(delay);
    soft.connect(this.bus);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** The blink of silence before a big merge. */
  hush(t: number, seconds: number): void {
    const { gain } = this.duck;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(1, t);
    gain.linearRampToValueAtTime(0.03, t + 0.012);
    gain.setValueAtTime(0.03, t + seconds);
    gain.linearRampToValueAtTime(1, t + seconds + 0.6);
  }

  /** `danger` 0 to 1 makes it thin and tense. `dull` is for pauses and the ending. */
  mood(danger: number, dull: boolean): void {
    if (danger === this.lastDanger && dull === this.lastDull) return;
    this.lastDanger = danger;
    this.lastDull = dull;
    const t = this.ctx.currentTime;
    this.danger = danger;
    this.thin.frequency.setTargetAtTime(30 + 900 * danger, t, 0.25);
    this.dull.frequency.setTargetAtTime(dull ? 650 : 14000, t, dull ? 0.12 : 0.5);
  }

  /** Call every frame. Writes the notes of the next moment. */
  update(ahead = 0.25): void {
    const t = this.ctx.currentTime;
    // After a pause, a mute or a hidden page, go on from now instead of playing everything that was missed.
    if (this.next < t) this.next = t + 0.06;
    while (this.next < t + ahead) {
      this.write(this.step, this.next);
      this.step = (this.step + 1) % (LOOP * 2);
      this.next += STEP;
    }
  }

  restart(): void { this.level = 1; }

  private note(freq: number, t: number, gain: number, attack: number, length: number, type: OscillatorType, echo = 0, detune = 0): void {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + length);
    o.connect(g).connect(this.bus);
    if (echo) { const send = this.ctx.createGain(); send.gain.value = echo; g.connect(send).connect(this.echo); }
    o.start(t);
    o.stop(t + attack + length + 0.02);
  }

  /** A soft note at the same loudness until `length`, where it fades while the next one comes in. */
  private held(freq: number, t: number, gain: number, attack: number, length: number, detune: number): void {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + length);
    g.gain.linearRampToValueAtTime(0, t + length + 1.4);
    o.connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + length + 1.45);
  }

  private air(t: number, freq: number, gain: number, length: number): void {
    const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    b.type = 'bandpass';
    b.frequency.value = freq;
    b.Q.value = 0.9;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    s.connect(b).connect(g).connect(this.bus);
    s.start(t, Math.random() * 0.8, length + 0.05);
  }

  private write(step: number, t: number): void {
    // In danger the groove falls away, and one high note trembles.
    const level = this.danger > 0.05 ? Math.min(2, this.level) : this.level;
    const chord = CHORDS[Math.floor(step / (2 * BAR)) % CHORDS.length], inBar = step % BAR, bar = Math.floor(step / BAR), second = step >= LOOP;
    const pick = (i: number, octave: number): number => f(chord.play[i % chord.play.length], octave), late = t + Math.random() * 0.012, hold = 2 * BAR * STEP;
    if (this.danger > 0.05) this.note(f('E', 6), t, 0.05 * this.danger, 0.02, STEP * 0.8, 'sine', 0.5, step % 2 ? 35 : 0);

    // 1 water: a breath of two notes. 6 ink: the full chord. 8 lava: a deep floor under it.
    if (step % (2 * BAR) === 0) {
      const notes = level >= 6 ? chord.pad : chord.pad.slice(0, 2), loud = level >= 6 ? 0.075 : 0.06;
      // With only water and honey nothing else plays, so the chord must last until the next one, or there would be silence.
      const alone = this.level < 3, attack = this.first ? 0.25 : 1.4;
      for (const [name, octave] of notes) for (const detune of [-6, 7]) {
        if (alone) this.held(f(name, octave), t, 0.72 * loud, attack, hold, detune);
        else this.note(f(name, octave), t, loud, attack, hold * 1.05, 'triangle', 0, detune);
      }
      this.first = false;
      if (level >= 8) this.note(f(...chord.low) / 2, t, 0.2, 0.5, hold, 'sine');
    }
    // 2 honey: single drops, far apart.
    if ((inBar === 0 && bar % 2 === 0) || (inBar === 5 && bar % 4 === 1)) { if (level >= 2) this.note(pick(bar + (second ? 1 : 0), 5), late, 0.13, 0.005, 1.5, 'sine', 0.6); }
    // 3 metal: a soft bass. The octave above makes it heard on a phone.
    if (level >= 3 && (inBar === 0 || (inBar === 5 && bar % 2 === 1))) {
      this.note(f(...chord.low), t, 0.24, 0.012, inBar ? 0.7 : 1.5, 'sine');
      this.note(f(...chord.low) * 2, t, 0.07, 0.012, 0.6, 'triangle');
    }
    // 4 jade: wooden ticks between the beats.
    if (level >= 4 && inBar % 2 === 1) this.air(late, 5200, inBar % 4 === 3 ? 0.075 : 0.045, 0.05);
    // 5 pearl: a small tune of bells that answers itself.
    if (level >= 5 && [1, 3, 4, 6].includes(inBar) && (bar % 2 === 0 || inBar > 2)) {
      const i = (bar * 3 + inBar) % 4;
      this.note(pick(i, 5), late, 0.085, 0.004, 0.8, 'sine', 0.5);
      this.note(pick(i, 5) * 2.76, late, 0.012, 0.002, 0.2, 'sine');
    }
    // 7 opal: a heartbeat.
    if (level >= 7 && inBar % 4 === 0) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
      g.gain.setValueAtTime(0.42, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      o.connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + 0.3);
      this.air(t, 1400, 0.03, 0.02);
    }
    // 9 storm: fast glittering notes that run up and down.
    if (level >= 9) for (const half of [0, 1]) {
      const i = (step * 2 + half) % 8, up = i < 4 ? i : 7 - i;
      this.note(pick(up, 6), late + half * STEP * 0.5, 0.032, 0.003, 0.22, 'triangle', 0.4);
    }
    // 10 aurora: a slow voice above everything.
    if (level >= 10 && inBar === 0) for (const detune of [-8, 0, 9]) this.note(f(['E', 'G', 'A', 'G', 'D', 'E', 'A', 'E'][bar % 8], 5), t, 0.045, 0.5, BAR * STEP * 1.1, 'triangle', 0.4, detune);
  }
}
