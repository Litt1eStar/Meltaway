/** All sounds are calculated, there are no recordings. Each function plays one sound into `out` at time `t`. */
type Ctx = BaseAudioContext;

interface Tone { f: number; to?: number; glide?: number; gain: number; attack?: number; length: number; type?: OscillatorType; delay?: number }

function tone(ctx: Ctx, out: AudioNode, t: number, o: Tone): void {
  const osc = ctx.createOscillator(), amp = ctx.createGain(), start = t + (o.delay ?? 0), attack = o.attack ?? 0.004;
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f, start);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, start + (o.glide ?? o.length));
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(o.gain, start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + attack + o.length);
  osc.connect(amp).connect(out);
  osc.start(start);
  osc.stop(start + attack + o.length + 0.02);
}

const noiseOf = new WeakMap<Ctx, AudioBuffer>();
function hiss(ctx: Ctx): AudioBuffer {
  let b = noiseOf.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseOf.set(ctx, b);
  }
  return b;
}

interface Air { f: number; to?: number; q?: number; gain: number; attack?: number; length: number; type?: BiquadFilterType; delay?: number }

/** Filtered noise: breath, splash, rumble or crackle. */
function air(ctx: Ctx, out: AudioNode, t: number, o: Air): void {
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain(), start = t + (o.delay ?? 0), attack = o.attack ?? 0.005;
  source.buffer = hiss(ctx);
  source.loop = true;
  filter.type = o.type ?? 'lowpass';
  filter.Q.value = o.q ?? 0.7;
  filter.frequency.setValueAtTime(o.f, start);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, start + o.length);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(o.gain, start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + attack + o.length);
  source.connect(filter).connect(amp).connect(out);
  source.start(start, Math.random());
  source.stop(start + attack + o.length + 0.02);
}

/** Steps of a five-note scale, so everything that overlaps still sounds good together. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (base: number, step: number): number => base * 2 ** (SCALE[Math.min(step, SCALE.length - 1)] / 12);

/** A new blob of `tier` is born. Chains climb the scale. `tier` 0 is two top blobs turning into light. */
export function merge(ctx: Ctx, out: AudioNode, t: number, tier: number, chain: number): void {
  const up = chain - 1, C = 261.6;
  switch (tier) {
    case 1: case 2: { // honey: a low, sticky "blup"
      const f = note(C * 0.75, up);
      tone(ctx, out, t, { f: f * 0.55, to: f * 1.25, glide: 0.13, gain: 0.42, attack: 0.012, length: 0.24 });
      tone(ctx, out, t, { f: f * 1.1, to: f * 2.2, glide: 0.11, gain: 0.1, attack: 0.02, length: 0.16, type: 'triangle' });
      break;
    }
    case 3: { // metal: a soft, deep ring
      const f = note(C * 0.75, up);
      for (const [k, g, l] of [[1, 0.26, 1.5], [2.76, 0.1, 1], [5.4, 0.045, 0.6], [8.93, 0.02, 0.3]]) tone(ctx, out, t, { f: f * k, gain: g, length: l });
      break;
    }
    case 4: { // jade: a warm stone bar
      const f = note(C, up);
      tone(ctx, out, t, { f, gain: 0.36, length: 0.55 });
      tone(ctx, out, t, { f: f * 3.93, gain: 0.1, length: 0.14 });
      air(ctx, out, t, { f: 2200, gain: 0.05, length: 0.03, type: 'bandpass' });
      break;
    }
    case 5: { // pearl: small glass bells
      const f = note(C * 2, up);
      [0, 2, 4].forEach((s, i) => tone(ctx, out, t, { f: note(f, s), gain: 0.13, length: 0.8, delay: i * 0.055 }));
      tone(ctx, out, t, { f: f / 2, gain: 0.16, attack: 0.02, length: 0.6 });
      break;
    }
    case 6: { // ink: a dark, deep gulp with breath
      const f = note(C * 0.5, up);
      tone(ctx, out, t, { f: f * 1.6, to: f * 0.62, glide: 0.3, gain: 0.42, attack: 0.02, length: 0.6 });
      air(ctx, out, t, { f: 300, to: 1100, gain: 0.13, attack: 0.16, length: 0.5, q: 2 });
      break;
    }
    case 7: { // opal: a glittering chord
      const f = note(C, up);
      [0, 2, 3, 5, 7].forEach((s, i) => { tone(ctx, out, t, { f: note(f, s), gain: 0.1, length: 1.1, delay: i * 0.04 }); tone(ctx, out, t, { f: note(f, s) * 4.01, gain: 0.02, length: 0.5, delay: i * 0.05 + 0.03 }); });
      break;
    }
    case 8: { // lava: a rumble with crackle
      const f = note(C * 0.25, up);
      tone(ctx, out, t, { f: f * 1.5, to: f, glide: 0.4, gain: 0.5, attack: 0.02, length: 1.1 });
      tone(ctx, out, t, { f: f * 3, gain: 0.12, attack: 0.03, length: 0.8, type: 'triangle' });
      air(ctx, out, t, { f: 700, to: 120, gain: 0.34, attack: 0.03, length: 1 });
      for (let i = 0; i < 9; i++) air(ctx, out, t, { f: 1800 + Math.random() * 2500, gain: 0.07, length: 0.018, type: 'bandpass', q: 3, delay: 0.1 + Math.random() * 0.8 });
      break;
    }
    case 9: { // storm: a strike, then thunder rolling away
      air(ctx, out, t, { f: 5200, to: 700, gain: 0.2, length: 0.13, type: 'bandpass' });
      air(ctx, out, t, { f: 420, to: 70, gain: 0.55, attack: 0.05, length: 1.9 });
      air(ctx, out, t, { f: 210, to: 60, gain: 0.4, attack: 0.25, length: 1.6, delay: 0.35 });
      [0, 3, 5].forEach((s) => tone(ctx, out, t, { f: note(C * 0.5, s + up), gain: 0.1, attack: 0.12, length: 1.6 }));
      break;
    }
    default: { // aurora, and two auroras turning into light: a slow, wide choir
      const steps = tier === 0 ? [0, 3, 5, 7, 8, 10] : [0, 3, 5, 7];
      for (const s of steps) for (const off of [0.997, 1.004]) tone(ctx, out, t, { f: note(C * 0.5, s) * off, gain: 0.075, attack: 0.35, length: tier === 0 ? 4 : 2.6, type: 'triangle' });
      steps.forEach((s, i) => tone(ctx, out, t, { f: note(C * 2, s), gain: 0.05, length: 1.2, delay: 0.2 + i * 0.11 }));
    }
  }
}

