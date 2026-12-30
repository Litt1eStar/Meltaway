import { createRng } from '../game/rng';

/**
 * Wet, close-up sounds, calculated once at the start as plain numbers.
 * Liquids sound wet because of air bubbles: each one rings for a moment at a pitch set by its size, and rises as it closes.
 * So a squish is many tiny bubbles, and a pop is one big one.
 */
type Random = () => number;

function bubble(out: Float32Array, rate: number, start: number, pitch: number, loud: number, fade: number, rise: number): void {
  const from = Math.floor(start * rate), count = Math.min(out.length - from, Math.floor(fade * 7 * rate));
  let phase = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    phase += (2 * Math.PI * pitch * (1 + rise * Math.min(t / fade, 3))) / rate;
    out[from + i] += Math.sin(phase) * loud * Math.min(1, t / 0.0012) * Math.exp(-t / fade);
  }
}

/** Soft noise with a moving tone, like two wet surfaces sliding. */
function slide(out: Float32Array, rate: number, random: Random, start: number, length: number, loud: number, low: number, high: number): void {
  const from = Math.floor(start * rate), count = Math.min(out.length - from, Math.floor(length * rate));
  let a = 0, b = 0, grain = 0;
  for (let i = 0; i < count; i++) {
    const k = i / count, tone = low + (high - low) * Math.sin(k * Math.PI), f = Math.min(0.9, (2 * Math.PI * tone) / rate);
    // The surface sticks and slips many times, so the noise is uneven.
    if (random() < 90 / rate) grain = 0.25 + random();
    grain += (0.3 - grain) * 0.002;
    b += f * a; a += f * (random() * 2 - 1 - b - 0.7 * a);
    out[from + i] += a * loud * grain * Math.sin(k * Math.PI) ** 1.5;
  }
}

function finish(out: Float32Array, rate: number, peak: number): Float32Array {
  let top = 1e-6;
  for (const v of out) top = Math.max(top, Math.abs(v));
  const end = Math.floor(0.012 * rate);
  for (let i = 0; i < out.length; i++) out[i] = (out[i] / top) * peak * Math.min(1, (out.length - 1 - i) / end);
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
  const out = new Float32Array(Math.floor((0.6 + 0.8 * size) * rate));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, pitch = 38 + 12 * (1 - size) + 125 * Math.exp(-t / 0.032);
    phase += (2 * Math.PI * pitch) / rate;
    // Bending the wave adds overtones, so small speakers can play it too.
    out[i] = Math.tanh(Math.sin(phase) * 2.6) * Math.min(1, t / 0.002) * Math.exp(-t / (0.16 + 0.24 * size));
  }
  return finish(out, rate, 0.95);
}
