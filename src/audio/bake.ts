import { createRng } from '../game/rng';

/**
 * Wet, close-up sounds, calculated once at the start as plain numbers.
 * Liquids sound wet because of air bubbles: each one rings for a moment at a pitch set by its size, and rises as it closes.
 * So a squish is many tiny bubbles, and a pop is one big one.
 */
type Random = () => number;

function bubble(out: Float32Array, rate: number, start: number, pitch: number, loud: number, fade: number, rise: number): void {
  const from = Math.floor(start * rate), count = Math.min(out.length - from, Math.floor(fade * 7 * rate));
  const invRate = 1 / rate, invFade = 1 / fade, invAttack = 1 / 0.0012;
  const phaseStep = 2 * Math.PI * pitch * invRate;
  const decay = Math.exp(-invRate * invFade);
  const attackEnd = Math.min(count, Math.ceil(0.0012 * rate));
  let phase = 0, env = loud;
  for (let i = 0; i < count; i++) {
    const t = i * invRate;
    const ratio = t * invFade;
    phase += phaseStep * (1 + rise * (ratio < 3 ? ratio : 3));
    const gain = i < attackEnd ? env * t * invAttack : env;
    out[from + i] += Math.sin(phase) * gain;
    env *= decay;
  }
}

/** Soft noise with a moving tone, like two wet surfaces sliding. */
function slide(out: Float32Array, rate: number, random: Random, start: number, length: number, loud: number, low: number, high: number): void {
  const from = Math.floor(start * rate), count = Math.min(out.length - from, Math.floor(length * rate));
  const invCount = 1 / count, grainChance = 90 / rate, twoPiOverRate = (2 * Math.PI) / rate, span = high - low;
  let a = 0, b = 0, grain = 0;
  for (let i = 0; i < count; i++) {
    const s = Math.sin(i * invCount * Math.PI);
    const tone = low + span * s;
    const f0 = tone * twoPiOverRate;
    const f = f0 < 0.9 ? f0 : 0.9;
    // The surface sticks and slips many times, so the noise is uneven.
    if (random() < grainChance) grain = 0.25 + random();
    grain += (0.3 - grain) * 0.002;
    b += f * a; a += f * (random() * 2 - 1 - b - 0.7 * a);
    out[from + i] += a * loud * grain * s * Math.sqrt(s);
  }
}

function finish(out: Float32Array, rate: number, peak: number): Float32Array {
  const len = out.length;
  let top = 1e-6;
  for (let i = 0; i < len; i++) {
    const a = out[i] < 0 ? -out[i] : out[i];
    if (a > top) top = a;
  }
  const scale = peak / top;
  const end = Math.floor(0.012 * rate);
  const bodyEnd = Math.max(0, len - end);
  for (let i = 0; i < bodyEnd; i++) out[i] *= scale;
  const invEnd = end > 0 ? 1 / end : 0;
  for (let i = bodyEnd; i < len; i++) out[i] *= scale * (len - 1 - i) * invEnd;
  return out;
}

/** The merge: skin sticks, slides together, then closes with a deep pop. `size` 0 is tiny, 1 is huge. */
export function squish(rate: number, size: number, seed: number): Float32Array {
  const random = createRng(seed), out = new Float32Array(Math.floor((0.42 + 0.4 * size) * rate)), close = 0.055 + 0.05 * size;
  slide(out, rate, random, 0, close + 0.1 + 0.12 * size, 0.55, 260 - 90 * size, 1500 - 600 * size);
  for (let i = 0; i < 26 + 26 * size; i++) {
    // Many small bubbles before it closes, a few larger ones after.
    const when = i % 4 === 0 ? close + random() * (0.16 + 0.25 * size) : random() * close * 1.3;
    const pitch = (420 + 2100 * random() ** 2) * (1 - 0.45 * size);
    bubble(out, rate, when, pitch, 0.07 + 0.13 * random(), 0.006 + 0.012 * random(), 0.25 + 0.4 * random());
  }
  const deep = 250 * (1 - 0.55 * size);
  bubble(out, rate, close, deep, 0.95, 0.034 + 0.03 * size, 0.85);
  bubble(out, rate, close + 0.004, deep * 2.02, 0.28, 0.018, 0.9);
  return finish(out, rate, 0.9);
}

/** A soft body landing: a dull slap with a little wetness. */
export function slap(rate: number, size: number, seed: number): Float32Array {
  const random = createRng(seed), out = new Float32Array(Math.floor(0.26 * rate));
  slide(out, rate, random, 0, 0.05 + 0.03 * size, 0.7, 180, 900 - 400 * size);
  bubble(out, rate, 0, 190 - 105 * size, 0.8, 0.028 + 0.022 * size, -0.12);
  for (let i = 0; i < 7; i++) bubble(out, rate, 0.012 + random() * 0.07, (500 + 1300 * random()) * (1 - 0.4 * size), 0.05 + 0.09 * random(), 0.007, 0.4);
  return finish(out, rate, 0.8);
}

/** One clean drop: a lip pop. Used for shots and for drops that fall back in. */
export function plip(rate: number, seed: number): Float32Array {
  const random = createRng(seed), out = new Float32Array(Math.floor(0.14 * rate));
  bubble(out, rate, 0, 400 + 60 * random(), 0.9, 0.013, 0.95);
  bubble(out, rate, 0.003, 1150 + 300 * random(), 0.16, 0.006, 0.5);
  return finish(out, rate, 0.8);
}

/** The heavy hit under a big merge. It sinks from a punch into a rumble that is felt more than heard. */
export function boom(rate: number, size: number): Float32Array {
  const len = Math.floor((0.6 + 0.8 * size) * rate), out = new Float32Array(len);
  const invRate = 1 / rate, twoPiOverRate = 2 * Math.PI * invRate, basePitch = 38 + 12 * (1 - size);
  const pitchDecay = Math.exp(-invRate / 0.032), envDecay = Math.exp(-invRate / (0.16 + 0.24 * size));
  const attackEnd = Math.min(len, Math.ceil(0.002 * rate)), invAttack = 1 / 0.002;
  let phase = 0, pitchEnv = 125, env = 1;
  for (let i = 0; i < len; i++) {
    phase += (basePitch + pitchEnv) * twoPiOverRate;
    // Bending the wave adds overtones, so small speakers can play it too.
    const gain = i < attackEnd ? env * (i * invRate * invAttack) : env;
    out[i] = Math.tanh(Math.sin(phase) * 2.6) * gain;
    pitchEnv *= pitchDecay;
    env *= envDecay;
  }
  return finish(out, rate, 0.95);
}