/** Water's "plip" is the sound of being loaded and shot, so the game sounds wet from the first tap. */
export function shoot(ctx: Ctx, out: AudioNode, t: number, tier: number): void {
  const f = 520 / (1 + tier * 0.22);
  tone(ctx, out, t, { f: f * 0.8, to: f * 1.9, glide: 0.07, gain: 0.42, length: 0.1 });
  air(ctx, out, t, { f: 700, to: 2400, gain: 0.12, attack: 0.02, length: 0.12, type: 'bandpass' });
}

/** A soft hit. Heavier and faster means lower and louder. `strength` is 0 to 1. */
export function impact(ctx: Ctx, out: AudioNode, t: number, tier: number, strength: number): void {
  const f = 230 / Math.sqrt(tier), g = 0.13 + 0.5 * strength;
  tone(ctx, out, t, { f: f * 1.5, to: f * 0.7, glide: 0.08, gain: g, length: 0.13 });
  if (tier === 1) tone(ctx, out, t, { f: 760, to: 1500, glide: 0.05, gain: g * 0.4, length: 0.06, delay: 0.012 });
  if (tier === 3) tone(ctx, out, t, { f: 1240, gain: g * 0.2, length: 0.35 });
  if (tier === 4 || tier === 5) tone(ctx, out, t, { f: 1700 / Math.sqrt(tier), gain: g * 0.22, length: 0.07 });
  air(ctx, out, t, { f: 500 + 900 * strength, gain: g * 0.4, length: 0.05 });
}

/** One slow heartbeat while the pile is above the line. */
export function warning(ctx: Ctx, out: AudioNode, t: number, danger: number): void {
  for (const delay of [0, 0.16]) {
    tone(ctx, out, t, { f: 92, to: 56, glide: 0.12, gain: 0.2 + 0.2 * danger, length: 0.2, delay });
    // Phone speakers cannot play the low part, so they need this one.
    tone(ctx, out, t, { f: 300, to: 200, glide: 0.12, gain: 0.08 + 0.08 * danger, length: 0.14, delay });
  }
}

/** Calm, not a punishment: four notes that sink and fade. */
export function over(ctx: Ctx, out: AudioNode, t: number): void {
  [9, 7, 4, 0].forEach((s, i) => { const f = 261.6 * 2 ** (s / 12); tone(ctx, out, t, { f, gain: 0.17, attack: 0.03, length: 1.5, delay: i * 0.24 }); tone(ctx, out, t, { f: f / 2, gain: 0.1, attack: 0.05, length: 1.7, delay: i * 0.24, type: 'triangle' }); });
}

export function restart(ctx: Ctx, out: AudioNode, t: number): void {
  [0, 4, 7, 12].forEach((s, i) => tone(ctx, out, t, { f: 392 * 2 ** (s / 12), to: 430 * 2 ** (s / 12), gain: 0.12, length: 0.16, delay: i * 0.05 }));
}
